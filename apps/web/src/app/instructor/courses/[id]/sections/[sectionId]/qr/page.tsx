import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CourseAuthzError, QrAttendanceError, prepareQrSession } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { QR_ERROR_TEXT } from "@/lib/qrAttendance";
import OpenQrForm from "./OpenQrForm";

export const dynamic = "force-dynamic";

export default async function OpenQrPage(
  props: {
    params: Promise<{ id: string; sectionId: string }>;
    searchParams: Promise<{ buoi?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const session = await auth();
  if (!session?.user?.id) redirect(`/signin?callbackUrl=/instructor/courses/${params.id}/sections/${params.sectionId}/qr`);

  let prep = null;
  try {
    prep = await prepareQrSession(session.user.id, params.sectionId);
  } catch (e) {
    if (e instanceof QrAttendanceError && e.code === "section_not_found") notFound();
    if (e instanceof CourseAuthzError) redirect("/instructor/dashboard");
    if (!(e instanceof QrAttendanceError && e.code === "adhoc_not_allowed")) throw e;
  }
  if (!prep) {
    return (
      <main className="space-y-4">
        <h1 className="text-h2">Điểm danh QR</h1>
        <p className="banner-warning">{QR_ERROR_TEXT.adhoc_not_allowed}</p>
        <Link href={`/instructor/courses/${params.id}/sections/${params.sectionId}`} className="text-brand-700 hover:underline">
          ← Về trang lớp
        </Link>
      </main>
    );
  }
  if (prep.section.courseId !== params.id) notFound();
  if (prep.runningSessionId) redirect(`/instructor/qr-attendance/${prep.runningSessionId}`);

  const back = prep.section.isDefault
    ? `/instructor/courses/${params.id}/diem-danh-chua-xep-lop`
    : `/instructor/courses/${params.id}/sections/${params.sectionId}`;
  return (
    <main className="max-w-3xl space-y-5">
      <Link href={back} className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">
        ← {prep.section.courseTitle}
      </Link>
      <h1 className="text-h2">Điểm danh QR · {prep.section.label}</h1>
      <OpenQrForm prep={prep} initialMeetingId={searchParams.buoi} />
    </main>
  );
}
