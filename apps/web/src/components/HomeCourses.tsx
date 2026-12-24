import Link from "next/link";
import type { HomeCourse } from "@/lib/homeCourses";

/** Khoá đang mở ở trang chủ: cả thẻ là một liên kết thật (`<a>`) để người xem và Google đi tiếp được. */
export default function HomeCourses({ courses }: { courses: HomeCourse[] }) {
  if (courses.length === 0) return null;
  return (
    <section className="mx-auto max-w-6xl px-6 pt-16 sm:pt-20" aria-labelledby="khoa-dang-mo">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h2 id="khoa-dang-mo" className="h-display text-3xl font-bold sm:text-4xl">
          Học ngay với khoá đang mở
        </h2>
        <p className="flex gap-5 text-sm font-semibold">
          <Link href="/learning" className="link">
            Học thử
          </Link>
          <Link href="/catalog" className="link">
            Tất cả khoá học
          </Link>
        </p>
      </div>
      <ul className="mt-8 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
        {courses.map((c) => (
          <li key={c.slug}>
            {/* Bìa đều là bìa sách dọc: giữ nguyên bìa bên trái, cắt ngang thì mất tên sách. */}
            <Link href={c.href} prefetch={false} className="group flex gap-4 rounded-xl">
              {c.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.image} alt="" loading="lazy" width={96} height={128} className="h-32 w-24 shrink-0 rounded-lg border border-token object-cover shadow-sm" />
              )}
              <div className="min-w-0">
                <h3 className="text-lg font-semibold leading-snug group-hover:text-brand-700 group-hover:underline">{c.title}</h3>
                <p className="mt-1 text-sm text-muted">{c.desc}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
