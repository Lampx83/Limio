"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, Headphones, ListChecks, Mic, Shuffle, TextCursorInput, type LucideIcon } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import Collapse from "@/components/ui/Collapse";
import { PRACTICE_PURPOSES, practicePurposeChipStyle, practicePurposeOf } from "@/lib/practicePurpose";
import PracticePurposeChip, { PRACTICE_PURPOSE_ICON } from "@/components/language/PracticePurposeChip";
import { PRACTICE_COMPLETE_EVENT, PRACTICE_KIND_LABEL, PRACTICE_PROGRESS_EVENT, type PracticeKind, type PracticeProgressDetail, type PracticeTabMeta } from "@/lib/practiceTabMeta";

export interface PracticeTab {
  id: string;
  label: string;
  content: React.ReactNode;
  /** Loại bài, tên bài và các câu của tab: để thẻ tab hiện biểu tượng, tên và tiến độ. Không có thì thẻ chỉ có mã bài. */
  meta?: PracticeTabMeta;
}

const KIND_ICON: Record<PracticeKind, LucideIcon> = {
  speak: Mic,
  listen: Headphones,
  choose: ListChecks,
  write: TextCursorInput,
  match: Shuffle,
  read: BookOpen,
};

const EXERCISE_CODE = /^\d+[A-E]?(?:[–-]\d*[A-E])?(?:,\s*\d+[A-E]?)*$/;

type Live = Record<string, { a: boolean; c: boolean }>;

function progressOf(meta: PracticeTabMeta | undefined, live: Live) {
  const ids = meta?.ids ?? [];
  const a0 = new Set(meta?.answered ?? []);
  const c0 = new Set(meta?.checked ?? []);
  let answered = 0;
  let checked = 0;
  for (const id of ids) {
    const l = live[id];
    if (l ? l.a : a0.has(id)) answered++;
    if (l ? l.c : c0.has(id)) checked++;
  }
  return { total: ids.length, answered, checked, done: ids.length > 0 && checked === ids.length };
}

/**
 * Khu bài luyện của bài ngoại ngữ (không có tiêu đề riêng: thanh tab là đủ): mỗi khối Bài luyện là một tab (docs/tieu-chi/limio-language-y-kien-hoc-vien-giao-dien.md, AC5).
 * Mọi tab đều nằm trong cây (tab không chọn chỉ ẩn) nên bài đang làm không mất khi chuyển qua lại.
 * Chỉ một khối mà tên không phải số exercise thì không có thanh tab.
 */
