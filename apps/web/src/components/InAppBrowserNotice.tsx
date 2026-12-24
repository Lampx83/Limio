"use client";

import { useEffect, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { safariLink } from "@/lib/inAppBrowser";

/**
 * Hiện khi trang được mở trong Zalo/Messenger/... Google có thể chặn đăng nhập ở các trình duyệt nhúng này, nhưng không phải lúc nào
 * cũng chặn: tháng 12/2026 có 290 người đăng nhập Google được từ trình duyệt nhúng trên điện thoại (`session.started`, browser "Other").
 * Vì thế chỉ hướng dẫn lối khác khi gặp lỗi, không nói là không vào được.
 *
 * Bố cục: một khối dọc. Không dùng class `.banner*` vì chúng là flex hàng ngang, sẽ xếp mỗi đoạn thành một cột hẹp.
 */
export default function InAppBrowserNotice({ appName, continueHref }: { appName: string; /** Có thì hiện thêm nút đi tiếp ngay tại đây. */ continueHref?: string }) {
  const [copied, setCopied] = useState(false);
  const [safari, setSafari] = useState<string | null>(null);

  useEffect(() => {
    setSafari(safariLink(navigator.userAgent, window.location.href));
    trackEvent("in_app_notice", { in_app: appName });
  }, [appName]);

  async function copyLink() {
    trackEvent("in_app_action", { in_app: appName, action: "copy" });
    try {
      // Đọc địa chỉ lúc bấm, không cần server truyền URL tuyệt đối (an toàn với basePath/reverse proxy).
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard bị chặn: người dùng vẫn có hướng dẫn mở bằng nút menu.
    }
  }

  return (
    <div role="note" className="rounded-xl border border-[rgb(var(--warning)/0.6)] bg-[rgb(var(--surface-warning))] p-4 text-left text-sm leading-relaxed">
      <p className="font-semibold">Bạn đang xem trong {appName}</p>
      <p className="mt-1">
        Bạn có thể đăng nhập ngay ở đây. Nếu Google báo lỗi, hãy mở trang này bằng Safari hoặc Chrome: chạm nút ⋯ ở góc màn hình rồi chọn “Mở bằng trình duyệt”.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {continueHref && (
          <a href={continueHref} className="btn-primary flex-1 whitespace-nowrap text-center">
            Đăng nhập tại đây
          </a>
        )}
        {safari && (
          <a href={safari} onClick={() => trackEvent("in_app_action", { in_app: appName, action: "safari" })} className="btn-secondary flex-1 whitespace-nowrap text-center">
            Mở bằng Safari
          </a>
        )}
        <button type="button" onClick={copyLink} className="btn-secondary flex-1 whitespace-nowrap">
          {copied ? "Đã sao chép" : "Sao chép liên kết"}
        </button>
      </div>
    </div>
  );
}
