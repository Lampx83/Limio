import { redirect } from "next/navigation";
import { listOrdersForAdmin } from "@feedbackme/core-feedback";
import { isAdmin } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { getAiTokensPageLocked } from "@/lib/site-settings";
import AiTokensPageLockCard from "./AiTokensPageLockCard";
import AdminTokensClient from "./AdminTokensClient";
import AdminSectionTabs from "../_components/AdminSectionTabs";

export const dynamic = "force-dynamic";

export default async function AdminAiTokensPage(
  props: {
    searchParams: Promise<{ status?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/signin?next=/admin/ai-tokens");
  if (!(await isAdmin(userId))) redirect("/");

  const status = (["pending", "gateway_pending", "paid", "cancelled", "all"] as const).includes(
    searchParams.status as "pending",
  )
    ? (searchParams.status as "pending" | "gateway_pending" | "paid" | "cancelled" | "all")
    : "pending";
  // "Chờ xác nhận" chỉ có đơn chuyển khoản; đơn SePay còn chờ ở tab riêng.
  const [orders, pageLocked] = await Promise.all([
    status === "gateway_pending"
      ? listOrdersForAdmin("pending", undefined, { provider: "sepay_pg" })
      : listOrdersForAdmin(status),
    getAiTokensPageLocked(),
  ]);

  return (
    <main>
      <AdminSectionTabs section="commerce" />
      <h1 className="text-h1">Token AI — đối soát</h1>
      <p className="mt-1 text-meta">
        Người học đặt đơn rồi chuyển khoản kèm mã. Đối chiếu sao kê, thấy đúng
        số tiền và đúng mã thì xác nhận — token được cộng ngay. Đơn qua SePay
        tự cộng khi tiền về; đơn SePay còn chờ nằm ở tab "SePay chưa thanh
        toán", tiền đã về mà đơn vẫn chờ thì xác nhận tay ở đó.
      </p>

      <AiTokensPageLockCard initialLocked={pageLocked} />

      <AdminTokensClient
        status={status}
        orders={orders.map((o) => ({
          id: o.id,
          code: o.code,
          status: o.status,
          provider: o.provider,
          tokens: o.tokens,
          priceVnd: o.priceVnd,
          packageName: o.package.name,
          email: o.user.email,
          displayName: o.user.displayName,
          createdAt: o.createdAt.toISOString(),
        }))}
      />
    </main>
  );
}
