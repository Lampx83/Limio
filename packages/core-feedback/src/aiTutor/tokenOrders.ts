import { prisma, type PrismaClient } from "@feedbackme/db";
import {
  creditPurchasedTokens,
  creditPurchasedTokensInTx,
  ensureMonthlyGrant,
} from "./tokenWallet";

/**
 * Đơn mua token. Hai hình thức (`AiTokenOrder.provider`):
 *
 * - `bank_transfer`: người học đặt đơn, nhận một mã để ghi vào nội dung chuyển
 *   khoản, admin đối soát sao kê rồi bấm xác nhận.
 * - `sepay_pg`: thanh toán qua cổng SePay; mã đơn là mã hoá đơn gửi cổng, IPN
 *   tự cộng token qua settleTokenGatewayPayment (docs/tieu-chi/mua-token-ai-sepay.md).
 *   Admin vẫn xác nhận tay được đơn còn `pending` khi IPN lỗi.
 */

export type TokenOrderProvider = "bank_transfer" | "sepay_pg";

export class TokenOrderError extends Error {
  constructor(
    public readonly code:
      | "package_not_found"
      | "package_inactive"
      | "too_many_pending"
      | "order_not_found"
      | "already_settled",
    public readonly details?: unknown,
  ) {
    super(code);
  }
}

// Bỏ 0/O/1/I: mã này người ta gõ tay vào ô nội dung chuyển khoản trên app ngân
// hàng, một ký tự đọc nhầm là một đơn không đối soát được.
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const CODE_LENGTH = 6;

// Chặn spam: mỗi người tối đa 3 đơn đang chờ. Đơn chờ không tốn gì của hệ
// thống, nhưng mỗi cái là một dòng admin phải nhìn khi đối soát.
export const MAX_PENDING_ORDERS = 3;

// Đơn cổng bỏ dở: không chặn người mua (mỗi lần bấm là một mã hoá đơn mới, cổng
// đòi mã duy nhất), nhưng chỉ giữ tối đa 10 đơn chờ mỗi người; đơn cũ hơn bị huỷ.
// Huỷ là an toàn: tiền về cho đơn đã huỷ thì IPN vẫn cộng.
export const MAX_PENDING_GATEWAY_ORDERS = 10;

function randomCode(): string {
  let out = "LM";
  const bytes = new Uint8Array(CODE_LENGTH);
  globalThis.crypto.getRandomValues(bytes);
  for (const b of bytes) out += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return out;
}

export async function listActivePackages(db: PrismaClient = prisma) {
  return db.aiTokenPackage.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { priceVnd: "asc" }],
  });
}

export async function listUserOrders(
  userId: string,
  db: PrismaClient = prisma,
) {
  return db.aiTokenOrder.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { package: { select: { name: true } } },
  });
}

export async function createTokenOrder(
  userId: string,
  packageId: string,
  db: PrismaClient = prisma,
  opts: { provider?: TokenOrderProvider } = {},
) {
  const provider: TokenOrderProvider = opts.provider ?? "bank_transfer";
  const pkg = await db.aiTokenPackage.findUnique({ where: { id: packageId } });
  if (!pkg) throw new TokenOrderError("package_not_found");
  if (!pkg.isActive) throw new TokenOrderError("package_inactive");

  // Giới hạn chỉ để admin khỏi phải đối soát đơn rác chuyển khoản: đơn cổng bỏ
  // dở không cần ai nhìn, nên không tính và cũng không bị chặn.
  if (provider === "bank_transfer") {
    const pending = await db.aiTokenOrder.count({
      where: { userId, status: "pending", provider: "bank_transfer" },
    });
    if (pending >= MAX_PENDING_ORDERS) {
      throw new TokenOrderError("too_many_pending", { pending });
    }
  }

  // Chốt token + giá vào đơn: sửa giá gói sau này không được làm thay đổi đơn
  // mà người ta đã cầm đi chuyển khoản.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const order = await db.aiTokenOrder.create({
        data: {
          userId,
          packageId: pkg.id,
          tokens: pkg.tokens,
          priceVnd: pkg.priceVnd,
          code: randomCode(),
          provider,
        },
        include: { package: { select: { name: true } } },
      });
      if (provider === "sepay_pg") await trimPendingGatewayOrders(userId, db);
      return order;
    } catch (e) {
      // Trùng mã: cực hiếm (32^6), nhưng bốc lại rẻ hơn là để đơn hỏng.
      if (
        attempt < 4 &&
        (e as { code?: string }).code === "P2002"
      ) {
        continue;
      }
      throw e;
    }
  }
  throw new TokenOrderError("order_not_found", "code_collision");
}

