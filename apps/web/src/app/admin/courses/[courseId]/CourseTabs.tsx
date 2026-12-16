import Link from "next/link";

export type CourseView = "bien-soan" | "muc" | "bai" | "cai-dat";

export const courseView = (xem: string | undefined): CourseView => (xem === "muc" || xem === "bai" || xem === "cai-dat" ? xem : "bien-soan");

/** Khoá nào cũng cùng bộ tab này; khác nhau chỉ ở tên gọi một mục học (thầy Lâm 12/12/2026). */
export function CourseTabs({ view, unit = "mục" }: { view: CourseView; unit?: string }) {
  const tabs: [CourseView, string][] = [
    ["bien-soan", "Biên soạn"],
    ["muc", `Mỗi ${unit} có gì`],
    ["bai", "Mỗi bài có gì"],
    ["cai-dat", "Cài đặt"],
  ];
  return (
    <nav aria-label="Phần quản trị của khoá" className="mb-4 flex gap-1 overflow-x-auto border-b border-token">
      {tabs.map(([v, label]) => (
        <Link
          key={v}
          href={`?xem=${v}`}
          prefetch={false}
          aria-current={v === view ? "page" : undefined}
          className={`-mb-px shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium ${v === view ? "border-brand-600 text-brand-700 dark:text-brand-300" : "border-transparent text-muted hover:text-[rgb(var(--text))]"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
