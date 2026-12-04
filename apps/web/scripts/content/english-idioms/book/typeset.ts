/**
 * Dấu câu của nhà in: nháy cong, gạch ngang nửa dài có hở hai bên, dấu ba chấm một ký tự. Chạy trên HTML đã dàn
 * (chỉ đụng chữ và data-title; thẻ, thuộc tính khác, svg và đường dẫn giữ nguyên) và trên chữ của quiz trong sách lật.
 */
const OPENS_AFTER = /[\s([{‘“–—/-]/;

/** `before`: ký tự đứng ngay trước đoạn chữ này, để biết dấu nháy đầu đoạn là mở hay đóng. */
export function smartText(text: string, before = " "): string {
  const s = text.replace(/\.\.\./g, "…").replace(/ — /g, " – ");
  let out = "";
  for (const ch of s) {
    const prev = out.at(-1) ?? before;
    if (ch === "'") out += OPENS_AFTER.test(prev) ? "‘" : "’";
    else if (ch === '"') out += OPENS_AFTER.test(prev) ? "“" : "”";
    else out += ch;
  }
  return out;
}

/** Thẻ chữ lồng trong câu: dấu nháy nhìn xuyên qua chúng. Mọi thẻ khác mở một khối mới. */
const INLINE = /^<\/?(?:a|b|i|u|em|strong|mark|span|sup|sub|cite)\b/;
const unquote = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;|&#x27;|&apos;/g, "'");

export function typesetHtml(html: string): string {
  let prev = " ";
  return html
    .split(/(<svg[\s\S]*?<\/svg>|<[^>]*>)/)
    .map((part, i) => {
      if (i % 2) {
        if (!INLINE.test(part)) prev = " ";
        if (part.startsWith("<svg")) return part;
        return part.replace(/ data-title="([^"]*)"/, (_, title: string) => ` data-title="${smartText(unquote(title))}"`);
      }
      if (!part) return part;
      const done = smartText(unquote(part), prev);
      prev = done.at(-1)!;
      return done;
    })
    .join("");
}
