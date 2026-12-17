import Link from "next/link";
import { idiomsBookPath, idiomsBookTitle, IDIOMS_BOOK_COUNT } from "@/lib/idiomsBooks";
import { IDIOMS_LANDING_PATH } from "@/lib/idiomsLanding";

/** Đường mòn «Home › English Idioms › Book n › …», khớp BreadcrumbList trong JSON-LD (cả hai phải cùng một chuỗi). */
export function IdiomsCrumbs({ items }: { items: Array<{ name: string; href?: string }> }) {
  const all = [{ name: "Home", href: "/" }, { name: "English Idioms", href: IDIOMS_LANDING_PATH }, ...items];
  return (
    <nav aria-label="Breadcrumb" className="mb-5 text-meta text-slate-500">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {all.map((c, i) => (
          <li key={c.name} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden="true">›</span>}
            {c.href ? (
              <Link href={c.href} className="underline-offset-2 hover:underline">
                {c.name}
              </Link>
            ) : (
              <span aria-current="page">{c.name}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Danh sách mọi Book (liên kết nội bộ cho cả người lẫn crawler); Book đang xem không thành liên kết. */
export function IdiomsAllBooks({ current }: { current?: number }) {
  return (
    <nav aria-label="All English Idioms books" className="mt-12">
      <h2 className="text-h3">All English Idioms books</h2>
      <ol className="mt-3 grid gap-x-6 gap-y-1.5 text-body sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: IDIOMS_BOOK_COUNT }, (_, i) => i + 1).map((n) => (
          <li key={n}>
            {n === current ? (
              <span aria-current="page" className="font-semibold">
                Book {n}: {idiomsBookTitle(n)}
              </span>
            ) : (
              <Link href={idiomsBookPath(n)} className="underline-offset-2 hover:underline">
                Book {n}: {idiomsBookTitle(n)}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
