const STEPS = ["Khai báo", "Dàn bài", "Chọn món", "Bài mẫu", "Sản xuất", "Đăng"];

/** `now` đếm từ 1. */
export function Stepper({ now }: { now: number }) {
  return (
    <ol className="grid grid-cols-3 gap-1 sm:grid-cols-6">
      {STEPS.map((label, i) => (
        <li
          key={label}
          aria-current={i + 1 === now ? "step" : undefined}
          className={`rounded-md px-2 py-1.5 text-center text-sm font-medium ${
            i + 1 === now ? "bg-brand-600 text-white" : i + 1 < now ? "bg-brand-50 text-brand-800 dark:bg-brand-900/30 dark:text-brand-200" : "border border-token text-muted"
          }`}
        >
          {i + 1}. {label}
        </li>
      ))}
    </ol>
  );
}
