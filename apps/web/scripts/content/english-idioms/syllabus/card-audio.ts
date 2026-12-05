/** Thẻ từ (flashcard) lấy tiếng đọc từ mục cùng tên trong bài: audio được gắn vào bài sau khi thẻ đã tạo. Hàm thuần. */
const decode = (s: string) => s.replace(/&#39;|&#x27;|&apos;/gi, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const key = (s: string) => decode(s.replace(/<[^>]+>/g, "")).replace(/^\s*\d+[.)]\s*/, "").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();

function sectionAudio(html: string[]): Map<string, string> {
  const found = new Map<string, string>();
  for (const body of html) {
    for (const m of body.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>([\s\S]*?)(?=<h[23]\b|$)/g)) {
      const src = /<audio\b[^>]*\ssrc="([^"]+)"/.exec(m[2]!)?.[1];
      if (src) found.set(key(m[1]!), decode(src));
    }
  }
  return found;
}

export function fillCardAudio<T extends { term: string; audioUrl?: string }>(html: string[], items: T[]): { items: T[]; filled: number } {
  const audio = sectionAudio(html);
  let filled = 0;
  const next = items.map((item) => {
    const url = item.audioUrl ? undefined : audio.get(key(item.term));
    if (!url) return item;
    filled++;
    return { ...item, audioUrl: url };
  });
  return { items: next, filled };
}
