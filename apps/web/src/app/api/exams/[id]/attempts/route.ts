import { NextResponse } from "next/server";
import { startExamAttempt } from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import { requireUserId } from "@/lib/session";
import { mapKnownError, readJson } from "@/lib/apiHelpers";
import { upsertOnStart } from "@/lib/exam-live-bus";
import { checkExamNetwork, networkBlockedResponse } from "@/lib/exam-network";

export const runtime = "nodejs";

/** A7.4.1 / A7.4.5 — Start or resume an attempt. */
export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  // Giới hạn mạng của trường: chỉ áp ở bước bắt đầu/tiếp tục lượt làm.
  const net = await checkExamNetwork(params.id, req.headers);
  if (!net.allowed) return networkBlockedResponse(net);
  try {
    // LANG G5c — { retake: true } chỉ có tác dụng với đề thi thử (lượt mới sau khi đã nộp).
    const body = (await readJson(req)) as { retake?: unknown } | null;
    const r = await startExamAttempt(userId, params.id, undefined, { retake: body?.retake === true });
    const a = await prisma.examAttempt.findUnique({
      where: { id: r.attemptId },
      select: {
        id: true,
        userId: true,
        status: true,
        startedAt: true,
        submittedAt: true,
        durationSec: true,
        resumeCount: true,
        user: { select: { displayName: true } },
        // Ô đỏ trên thẻ giám sát là thứ giáo viên đọc như "đáng ngờ", nên
        // KHÔNG đếm network_lost: mất wifi là chuyện hạ tầng, không phải hành
        // vi của thí sinh. Sự cố mạng vẫn được ghi và vẫn hiện đủ ở trang chi
        // tiết từng bài làm — chỉ là không thổi phồng con số cảnh báo.
        _count: {
          select: {
            incidents: { where: { type: { not: "network_lost" } } },
          },
        },
        answers: { select: { questionId: true } },
      },
    });
    const totalQuestions = await prisma.examQuestion.count({
      where: { examId: params.id },
    });
    if (a) {
      await upsertOnStart(params.id, {
        attemptId: a.id,
        userId: a.userId,
        userName: a.user?.displayName ?? null,
        // startExamAttempt path is User-only (candidates go through
        // /api/public/exam/claim-code).
        subjectType: "user",
        status: a.status,
        startedAt: a.startedAt.getTime(),
        expiresAt: a.startedAt.getTime() + a.durationSec * 1000,
        submittedAt: a.submittedAt?.getTime() ?? null,
        answeredQuestionIds: a.answers.map((x) => x.questionId),
        totalQuestions,
        incidentCount: a._count.incidents,
        lastSeenAt: Date.now(),
        resumeCount: a.resumeCount,
      });
    }
    return NextResponse.json(r, { status: r.resumed ? 200 : 201 });
  } catch (e) {
    const mapped = mapKnownError(e);
    if (mapped) return mapped;
    throw e;
  }
}
