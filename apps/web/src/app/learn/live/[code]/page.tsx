import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getLiveJoinState } from "@/lib/limioLiveJoin";
import { normalizeJoinCode } from "@feedbackme/core-lms";
import LiveJoinClient from "./LiveJoinClient";

export const dynamic = "force-dynamic";

// Mã của một slide tương tác (mỗi slide một QR): trang gắn với đúng slide đó. Mã chung cả phiên (cũ) vẫn chạy ngầm và tự theo slide đang chiếu.
export default async function LearnerLiveSessionPage(props: { params: Promise<{ code: string }> }) {
  const params = await props.params;
  const code = normalizeJoinCode(params.code);
  if (!code) notFound();

  const state = await getLiveJoinState(code);
  if (state.status === "not_found") notFound();

  const finished = state.status === "ended" || (state.status === "closed" && state.reason === "ended");
  if (!finished && "identityMode" in state && state.identityMode === "login") {
    const session = await auth();
    if (!session?.user?.id) redirect(`/signin?callbackUrl=${encodeURIComponent(`/learn/live/${code}`)}`);
  }

  return (
    <main className="mx-auto min-h-screen max-w-6xl bg-gradient-to-br from-brand-50 to-brand-100/30 px-4 py-6 lg:px-6">
      <div className="mx-auto max-w-md">
        <LiveJoinClient code={code} initial={state} />
      </div>
    </main>
  );
}
