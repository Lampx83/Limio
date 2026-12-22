import { coverImg } from "@/lib/coverImage";

/**
 * Bìa sách trên trang bán: vuông góc như cuốn sách thật, có gáy (bóng ở mép trái), cạnh trang ở bên phải và phía dưới, nghiêng rất nhẹ (3°) trong không gian,
 * đứng yên (không có hiệu ứng chuyển động; CSS `.book3d*` ở globals.css). Thuần trình bày; `alt` rỗng nếu tên sách đã nằm ngay cạnh.
 */
export default function BookCover({
  src,
  alt,
  fallback,
  className = "",
  sizes = "(min-width: 768px) 240px, 45vw",
  priority = false,
}: {
  src: string | null | undefined;
  alt: string;
  /** Hiện khi sách chưa có bìa (vd số quyển). */
  fallback?: React.ReactNode;
  className?: string;
  /** Bề ngang bìa trên trang, để trình duyệt chọn bản thu nhỏ vừa đủ. */
  sizes?: string;
  /** Bìa nằm ngay màn hình đầu: tải sớm, không lazy. */
  priority?: boolean;
}) {
  return (
    <span className={`book3d block ${className}`}>
      <span className="book3d-body block">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img {...coverImg(src, sizes)} alt={alt} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} className="block w-full object-cover" />
        ) : (
          <span className="flex aspect-[190/260] w-full items-center justify-center">{fallback}</span>
        )}
        <span className="book3d-spine" aria-hidden />
      </span>
    </span>
  );
}
