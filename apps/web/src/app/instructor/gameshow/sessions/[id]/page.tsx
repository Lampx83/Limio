import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Check, Download } from "lucide-react";
import { auth } from "@/lib/auth";
import { apiUrl } from "@/lib/apiUrl";
import { formatDateTime } from "@/lib/datetime";
import { AVATARS } from "@/lib/gameshow/avatars";
import { emojiForColorKey } from "@/lib/gameshow/teams";
import { formatRate, formatSeconds, loadGameResults, type GameResults, type QuestionResult } from "@/lib/gameshow/results";
import { KpiCard, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function GameResultsPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user?.id) {
    redirect(`/signin?callbackUrl=/instructor/gameshow/sessions/${params.id}`);
  }
  const loaded = await loadGameResults(params.id);
  if (!loaded || loaded.hostId !== session.user.id) notFound();
  const r = loaded.results;

  return (
    <main className="w-full py-4">
      <Link href="/instructor/gameshow/sessions" className="text-sm font-medium text-[rgb(var(--brand))] hover:underline">
        ← Phiên đã chơi
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-h2 break-words">{r.title}</h1>
          <p className="text-meta mt-1 flex flex-wrap items-center gap-2">
            {formatDateTime(r.startedAt)} · mã {r.code}
            {!r.ended && <StatusBadge tone="warning">Chưa kết thúc</StatusBadge>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!r.ended && (
            <Link href={`/instructor/gameshow/${params.id}`} className="btn-secondary">Về màn hình chủ trò</Link>
          )}
          <a href={apiUrl(`/api/gameshow/sessions/${params.id}/export`)} className="btn-primary inline-flex items-center gap-2">
            <Download className="h-4 w-4" aria-hidden="true" />
            Xuất Excel
          </a>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Người chơi" value={r.players.length} />
        <KpiCard label="Câu đã chơi" value={`${r.questions.length}/${r.totalQuestions}`} tone="info" />
        <KpiCard label="Tỉ lệ đúng" value={formatRate(r.correctRate)} tone="success" />
        <KpiCard label="Thời gian trả lời trung bình" value={formatSeconds(r.avgResponseMs)} tone="accent" />
      </div>
      <p className="text-caption mt-2">
        Tỉ lệ đúng tính trên số lượt có trả lời.
        {r.questions.length < r.totalQuestions &&
          ` Có ${r.totalQuestions - r.questions.length} câu chưa chiếu tới nên không tính.`}
      </p>

      <div className="mt-8 grid items-start gap-8 xl:grid-cols-2">
        <div className="min-w-0 space-y-8">
          {r.teams.length > 0 && <TeamTable teams={r.teams} />}
          <PlayerTable results={r} />
        </div>
        <section className="min-w-0">
          <h2 className="text-h3">Từng câu</h2>
          <ol className="mt-3 space-y-3">
            {r.questions.map((q) => <QuestionCard key={q.number} q={q} />)}
          </ol>
        </section>
      </div>
    </main>
  );
}

const TABLE_FRAME = "mt-3 overflow-x-auto rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))]";
const HEAD_ROW = "border-b border-[rgb(var(--border))] text-left text-xs text-[rgb(var(--text-muted))]";
const BODY_ROW = "border-b border-[rgb(var(--border))] last:border-0";

