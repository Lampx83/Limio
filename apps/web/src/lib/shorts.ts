/**
 * Shorts: video dọc để lướt ở /shorts, ai có link cũng xem. Video, ảnh bìa và danh sách (index.json) nằm trong kho lưu trữ,
 * đưa lên bằng scripts/upload-shorts.ts, nên thêm video không cần deploy. Máy chủ chưa đưa video nào lên thì /shorts là 404.
 * Mỗi video thuộc một kênh (trường channel); /shorts là tất cả, /shorts/<kênh> là riêng kênh đó.
 */
import { cardRef } from "./idiomCards";
import type { StorageKey } from "./storage-keys";

export type Short = { id: string; title: string; meaning: string; video: string; poster: string; card?: string; channel?: string };
export type Channel = { slug: string; name: string };

const FILE = /^[a-z0-9][a-z0-9-]*\.(mp4|jpg)$/;
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const IDIOMS_CHANNEL = "english-idioms";
const CHANNEL_NAMES: Record<string, string> = { [IDIOMS_CHANNEL]: "English Idioms" };
const TYPES: Record<string, string> = { mp4: "video/mp4", jpg: "image/jpeg" };

export const SHORTS_LIST_KEY: StorageKey = { layer: "private", key: "shorts/index.json" };

export const shortFileKey = (name: string): StorageKey => ({ layer: "private", key: `shorts/${name}` });

/** Kiểu nội dung của một tệp Shorts; tên lạ → null. Danh sách index.json không được tải thẳng. */
export function shortFileType(name: string): string | null {
  const m = FILE.exec(name);
  return m ? TYPES[m[1]!]! : null;
}

/** Đọc index.json. Mục hỏng bị bỏ qua để một dòng sai không làm cả trang trắng. */
export function parseShorts(list: unknown): Short[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  return list.flatMap((raw: unknown) => {
    const row = (raw ?? {}) as Record<string, unknown>;
    const text = (k: string) => (typeof row[k] === "string" ? (row[k] as string).trim() : "");
    const [id, title, video, poster] = [text("id"), text("title"), text("video"), text("poster")];
    if (!SLUG.test(id) || seen.has(id) || !title) return [];
    if (shortFileType(video) !== "video/mp4" || shortFileType(poster) !== "image/jpeg") return [];
    seen.add(id);
    const card = cardRef(text("card"))?.code;
    // video có thẻ thành ngữ thì thuộc kênh English Idioms dù danh sách không ghi
    const channel = SLUG.test(text("channel")) ? text("channel") : card ? IDIOMS_CHANNEL : undefined;
    return [{ id, title, meaning: text("meaning"), video, poster, ...(card ? { card } : {}), ...(channel ? { channel } : {}) }];
  });
}

/** Tên hiển thị của kênh; kênh chưa đặt tên thì suy từ mã. */
export function channelName(slug: string): string {
  return CHANNEL_NAMES[slug] ?? slug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

/** Các kênh đang có video, theo thứ tự xuất hiện. */
export function channelsOf(list: Short[]): Channel[] {
  const slugs = new Set(list.flatMap((s) => (s.channel ? [s.channel] : [])));
  return [...slugs].map((slug) => ({ slug, name: channelName(slug) }));
}

/** Thêm video vào danh sách đang có: thành ngữ nào có bộ mới thì bộ cũ của nó được thay nguyên cụm, đúng chỗ; còn lại nối vào cuối. */
export function mergeShorts(old: Short[], add: Short[]): Short[] {
  const group = (s: Short) => s.card ?? s.id;
  const fresh = new Map<string, Short[]>();
  for (const s of add) fresh.set(group(s), [...(fresh.get(group(s)) ?? []), s]);
  const replaced = new Set(add.map((s) => s.id));
  const out: Short[] = [];
  for (const s of old) {
    const next = fresh.get(group(s));
    if (next) {
      out.push(...next.splice(0));
    } else if (!replaced.has(s.id)) out.push(s);
  }
  return [...out, ...[...fresh.values()].flat()];
}

/** Link chia sẻ `/shorts?v=<id>` mở đúng video đó. */
export function startIndex(list: Short[], id: string | undefined): number {
  return Math.max(0, list.findIndex((s) => s.id === id));
}
