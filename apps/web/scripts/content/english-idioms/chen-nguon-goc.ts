/** Hàm thuần: chèn hộp «Nguồn gốc» vào cuối mục của từng thành ngữ trong khối nội dung bài (chạy lại thì thay hộp cũ). */
export interface Origin {
  nhan: string;
  doan: string[];
  nguon: [string, string][];
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const BOX = /<aside data-nguon-goc="[^"]*"[\s\S]*?<\/aside>/g;   // "1" = có lịch sử, "chu" = chỉ giải thích hình ảnh trong chữ

const LABELS = { vi: { box: "Nguồn gốc", sources: "Nguồn" }, en: { box: "Origin", sources: "Sources" } };
export type Lang = keyof typeof LABELS;

export function originBox(o: Origin, lang: Lang = "vi"): string {
  const text = 'style="font-size:1.25rem;line-height:1.8;margin:.35rem 0"';
  return (
    `<aside data-nguon-goc="1" style="border-left:4px solid rgba(180,120,40,.65);background:rgba(180,120,40,.08);border-radius:0 .45rem .45rem 0;padding:.8rem 1rem;margin:1.1rem 0">` +
    `<div style="font-size:1rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:rgb(180,120,40);margin:0 0 .3rem">📜 ${LABELS[lang].box}: ${esc(o.nhan)}</div>` +
    o.doan.map((p) => `<p ${text}>${esc(p)}</p>`).join("") +
    `<p style="font-size:.95rem;margin:.5rem 0 0;color:rgba(127,127,127,0.95)">${LABELS[lang].sources}: ` +
    o.nguon.map(([name, url]) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name)}</a>`).join("; ") +
    `</p></aside>`
  );
}

export function insertOrigins(html: string, origins: Record<string, Origin>, lang: Lang = "vi"): { html: string; added: string[] } {
  const added: string[] = [];
  // mỗi mục thành ngữ bắt đầu bằng <h3 id="muc-n-…"> và kết thúc trước mục kế (h3 hoặc h2)
  const out = html.replace(BOX, "").replace(/(<h3 id="muc-\d-[^>]*>\d\.\s*(.*?)<\/h3>)([\s\S]*?)(?=<h3 id="muc-|<h2 |$)/g, (all, head: string, name: string, body: string) => {
    const origin = origins[unescape(name)];
    if (!origin) return all;
    added.push(unescape(name));
    return head + body + originBox(origin, lang);
  });
  return { html: out, added };
}
