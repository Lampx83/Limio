/** Hàm thuần: chèn dòng phát âm IPA ngay dưới tên từng thành ngữ trong khối nội dung bài (thầy 08/12/2026). Chạy lại thì thay dòng cũ. */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;|&#x27;/gi, "'").replace(/&amp;/g, "&");
const key = (s: string) => unescape(s).replace(/[’‘]/g, "'").trim().toLowerCase();
const OLD = /<p data-ipa="1"[^>]*>[\s\S]*?<\/p>/g;

export function ipaLine(ipa: string): string {
  return `<p data-ipa="1" lang="en-fonipa" style="margin:-.15rem 0 .7rem;font-size:1.2rem;letter-spacing:.02em;color:rgba(127,127,127,.95)">${esc(ipa)}</p>`;
}

export function insertIpa(html: string, ipa: Record<string, string>): { html: string; added: string[]; missing: string[] } {
  const table = new Map(Object.entries(ipa).filter(([k]) => !k.startsWith("_")).map(([k, v]) => [key(k), v]));
  const added: string[] = [], missing: string[] = [];
  const out = html.replace(OLD, "").replace(/(<h3 id="muc-\d-[^>]*>\d\.\s*(.*?)<\/h3>)/g, (head: string, _h: string, name: string) => {
    const v = table.get(key(name));
    if (!v) { missing.push(unescape(name)); return head; }
    added.push(unescape(name));
    return head + ipaLine(v);
  });
  return { html: out, added, missing };
}
