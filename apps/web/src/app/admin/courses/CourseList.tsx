import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { formatPrice, isFree } from "@/lib/formatPrice";

export interface CourseListItem {
  id: string;
  title: string;
  status: string;
  priceCents: number | null;
  currency: string;
}

const COLS = "grid grid-cols-[1rem_minmax(0,1fr)_7.5rem_6.5rem] items-center gap-3 px-4";

/** Mỗi khoá đúng một dòng: tên, % biên soạn, giá; khoá đã publish có thêm biểu tượng. Mọi thứ khác ở trang chi tiết (thầy Lâm 12/12/2026). */
export function CourseList({
  courses,
  percents,
}: {
  courses: CourseListItem[];
  /** % biên soạn theo id khoá; null = đang đếm. Khoá không đo được thì không có mặt. */
  percents: Record<string, number> | null;
}) {
  return (
    <>
      <div className={`${COLS} border-b border-token bg-base-50 py-2 text-xs font-medium text-faint`}>
        <span />
        <span>Khoá học</span>
        <span>Biên soạn</span>
        <span className="text-right">Giá</span>
      </div>
      <ul className="divide-y divide-token">
        {courses.map((c) => {
          const pct = percents?.[c.id];
          return (
            <li key={c.id}>
              <Link href={`/admin/courses/${c.id}`} prefetch={false} className={`${COLS} py-3 hover:bg-base-50`}>
                <span className="flex h-4 w-4">
                  {c.status === "published" && (
                    <span role="img" aria-label="Đã publish" title="Đã publish">
                      <CircleCheck aria-hidden className="h-4 w-4 text-emerald-600" />
                    </span>
                  )}
                </span>
                <span className="truncate font-medium" title={c.title}>
                  {c.title}
                </span>
                <span className="flex items-center gap-2 text-sm tabular-nums">
                  {pct === undefined ? (
                    <span className="text-faint">{percents ? "—" : "…"}</span>
                  ) : (
                    <>
                      <span aria-hidden className="h-1.5 w-16 overflow-hidden rounded-full bg-[rgb(var(--surface-muted))]">
                        <span className="block h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                      </span>
                      {pct}%
                    </>
                  )}
                </span>
                <span className="text-right text-sm tabular-nums">{isFree(c.priceCents) ? "Miễn phí" : formatPrice(c.priceCents!, c.currency)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
