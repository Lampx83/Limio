/** Hàm thuần: thêm hộp «💡 Practice tip» vào cuối mục của thành ngữ nào chưa có (thầy 10/12/2026). Mục đã có hộp 💡 thì để yên. */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;|&#x27;/gi, "'").replace(/&amp;/g, "&");
const key = (s: string) => unescape(s).replace(/[’‘]/g, "'").trim().toLowerCase();

export function tipBox(text: string): string {
  return (
    `<aside style="border-left:4px solid rgba(139,92,246,.6);background:rgba(139,92,246,.07);border-radius:0 .45rem .45rem 0;padding:.8rem 1rem;margin:1.1rem 0">` +
    `<div style="font-size:1rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:rgb(139,92,246);margin:0 0 .3rem">💡 Practice tip</div>` +
    `<div style="font-size:1.25rem;line-height:1.8">${esc(text)}</div></aside>`
  );
}

export function insertTips(html: string, tips: Record<string, string>): { html: string; added: string[]; missing: string[] } {
  const table = new Map(Object.entries(tips).map(([k, v]) => [key(k), v]));
  const heads = [...html.matchAll(/<h3 id="muc-\d-[^>]*>\d\.\s*(.*?)<\/h3>/g)];
  const added: string[] = [], missing: string[] = [];
  let out = "";
  let done = 0;
  heads.forEach((head, i) => {
    const from = head.index! + head[0].length;
    const next = heads[i + 1]?.index ?? html.length;
    const h2 = html.slice(from, next).indexOf("<h2");
    const end = h2 >= 0 ? from + h2 : next; // mục cuối dừng trước tiêu đề phần kế tiếp
    if (html.slice(from, end).includes("💡")) return;
    const name = unescape(head[1]!);
    const tip = table.get(key(head[1]!));
    if (!tip) return void missing.push(name);
    added.push(name);
    out += html.slice(done, end) + tipBox(tip);
    done = end;
  });
  return { html: out + html.slice(done), added, missing };
}
