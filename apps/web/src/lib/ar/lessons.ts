import { arCards, termKey, type ArCard } from "./cards";

/** Một bài có tệp nhận diện: `terms` đúng thứ tự tranh trong tệp `.mind` (xem src/lib/ar/targets.json). */
export interface ArTargetFile {
  lessonId: string;
  mind: string;
  terms: string[];
}
interface LessonContent {
  id: string;
  title: string;
  contentItems: { type: string; payload: unknown }[];
}

export function lensLessons(targets: ArTargetFile[], lessons: LessonContent[]) {
  return targets.flatMap((target) => {
    const lesson = lessons.find((l) => l.id === target.lessonId);
    if (!lesson) return [];
    const payload = (c: { payload: unknown }) => (c.payload ?? {}) as { html?: unknown; items?: unknown };
    const html = lesson.contentItems.filter((c) => c.type === "richtext").map((c) => String(payload(c).html ?? "")).join("\n");
    const vocab = lesson.contentItems.filter((c) => c.type === "vocab_list").flatMap((c) => (Array.isArray(payload(c).items) ? (payload(c).items as unknown[]) : []));
    const known = new Map(arCards(html, vocab).map((c) => [termKey(c.term), c]));
    const cards: (ArCard | null)[] = target.terms.map((term) => known.get(termKey(term)) ?? null);
    if (!cards.some(Boolean)) return [];
    // Nút chọn bài chỉ cần «Lesson 1», không cần cả tên bài.
    return [{ lessonId: lesson.id, title: lesson.title.split("·")[0]!.trim(), mind: target.mind, cards }];
  });
}
