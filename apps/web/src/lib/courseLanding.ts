import { IDIOMS_SHARE_IMAGE, IDIOMS_SLUG, idiomsLandingPath } from "./idiomsLanding";
import { VI_IDIOMS_PATH, VI_IDIOMS_SHARE_IMAGE, VI_IDIOMS_SLUG } from "./vietnameseIdiomsLanding";

/**
 * Khoá có trang giới thiệu riêng ngoài `/catalog/<slug>` (English Idioms và Vietnamese Idioms). Trang khoá trỏ sang đó và mượn ảnh
 * bìa của nó khi khoá chưa có ảnh bìa, để link chia sẻ và JSON-LD không rơi về ảnh mặc định của Limio.
 */
export function courseLanding(slug: string, uiLang: string): { path: string; image: string } | null {
  if (slug === VI_IDIOMS_SLUG) return { path: VI_IDIOMS_PATH, image: VI_IDIOMS_SHARE_IMAGE };
  if (slug !== IDIOMS_SLUG) return null;
  return { path: idiomsLandingPath(uiLang === "vi" ? "vi" : "en"), image: IDIOMS_SHARE_IMAGE };
}