async function trimPendingGatewayOrders(userId: string, db: PrismaClient) {
  const stale = await db.aiTokenOrder.findMany({
    where: { userId, provider: "sepay_pg", status: "pending" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: MAX_PENDING_GATEWAY_ORDERS,
    select: { id: true },
  });
  if (stale.length === 0) return;
  await db.aiTokenOrder.updateMany({
    where: { id: { in: stale.map((o) => o.id) }, status: "pending" },
    data: { status: "cancelled", note: "Tự huỷ: quá nhiều đơn SePay chưa thanh toán" },
  });
}

/**
 * Admin xác nhận đã nhận tiền: đánh dấu đơn `paid` rồi cộng token.
 *
 * Cộng token đi qua creditPurchasedTokens, vốn idempotent theo orderId — nên
 * bấm xác nhận hai lần, hay hai admin bấm cùng lúc, cũng chỉ cộng một lần.
 */
export async function confirmTokenOrder(
  orderId: string,
  adminUserId: string,
  db: PrismaClient = prisma,
): Promise<{ credited: boolean; tokens: number }> {
  const order = await db.aiTokenOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new TokenOrderError("order_not_found");
  if (order.status === "cancelled") {
    throw new TokenOrderError("already_settled", { status: order.status });
  }

  const credited = await creditPurchasedTokens(
    order.userId,
    order.tokens,
    order.id,
    db,
  );
  // Cập nhật đơn SAU khi cộng: nếu cộng hỏng giữa chừng, đơn còn `pending` để
  // admin thấy và bấm lại — an toàn vì lần cộng thứ hai không nhân đôi. Đơn đã
  // `paid` (IPN cổng, hay admin khác) giữ nguyên dấu xác nhận ban đầu.
  await db.aiTokenOrder.updateMany({
    where: { id: order.id, status: { not: "paid" } },
    data: {
      status: "paid",
      confirmedBy: adminUserId,
      confirmedAt: new Date(),
    },
  });
  return { credited, tokens: order.tokens };
}

export type TokenGatewaySettleResult =
  | "paid"
  | "already_confirmed"
  | "amount_mismatch"
  | "order_not_found";

/** Đơn cổng theo mã hoá đơn — cho IPN không tin được thân (chỉ hỏi API SePay khi đơn có thật). */
export async function findTokenGatewayOrder(
  code: string,
  db: PrismaClient = prisma,
): Promise<{ id: string; priceVnd: number; status: "pending" | "paid" | "cancelled" } | null> {
  return db.aiTokenOrder.findFirst({
    where: { code, provider: "sepay_pg" },
    select: { id: true, priceVnd: true, status: true },
  });
}

/**
 * IPN của cổng báo đã thu tiền cho đơn token (docs/tieu-chi/mua-token-ai-sepay.md, AC2). Đường DUY NHẤT tự cộng token.
 *
 * Số tiền phải đúng `priceVnd` đã chốt. Đơn `pending` hoặc `cancelled` (tiền đã về thì vẫn cộng) được lật sang `paid`
 * và cộng token trong cùng một giao dịch; điều kiện trạng thái của lệnh lật là chốt chống đua (hai IPN song song chỉ
 * một cái lật được). Đơn đã `paid` (IPN gửi lại, hay admin đã xác nhận tay) ⇒ `already_confirmed`, không cộng lại.
 * Lỗi khác ném ra để route trả 500 và cổng gửi lại.
 */
export async function settleTokenGatewayPayment(
  input: { code: string; paidAmountVnd: number; gatewayTxnRef?: string | null },
  db: PrismaClient = prisma,
): Promise<{ result: TokenGatewaySettleResult; orderId?: string }> {
  const order = await db.aiTokenOrder.findFirst({
    where: { code: input.code, provider: "sepay_pg" },
    select: { id: true, userId: true, tokens: true, priceVnd: true, status: true },
  });
  if (!order) return { result: "order_not_found" };
  if (order.priceVnd !== input.paidAmountVnd) {
    return { result: "amount_mismatch", orderId: order.id };
  }
  if (order.status === "paid") {
    return { result: "already_confirmed", orderId: order.id };
  }

  // Ví phải có hàng trước khi cộng; hàm này tự mở transaction nên chạy ngoài.
  await ensureMonthlyGrant(order.userId, db);
  try {
    return await db.$transaction(async (tx) => {
      const flipped = await tx.aiTokenOrder.updateMany({
        where: { id: order.id, status: { in: ["pending", "cancelled"] } },
        data: {
          status: "paid",
          confirmedAt: new Date(),
          gatewayTxnRef: input.gatewayTxnRef || null,
        },
      });
      if (flipped.count === 0) {
        return { result: "already_confirmed" as const, orderId: order.id };
      }
      await creditPurchasedTokensInTx(tx, order.userId, order.tokens, order.id);
      return { result: "paid" as const, orderId: order.id };
    });
  } catch (e) {
    // Dòng sổ của đơn này vừa được ghi ở đường khác (admin bấm xác nhận đúng
    // lúc IPN tới): giao dịch đã cuộn lại, token đã được cộng đúng một lần.
    if ((e as { code?: string }).code === "P2002") {
      return { result: "already_confirmed", orderId: order.id };
    }
    throw e;
  }
}

export async function cancelTokenOrder(
  orderId: string,
  adminUserId: string,
  note: string | null,
  db: PrismaClient = prisma,
) {
  const order = await db.aiTokenOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new TokenOrderError("order_not_found");
  if (order.status === "paid") {
    throw new TokenOrderError("already_settled", { status: order.status });
  }
  return db.aiTokenOrder.update({
    where: { id: order.id },
    data: {
      status: "cancelled",
      confirmedBy: adminUserId,
      confirmedAt: new Date(),
      note,
    },
  });
}

/**
 * Tab "Chờ xác nhận" mặc định chỉ có đơn chuyển khoản: đơn SePay còn chờ phần lớn
 * là đơn bỏ dở, không phải việc của admin (xem riêng bằng `provider: "sepay_pg"`).
 */
export async function listOrdersForAdmin(
  status: "pending" | "paid" | "cancelled" | "all",
  db: PrismaClient = prisma,
  opts: { provider?: TokenOrderProvider | "all" } = {},
) {
  const provider = opts.provider ?? (status === "pending" ? "bank_transfer" : "all");
  return db.aiTokenOrder.findMany({
    where: {
      ...(status === "all" ? {} : { status }),
      ...(provider === "all" ? {} : { provider }),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      package: { select: { name: true } },
      user: { select: { email: true, displayName: true } },
    },
  });
}
