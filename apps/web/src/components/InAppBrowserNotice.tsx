"use client";

import { useState } from "react";

/**
 * Cảnh báo khi trang được mở trong webview của Zalo/Messenger/... — đăng nhập
 * Google sẽ thất bại trong các trình duyệt nhúng này. Nút "Sao chép liên kết"
 * đọc window.location.href lúc bấm, không cần server truyền URL tuyệt đối
 * xuống (an toàn với basePath/reverse proxy).
 *
 * Bố cục: một khối dọc (tiêu đề → lý do → các bước → nút). Không dùng class
 * `.banner*` vì chúng là flex hàng ngang, sẽ xếp mỗi đoạn thành một cột hẹp.
 */
export default function InAppBrowserNotice({ appName }: { appName: string }) {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API có thể bị chặn (context không secure, quyền bị từ
      // chối...) — im lặng bỏ qua, người dùng vẫn thấy hướng dẫn copy tay.
    }
  }

  return (
    <div
      role="alert"
      className="rounded-xl border border-[rgb(var(--warning)/0.6)] bg-[rgb(var(--surface-warning))] p-4 text-left text-sm leading-relaxed"
    >
      <p className="text-base font-semibold">
        Hãy mở trang này bằng Chrome hoặc Safari
      </p>
      <p className="mt-1">
        Bạn đang xem trong {appName}. Trình duyệt của {appName} bị Google chặn
        đăng nhập, nên có đăng nhập lại bao nhiêu lần cũng không vào được.
      </p>
      <ol className="mt-3 list-decimal space-y-1.5 pl-5">
        <li>
          Chạm vào nút menu (⋮ hoặc ⋯) ở góc màn hình, chọn{" "}
          <strong>&quot;Mở bằng trình duyệt&quot;</strong>.
        </li>
        <li>Hoặc sao chép liên kết rồi dán vào Chrome/Safari.</li>
      </ol>
      <button
        type="button"
        onClick={copyLink}
        className="btn-primary mt-4 w-full"
      >
        {copied ? "Đã sao chép liên kết" : "Sao chép liên kết"}
      </button>
    </div>
  );
}
