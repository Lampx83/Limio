"use client";

import { useState } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { festivePathPattern, HOLIDAY_EVENTS, isFestivePath } from "@/lib/season";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

/**
 * Trang trí Tết, 8/3, Quốc khánh, Trung thu, 20/11 (docs/tieu-chi/trang-tri-ngay-le.md). Chỉ tải tệp ở trang được trang trí; đã tải rồi mà
 * chuyển sang trang học hay thi thì `data-only` khiến tệp tự gỡ hết.
 *
 * le-hoi-rieng.js (hình của Limio) phải có trước le-hoi.js, không thì tệp chung hiện bộ hình mặc định.
 * `data-z` 39: trên nội dung và thanh đầu trang (30), dưới ngăn kéo menu và hộp thoại (40 trở lên). Khi menu của thanh đầu trang mở,
 * globals.css đẩy hình trang trí xuống dưới thanh để không che menu.
 */
export default function HolidayDecor() {
  const pathname = usePathname() ?? "";
  const [artReady, setArtReady] = useState(false);
  if (!isFestivePath(pathname)) return null;
  return (
    <>
      <Script src={`${BASE_PATH}/le-hoi-rieng.js`} strategy="afterInteractive" onReady={() => setArtReady(true)} />
      {artReady && (
        <Script
          src={`${BASE_PATH}/le-hoi.js`}
          strategy="afterInteractive"
          data-events={HOLIDAY_EVENTS.join(",")}
          data-only={festivePathPattern(BASE_PATH)}
          data-z={39}
        />
      )}
    </>
  );
}
