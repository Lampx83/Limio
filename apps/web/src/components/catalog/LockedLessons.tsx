"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Lock, Play, X } from "lucide-react";
import EnrollButton, { type AccessPlanOption, type PaymentProviderChoice } from "@/components/EnrollButton";

/**
 * Bài đang khoá ở trang khoá học: bấm vào thì mở popup mời đăng ký/mua (thay vì cuộn tới ô đăng ký ở cột bên, vốn nằm cuối trang trên điện thoại).
 * Popup có nút đúng loại khoá (đăng ký miễn phí, hoặc "Mua ngay" sang trang thanh toán), và gợi ý các bài học thử miễn phí. Khoá chỉ vào bằng lời mời thì
 * chỉ có lời nhắn. Không có JS thì liên kết vẫn nhảy tới `#dang-ky` như trước. Esc / bấm nền / nút × để đóng; giữ tiêu điểm trong hộp.
 */
export interface LockedLessonsConfig {
  courseId: string;
  slug: string;
  inviteOnly: boolean;
  priceCents: number | null;
  originalPriceCents: number | null;
  currency: string;
  paymentEnabled: boolean;
  accessPlans: AccessPlanOption[];
  paymentProviders: PaymentProviderChoice[];
  noGateway: boolean;
  transferInstructions: string | null;
  /** Bài học thử miễn phí (người chưa đăng ký mở được): gợi ý trong popup. */
  trialLessons: Array<{ id: string; title: string }>;
  labels: {
    title: string;
    /** Có `{title}` thay bằng tên bài đã bấm. */
    body: string;
    trial: string;
    /** Khoá chỉ vào bằng link mời: tiêu đề và lời nhắn riêng (không mời "đăng ký"). `{title}` thay bằng tên bài. */
    inviteTitle: string;
    inviteBody: string;
    close: string;
    /** Dòng nhỏ dưới nút khi khoá miễn phí. */
    freeHint: string;
  };
}

const Ctx = createContext<((lessonTitle: string) => void) | null>(null);
const FOCUSABLE = 'a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])';

export function LockedLessonsProvider({ config, children }: { config: LockedLessonsConfig; children: React.ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  useEffect(() => setMounted(true), []);

  const show = useCallback((title: string) => {
    lastFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setOpen(title);
  }, []);
  const close = useCallback(() => {
    setOpen(null);
    lastFocus.current?.focus();
  }, []);

  useEffect(() => {
    if (open === null) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
      return;
    }
    if (e.key !== "Tab" || !dialogRef.current) return;
    const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  const c = config;
  // Khoá miễn phí: thanh toán tắt, hoặc không có gói và không có giá.
  const isFree = !c.paymentEnabled || (c.accessPlans.length === 0 && (c.priceCents ?? 0) <= 0);
  const dialog =
    open === null ? null : (
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-6"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        onKeyDown={onKeyDown}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="locked-lesson-title"
          className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl"
        >
          <div className="flex items-start justify-between gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center bg-warning-100 text-warning-600" aria-hidden>
              <Lock className="h-6 w-6" strokeWidth={2.5} />
            </span>
            <button
              ref={closeRef}
              type="button"
              onClick={close}
              aria-label={c.labels.close}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <h3 id="locked-lesson-title" className="mt-3 text-xl font-extrabold text-slate-900">
            {c.inviteOnly ? c.labels.inviteTitle : c.labels.title}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{(c.inviteOnly ? c.labels.inviteBody : c.labels.body).replace("{title}", open)}</p>

          {!c.inviteOnly && (
            <div className="mt-5">
              <EnrollButton
                courseId={c.courseId}
                slug={c.slug}
                alreadyEnrolled={false}
                priceCents={c.priceCents}
                originalPriceCents={c.originalPriceCents}
                currency={c.currency}
                paymentEnabled={c.paymentEnabled}
                accessPlans={c.accessPlans}
                paymentProviders={c.paymentProviders}
                noGateway={c.noGateway}
                transferInstructions={c.transferInstructions}
                freeStyle="solid"
              />
              {isFree && <p className="mt-2 text-center text-xs text-slate-500">{c.labels.freeHint}</p>}
            </div>
          )}

          {c.trialLessons.length > 0 && (
            <div className="mt-5 border-t border-slate-200 pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{c.labels.trial}</p>
              <ul className="mt-2 grid gap-2">
                {c.trialLessons.map((l) => (
                  <li key={l.id}>
                    <Link
                      href={`/learn/${c.slug}/lessons/${l.id}`}
                      prefetch={false}
                      className="flex items-center gap-2 rounded-lg bg-brand-soft px-3 py-2 text-sm font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-100"
                    >
                      <Play className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden />
                      <span className="min-w-0 truncate">{l.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    );

  return (
    <Ctx.Provider value={show}>
      {children}
      {mounted && dialog && createPortal(dialog, document.body)}
    </Ctx.Provider>
  );
}

/** Tên bài đang khoá. Có Provider thì bấm mở popup; không có (hoặc chưa có JS) thì là liên kết tới ô đăng ký như trước. */
export function LockedLessonLink({ title, tooltip, className, children }: { title: string; tooltip?: string; className?: string; children: React.ReactNode }) {
  const show = useContext(Ctx);
  return (
    <a
      href="#dang-ky"
      title={tooltip}
      className={className}
      onClick={(e) => {
        if (!show) return;
        e.preventDefault();
        show(title);
      }}
    >
      {children}
    </a>
  );
}
