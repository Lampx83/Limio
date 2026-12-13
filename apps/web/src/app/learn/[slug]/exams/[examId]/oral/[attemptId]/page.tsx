import { notFound, redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { getAttemptRuntime } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { plainToRichHtml } from "@/lib/richText";
import { oralUiText, resolveOralUiLang } from "@/lib/oralUiText";
import OralExamRoom from "@/components/exam/OralExamRoom";
import OralVoiceRoom from "@/components/exam/OralVoiceRoom";

export const dynamic = "force-dynamic";

/**
 * A6.3/A6.6 — Phòng thi vấn đáp AI. Không dùng ExamPlayer: không có
 * passages/questions/shuffleSnapshot, luồng là hội thoại tuần tự với
 * runOralExamTurn thay vì trả lời từng câu độc lập. Hai giao diện cho cùng
 * một attempt tuỳ exam.answerMode — cả hai đọc/ghi chung OralExamTurn nên
 * chuyển đề giữa hai chế độ không mất lịch sử.
 */
export default async function OralExamRuntimePage(
  props: {
    params: Promise<{ slug: string; examId: string; attemptId: string }>;
  }
) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user?.id) {
    redirect(
      `/signin?callbackUrl=/learn/${params.slug}/exams/${params.examId}/oral/${params.attemptId}`,
    );
  }

  const runtime = await getAttemptRuntime(
    { kind: "user", userId: session.user.id },
    params.attemptId,
  ).catch(() => null);
  if (!runtime || runtime.examId !== params.examId) notFound();

  if (runtime.status !== "in_progress") {
    redirect(`/learn/${params.slug}/exams/${params.examId}/oral/${params.attemptId}/submitted`);
  }

  const exam = await prisma.exam.findUniqueOrThrow({
    where: { id: params.examId },
    select: {
      kind: true,
      answerMode: true,
      language: true,
      title: true,
      description: true,
      course: { select: { title: true } },
    },
  });
  if (exam.kind !== "oral") notFound();

  const turns = await prisma.oralExamTurn.findMany({
    where: { attemptId: params.attemptId },
    orderBy: { createdAt: "asc" },
    select: { role: true, content: true },
  });

  // A6.8 — thẻ "Tình huống của bạn": chỉ khi chủ đề được giao có phần mô tả dành cho sinh viên.
  const assigned = await prisma.examAttempt.findUnique({
    where: { id: params.attemptId },
    select: { oralTopic: { select: { title: true, studentBrief: true } } },
  });
  const topicCard = assigned?.oralTopic?.studentBrief
    ? { title: assigned.oralTopic.title, text: assigned.oralTopic.studentBrief }
    : null;

  const language = resolveOralUiLang(exam.language);
  const roomProps = {
    language,
    examId: params.examId,
    attemptId: params.attemptId,
    examTitle: exam.title,
    courseTitle: exam.course?.title ?? oralUiText(language).standaloneExam,
    startedAt: runtime.startedAt,
    durationSec: runtime.durationSec,
    serverNow: runtime.serverNow,
    initialTurns: turns,
    submittedUrl: `/learn/${params.slug}/exams/${params.examId}/oral/${params.attemptId}/submitted`,
    exitUrl: `/learn/${params.slug}`,
    // A6.6 (UI) — description có thể còn là chữ thuần từ trước khi field này
    // gộp làm nội dung panel phòng vấn đáp (richtext) — bọc qua
    // plainToRichHtml để hiện đúng, không vỡ layout với text nhiều dòng.
    instructionsHtml: exam.description ? plainToRichHtml(exam.description) : null,
    studentName: session.user.name,
    studentImageUrl: session.user.image,
    topicCard,
  };

  if (exam.answerMode === "voice") {
    return <OralVoiceRoom {...roomProps} />;
  }
  return <OralExamRoom {...roomProps} />;
}
