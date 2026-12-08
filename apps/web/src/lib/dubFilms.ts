/**
 * Phim nhà Rosie mở lồng tiếng (/dub/<khoá>). Làm thử một phim (thầy duyệt 08/12/2026: «Làm thử một phim»); thêm phim là thêm
 * một dòng ở đây. Phim và phụ đề là tệp đã có trong bài học, phụ đề .vtt mang mốc thời gian từng câu.
 *
 * Câu nào học viên đọc: mọi câu thoại của nhân vật. Hai loại câu của người dẫn không lồng: câu đọc tên thành ngữ (đúng bằng
 * `idiom`) và câu mở nghĩa ở cuối («couch potato: A lazy TV watcher»). Xem `isNarratorLine`.
 */
export type DubFilm = {
  key: string;
  idiom: string;
  courseSlug: string;
  /** Trang bài có phim, để nút quay lại. */
  backHref: string;
  video: string;
  vtt: string;
  /** Ảnh chờ. Bỏ trống thì hiện khung đầu của phim (phim tải trọn trước nên khung đầu có ngay). Đừng dùng tranh mực cũ: khác phong cách phim nhà Rosie. */
  poster?: string;
};

export const DUB_FILMS: DubFilm[] = [
  {
    key: "couch-potato",
    idiom: "couch potato",
    courseSlug: "english-idioms",
    backHref: "/english-idioms",
    video: "/api/lesson-media/videos/10a531c0-b1c1-4883-a65c-164e7c3e189c-1796385297711-12e059a01f86e6d1.mp4",
    vtt: "/api/lesson-media/transcripts/10a531c0-b1c1-4883-a65c-164e7c3e189c-1796371035938-860ed6cc0d9d59be.vtt",
  },
];

export function findDubFilm(key: string): DubFilm | null {
  return DUB_FILMS.find((f) => f.key === key) ?? null;
}

export const dubFilmPath = (key: string) => `/dub/${key}`;

export type DubCue = { start: number; end: number; text: string };

/** Đọc WebVTT tối giản: chỉ mốc «hh:mm:ss.mmm --> hh:mm:ss.mmm» và các dòng chữ sau nó. */
export function parseVtt(src: string): DubCue[] {
  const toSec = (t: string) => {
    const p = t.trim().split(":").map(Number);
    return p.reduce((acc, v) => acc * 60 + v, 0);
  };
  const cues: DubCue[] = [];
  for (const block of src.replace(/\r/g, "").split(/\n\s*\n/)) {
    const lines = block.split("\n").filter((l) => l.trim());
    const i = lines.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const [a, b] = lines[i]!.split("-->");
    const start = toSec(a!);
    const end = toSec(b!.trim().split(/\s+/)[0]!);
    const text = lines.slice(i + 1).join(" ").replace(/<[^>]+>/g, "").trim();
    if (text && Number.isFinite(start) && Number.isFinite(end) && end > start) cues.push({ start, end, text });
  }
  return cues;
}

export function isNarratorLine(text: string, idiom: string): boolean {
  const t = text.trim().toLowerCase().replace(/[.!?]+$/, "");
  const id = idiom.toLowerCase();
  return t === id || t.startsWith(`${id}:`);
}
