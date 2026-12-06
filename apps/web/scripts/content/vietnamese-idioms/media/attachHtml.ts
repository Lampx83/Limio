/** Hàm thuần của công cụ gắn ảnh (tách ra để test không kéo theo prisma/storage). */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function figure(url: string, alt: string): string {
  return (
    `<figure style="margin:1rem 0"><img src="${esc(url)}" alt="${esc(alt)}" loading="lazy" ` +
    `style="max-width:100%;max-height:60vh;width:auto;height:auto;border:1px solid rgba(127,127,127,0.32);` +
    `border-radius:.5rem;display:block;margin-inline:auto"></figure>`
  );
}

/**
 * Chèn `fig` ngay sau thẻ h3 mục `k`; null nếu không thấy tiêu đề; trả lại nguyên html nếu URL đã có.
 * Tranh cũ do công cụ này gắn (alt «Minh hoạ: …») đứng ngay dưới tiêu đề thì được thay bằng tranh mới, để vẽ lại ảnh không sinh hai tranh.
 */
export function insertAfterHeading(html: string, k: number, url: string, fig: string): string | null {
  const m = new RegExp(`<h3[^>]*id="muc-${k}-[^"]*"[^>]*>.*?</h3>`, "s").exec(html);
  if (!m) return null;
  if (html.includes(url)) return html;
  const at = m.index + m[0].length;
  const old = /^<figure style="margin:1rem 0"><img [^>]*alt="Minh hoạ: [^"]*"[^>]*><\/figure>/.exec(html.slice(at));
  return html.slice(0, at) + fig + html.slice(at + (old ? old[0].length : 0));
}
