"use client";

import { useEffect } from "react";
import "../narration/narration.css";

/**
 * Điện thoại/máy tính bảng (< lg): khi học viên kéo xuống để đọc, các nút tròn nổi (`.narration-lift`: ghi chú, gia sư AI,
 * mục lục, về trang học viên, cuộn) mờ đi để không che chữ; kéo lên một chút, dừng ở cuối trang hoặc về đầu trang thì hiện lại.
 * Chỉ bật thuộc tính `data-fab-away` trên <html>; ẩn/hiện do narration.css quyết (thông báo z-50 không bị ẩn).
 */
export default function FabScrollHide() {
  useEffect(() => {
    const root = document.documentElement;
    let last = window.scrollY;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const nearEnd = window.innerHeight + y >= root.scrollHeight - 48;
      if (y < 160 || nearEnd || last - y > 10) delete root.dataset.fabAway;
      else if (y - last > 10) root.dataset.fabAway = "1";
      if (Math.abs(y - last) > 10 || y < 160) last = y;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
      delete root.dataset.fabAway;
    };
  }, []);
  return null;
}
