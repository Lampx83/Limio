import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { QR_ERROR_TEXT } from "@/lib/qrAttendance";
import { NOINDEX } from "@/lib/seo";
import QrStudent from "./QrStudent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Điểm danh", ...NOINDEX };

/** Lỗi của lần quét vừa rồi, do route `enter` đính vào địa chỉ. */
function scanError(code: string | undefined): string | undefined {
  if (!code) return undefined;
  if (code === "thu_lai") return "Thao tác quá nhanh. Chờ vài giây rồi quét lại.";
  return Object.hasOwn(QR_ERROR_TEXT, code) ? QR_ERROR_TEXT[code as keyof typeof QR_ERROR_TEXT] : undefined;
}

export default async function QrStudentPage(
  props: { params: Promise<{ sessionId: string }>; searchParams: Promise<{ loi?: string }> }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const session = await auth();
  if (!session?.user?.id) {
    const back = `/diem-danh/${params.sessionId}${searchParams.loi ? `?loi=${encodeURIComponent(searchParams.loi)}` : ""}`;
    redirect(`/signin?callbackUrl=${encodeURIComponent(back)}`);
  }
  return (
    <main className="mx-auto max-w-xl px-4 py-6">
      <h1 className="text-h2">Điểm danh</h1>
      <QrStudent sessionId={params.sessionId} errorText={scanError(searchParams.loi)} />
    </main>
  );
}
