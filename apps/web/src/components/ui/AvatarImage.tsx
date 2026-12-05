"use client";

import { useState, type ReactNode } from "react";

/**
 * Ảnh đại diện có đường lùi: ảnh hỏng (404, byte không giải mã được, mạng đứt)
 * thì hiện `fallback` thay vì để trình duyệt vẽ icon ảnh rách.
 *
 * Vì sao cần: 30/11/2026 trên limio.hust.edu.vn, một avatar là SVG mang đuôi
 * .png nên được phục vụ với `content-type: image/png` — mọi chỗ render
 * `<img src={avatarUrl}>` đều hiện icon rách, trong khi chữ cái đầu trên nền
 * màu đã có sẵn làm đường lùi. Nguyên nhân gốc đã vá ở khâu tải lên
 * (`imageSniff.ts`); đây là lớp phòng thủ thứ hai cho dữ liệu cũ và cho ảnh
 * ngoài (URL https) mà ta không kiểm soát được.
 *
 * `src` rỗng cũng cho ra `fallback`, nên nơi gọi không phải tự rẽ nhánh.
 */
export default function AvatarImage({
  src,
  alt = "",
  title,
  className = "",
  fallback,
}: {
  src?: string | null;
  alt?: string;
  title?: string;
  className?: string;
  fallback: ReactNode;
}) {
  // Nhớ theo URL chứ không phải cờ true/false: đổi ảnh xong (vd. vừa tải ảnh
  // mới trong trang Cài đặt) thì ảnh mới phải được thử lại, không dính cờ hỏng
  // của ảnh cũ.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!src || failedSrc === src) return <>{fallback}</>;

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={src}
      alt={alt}
      title={title}
      className={className}
      onError={() => setFailedSrc(src)}
    />
  );
}
