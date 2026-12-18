import { pictureBelow } from "./arrange";

/** Đặt video tiếng Anh vào một bài English Idioms (hàm thuần): mỗi mục thành ngữ một Video nhà Rosie thay tranh, video mở bài ở đầu bài. */
export type Film = { key: string; idiom: string; url: string; track: string; poster: string };

const decode = (s: string) => s.replace(/&#39;|&#x27;|&apos;|’/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const plain = (s: string) => decode(s).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().toLowerCase();
// khung đang hiện ở đầu mục: video đã gắn lượt trước, hoặc tranh
const SHOWN = /<video [^>]*data-watch-key="[^"]*"[\s\S]*?<\/video>|<img src="[^"]+"[^>]*>/;

const WORDS: Record<number, string> = { 4: "four", 6: "six" };
/** Mã phim 600+n là «Lesson n» của khoá sau lần xếp bài dễ lên trước; 500+n là số của đề cương 6 thành ngữ trước đó. */
export const lessonNumber = (code: number) => (code >= 600 ? code - 600 : code >= 500 ? code - 500 : code);

/** Một mục thành ngữ (từ `<h3 id="muc-n-` tới hết mục) sau khi thay tranh hoặc video đang hiện bằng video của phim. */
function withPlayer(part: string, film: Film, k: number, allowBare: boolean): string {
  const heading = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(part)?.[1] ?? "";
  const name = plain(heading).replace(/^\d+\.\s*/, "");
  if (name !== plain(film.idiom)) throw new Error(`mục ${k + 1}: tiêu đề «${name}» không phải «${film.idiom}»`);
  const next = part.indexOf("<h2");                       // không lấy nhầm tranh của phần đứng sau mục cuối
  const found = SHOWN.exec(next < 0 ? part : part.slice(0, next));
  const picture = found ? (/data-picture="([^"]+)"/.exec(found[0]) ?? /<img src="([^"]+)"/.exec(found[0]))?.[1] : allowBare ? film.poster : undefined;
  if (!picture) throw new Error(`mục ${k + 1}: không còn tranh để thay`);
  // data-watch-key: phải xem đủ mọi video mới hoàn thành bài; data-picture giữ tranh vẽ cho bài tập (như Bài 1)
  const player =
    `<video controls playsinline preload="none" poster="${film.poster}" data-watch-key="${film.key}" data-picture="${picture}" src="${film.url}" ` +
    `style="width:100%;max-width:52rem;aspect-ratio:16/9;background:#000;border-radius:.6rem;display:block;margin-inline:auto">` +
    `<track kind="captions" src="${film.track}" srclang="en" label="English"></video>`;
  const title = part.indexOf("</h3>") + "</h3>".length;
  return found
    ? part.slice(0, found.index) + player + part.slice(found.index + found[0].length)
    : `${part.slice(0, title)}<figure style="margin:1rem 0">${player}</figure>${part.slice(title)}`;
}

/** Mục thành ngữ số `n` (từ tiêu đề `muc-n-` tới tiêu đề kế tiếp) đã có thanh phát âm chưa. */
export function sectionHasAudio(html: string, n: number): boolean {
  const start = html.search(new RegExp(`<h3[^>]*id="muc-${n}-`));
  if (start < 0) return false;
  const rest = html.slice(start + 3);
  const end = rest.search(/<h[23]\b/);
  return /<audio\b/.test(end < 0 ? rest : rest.slice(0, end));
}

const sections = (html: string) => html.split(/(?=<h3 id="muc-\d-)/);

/** `allowBare`: mục chưa có tranh thì chèn video ngay dưới tiêu đề và lấy ảnh bìa video làm tranh (bài mới, ảnh còn đang sinh). */
export function placeVideos(html: string, films: Film[], { allowBare = false } = {}): string {
  const parts = sections(html);
  if (!WORDS[films.length] || parts.length !== films.length + 1) throw new Error(`bài phải có đủ mỗi mục thành ngữ một video: ${parts.length - 1} mục, ${films.length} video`);
  films.forEach((film, k) => { parts[k + 1] = withPlayer(parts[k + 1]!, film, k, allowBare); });
  return parts.join("");
}

/**
 * Đặt video cho MỘT PHẦN thành ngữ của bài (Book 2 trở đi: thành ngữ nào đủ khung đạt thì có video, còn lại giữ tranh), ghép theo tên thành ngữ.
 * Thành ngữ không thấy trong bài thì ghi vào `missing` chứ không dừng cả bài. Chạy lại thì thay video đang có, tranh bài tập vẫn giữ.
 */
export function placeSome(html: string, films: Film[]): { html: string; placed: string[]; missing: string[] } {
  const parts = sections(html);
  const names = parts.map((part, k) => (k === 0 ? "" : plain(/<h3[^>]*>([\s\S]*?)<\/h3>/.exec(part)?.[1] ?? "").replace(/^\d+\.\s*/, "")));
  const placed: string[] = [], missing: string[] = [];
  for (const film of films) {
    const at = names.indexOf(plain(film.idiom));
    if (at < 1) { missing.push(`«${film.idiom}» không có mục nào trong bài`); continue; }
    parts[at] = withPlayer(parts[at]!, film, at - 1, true);
    placed.push(film.key);
  }
  return { html: pictureBelow(parts.join("")).html, placed, missing };     // phim ở trên, ảnh màu nước xuống sau Examples (arrange.ts)
}

/** Tranh của một mục gắn sau video: không hiện thêm hình, chỉ làm tranh cho bài tập. `at`: chỗ ngay sau khung video. null: mục chưa có video. */
export function pictureIntoPlayer(html: string, n: number, url: string): { html: string; at: number } | null {
  const start = html.search(new RegExp(`<h3[^>]*id="muc-${n}-`));
  if (start < 0) return null;
  const rest = html.slice(start + 3);
  const next = rest.search(/<h[23][ >]/);
  const section = html.slice(start, next < 0 ? html.length : start + 3 + next);
  const video = /<video [^>]*data-watch-key="[^"]*"[\s\S]*?<\/video>(<\/figure>)?/.exec(section);
  if (!video) return null;
  const player = video[0].replace(/data-picture="[^"]*"/, () => `data-picture="${url}"`);
  const from = start + video.index;
  return { html: html.slice(0, from) + player + html.slice(from + video[0].length), at: from + player.length };
}

export function introVideo(x: { url: string; track: string; poster: string; seconds: number }, count = 4) {
  return { url: x.url, title: `Intro video: ${WORDS[count]} idioms`, posterUrl: x.poster, transcriptUrl: x.track, captionLang: "en", durationSec: Math.round(x.seconds) };
}

/** Bài nào đã có sách lật (/read/english-idioms). */
const BOOK_LESSONS = new Set([501]);

/** Tệp trong sách lật ứng với bộ video của bài: [đường dẫn trong sách, tệp trong thư mục tải về]. */
export function bookFiles(spec: { lesson: number; intro: { mp4: string; jpg: string }; films: { key: string; mp4: string; jpg: string }[] }): [string, string][] {
  if (!BOOK_LESSONS.has(spec.lesson)) return [];
  return [{ key: `intro${spec.lesson}`, ...spec.intro }, ...spec.films].flatMap((f): [string, string][] => [
    [`videos/${f.key}.mp4`, f.mp4],
    [`posters/${f.key}.jpg`, f.jpg],
  ]);
}
