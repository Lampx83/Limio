import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, History } from "lucide-react";
import { prisma } from "@feedbackme/db";
import { auth } from "@/lib/auth";
import { formatDateTime } from "@/lib/datetime";
import { playedQuestionCount } from "@/lib/gameshow/results";
import { EmptyState, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 30;

export default async function PlayedSessionsPage(props: { searchParams: Promise<{ trang?: string }> }) {
  const searchParams = await props.searchParams;
  const session = await auth();
  if (!session?.user?.id) {
    redirect(`/signin?callbackUrl=/instructor/gameshow/sessions`);
  }

  const page = Math.max(1, Math.trunc(Number(searchParams.trang)) || 1);
  // Phòng chờ chưa bấm bắt đầu thì chưa phải phiên đã chơi.
  const where = { hostId: session.user.id, startedAt: { not: null } };
  const [total, sessions] = await Promise.all([
    prisma.gameSession.count({ where }),
    prisma.gameSession.findMany({
      where,
      orderBy: { startedAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        title: true,
        code: true,
        status: true,
        startedAt: true,
        currentQuestionIndex: true,
        teamModeEnabled: true,
        _count: { select: { participants: true, questions: true } },
        participants: { orderBy: { totalScore: "desc" }, take: 1, select: { displayName: true, totalScore: true } },
      },
    }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <main className="w-full py-4">
      <Link href="/instructor/gameshow/new" className="text-sm font-medium text-[rgb(var(--brand))] hover:underline">
        ← Tạo Gameshow
      </Link>
      <div className="mt-3 flex items-center gap-3">
        <span className="tool-icon"><History size={20} strokeWidth={1.75} /></span>
        <div>
          <h1 className="tool-title">Phiên đã chơi</h1>
          <p className="tool-subtitle">Xem lại bảng xếp hạng và câu trả lời của các phiên Gameshow thầy/cô đã tổ chức.</p>
        </div>
      </div>

      {sessions.length === 0 ? (
        <EmptyState
          className="mt-6"
          title={total === 0 ? "Chưa có phiên nào đã chơi" : "Trang này không có phiên nào"}
          description="Phiên Gameshow xuất hiện ở đây ngay sau khi thầy/cô bấm bắt đầu."
          actions={[
            total === 0
              ? { label: "Tạo Gameshow", href: "/instructor/gameshow/new" }
              : { label: "Về trang đầu", href: "/instructor/gameshow/sessions" },
          ]}
        />
      ) : (
        <ul className="mt-6 space-y-2">
          {sessions.map((s) => {
            const leader = s.participants[0];
            return (
              <li key={s.id}>
                <Link
                  href={`/instructor/gameshow/sessions/${s.id}`}
                  prefetch={false}
                  className="flex items-center justify-between gap-4 rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] px-5 py-4 transition-colors hover:border-[rgb(var(--brand)/0.5)] hover:bg-[rgb(var(--brand)/0.05)]"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
                      <span className="break-words">{s.title}</span>
                      {s.status !== "ended" && <StatusBadge tone="warning">Chưa kết thúc</StatusBadge>}
                    </p>
                    <p className="text-caption mt-1">
                      {formatDateTime(s.startedAt!)} · mã {s.code} · {s._count.participants} người chơi ·{" "}
                      {playedQuestionCount(s.currentQuestionIndex, s._count.questions)} câu
                      {!s.teamModeEnabled && leader && leader.totalScore > 0 && ` · dẫn đầu: ${leader.displayName}`}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 flex-none text-[rgb(var(--text-muted))]" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {pageCount > 1 && sessions.length > 0 && (
        <nav aria-label="Phân trang" className="mt-6 flex items-center justify-center gap-4 text-sm">
          {page > 1 && <Link className="tool-action" href={`/instructor/gameshow/sessions?trang=${page - 1}`}>← Mới hơn</Link>}
          <span className="text-meta">Trang {page}/{pageCount}</span>
          {page < pageCount && <Link className="tool-action" href={`/instructor/gameshow/sessions?trang=${page + 1}`}>Cũ hơn →</Link>}
        </nav>
      )}
    </main>
  );
}
