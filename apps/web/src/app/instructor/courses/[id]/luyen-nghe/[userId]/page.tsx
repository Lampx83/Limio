import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LISTENING_KIND_LABELS } from "@feedbackme/core-feedback";
import { CourseAuthzError, ListeningError, getListeningStudentReport, type ListeningAnswerRow } from "@feedbackme/core-lms";
import {
  LISTENING_BANDS, POST_ADJUSTMENTS, POST_DIFFICULTIES, POST_EFFECTIVE, POST_ERRORS, POST_PROGRESS, PRE_GOALS, PRE_STRATEGIES,
  type ListeningAdviceBody, type ListeningInfoKind, type PostChecklist, type PreChecklist,
} from "@feedbackme/shared-types";
import { auth } from "@/lib/auth";
import { progressPoints } from "@/lib/listeningProgressView";
import { placementText } from "@/lib/placementView";
import PlacementRetakeButton from "./PlacementRetakeButton";
import ProgressChart from "./ProgressChart";

export const dynamic = "force-dynamic";

const join = (xs: Array<string | undefined>) => xs.filter(Boolean).join("; ") || "–";
function Facts({ rows }: { rows: Array<[string, string]> }) {
  return <dl className="mt-2 space-y-2 text-body">{rows.map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd>{v}</dd></div>)}</dl>;
}
const preRows = (p: PreChecklist): Array<[string, string]> => [
  ["Mục tiêu", join(p.goals.map((g) => PRE_GOALS[g]))],
  ["Dự đoán nghe được", LISTENING_BANDS[p.prediction]],
  ["Chiến lược đã chọn", join(p.strategies.map((s) => PRE_STRATEGIES[s]))],
  ["Chuẩn bị", join([p.sawTopic ? "Đã xem từ vựng, hình ảnh" : undefined, p.activatedKnowledge ? "Đã kích hoạt kiến thức nền" : undefined, p.willSlowDown ? "Sẽ nghe chậm nếu cần" : undefined])],
];
const postRows = (p: PostChecklist): Array<[string, string]> => [
  ["Hiểu ý chính", { yes: "Có", partly: "Một phần", no: "Không" }[p.mainIdea]],
  ["Nhận diện thái độ người nói", { yes: "Có", unclear: "Chưa rõ" }[p.attitude]],
  ["Tóm tắt được bằng tiếng Anh", { yes: "Có", no: "Không" }[p.summary]],
  ["Đạt mục tiêu", LISTENING_BANDS[p.goalReached]],
  ["Điểm khó nhất", join(p.difficulties.map((x) => POST_DIFFICULTIES[x]))],
  ["Chiến lược hiệu quả", join([...p.effective.map((x) => POST_EFFECTIVE[x]), p.effectiveOther])],
  ["Lỗi chính", p.noErrors ? "Không gặp lỗi nào" : join(p.errors.map((x) => POST_ERRORS[x]))],
  ["Buổi sau sẽ điều chỉnh", join([...p.adjustments.map((x) => POST_ADJUSTMENTS[x]), p.adjustmentsOther])],
  ...(p.progress ? [["Tiến bộ so với buổi trước", POST_PROGRESS[p.progress]] as [string, string]] : []),
];

function AdviceBox({ title, advice }: { title: string; advice: ListeningAdviceBody }) {
  return (
    <section>
      <h3 className="text-h4">{title}</h3>
      <p className="mt-2 text-body">{advice.observation}</p>
      {advice.items.map((i) => <p key={i.code} className="mt-1 text-body"><strong>{i.name}.</strong> {i.text}</p>)}
    </section>
  );
}

