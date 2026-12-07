import { IDIOMS_SHARE_IMAGE, IDIOMS_SLUG, idiomsLandingPath } from "./idiomsLanding";

/**
 * Khoá có trang giới thiệu riêng ngoài `/catalog/<slug>` (hiện chỉ English Idioms). Trang khoá trỏ sang đó và mượn ảnh
 * bìa của nó khi khoá chưa có ảnh bìa, để link chia sẻ và JSON-LD không rơi về ảnh mặc định của Limio.
 */
export function courseLanding(slug: string, uiLang: string): { path: string; image: string } | null {
  if (slug !== IDIOMS_SLUG) return null;
  return { path: idiomsLandingPath(uiLang === "vi" ? "vi" : "en"), image: IDIOMS_SHARE_IMAGE };
}
