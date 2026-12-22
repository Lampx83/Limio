import { COURSE_COVER_PATH_PREFIX } from "@feedbackme/shared-types";

/**
 * Bản thu nhỏ WebP của ảnh bìa khoá (`/api/course-covers/<tệp>?w=480|960`). Ảnh gốc 120–750 KB trong khi thẻ trên điện thoại chỉ rộng
 * 130–340 px. Ảnh ngoài kho bìa (URL lạ, tệp tĩnh) và GIF giữ nguyên. Hàm thuần, dùng được ở cả server lẫn client.
 */
export function coverThumb(url: string, width: 480 | 960): string {
  const bare = url.split("?")[0]!;
  return bare.startsWith(COURSE_COVER_PATH_PREFIX) && !/\.gif$/i.test(bare) ? `${bare}?w=${width}` : url;
}

/** `src`, `srcSet` cho thẻ `<img>`; ảnh không thu nhỏ được thì chỉ có `src`. `sizes` là bề ngang ảnh hiện trên trang. */
export function coverImg(url: string, sizes: string): { src: string; srcSet?: string; sizes?: string } {
  const small = coverThumb(url, 480);
  return small === url ? { src: url } : { src: small, srcSet: `${small} 480w, ${coverThumb(url, 960)} 960w`, sizes };
}
