import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import QrProjector from "./QrProjector";

export const dynamic = "force-dynamic";

/** Màn chiếu cho cả lớp: chỉ mã QR và con số. Quyền xem do route dữ liệu kiểm. */
export default async function QrProjectorPage(props: { params: Promise<{ sessionId: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user?.id) redirect(`/signin?callbackUrl=/instructor/qr-attendance/${params.sessionId}/chieu`);
  return <QrProjector sessionId={params.sessionId} />;
}
