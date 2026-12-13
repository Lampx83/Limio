import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { auth } from "@/lib/auth";
import MissionSubmitForm from "./MissionSubmitForm";
import { formatDateTime } from "@/lib/datetime";
import { safeHttpUrl } from "@/lib/safeUrl";
import SafeHtml from "@/components/SafeHtml";
import { plainToRichHtml } from "@/lib/richText";

export const dynamic = "force-dynamic";

export default async function MissionDetailPage(
  props: {
    params: Promise<{ id: string; missionId: string }>;
  }
) {
  const params = await props.params;
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect(`/signin?callbackUrl=/tournaments/${params.id}/missions/${params.missionId}`);

  const mission = await prisma.tournamentMission.findFirst({
    where: { id: params.missionId, tournamentId: params.id },
    include: {
      tournament: { select: { id: true, title: true, status: true, teamSize: true } },
      quiz: { select: { id: true } },
      assignment: { select: { id: true } },
    },
  });
  if (!mission) notFound();

  const registered = await prisma.tournamentRegistration.findUnique({
    where: { tournamentId_userId: { tournamentId: params.id, userId } },
    include: {
      team: { select: { id: true, captainId: true, name: true } },
    },
  });

  // COLLECTIVE submission: status comes from captain's submission (single
  // source of truth for the team). Members see it as theirs but cannot edit.
  const isCollective =
    mission.isTeamSubmission && mission.tournament.teamSize > 1;
  const isCaptain =
    isCollective && registered?.team?.captainId === userId;
  const submissionLookupUserId =
    isCollective && registered?.team
      ? registered.team.captainId
      : userId;

  const submission = await prisma.missionSubmission.findUnique({
    where: {
      missionId_userId: { missionId: params.missionId, userId: submissionLookupUserId },
    },
    include: {
      reviewAssignments: {
        // Ẩn danh: KHÔNG select tên reviewer. Chỉ điểm + nhận xét.
        orderBy: { completedAt: "asc" },
        select: {
          id: true,
          completedAt: true,
          scores: true,
          comment: true,
          aggregateScore: true,
        },
      },
    },
  });

  // Feedback hiện NGAY cho SV (reviewer đã ẩn danh nên không cần chờ chốt điểm).
  // Mỗi review đã hoàn thành hiện liền; điểm tổng hợp (%) chỉ có sau khi chốt.
  const rubricCriteria =
    (mission.rubric as
      | { id: string; label: string; scale: "1-5" | "pass_fail" }[]
      | null) ?? [];
  const receivedFeedback = submission
    ? submission.reviewAssignments
        .filter((r) => r.completedAt)
        .map((r) => ({
          scores:
            (r.scores as { criterionId: string; score: number }[]) ?? [],
          comment: r.comment,
          aggregateScore: r.aggregateScore,
        }))
    : [];

  // Bảng xếp hạng mission đã chuyển sang trang giải (tab trong "Bảng xếp hạng")
  // — SV xem ở đó cho dễ, không cần vào lại trang nộp bài.

  const content = mission.contentPayload as
    | { markdown?: string; url?: string; instructions?: string }
    | null;

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 lg:px-6">
      <Link href={`/tournaments/${params.id}`} className="link text-sm">
        ← {mission.tournament.title}
      </Link>
      <h1 className="mt-3 h-display text-2xl font-bold sm:text-3xl">{mission.title}</h1>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="chip-accent">{mission.points} điểm</span>
        {mission.verifyMode && (
          <span className="chip">
            {{
              AUTO_GRADE:    "Làm bài kiểm tra",
              AUTO_CHECK:    "Nộp liên kết hoặc tệp",
              PEER_REVIEW:   "Chấm chéo",
              MANUAL_REVIEW: "Giảng viên chấm",
            }[mission.verifyMode]}
          </span>
        )}
        {mission.submissionDeadline && (
          <span className="text-faint">
            Hạn nộp: {formatDateTime(mission.submissionDeadline)}
          </span>
        )}
      </div>

      {/* External URL appears first (the action point) */}
      {safeHttpUrl(content?.url) && (
        <a
          href={safeHttpUrl(content?.url) ?? undefined}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-2 rounded-xl border border-brand-300 bg-brand-soft px-4 py-2 text-sm font-medium text-brand-800 hover:bg-brand-100"
        >
          Mở liên kết: {safeHttpUrl(content?.url)}
        </a>
      )}

      {/* Description / nội dung — rich-text HTML */}
      {mission.description && (
        <SafeHtml
          html={plainToRichHtml(mission.description)}
          className="prose prose-2xl mt-4 max-w-none dark:prose-invert"
        />
      )}

      {/* Legacy: pre-2026-05-22 missions had markdown in contentPayload */}
      {content?.markdown && !mission.description && (
        <pre className="mt-4 whitespace-pre-wrap rounded-xl border border-token bg-[rgb(var(--surface-muted))] p-4 text-sm">
          {content.markdown}
        </pre>
      )}

      {/* Team-collective hint */}
      {isCollective && registered?.team && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs dark:border-emerald-800 dark:bg-emerald-950/30">
          <p className="font-semibold text-emerald-700 dark:text-emerald-300">
            Nhiệm vụ nộp theo nhóm, đội {registered.team.name}
          </p>
          <p className="mt-0.5 text-emerald-700/80 dark:text-emerald-300/80">
            {isCaptain
              ? "Bạn là đội trưởng: chỉ bạn nộp, một lần đại diện cả đội. Kết quả tính cho mọi thành viên."
              : "Chỉ đội trưởng được nộp bài. Bạn được tính hoàn thành khi đội trưởng nộp."}
          </p>
        </div>
      )}

      {/* Status / Submit */}
      <section className="mt-6 rounded-2xl border border-token bg-[rgb(var(--surface))] p-5">
        {!registered ? (
          <div className="text-sm text-muted">
            Bạn cần đăng ký đấu trường trước.{" "}
            <Link href={`/tournaments/${params.id}`} className="link">
              Đăng ký →
            </Link>
          </div>
        ) : !mission.verifyMode ? (
          <p className="text-sm text-muted">Nhiệm vụ này tự được ghi nhận khi bạn hoàn thành phần việc học tương ứng trong khoá. Bạn không cần nộp gì.</p>
        ) : isCollective && !isCaptain ? (
          submission ? (
            <SubmissionStatusBlock
              submission={submission}
              verifyMode={mission.verifyMode}
              passThreshold={mission.passThreshold}
              peerReviewerCount={mission.peerReviewerCount}
              submissionDeadlineIso={mission.submissionDeadline?.toISOString() ?? null}
              feedback={receivedFeedback}
              rubric={rubricCriteria}
            />
          ) : (
            <p className="text-sm text-muted">
              Đội trưởng chưa nộp bài. Quay lại sau khi đội trưởng nộp xong.
            </p>
          )
        ) : (
          // Solo learner or team captain — can submit / resubmit until deadline.
          <div className="space-y-5">
            {submission && (
              <SubmissionStatusBlock
                submission={submission}
                verifyMode={mission.verifyMode}
                passThreshold={mission.passThreshold}
                peerReviewerCount={mission.peerReviewerCount}
                submissionDeadlineIso={mission.submissionDeadline?.toISOString() ?? null}
                feedback={receivedFeedback}
                rubric={rubricCriteria}
              />
            )}
            {(() => {
              const beforeDeadline =
                !mission.submissionDeadline || new Date() < mission.submissionDeadline;
              if (!beforeDeadline && !mission.allowLateSubmission) {
                return submission ? null : (
                  <p className="text-sm text-muted">⏰ Đã hết hạn nộp bài.</p>
                );
              }
              return (
                <div className="space-y-2">
                  {!beforeDeadline && (
                    <p className="banner-warning text-sm">
                      ⏰ Đã quá hạn nộp. Bạn vẫn nộp được, bài sẽ được đánh dấu <strong>Nộp muộn</strong>.
                    </p>
                  )}
                  {submission && (
                    <p className="text-sm font-semibold text-strong">
                      ✏️ Nộp lại bài
                      <span className="ml-1 font-normal text-muted">
                        — bài mới sẽ thay bài cũ; {mission.allowLateSubmission ? "nộp lại được cả sau hạn (đánh dấu Nộp muộn)." : "được nộp lại đến hết hạn."}
                      </span>
                    </p>
                  )}
                  <MissionSubmitForm
                    missionId={mission.id}
                    verifyMode={mission.verifyMode}
                    quizId={mission.quiz?.id ?? null}
                    assignmentId={mission.assignment?.id ?? null}
                    submissionDeadlineIso={mission.submissionDeadline?.toISOString() ?? null}
                    allowLate={mission.allowLateSubmission}
                    hackathonMode={isCollective}
                  />
                </div>
              );
            })()}
          </div>
        )}
      </section>
    </main>
  );
}

