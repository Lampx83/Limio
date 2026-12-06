/** Đồng bộ bài web với sách lật Book 1 (hàm thuần): mỗi thành ngữ thêm «đọc thêm» (nguồn của sách) và dấu AR nếu tranh của nó có tệp nhận diện. */
export type Extra = { idiom: string; more?: { label: string; url: string }; ar?: { page: number } };

const decode = (s: string) => s.replace(/&#39;|&#x27;|&apos;|’/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const plain = (s: string) => decode(s).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const LINE = "margin:.5rem 0 0;font-size:.95rem";
export const AR_PATH = "/learn/english-idioms/ar";

export function blockFor(extra: Extra): string {
  const more = extra.more
    ? `<p data-parity="more" style="${LINE}">📖 <b>Read more:</b> <a href="${esc(extra.more.url)}" target="_blank" rel="noopener noreferrer">${esc(extra.more.label)}</a></p>`
    : "";
  const ar = extra.ar
    ? `<p data-parity="ar" style="${LINE}">📷 <b>AR:</b> in the flipbook (Book 1, page ${extra.ar.page}) point your phone camera at the picture for this idiom. <a href="${AR_PATH}">Open the AR lens</a></p>`
    : "";
  return more + ar;
}

/**
 * Thêm khối vào cuối từng mục thành ngữ (trước `<h3>` mục kế hoặc `<h2>` kế). Chạy lại không thêm trùng.
 * Một thành ngữ đã có đường dẫn ngoài (nguồn gốc) thì không thêm «đọc thêm»: bài đã đủ.
 */
export function addParity(html: string, extras: Extra[]): string {
  const parts = html.split(/(?=<h3 id="muc-\d-)/);
  if (parts.length !== extras.length + 1) throw new Error(`bài phải có đủ mỗi mục thành ngữ một khối: ${parts.length - 1} mục, ${extras.length} thành ngữ`);
  extras.forEach((extra, k) => {
    const part = parts[k + 1]!;
    const heading = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(part)?.[1] ?? "";
    const name = plain(heading).replace(/^\d+\.\s*/, "");
    if (name !== plain(extra.idiom)) throw new Error(`mục ${k + 1}: tiêu đề «${name}» không phải «${extra.idiom}»`);
    if (part.includes("data-parity=")) return;
    const hasSource = /<a [^>]*href="https?:\/\//.test(part.slice(0, part.indexOf("<h2") < 0 ? undefined : part.indexOf("<h2")));
    const block = blockFor({ ...extra, more: hasSource ? undefined : extra.more });
    if (!block) return;
    const at = part.indexOf("<h2");
    parts[k + 1] = at < 0 ? part + block : part.slice(0, at) + block + part.slice(at);
  });
  return parts.join("");
}
