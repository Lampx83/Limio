import { NextResponse } from "next/server";
import {
  TokenOrderError,
  createTokenOrder,
  listUserOrders,
} from "@feedbackme/core-feedback";
import { requireUserId } from "@/lib/session";
import { readJson } from "@/lib/apiHelpers";
import { SITE_URL } from "@/lib/seo";
import { getAiTokensPageLocked, getSiteSetting } from "@/lib/site-settings";
import { getSepayPgConfig } from "@/lib/sepayPg";
import { SepayPgPaymentError } from "@/lib/sepayPgPayment";
import { createSepayPgTokenPayment } from "@/lib/sepayPgTokenPayment";

export const runtime = "nodejs";

/**
 * Thông tin chuyển khoản do admin cấu hình. Thiếu thì trang mua hiện trạng
 * thái "chưa cấu hình" thay vì đưa người ta một ô trống để chuyển tiền vào.
 */
async function bankInfo() {
  const [bankName, accountNumber, accountName] = await Promise.all([
    getSiteSetting("ai.bank.name"),
    getSiteSetting("ai.bank.account_number"),
    getSiteSetting("ai.bank.account_name"),
  ]);
  return { bankName, accountNumber, accountName };
}

/** Trang token đang khoá thì mọi đường mua đều như không tồn tại (cùng luật với trang /me/ai-tokens). */
const notFound = () => NextResponse.json({ error: "not_found" }, { status: 404 });

export async function GET() {
  const userId = await requireUserId();
  if (!userId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (await getAiTokensPageLocked()) return notFound();
  return NextResponse.json({
    orders: await listUserOrders(userId),
    bank: await bankInfo(),
    // Cổng SePay đã cấu hình ⇒ đường chính (docs/tieu-chi/mua-token-ai-sepay.md).
    gateway: (await getSepayPgConfig()) !== null,
  });
}

export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (await getAiTokensPageLocked()) return notFound();
  const body = (await readJson(req)) as { packageId?: string; provider?: string } | null;
  if (!body?.packageId) {
    return NextResponse.json({ error: "validation_failed" }, { status: 400 });
  }
  if (body.provider === "sepay_pg") return checkoutViaGateway(userId, body.packageId);
  try {
    const order = await createTokenOrder(userId, body.packageId);
    return NextResponse.json({ order, bank: await bankInfo() });
  } catch (e) {
    if (e instanceof TokenOrderError) {
      return NextResponse.json(
        { error: e.code, details: e.details },
        { status: e.code === "too_many_pending" ? 429 : 400 },
      );
    }
    throw e;
  }
}

/**
 * Mua qua cổng SePay (docs/tieu-chi/mua-token-ai-sepay.md, AC1): trả `{ checkout }` để trình duyệt POST form sang
 * SePay. Token chỉ do IPN cộng.
 */
async function checkoutViaGateway(userId: string, packageId: string) {
  try {
    const checkout = await createSepayPgTokenPayment({ userId, packageId, origin: SITE_URL });
    return NextResponse.json({ checkout });
  } catch (e) {
    if (e instanceof SepayPgPaymentError) {
      return NextResponse.json(
        { error: e.code },
        { status: e.code === "sepay_pg_not_configured" ? 503 : 400 },
      );
    }
    if (e instanceof TokenOrderError) {
      return NextResponse.json({ error: e.code, details: e.details }, { status: 400 });
    }
    throw e;
  }
}