export default function PracticeTabs({ tabs, hsk = false }: { tabs: PracticeTab[]; hsk?: boolean }) {
  const uid = useId();
  const tr = useT();
  const [active, setActive] = useState(0);
  // Thanh bài tập gọn dính ở đầu màn hình («  3/7 · tên bài  ▾  »): đổi bài tập mà không phải cuộn ngược lên; lưới thẻ chỉ mở khi cần xem cả danh sách.
  const secRef = useRef<HTMLElement>(null);
  const [listOpen, setListOpen] = useState(false);
  const [live, setLive] = useState<Live>({});
  useEffect(() => {
    const onProgress = (e: Event) => {
      const d = (e as CustomEvent<PracticeProgressDetail>).detail;
      if (!d) return;
      const a = new Set(d.answered);
      const c = new Set(d.checked);
      setLive((prev) => {
        const next = { ...prev };
        for (const id of d.ids) next[id] = { a: a.has(id), c: c.has(id) };
        return next;
      });
    };
    window.addEventListener(PRACTICE_PROGRESS_EVENT, onProgress);
    return () => window.removeEventListener(PRACTICE_PROGRESS_EVENT, onProgress);
  }, []);
  // Báo cho thanh đáy: mọi bài tập có câu đã được kiểm hết chưa (nút "Tiếp" đổi mức nhấn). Chỉ báo khi có ít nhất một bài tập có câu.
  const allChecked = tabs.some((tb) => (tb.meta?.ids?.length ?? 0) > 0) && tabs.every((tb) => (tb.meta?.ids?.length ?? 0) === 0 || progressOf(tb.meta, live).done);
  const hasQuestions = tabs.some((tb) => (tb.meta?.ids?.length ?? 0) > 0);
  useEffect(() => {
    if (!hasQuestions) return;
    window.dispatchEvent(new CustomEvent(PRACTICE_COMPLETE_EVENT, { detail: { done: allChecked } }));
  }, [allChecked, hasQuestions]);
  // Hàng thẻ cuộn ngang: biết còn thẻ bị che ở mép nào để mờ mép và hiện nút mũi tên.
  const barRef = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  const measure = useCallback(() => {
    const el = barRef.current;
    if (!el) return;
    const left = el.scrollLeft > 2;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setEdge((e) => (e.left === left && e.right === right ? e : { left, right }));
  }, []);
  useEffect(() => {
    measure();
    const el = barRef.current;
    window.addEventListener("resize", measure);
    const ro = typeof ResizeObserver !== "undefined" && el ? new ResizeObserver(measure) : null;
    if (ro && el) ro.observe(el);
    return () => {
      window.removeEventListener("resize", measure);
      ro?.disconnect();
    };
  }, [measure, tabs.length]);
  // Thanh bước dính ở đỉnh: đo chiều cao thật của nó để các cột dính bên trong (đoạn văn / câu hỏi chia đôi) đặt đỉnh NGAY DƯỚI thanh,
  // không bị thanh đè lên đầu cột (câu đầu bị che). Biến `--ps-top` được LessonPractice dùng; không có thanh thì nó dùng mặc định 5rem.
  const navRef = useRef<HTMLDivElement>(null);
  const [navH, setNavH] = useState(0);
  useEffect(() => {
    const el = navRef.current;
    if (!el) {
      setNavH(0);
      return;
    }
    const read = () => setNavH(Math.ceil(el.getBoundingClientRect().height));
    read();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(read) : null;
    ro?.observe(el);
    window.addEventListener("resize", read);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", read);
    };
  }, [tabs.length]);
  const topStyle = navH > 0 ? ({ "--ps-top": `calc(3.75rem + ${navH}px + 0.5rem)` } as React.CSSProperties) : undefined;
  // Thẻ đang mở luôn nằm trong tầm nhìn (chỉ cuộn trong hàng thẻ, không cuộn cả trang).
  useEffect(() => {
    const bar = barRef.current;
    const el = document.getElementById(`${uid}-tab-${active}`);
    if (!bar || !el || bar.scrollWidth <= bar.clientWidth) return;
    if (el.offsetLeft < bar.scrollLeft) bar.scrollTo({ left: Math.max(0, el.offsetLeft - 40), behavior: "smooth" });
    else if (el.offsetLeft + el.offsetWidth > bar.scrollLeft + bar.clientWidth) bar.scrollTo({ left: el.offsetLeft + el.offsetWidth - bar.clientWidth + 40, behavior: "smooth" });
  }, [active, uid]);
  const scrollBar = (dir: -1 | 1) => barRef.current?.scrollBy({ left: dir * Math.max(120, (barRef.current?.clientWidth ?? 300) * 0.7), behavior: "smooth" });
  if (tabs.length === 0) return null;
  // Một khối: không cần chuyển tab, nhưng nếu tên là số exercise ("6", "2A") thì vẫn hiện số đó để biết đang làm bài tập nào.
  if (tabs.length === 1 && !/^\d/.test(tabs[0]!.label)) return <div>{tabs[0]!.content}</div>;
  const cur = Math.min(active, tabs.length - 1);
  const go = (i: number) => setActive((i + tabs.length) % tabs.length);
  // Đổi bài tập bằng nút dính: về đầu khu bài luyện nếu đang cuộn sâu, để thấy bài tập mới từ đầu.
  const step = (dir: -1 | 1) => {
    if (cur + dir < 0 || cur + dir > tabs.length - 1) return;
    // Dạng hàm: bấm nhanh hai lần liền vẫn đi đủ hai bài, không dựa vào giá trị cũ của lần dựng trước.
    setActive((a) => Math.min(tabs.length - 1, Math.max(0, Math.min(a, tabs.length - 1) + dir)));
    setListOpen(false);
    const el = secRef.current;
    if (el && el.getBoundingClientRect().top < 72) el.scrollIntoView?.({ block: "start", behavior: "smooth" });
  };
  const barTitle = (tb: PracticeTab) => {
    const head = tb.label.split(" · ")[0] ?? "";
    if (!EXERCISE_CODE.test(head)) return tb.label.replace(" · ", ": ");
    return tb.meta?.title && tb.meta.title !== head ? `${head} · ${tb.meta.title}` : tb.label;
  };
  const curDone = progressOf(tabs[cur]?.meta, live).done;
  const curParsed = practicePurposeOf(tabs[cur]?.label);
  // Nhảy thẳng tới một bài tập (bấm số bước): cùng cách về đầu khu bài luyện như `step`.
  const jump = (i: number) => {
    setActive(i);
    setListOpen(false);
    const el = secRef.current;
    if (el && el.getBoundingClientRect().top < 72) el.scrollIntoView?.({ block: "start", behavior: "smooth" });
  };
  // Nút Trước / Tiếp theo có chữ (từ sm), không chỉ mũi tên: người học dễ bỏ qua các bài tập sau nếu thanh này khó thấy.
  const stepBtn = "flex shrink-0 items-center gap-1 bg-brand-600 px-3 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-40";
  // Các bước 1…n hiện sẵn (tối đa 12; nhiều hơn thì chỉ còn số đếm và danh sách): xong ✓, đang làm tô đậm, đã trả lời dở viền màu, chưa làm viền xám.
  const showSteps = tabs.length <= 12;
  const stepBar =
    tabs.length > 1 ? (
      <div ref={navRef} role="group" aria-label={tr("practice.tabs.aria")} data-testid="practice-step-nav" className="sticky top-[3.75rem] z-20 mb-3 flex items-stretch border border-token bg-[rgb(var(--surface))] shadow-sm">
        <button type="button" onClick={() => step(-1)} disabled={cur === 0} aria-label={tr("practice.tabs.prev")} className={stepBtn}>
          <ChevronLeft size={18} aria-hidden />
          <span className="hidden sm:inline">{tr("practice.tabs.prevShort")}</span>
        </button>
        {/* Điện thoại: hàng số bước ở trên (không xuống dòng), "Bài tập n/m" và tên bài ở hàng dưới; từ sm: một hàng "Bài tập n/m · số bước · tên bài". */}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
          {!curParsed && (
            <span className="order-2 shrink-0 text-sm font-bold tabular-nums text-brand-700 sm:order-1" aria-label={tr("practice.tabs.counter", { n: cur + 1, total: tabs.length })}>
              {tr("practice.tabs.label")} {cur + 1}/{tabs.length}
            </span>
          )}
          {showSteps && (
            <ol data-testid="practice-steps" className="order-1 flex w-full items-center justify-between gap-1 sm:order-2 sm:w-auto sm:justify-start sm:gap-1.5">
                {tabs.map((tb, i) => {
                  const pr = progressOf(tb.meta, live);
                  const on = i === cur;
                  // Khối có mục đích: số bước là nút bấm cùng MỘT màu (màu chủ đạo); nút đang chọn tô đặc và có quầng sáng, các nút còn lại viền và nền nhạt.
                  const purp = tb.meta?.purpose ? PRACTICE_PURPOSES[tb.meta.purpose] : null;
                  const state = purp
                    ? on
                      ? "bg-brand-600 text-white ring-4 ring-brand-200"
                      : "border border-brand-300 bg-brand-50 text-brand-700 hover:bg-brand-100"
                    : on ? "bg-brand-600 text-white ring-2 ring-brand-200" : pr.done ? "border border-lime-400 bg-lime-100 text-lime-800" : pr.answered > 0 ? "border border-brand-400 bg-brand-50 text-brand-700" : "border border-token bg-[rgb(var(--surface))] text-muted hover:bg-brand-50";
                  return (
                    <li key={tb.id} className="flex min-w-0 flex-1 justify-center sm:flex-none">
                      <button
                        type="button"
                        onClick={() => jump(i)}
                        aria-current={on ? "step" : undefined}
                        aria-label={`${tr("practice.tabs.label")} ${i + 1}: ${barTitle(tb)}${pr.done ? " ✓" : ""}`}
                        title={barTitle(tb)}
                        className={`flex items-center justify-center text-xs font-bold tabular-nums transition ${purp ? "h-8 w-full max-w-8 rounded-lg shadow-sm hover:-translate-y-px hover:shadow active:translate-y-px active:shadow-none sm:h-9 sm:max-w-none sm:w-9 sm:text-sm" : "h-6 w-6 rounded-full sm:h-7 sm:w-7"} ${state}`}
                        data-purpose={purp ? purp.key : undefined}
                      >
                        {pr.done && !on ? <Check size={14} aria-hidden /> : i + 1}
                      </button>
                    </li>
                  );
                })}
            </ol>
          )}
          <button type="button" onClick={() => setListOpen((v) => !v)} aria-expanded={listOpen} aria-label={tr("practice.tabs.list")} className="order-3 flex min-w-[5rem] flex-1 basis-0 items-center gap-2 text-left">
            {/* Khối đặt tên theo quy ước "Mục đích · tên": nhãn gọn "Luyện tập: Kỹ năng Đọc" tô màu mục đích; tên riêng của khối đã nằm trong nội dung khối. */}
            {curParsed ? (
              <span className="flex min-w-0 flex-1 items-center" data-testid="practice-step-current">
                <span className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-3 py-1 text-sm font-medium" style={practicePurposeChipStyle(curParsed.purpose)}>
                  {(() => {
                    const CurIcon = PRACTICE_PURPOSE_ICON[curParsed.purpose.key];
                    return <CurIcon size={16} aria-hidden className="shrink-0" />;
                  })()}
                  <span className="truncate">{curParsed.purpose.step}</span>
                </span>
              </span>
            ) : (
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{barTitle(tabs[cur]!)}</span>
            )}
            {curDone && <Check size={16} aria-hidden className="shrink-0 text-lime-700" />}
            {!curParsed && <ChevronDown size={16} aria-hidden className={`shrink-0 text-muted transition-transform ${listOpen ? "rotate-180" : ""}`} />}
          </button>
        </div>
        <button type="button" onClick={() => step(1)} disabled={cur === tabs.length - 1} aria-label={tr("practice.tabs.next")} className={stepBtn}>
          <span className="hidden sm:inline">{tr("practice.tabs.nextShort")}</span>
          <ChevronRight size={18} aria-hidden />
        </button>
      </div>
    ) : null;

  if (hsk) {
    // Giao diện bài HSK: lưới thẻ hoạt động (biểu tượng, tên, số câu, thanh tiến độ); thẻ đang mở màu hồng, nội dung mở ngay bên dưới.
    return (
      <section ref={secRef} className="hsk-tabs" data-testid="practice-tabs" data-lesson-practice style={topStyle}>
        {stepBar}
        <Collapse open={listOpen}>
        <div role="tablist" aria-label={tr("practice.tabs.aria")} className="hsk-tablist">
          {tabs.map((t, i) => {
            const on = i === cur;
            const kind = t.meta?.kind;
            const Icon = kind ? KIND_ICON[kind] : null;
            const pr = progressOf(t.meta, live);
            // Khối đặt tên theo quy ước "Mục đích · tên" (HSK 4): thẻ lấy biểu tượng và màu của mục đích thay cho biểu tượng theo dạng câu.
            const purp = t.meta?.purpose ? PRACTICE_PURPOSES[t.meta.purpose] : null;
            const PurpIcon = purp ? PRACTICE_PURPOSE_ICON[purp.key] : null;
            const glued = t.meta ? /^(\d+[A-E]?(?:[–-]\d*[A-E])?)\s+([^·].*)$/.exec(t.label) : null;
            const [head, ...restParts] = glued ? [glued[1]!, glued[2]!] : t.meta ? t.label.split(" · ") : [t.label];
            const isCode = !t.meta || EXERCISE_CODE.test(head ?? "");
            const title = !t.meta ? t.label : isCode ? (t.meta.title && t.meta.title !== head ? t.meta.title : restParts.join(" · ") || (head ?? t.label)) : t.label.replace(" · ", ": ");
            const sub = pr.done ? "Xong" : pr.total === 0 ? (kind ? PRACTICE_KIND_LABEL[kind] : "") : pr.answered > 0 ? `${pr.answered}/${pr.total} câu` : `${pr.total} câu`;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`${uid}-tab-${i}`}
                aria-selected={on}
                aria-controls={`${uid}-panel-${i}`}
                tabIndex={on ? 0 : -1}
                onClick={() => {
                  setActive(i);
                  setListOpen(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight") {
                    e.preventDefault();
                    go(cur + 1);
                  } else if (e.key === "ArrowLeft") {
                    e.preventDefault();
                    go(cur - 1);
                  }
                }}
                className="hsk-tab"
              >
                <span className="hsk-tab-ic" aria-hidden data-purpose={purp?.key} style={purp && !pr.done ? practicePurposeChipStyle(purp) : undefined}>
                  {pr.done ? <Check size={20} /> : PurpIcon ? <PurpIcon size={20} /> : Icon ? <Icon size={20} /> : <BookOpen size={20} />}
                </span>
                <span className="min-w-0">
                  <b className="hsk-tab-t">{title}</b>
                  {sub && <small>{sub}</small>}
                </span>
                {pr.total > 0 && (
                  <span className="hsk-tab-bar" aria-hidden>
                    <i style={{ width: `${Math.round((pr.done ? 1 : pr.answered / pr.total) * 100)}%` }} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        </Collapse>
        {tabs.map((t, i) => (
          <div key={t.id} role="tabpanel" id={`${uid}-panel-${i}`} aria-labelledby={`${uid}-tab-${i}`} hidden={i !== cur}>
            {t.content}
          </div>
        ))}
      </section>
    );
  }

  return (
    <section ref={secRef} className={hsk ? "hsk-tabs mt-5" : "mt-5"} data-testid="practice-tabs" data-lesson-practice style={topStyle}>
      {stepBar}
      <Collapse open={listOpen}>
      <div className="relative">
      {edge.left && (
        <button type="button" onClick={() => scrollBar(-1)} aria-label="Cuộn hàng bài tập sang trái" className="absolute left-0 top-10 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-token bg-[rgb(var(--surface))] text-muted shadow-sm hover:text-[rgb(var(--text))]">
          <ChevronLeft size={18} aria-hidden />
        </button>
      )}
      {edge.right && (
        <button type="button" onClick={() => scrollBar(1)} aria-label="Cuộn hàng bài tập sang phải" className="absolute right-0 top-10 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-token bg-[rgb(var(--surface))] text-muted shadow-sm hover:text-[rgb(var(--text))]">
          <ChevronRight size={18} aria-hidden />
        </button>
      )}
      <div
        ref={barRef}
        onScroll={measure}
        role="tablist"
        aria-label={tr("practice.tabs.aria")}
        className="relative -mx-2 overflow-x-auto px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{
          maskImage: `linear-gradient(to right, transparent 0, #000 ${edge.left ? "2.5rem" : "0px"}, #000 calc(100% - ${edge.right ? "2.5rem" : "0px"}), transparent 100%)`,
          WebkitMaskImage: `linear-gradient(to right, transparent 0, #000 ${edge.left ? "2.5rem" : "0px"}, #000 calc(100% - ${edge.right ? "2.5rem" : "0px"}), transparent 100%)`,
        }}
      >
        {/* Đường kẻ màu nhấn chạy suốt dưới hàng thẻ; thẻ đang mở hở đáy và nối thẳng vào nó, nên thấy rõ thẻ nào đang mở nội dung bên dưới. */}
        <div className="flex w-max min-w-full items-end gap-2 border-b-2 border-brand-600">
        {tabs.map((t, i) => {
          const on = i === cur;
          const kind = t.meta?.kind;
          const Icon = kind ? KIND_ICON[kind] : null;
          const pr = progressOf(t.meta, live);
          const kindLabel = kind ? PRACTICE_KIND_LABEL[kind] : "";
          // Có thông tin bài tập: nhãn dài ("Free practice · Talk with a virtual partner") tách thành mã ngắn trên huy hiệu và tên bài bên dưới.
          // "6 Listen to two lifestyles" (mã dính liền chữ): mã thành huy hiệu, phần còn lại là tên.
          const glued = t.meta ? /^(\d+[A-E]?(?:[–-]\d*[A-E])?)\s+([^·].*)$/.exec(t.label) : null;
          const [head, ...restParts] = glued ? [glued[1]!, glued[2]!] : t.meta ? t.label.split(" · ") : [t.label];
          const isCode = !t.meta || EXERCISE_CODE.test(head ?? "");
          // Mã bài tập của sách ("5A", "5B–5C") thành huy hiệu; nhãn chữ ("Free practice · Talk with…") không có mã nên cả nhãn là tên bài.
          const badge = isCode ? (head ?? t.label) : "";
          const cardTitle = !t.meta
            ? ""
            : isCode
              ? t.meta.title && t.meta.title !== badge
                ? t.meta.title
                : restParts.join(" · ")
              : t.label.replace(" · ", ": ");
          const status = !t.meta
            ? ""
            : pr.done
              ? "Xong"
              : pr.total === 0
                ? kindLabel
                : pr.answered > 0
                  ? `${pr.answered}/${pr.total} câu`
                  : `${pr.total} câu`;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`${uid}-tab-${i}`}
              aria-selected={on}
              aria-controls={`${uid}-panel-${i}`}
              tabIndex={on ? 0 : -1}
              onClick={() => {
                  setActive(i);
                  setListOpen(false);
                }}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") {
                  e.preventDefault();
                  go(cur + 1);
                } else if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  go(cur - 1);
                }
              }}
              title={kindLabel || undefined}
              className={`flex shrink-0 flex-col gap-1 rounded-t-xl text-left transition-colors ${t.meta ? `w-28 ${on ? "h-[calc(6.9rem+2px)]" : "h-[6.9rem]"}` : ""} ${
                on
                  ? "-mb-0.5 border-2 border-b-0 border-brand-600 p-[0.4375rem] pb-[calc(0.5rem+2px)] [background:linear-gradient(rgb(var(--brand)/0.08),rgb(var(--brand)/0.08)),rgb(var(--surface))]"
                  : "mb-0 border border-b-0 border-token bg-[rgb(var(--surface))] p-2 hover:border-[rgb(var(--text)/0.35)]"
              }`}
            >
              <span className="flex items-start justify-between gap-2">
                <span className="flex min-w-0 flex-col items-start gap-0.5">
                  {t.meta && <span className={`text-[0.6875rem] font-medium leading-none ${on ? "text-brand-700" : "text-muted"}`}>{badge ? "Exercise" : "Activity"}</span>}
                  {badge && (
                    <span className={`whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-semibold sm:text-base ${on ? "bg-brand-600 text-white" : "bg-black/5 dark:bg-white/10"}`}>{badge}</span>
                  )}
                </span>
                {pr.done ? <Check size={18} aria-hidden className="text-lime-700" /> : Icon && <Icon size={18} aria-hidden className={on ? "text-[rgb(var(--brand))]" : "text-muted"} />}
              </span>
              {cardTitle && <span className={`text-xs leading-snug ${badge ? "line-clamp-2" : "line-clamp-3 font-medium"} ${on ? "" : "text-muted"}`}>{cardTitle}</span>}
              {/* Tiến độ là thanh mảnh ở đáy thẻ (không chiếm chỗ bằng chữ); trình đọc màn hình vẫn nghe số câu. */}
              {status && <span className="sr-only">{status}</span>}
              {pr.total > 0 && (
                <span className="mt-auto block h-1 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15" aria-hidden>
                  <span className={`block h-full rounded-full ${pr.done ? "bg-lime-600" : "bg-brand-600"}`} style={{ width: `${Math.round((pr.done ? 1 : pr.answered / pr.total) * 100)}%` }} />
                </span>
              )}
            </button>
          );
        })}
        </div>
      </div>
      </div>
      </Collapse>
      {tabs.map((t, i) => (
        <div key={t.id} role="tabpanel" id={`${uid}-panel-${i}`} aria-labelledby={`${uid}-tab-${i}`} hidden={i !== cur} className="pt-3">
          {t.content}
        </div>
      ))}
    </section>
  );
}