function TeamTable({ teams }: { teams: GameResults["teams"] }) {
  return (
    <section>
      <h2 className="text-h3">Xếp hạng đội</h2>
      <div className={TABLE_FRAME}>
        <table className="w-full text-sm">
          <thead>
            <tr className={HEAD_ROW}>
              <th className="px-3 py-2.5 sm:px-4 font-medium">Hạng</th>
              <th className="px-3 py-2.5 sm:px-4 font-medium">Đội</th>
              <th className="px-3 py-2.5 sm:px-4 text-right font-medium">Thành viên</th>
              <th className="px-3 py-2.5 sm:px-4 text-right font-medium">Điểm trung bình</th>
            </tr>
          </thead>
          <tbody>
            {teams.map((t) => (
              <tr key={t.name} className={BODY_ROW}>
                <td className="px-3 py-2.5 sm:px-4 font-semibold tabular-nums">{t.rank}</td>
                <td className="px-3 py-2.5 sm:px-4"><span aria-hidden="true">{emojiForColorKey(t.colorKey)}</span> {t.name}</td>
                <td className="px-3 py-2.5 sm:px-4 text-right tabular-nums">{t.memberCount}</td>
                <td className="px-3 py-2.5 sm:px-4 text-right font-semibold tabular-nums">{t.avgScore.toLocaleString("vi-VN")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function PlayerTable({ results: r }: { results: GameResults }) {
  return (
    <section>
      <h2 className="text-h3">{r.teams.length > 0 ? "Xếp hạng cá nhân" : "Xếp hạng"}</h2>
      {r.players.length === 0 ? (
        <p className="text-meta mt-3">Không có ai vào phòng trong phiên này.</p>
      ) : (
        <div className={TABLE_FRAME}>
          <table className="w-full text-sm">
            <thead>
              <tr className={HEAD_ROW}>
                <th className="px-3 py-2.5 sm:px-4 font-medium">Hạng</th>
                <th className="px-3 py-2.5 sm:px-4 font-medium">Người chơi</th>
                <th className="px-3 py-2.5 sm:px-4 text-right font-medium">Điểm</th>
                <th className="px-3 py-2.5 sm:px-4 text-right font-medium">Đúng</th>
                <th className="whitespace-nowrap px-3 py-2.5 sm:px-4 text-right font-medium">Trả lời TB</th>
              </tr>
            </thead>
            <tbody>
              {r.players.map((p) => (
                <tr key={p.id} className={BODY_ROW}>
                  <td className="px-3 py-2.5 sm:px-4 font-semibold tabular-nums">{p.rank}</td>
                  <td className="break-words px-3 py-2.5 sm:px-4">
                    <span aria-hidden="true">{AVATARS[p.avatarKey] ?? "🙂"}</span> {p.displayName}
                    {p.teamName && <span className="text-caption block">{p.teamName}</span>}
                  </td>
                  <td className="px-3 py-2.5 sm:px-4 text-right font-semibold tabular-nums">{p.totalScore.toLocaleString("vi-VN")}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 sm:px-4 text-right tabular-nums">{p.correctCount}/{r.questions.length}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 sm:px-4 text-right tabular-nums">{formatSeconds(p.avgResponseMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function QuestionCard({ q }: { q: QuestionResult }) {
  return (
    <li className="rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-4">
      <div className="flex items-start justify-between gap-4">
        <p className="min-w-0 break-words text-sm font-semibold">Câu {q.number}. {q.prompt}</p>
        <p className="flex-none text-right text-sm font-bold tabular-nums">
          {formatRate(q.correctRate)}
          <span className="text-caption block font-normal">đúng</span>
        </p>
      </div>
      <ul className="mt-3 space-y-2">
        {q.options.map((o) => {
          const share = q.answeredCount ? (o.count / q.answeredCount) * 100 : 0;
          return (
            <li key={o.letter} className="text-sm">
              <div className="flex items-start justify-between gap-3">
                <span className={`min-w-0 break-words ${o.isCorrect ? "font-semibold" : ""}`}>
                  {o.letter}. {o.label}
                  {o.isCorrect && (
                    <span className="ml-1.5 inline-flex items-center gap-0.5 whitespace-nowrap text-xs text-success-700 dark:text-emerald-300">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      đáp án đúng
                    </span>
                  )}
                </span>
                <span className="flex-none tabular-nums text-[rgb(var(--text-muted))]">{o.count} người</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[rgb(var(--surface-muted))]" aria-hidden="true">
                <div className={`h-full rounded-full ${o.isCorrect ? "bg-success-500" : "bg-gray-400"}`} style={{ width: `${share}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-caption mt-3">
        {q.answeredCount} người trả lời · {q.skippedCount} người không trả lời · trung bình {formatSeconds(q.avgResponseMs)}
      </p>
    </li>
  );
}
