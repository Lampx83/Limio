/** Hàm thuần của công cụ gắn ảnh và phim (tách ra để test không kéo theo prisma/storage). */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function figure(url: string, alt: string): string {
  return (
    `<figure style="margin:1rem 0"><img src="${esc(url)}" alt="${esc(alt)}" loading="lazy" ` +
    `style="max-width:100%;max-height:60vh;width:auto;height:auto;border:1px solid rgba(127,127,127,0.32);` +
    `border-radius:.5rem;display:block;margin-inline:auto"></figure>`
  );
}

/**
 * Phim một thành ngữ thay tranh của mục (như khoá English): tranh làm ảnh bìa và `data-picture` (tranh cho bài tập),
 * `data-watch-key` = mã phim nên phải xem đủ phim mới xong bài. Lời thoại đã in trong phim nên không có phụ đề rời.
 */
export function filmFigure(url: string, poster: string, key: string, label: string): string {
  return (
    `<figure style="margin:1rem 0" data-vi-film="${esc(key)}"><video controls playsinline preload="none" poster="${esc(poster)}" ` +
    `data-watch-key="${esc(key)}" data-picture="${esc(poster)}" src="${esc(url)}" aria-label="${esc(label)}" ` +
    `style="width:100%;max-width:52rem;aspect-ratio:16/9;background:#000;border-radius:.6rem;display:block;margin-inline:auto"></video></figure>`
  );
}

// khung do công cụ này gắn, đứng ngay dưới tiêu đề: tranh «Minh hoạ: …» hoặc phim đã gắn lượt trước
const OURS = /^(?:<figure style="margin:1rem 0"><img [^>]*alt="Minh hoạ: [^"]*"[^>]*><\/figure>|<figure style="margin:1rem 0" data-vi-film="[^"]*">[\s\S]*?<\/figure>)/;

/** Mục `k` đã có phim đứng dưới tiêu đề chưa (có rồi thì tranh vẽ lại chỉ đổi ảnh bìa qua lượt gắn phim, không đè lên phim). */
export function hasFilm(html: string, k: number): boolean {
  const m = new RegExp(`<h3[^>]*id="muc-${k}-[^"]*"[^>]*>.*?</h3>`, "s").exec(html);
  return !!m && html.slice(m.index + m[0].length).startsWith(`<figure style="margin:1rem 0" data-vi-film=`);
}

/**
 * Chèn `fig` ngay sau thẻ h3 mục `k`; null nếu không thấy tiêu đề; trả lại nguyên html nếu URL đã có.
 * Khung cũ do công cụ này gắn đứng ngay dưới tiêu đề thì được thay, để vẽ lại ảnh hay dựng lại phim không sinh hai khung.
 */
export function insertAfterHeading(html: string, k: number, url: string, fig: string): string | null {
  const m = new RegExp(`<h3[^>]*id="muc-${k}-[^"]*"[^>]*>.*?</h3>`, "s").exec(html);
  if (!m) return null;
  if (html.includes(url)) return html;
  const at = m.index + m[0].length;
  const old = OURS.exec(html.slice(at));
  return html.slice(0, at) + fig + html.slice(at + (old ? old[0].length : 0));
}
