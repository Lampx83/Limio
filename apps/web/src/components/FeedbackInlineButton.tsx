"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { isExamPath } from "@/lib/feedback-hub-paths";

/**
 * Nút «Góp ý» luôn thấy ở thanh dưới của bài học (thầy 08/12/2026: «Khi đọc sách và khi xem video, giáo trình trên web, cho phép dùng
 * cái feedback hub để góp ý nhé»). Mở cùng widget Feedback Hub với mục «Góp ý cho Limio» trong menu người dùng; góp ý tự kèm bài đang
 * học (feedbackContext). Chỉ hiện khi widget đã nạp (hub bật, đã đăng nhập) và không ở trang thi.
 */
export default function FeedbackInlineButton({ label = "Góp ý" }: { label?: string }) {
  const [ready, setReady] = useState(false);
  const pathname = usePathname() ?? "";
  useEffect(() => {
    const loaded = () => Boolean((window as unknown as { FeedbackHub?: { __loaded?: boolean } }).FeedbackHub?.__loaded);
    if (loaded()) return setReady(true);
    // widget nạp sau trang (afterInteractive): chờ một lúc rồi thôi
    let tries = 0;
    const timer = window.setInterval(() => {
      if (loaded()) { setReady(true); window.clearInterval(timer); }
      else if (++tries > 20) window.clearInterval(timer);
    }, 500);
    return () => window.clearInterval(timer);
  }, []);
  if (!ready || isExamPath(pathname)) return null;
  return (
    <button
      type="button"
      data-feedbackhub-open
      title={label}
      aria-label={label}
      className="btn btn-sm shrink-0 gap-1 px-2 text-[rgb(var(--text-muted))] hover:bg-[rgb(var(--surface-muted))] hover:text-[rgb(var(--text))]"
    >
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 5h16v11H9l-5 4z" />
        <path d="M8 9.5h8M8 12.5h5" />
      </svg>
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
