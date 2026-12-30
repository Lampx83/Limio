"use client";

import { useEffect, useState, type CSSProperties, type MouseEventHandler } from "react";
import { loadDomPurify } from "@/lib/domPurifyLoader";
import { renderMath } from "@/lib/mathRender";

/** Chờ trước mỗi lần tải lại (ms); hết dãy thì lặp mức cuối. */
const RETRY_MS = [1_000, 3_000, 10_000, 30_000];

/** Chữ thuần của HTML, không chạy gì (DOMParser tạo tài liệu trơ). Dùng tạm khi chưa làm sạch được. */
function htmlToText(html: string): string {
  const spaced = html.replace(/<br\s*\/?>|<\/(?:p|div|li|h[1-6]|tr)>/gi, "$&\n").replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "");
  return new DOMParser().parseFromString(spaced, "text/html").body.textContent?.trim() ?? "";
}

/**
 * Render instructor-authored HTML (richtext content) after sanitizing
 * with DOMPurify on the client. Server render is a hidden placeholder —
 * sanitization runs in useEffect so DOMPurify (which depends on the DOM)
 * never touches the server bundle.
 *
 * Strips scripts, event handlers, javascript: URLs, etc. — only safe
 * inline/block formatting tags + http(s)/mailto links survive.
 *
 * Bộ làm sạch là tệp tải riêng: rớt mạng đúng lúc đó thì hiện chữ thuần rồi tự tải lại. Trước đây đề thi trống trơn tới
 * khi thí sinh F5 (thấy khi đi thử 29/12/2026).
 */
export default function SafeHtml({
  html,
  className,
  style,
  attrs,
  transform,
  onClick,
}: {
  html: string;
  /** Uỷ quyền bấm cho nút nằm trong HTML đã dựng (vd. "Bước tiếp" của lời giải từng bước). */
  onClick?: MouseEventHandler<HTMLDivElement>;
  className?: string;
  style?: CSSProperties;
  /** Thuộc tính data-* gắn lên khung (vd. data-palette của bài học). */
  attrs?: Record<`data-${string}`, string>;
  /**
   * Biến đổi HTML SAU khi đã làm sạch (vd. dựng <details> cho bố cục Hỏi và
   * đáp). Chỉ được thêm cấu trúc lành tính, không đưa thêm dữ liệu ngoài vào.
   */
  transform?: (sanitizedHtml: string) => string;
}) {
  const [clean, setClean] = useState("");
  const [fallback, setFallback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const show = (safe: string) => {
      setClean(transform ? transform(safe) : safe);
      setFallback(null);
    };
    const run = async () => {
      timer = undefined;
      let sanitized: string | null = null;
      try {
        const DOMPurify = await loadDomPurify();
        if (!active) return;
        sanitized = DOMPurify.sanitize(html, {
          USE_PROFILES: { html: true },
          ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel|ftp):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i,
          ADD_ATTR: ["target", "rel", "style"],
          ADD_TAGS: ["mark"],
        });
        // Dựng công thức trước, rồi mới tới transform (bố cục), để transform thấy HTML cuối cùng.
        const withMath = await renderMath(sanitized);
        if (active) show(withMath);
      } catch {
        if (!active) return;
        // Chỉ hỏng phần công thức thì đề vẫn đọc được bằng chữ LaTeX nguồn.
        if (sanitized !== null) show(sanitized);
        else setFallback(htmlToText(html));
        timer = setTimeout(run, RETRY_MS[Math.min(tries++, RETRY_MS.length - 1)]);
      }
    };
    const onOnline = () => {
      if (!timer) return;
      clearTimeout(timer);
      void run();
    };
    window.addEventListener("online", onOnline);
    void run();
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener("online", onOnline);
    };
    // transform là hàm thuần ở cấp module — không cần theo dõi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html]);

  if (fallback !== null) {
    return (
      <div className={className} style={{ ...style, whiteSpace: "pre-line" }} {...attrs}>
        {fallback}
      </div>
    );
  }

  return (
    <div
      className={className}
      style={style}
      onClick={onClick}
      {...attrs}
      // sanitized by DOMPurify in the effect above
      dangerouslySetInnerHTML={{ __html: clean }}
    />
  );
}
