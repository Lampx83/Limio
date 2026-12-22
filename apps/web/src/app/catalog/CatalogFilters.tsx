"use client";

import { useState, type ReactNode } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { useT } from "@/lib/i18n/client";

/**
 * Khung lọc của /catalog. Điện thoại chỉ thấy ô tìm và nút «Bộ lọc», bấm mới mở các ô chọn (trước đây mở sẵn, chiếm gần hết màn hình đầu).
 * Từ `lg` mọi ô nằm sẵn trên một hàng. Các ô chọn luôn có trong form nên bấm Enter ở ô tìm vẫn giữ điều kiện đang lọc.
 */
export default function CatalogFilters({ query, activeCount, children }: { query: string; activeCount: number; children: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <form
      className="mt-5 flex flex-wrap gap-2 rounded-2xl border border-token bg-[rgb(var(--surface))] p-3 shadow-card lg:mt-8 lg:gap-3 lg:p-4"
      action="/catalog"
      role="search"
    >
      <div className="relative min-w-0 flex-1 lg:min-w-[220px]">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden />
        <input
          name="q"
          type="search"
          enterKeyHint="search"
          defaultValue={query}
          placeholder={t("catalog.list.searchPlaceholder")}
          className="input h-11 pl-9 lg:h-auto"
          aria-label={t("catalog.list.searchAria")}
        />
      </div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="catalog-filter-panel"
        className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border border-token px-3 text-sm font-semibold lg:hidden"
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden />
        {t("catalog.list.filters")}
        {activeCount > 0 && (
          <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-700">{activeCount}</span>
        )}
      </button>
      <div
        id="catalog-filter-panel"
        className={`${open ? "grid" : "hidden"} w-full grid-cols-2 gap-2 lg:contents`}
      >
        {children}
      </div>
    </form>
  );
}