function SubmissionStatusBlock({
  submission,
  verifyMode,
  passThreshold,
  peerReviewerCount,
  submissionDeadlineIso,
  feedback = [],
  rubric = [],
}: {
  submission: {
    status: string;
    finalScore: number | null;
    submittedAt: Date;
    isLate: boolean;
    reviewAssignments: { completedAt: Date | null }[];
  };
  verifyMode: string | null;
  passThreshold: number | null;
  peerReviewerCount: number | null;
  submissionDeadlineIso: string | null;
  /** Feedback đã chốt, ẩn danh reviewer. */
  feedback?: {
    scores: { criterionId: string; score: number }[];
    comment: string | null;
    aggregateScore: number | null;
  }[];
  rubric?: { id: string; label: string; scale: "1-5" | "pass_fail" }[];
}) {
  const statusLabel = {
    pending:      "Đang chờ xác minh",
    passed:       "Đạt ✓",
    failed:       "Chưa đạt",
    disqualified: "Bị loại",
  }[submission.status] ?? submission.status;

  const tone = submission.status === "passed"
    ? "banner-success"
    : submission.status === "failed" || submission.status === "disqualified"
      ? "banner-danger"
      : "banner-info";

  const completed = submission.reviewAssignments.filter((r) => r.completedAt).length;
  const total = submission.reviewAssignments.length;

  return (
    <div className="space-y-3">
      <div className={tone}>
        <p className="font-medium">{statusLabel}</p>
        {submission.finalScore !== null && (
          <p className="mt-1 text-sm">
            Điểm: {Math.round(submission.finalScore * 100)}%
            {passThreshold && ` (cần ≥ ${Math.round(passThreshold * 100)}%)`}
          </p>
        )}
        {verifyMode === "PEER_REVIEW" && submission.status === "pending" && (
          <p className="mt-1 text-sm">
            Số lượt chấm đã xong: {completed} / {peerReviewerCount ?? total}.
            <span className="ml-1 text-faint">Điểm XP cho người chấm sẽ được cộng khi hết thời gian chấm.</span>
          </p>
        )}
      </div>
      <p className="text-xs text-faint">
        Nộp lúc: {formatDateTime(submission.submittedAt)}
        {submission.isLate && (
          <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
            Nộp muộn
          </span>
        )}
      </p>
      {verifyMode === "PEER_REVIEW" && submission.status === "pending" && (
        <a
          href="/me/reviews"
          className="group flex items-start gap-3 rounded-xl border border-brand-200 bg-brand-soft/60 px-4 py-3 transition-colors hover:border-brand-300 hover:bg-brand-soft dark:border-brand-800/60"
        >
          <span aria-hidden className="text-xl">🤝</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-brand-700 dark:text-brand-300">
              Đến lượt bạn chấm bài bạn khác
            </p>
            <p className="mt-0.5 text-xs text-muted">
              Sau khi window đóng, hệ thống cũng phân công bạn chấm ngẫu nhiên các bài cùng đợt. Vào hàng đợi để chấm khi có →
            </p>
          </div>
          <span aria-hidden className="text-brand-600 transition-transform group-hover:translate-x-0.5">
            →
          </span>
        </a>
      )}

      {verifyMode === "PEER_REVIEW" && feedback.length > 0 && (
          <div className="rounded-xl border border-token">
            <div className="border-b border-token bg-[rgb(var(--surface-muted))] px-3 py-2">
              <p className="text-sm font-semibold">
                💬 Nhận xét bạn nhận được ({feedback.length} người chấm)
              </p>
              <p className="text-[11px] text-faint">
                Người chấm được ẩn danh. Nhận xét hiện ngay khi người chấm nộp; điểm cuối là trung
                vị các đánh giá (sau khi chốt).
              </p>
            </div>
            <ul className="divide-y divide-[rgb(var(--border))]">
              {feedback.map((f, i) => (
                <li key={i} className="px-3 py-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted">
                      Reviewer {i + 1}
                    </span>
                    {f.aggregateScore !== null && (
                      <span className="text-xs tabular-nums text-muted">
                        {Math.round(f.aggregateScore * 100)}%
                      </span>
                    )}
                  </div>
                  {rubric.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {rubric.map((c) => {
                        const s = f.scores.find((x) => x.criterionId === c.id);
                        return (
                          <span
                            key={c.id}
                            className="inline-flex items-center gap-1 rounded-full bg-[rgb(var(--surface-muted))] px-2 py-0.5 text-[11px]"
                          >
                            <span className="text-faint">{c.label}:</span>
                            <span className="font-medium">
                              {s
                                ? c.scale === "pass_fail"
                                  ? s.score === 1
                                    ? "Đạt"
                                    : "Chưa"
                                  : s.score
                                : "—"}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                  {f.comment ? (
                    <p className="mt-1.5 whitespace-pre-wrap text-sm">
                      {f.comment}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-xs text-faint">
                      (Không có nhận xét chữ)
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
    </div>
  );
}
