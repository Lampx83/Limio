import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Trang ca đã chuyển ra khỏi route đợt (ca có thể không thuộc đợt nào). */
export default async function LegacySessionRedirect(
  props: {
    params: Promise<{ id: string; sessionId: string }>;
    searchParams: Promise<{ tab?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const q = searchParams.tab ? `?tab=${encodeURIComponent(searchParams.tab)}` : "";
  redirect(`/instructor/exam-sessions/${params.sessionId}${q}`);
}
