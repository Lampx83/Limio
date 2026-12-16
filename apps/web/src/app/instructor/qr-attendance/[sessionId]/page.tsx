import { notFound, redirect } from "next/navigation";
import { CourseAuthzError, QrAttendanceError, getQrMonitor } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import QrMonitor from "./QrMonitor";

export const dynamic = "force-dynamic";

export default async function QrMonitorPage(props: { params: Promise<{ sessionId: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user?.id) redirect(`/signin?callbackUrl=/instructor/qr-attendance/${params.sessionId}`);
  let view;
  try {
    view = await getQrMonitor(session.user.id, params.sessionId);
  } catch (e) {
    if (e instanceof QrAttendanceError && e.code === "session_not_found") notFound();
    if (e instanceof CourseAuthzError) redirect("/instructor/dashboard");
    throw e;
  }
  return <QrMonitor initial={view} />;
}
