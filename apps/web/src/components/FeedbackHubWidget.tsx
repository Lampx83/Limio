"use client";

import Script from "next/script";
import { feedbackContext, readActiveRole } from "@/lib/feedback-hub-paths";

type Hub = { init: (o: Record<string, unknown>) => unknown };

/**
 * Giấu bong bóng "Góp ý đoạn này" của widget (hiện khi hub bật `features.textSelection`). Trong bài học, menu bôi đen của Limio
 * đã có sẵn mục "Góp ý đoạn này" (LessonAnnotations) nên hai nút chồng nhau. Widget không có tuỳ chọn tắt ở phía trang chủ
 * (cấu hình chỉ nằm ở hub), nên Limio tự giấu ở phía mình: tìm shadow root của widget có `.selb` rồi chèn một dòng CSS.
 * Không đụng cấu hình hub; hub tắt `textSelection` thì không có `.selb` và hàm này không làm gì.
 */
function hideSelectionBubble() {
  for (const el of Array.from(document.body.children)) {
    const root = el.shadowRoot;
    if (!root || !root.querySelector(".selb") || root.querySelector("style[data-limio-hide-selb]")) continue;
    const style = document.createElement("style");
    style.setAttribute("data-limio-hide-selb", "");
    style.textContent = ".selb{display:none!important}";
    root.appendChild(style);
  }
}

/**
 * Nạp widget góp ý của Feedback Hub. KHÔNG vẽ nút nổi (góc màn hình của Limio đã kín nút menu và thanh CTA di động):
 * widget mở từ mục "Góp ý" trong menu người dùng (FeedbackMenuItem, gắn `data-feedbackhub-open`).
 */
export default function FeedbackHubWidget({ hub, project, basePath, role }: { hub: string; project: string; basePath: string; role: string }) {
  return (
    <Script
      id="feedback-hub-widget"
      src={`${hub}/widget.js`}
      strategy="afterInteractive"
      onReady={() => {
        const ready = (window as unknown as { FeedbackHub?: Hub }).FeedbackHub?.init({
          project,
          hub,
          tokenUrl: `${basePath}/api/feedback-token`,
          fab: false,
          trigger: "[data-feedbackhub-open]",
          locale: "vi",
          colorScheme: "light",
          getContext: () =>
            feedbackContext(
              window.location.pathname.slice(basePath.length),
              readActiveRole(document.cookie) ?? role,
              `${window.innerWidth}x${window.innerHeight}`,
            ),
        });
        // init trả Promise<instance|null>: chờ widget dựng xong mới giấu được bong bóng.
        void Promise.resolve(ready).then(hideSelectionBubble);
      }}
    />
  );
}
