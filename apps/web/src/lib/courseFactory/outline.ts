/** Dàn bài của một khoá đang tạo: làm sạch thứ AI hay trình duyệt gửi về, và lời nhắc cho AI. Hàm thuần. */

export type Chapter = { title: string; lessons: string[] };
export type CourseOutline = { chapters: Chapter[] };

const MAX_CHAPTERS = 30;
const MAX_LESSONS = 40;
const MAX_TITLE = 200;
/** Số chữ tài liệu AI đọc trong một lần; dài hơn thì chia khúc đọc song song (writer.ts, digestSource). */
export const SOURCE_LIMIT = 30_000;

/** Trang tự đánh số, nên bỏ «Chương 1.», «Bài 2:» AI hay thêm vào đầu tên. */
const NUMBERING = /^(chương|bài|phần|chapter|lesson|unit)\s*(\d+|[IVXLC]+)\s*[.:)\-–—]\s*/i;

function title(raw: unknown): string {
  return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().replace(NUMBERING, "").slice(0, MAX_TITLE).trim() : "";
}

export function cleanOutline(raw: unknown): CourseOutline {
  const list = (raw as { chapters?: unknown } | null)?.chapters;
  if (!Array.isArray(list)) return { chapters: [] };
  const chapters = list.flatMap((c: unknown): Chapter[] => {
    const chapter = c as { title?: unknown; lessons?: unknown } | null;
    const name = title(chapter?.title);
    const lessons = Array.isArray(chapter?.lessons) ? chapter.lessons.map(title).filter(Boolean).slice(0, MAX_LESSONS) : [];
    return name && lessons.length ? [{ title: name, lessons }] : [];
  });
  return { chapters: chapters.slice(0, MAX_CHAPTERS) };
}

export const lessonCount = (outline: CourseOutline) => outline.chapters.reduce((n, c) => n + c.lessons.length, 0);

export type OutlineInput = {
  title: string;
  brief: string;
  source?: string | null;
  /** dàn bài đang có, khi soạn lại theo yêu cầu */
  current?: CourseOutline | null;
  request?: string;
};

export function outlinePrompt({ title: name, brief, source, current, request }: OutlineInput): string {
  const parts = [`Tên khoá: ${name}`, `Dạy cái gì, cho ai:\n${brief}`];
  if (source) parts.push(`Tài liệu của giảng viên (bám theo thứ tự và phạm vi trong này):\n"""\n${source.slice(0, SOURCE_LIMIT)}\n"""`);
  if (current?.chapters.length) {
    parts.push(
      `Dàn bài đang có:\n${current.chapters.map((c, i) => `${i + 1}. ${c.title}\n${c.lessons.map((l) => `   - ${l}`).join("\n")}`).join("\n")}`,
    );
  }
  if (request?.trim()) parts.push(`Giảng viên muốn sửa: ${request.trim().slice(0, 2000)}`);
  parts.push("Soạn dàn bài. Trả JSON.");
  return parts.join("\n\n");
}
