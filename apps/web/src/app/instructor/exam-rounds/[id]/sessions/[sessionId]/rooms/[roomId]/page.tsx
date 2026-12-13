import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function LegacyRoomRedirect(
  props: {
    params: Promise<{ id: string; sessionId: string; roomId: string }>;
  }
) {
  const params = await props.params;
  redirect(`/instructor/exam-sessions/${params.sessionId}/rooms/${params.roomId}`);
}
