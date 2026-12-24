import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Archive, ArrowLeft, CalendarCheck, FlaskConical, History, Zap, type LucideIcon } from "lucide-react";
import { countArchivedExamRuns, listExamRuns, type ExamRun } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import ExamRunsList from "../organize/ExamRunsList";
import { RUN_KIND, runKind } from "../organize/runKind";

export const metadata: Metadata = { title: "Lịch sử thi" };

export const dynamic = "force-dynamic";

/** Đủ rộng cho một học kỳ; mỗi lần thi tốn vài truy vấn đếm lượt nên không lấy vô hạn. */
const LIMIT = 100;

type Tab = "all" | "quick" | "field-test" | "formal" | "archived";

// Icon mỗi tab tô đúng màu hình thức của nó — tab cũng là chú giải màu cho thẻ.
const TABS: { key: Tab; label: string; Icon: LucideIcon; iconClass?: string }[] = [
  { key: "all", label: "Tất cả", Icon: History },
  { key: "quick", label: RUN_KIND.quick.label, Icon: Zap, iconClass: RUN_KIND.quick.icon },
  {
    key: "field-test",
    label: RUN_KIND["field-test"].label,
    Icon: FlaskConical,
    iconClass: RUN_KIND["field-test"].icon,
  },
  { key: "formal", label: RUN_KIND.formal.label, Icon: CalendarCheck, iconClass: RUN_KIND.formal.icon },
];

function matches(tab: Tab, r: ExamRun): boolean {
  return tab === "all" || runKind(r) === tab;
}

/**
 * Lịch sử thi — mọi lần thi của giảng viên ở một chỗ, chia tab theo hình thức.
 *
 * Ba trang Tổ chức thi vẫn giữ lịch sử CÙNG DẠNG ngay dưới phần tạo mới (đúng
 * lúc đang tổ chức). Trang này cho câu hỏi khác: "tuần trước mình đã thi những
 * gì" — không cần nhớ lần đó tổ chức theo hình thức nào.
 *
 * Lấy một lần rồi lọc tại chỗ, để số trên các tab luôn khớp với danh sách.
 */
export default async function ExamHistoryPage(
  props: {
    searchParams: Promise<{ type?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const session = await auth();
  if (!session?.user?.id) redirect("/signin?callbackUrl=/instructor/exam-history");

  const tab: Tab =
    searchParams.type === "archived"
      ? "archived"
      : TABS.some((t) => t.key === searchParams.type)
        ? (searchParams.type as Tab)
        : "all";
  const inArchive = tab === "archived";

  // Danh sách chính luôn lấy để các tab hình thức có số đúng; danh sách lưu trữ
  // chỉ lấy khi đang xem, còn nhãn tab chỉ cần một câu đếm rẻ.
  const [runs, archivedRuns, archivedCount] = await Promise.all([
    listExamRuns(session.user.id, { limit: LIMIT }),
    inArchive ? listExamRuns(session.user.id, { limit: LIMIT, archived: "only" }) : Promise.resolve([]),
    countArchivedExamRuns(session.user.id),
  ]);
  const shown = inArchive ? archivedRuns : runs.filter((r) => matches(tab, r));

  return (
    <main>
      {/* "Đã lưu trữ" không phải một hình thức thi nên không nằm trong thanh tab
          (thanh tab cuộn ngang trên màn hình hẹp và sẽ giấu nó): là một lối riêng
          ở đầu trang, luôn nhìn thấy. Xem docs/tieu-chi/luu-tru-lich-su-thi.md. */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl font-bold">{inArchive ? "Lịch sử thi · Đã lưu trữ" : "Lịch sử thi"}</h1>
        {inArchive ? (
          <Link
            href="/instructor/exam-history"
            className="inline-flex items-center gap-1.5 rounded-md border border-token bg-white px-3 py-1.5 text-sm font-medium text-muted hover:bg-slate-50"
          >
            <ArrowLeft aria-hidden size={16} strokeWidth={1.75} />
            Về Lịch sử thi
          </Link>
        ) : (
          <Link
            href="/instructor/exam-history?type=archived"
            className="inline-flex items-center gap-1.5 rounded-md border border-token bg-white px-3 py-1.5 text-sm font-medium text-muted hover:bg-slate-50"
          >
            <Archive aria-hidden size={16} strokeWidth={1.75} />
            Đã lưu trữ
            <span className="text-xs font-normal text-faint tabular-nums">{archivedCount}</span>
          </Link>
        )}
      </div>
      <p className="mt-1 text-body text-faint">
        {inArchive
          ? "Những lần thi bạn đã cất gọn. Kết quả và bài làm vẫn còn nguyên; bấm “Bỏ lưu trữ” để đưa một lần thi về danh sách chính."
          : "Mọi lần thi bạn đã tổ chức. Bấm nút kết quả để xem chi tiết, “Chấm bài” khi còn bài tự luận chờ chấm, hoặc “Tải” để lấy file điểm. Lần thi đã đóng có thể “Lưu trữ” để cất gọn, xem lại ở mục “Đã lưu trữ”."}
      </p>

      {!inArchive && (
      <nav
        role="tablist"
        aria-label="Lọc theo hình thức thi"
        className="mt-5 flex gap-1 overflow-x-auto border-b border-token"
      >
        {TABS.map(({ key, label, Icon, iconClass }) => {
          const isActive = key === tab;
          const count = runs.filter((r) => matches(key, r)).length;
          return (
            <Link
              key={key}
              role="tab"
              aria-selected={isActive}
              href={key === "all" ? "/instructor/exam-history" : `/instructor/exam-history?type=${key}`}
              scroll={false}
              className={`-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "border-lime-600 text-lime-700 dark:border-lime-400 dark:text-lime-300"
                  : "border-transparent text-muted hover:border-token hover:text-default"
              }`}
            >
              <Icon aria-hidden size={16} strokeWidth={1.75} className={iconClass} />
              <span>{label}</span>
              <span className="text-xs font-normal text-faint tabular-nums">{count}</span>
            </Link>
          );
        })}
      </nav>
      )}

      <div className="mt-5">
        <ExamRunsList
          runs={shown}
          showRooms
          showKind={tab === "all" || inArchive}
          emptyHint={
            inArchive
              ? "Chưa có lần thi nào được lưu trữ. Bấm “Lưu trữ” ở thẻ lần thi đã đóng để cất gọn."
              : runs.length === 0
                ? "Chưa có lần thi nào. Mở thi ở mục Tổ chức thi."
                : "Chưa có lần thi nào theo hình thức này."
          }
        />
      </div>

      {(inArchive ? archivedRuns.length : runs.length) >= LIMIT && (
        <p className="mt-4 text-caption text-faint">
          Đang hiện {LIMIT} lần thi gần nhất.
        </p>
      )}

      {runs.length === 0 && !inArchive && (
        <p className="mt-4 text-sm">
          <Link href="/instructor/organize" className="underline">
            Tới Tổ chức thi →
          </Link>
        </p>
      )}
    </main>
  );
}