const mark = (x: boolean | null) => (x === null ? "–" : x ? "Đúng" : "Sai");
const tone = (x: boolean | null) => (x === null ? "text-muted" : x ? "text-success-700" : "text-danger-600");
function Answers({ title, rows }: { title: string; rows: ListeningAnswerRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-left text-sm">
        <caption className="py-2 text-left font-medium">{title}</caption>
        <thead className="text-muted"><tr className="border-b border-token"><th className="w-1/5 py-2 pr-3 font-medium">Ô</th><th className="py-2 pr-3 font-medium">Sinh viên viết</th><th className="py-2 pr-3 font-medium">Đáp án</th><th className="py-2 pr-3 font-medium">Lần đầu</th><th className="py-2 font-medium">Lần cuối</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-token align-top">
              <td className="py-2 pr-3">{r.label}</td>
              <td className="break-words py-2 pr-3">
                {r.given || <span className="text-muted">Bỏ trống</span>}
                {r.judged && <span className="block text-xs text-muted">{{ pending: "Chưa tự so với câu mẫu", right: "Sinh viên tự nhận là đúng ý", wrong: "Sinh viên nhận là nghe sai lần đầu" }[r.judged]}</span>}
              </td>
              <td className="break-words py-2 pr-3">{r.key}</td>
              <td className={`py-2 pr-3 ${tone(r.first)}`}>{mark(r.first)}</td>
              <td className={`py-2 ${tone(r.last)}`}>{mark(r.last)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Kết quả luyện nghe của một sinh viên: từng bài, từng câu trả lời, hai phiếu và gợi ý đã nhận. */
export default async function ListeningStudentPage(props: { params: Promise<{ id: string; userId: string }> }) {
  const { id, userId } = await props.params;
  const session = await auth();
  if (!session?.user?.id) redirect(`/signin?callbackUrl=/instructor/courses/${id}/luyen-nghe/${userId}`);
  let r;
  try {
    r = await getListeningStudentReport(session.user.id, id, userId);
  } catch (e) {
    if (e instanceof ListeningError || (e instanceof CourseAuthzError && e.code === "not_found")) notFound();
    if (e instanceof CourseAuthzError) redirect("/instructor/courses");
    throw e;
  }
  const kinds = Object.entries(r.byKind) as Array<[ListeningInfoKind, { wrong: number; total: number }]>;
  const started = r.lessons.filter((l) => l.cell.state !== "none");
  const todo = r.lessons.filter((l) => l.cell.state === "none");
  return (
    <main>
      <Link href={`/instructor/courses/${id}/luyen-nghe?lop=${r.sectionId}`} className="text-sm font-medium text-lime-700 hover:underline dark:text-lime-400">← Kết quả luyện nghe</Link>
      <h1 className="mt-3 text-h2">{r.student.displayName}</h1>
      <p className="mt-1 break-words text-body text-muted">{r.student.email}</p>
      {r.placement && (
        <section className="mt-6">
          <h2 className="text-h3">Kiểm tra đầu vào</h2>
          <p className="mt-1 text-body">{placementText(r.placement)}</p>
          {r.placement.retakeOpen ? (
            <p className="mt-1 text-body text-muted">Đã cho làm lại, sinh viên chưa bắt đầu lượt mới.</p>
          ) : (
            (r.placement.state === "done" || r.placement.state === "waiting") && <PlacementRetakeButton courseId={id} userId={userId} />
          )}
        </section>
      )}
      {r.first.total > 0 && (
        <section className="mt-6">
          <h2 className="text-h3">Tiến bộ qua từng bài</h2>
          <p className="mt-1 text-body text-muted">Phần trăm ô form đúng ở lần kiểm tra đầu tiên của mỗi bài.</p>
          <ProgressChart points={progressPoints(r.lessons)} />
        </section>
      )}
      {kinds.length > 0 && (
        <section className="mt-6">
          <h2 className="text-h3">Nghe đúng ngay lần đầu</h2>
          <p className="mt-1 text-body">Tổng cộng {r.first.correct}/{r.first.total} ô form.</p>
          <ul className="mt-2 max-w-xl divide-y divide-token">
            {kinds.map(([k, x]) => (
              <li key={k} className="flex justify-between gap-4 py-2 text-body"><span className="first-letter:uppercase">{LISTENING_KIND_LABELS[k]}</span><span className="whitespace-nowrap tabular-nums">{x.total - x.wrong}/{x.total} ({Math.round(((x.total - x.wrong) / x.total) * 100)}%)</span></li>
            ))}
          </ul>
        </section>
      )}
      <section className="mt-8">
        <h2 className="text-h3">Từng bài</h2>
        {started.length === 0 && <p className="mt-2 text-body text-muted">Sinh viên chưa bắt đầu bài nào.</p>}
        <div className="mt-3 space-y-3">
          {started.map((l) => (
            <details key={l.contentItemId} className="rounded-2xl border border-token bg-[rgb(var(--surface))] p-4 sm:p-5">
              <summary className="cursor-pointer">
                <span className="text-h4">{l.title}</span>
                <span className="mt-1 block text-body text-muted">
                  {l.cell.state === "done" ? "Đã xong" : `Đang làm ${l.cell.steps.done}/${l.cell.steps.total} phần`}
                  {l.cell.first.total > 0 && `, lần đầu đúng ${l.cell.first.correct}/${l.cell.first.total} ô form`}
                </span>
              </summary>
              <div className="mt-5 grid gap-6 lg:grid-cols-2">
                {l.pre && <section><h3 className="text-h4">Phiếu Pre</h3><Facts rows={preRows(l.pre)} /></section>}
                <section><h3 className="text-h4">Phiếu Post</h3>{l.post ? <Facts rows={postRows(l.post)} /> : <p className="mt-2 text-body text-muted">Chưa nộp.</p>}</section>
                {l.tip && <AdviceBox title="Lời nhắc sau phiếu Pre" advice={l.tip} />}
                {l.advice && <AdviceBox title="Gợi ý sau phiếu Post" advice={l.advice} />}
              </div>
              <div className="mt-6 space-y-6">
                {l.dialogues.map((d, i) => (
                  <section key={d.id} className="border-t border-token pt-4">
                    <h3 className="text-h4">Hội thoại {i + 1}: {d.title}</h3>
                    <p className="mt-1 text-body text-muted">
                      Shadowing: {d.shadowing === "recorded" ? "đã ghi âm" : d.shadowing === "self_reported" ? "tự báo đã đọc theo" : "chưa làm"}.
                      {d.seenBeforeForm && " Sinh viên đã xem lời thoại hoặc đáp án chép câu trước khi kiểm tra form, nên kết quả form này không tính vào số liệu ở trên."}
                    </p>
                    {d.formChecks > 0 ? <Answers title={`Điền form (đã kiểm tra ${d.formChecks} lần)`} rows={d.form} /> : <p className="mt-2 text-body text-muted">Chưa kiểm tra form.</p>}
                    {d.dictationChecks > 0 ? <Answers title={`Chép câu (đã kiểm tra ${d.dictationChecks} lần)`} rows={d.dictation} /> : <p className="mt-2 text-body text-muted">Chưa kiểm tra phần chép câu.</p>}
                  </section>
                ))}
              </div>
            </details>
          ))}
        </div>
        {todo.length > 0 && <p className="mt-4 text-body text-muted">Chưa làm: {todo.map((l) => l.title).join("; ")}.</p>}
      </section>
    </main>
  );
}
