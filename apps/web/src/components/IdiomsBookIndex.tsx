import Link from "next/link";
import { IDIOMS_BOOK_COUNT, idiomsBookPath, idiomsBookTitle } from "@/lib/idiomsBooks";
import { IDIOMS_SERIF } from "@/lib/idiomsLanding";

/**
 * Mục «Duyệt từng Book» của trang /english-idioms: liên kết chữ thường (không cần JavaScript) tới trang công khai của cả 36 Book,
 * để người đọc và Google đi từ trang giới thiệu vào từng cuốn. Server component, không gọi DB.
 */
export default function IdiomsBookIndex({ title, sub }: { title: string; sub: string }) {
  return (
    <section aria-labelledby="idioms-browse" className="mx-auto max-w-6xl px-4 py-16 lg:px-6">
      <h2 id="idioms-browse" className="text-3xl font-bold text-[#14332F]" style={{ fontFamily: IDIOMS_SERIF }}>
        {title}
      </h2>
      <p className="mt-3 max-w-2xl text-lg text-slate-600">{sub}</p>
      <ol className="mt-8 grid gap-x-8 gap-y-2 sm:grid-cols-2 lg:grid-cols-3" lang="en">
        {Array.from({ length: IDIOMS_BOOK_COUNT }, (_, i) => i + 1).map((n) => (
          <li key={n}>
            <Link href={idiomsBookPath(n)} className="text-[#0f5e57] underline-offset-2 hover:underline">
              Book {n}: {idiomsBookTitle(n)}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
