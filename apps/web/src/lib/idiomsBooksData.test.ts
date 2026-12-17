import { beforeEach, describe, expect, it, vi } from "vitest";
import { idiomsBookLessons } from "./idiomsBooks";

const m = vi.hoisted(() => ({ lessons: vi.fn(), items: vi.fn() }));
vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn }));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
vi.mock("@feedbackme/db", () => ({ prisma: { lesson: { findMany: m.lessons }, contentItem: { findMany: m.items } } }));

import { getIdiomsBook } from "./idiomsBooksData";

const html = (anchors: string[]) =>
  anchors.map((a) => `<h3 id="${a}">1. ${a.replace(/^muc-\d+-/, "").replace(/-/g, " ")}</h3><p data-ipa="1">/x/</p><p><strong>x</strong> — nghĩa của ${a}.</p><p><strong>Examples</strong></p><ul><li>Ví dụ ${a}.</li></ul>`).join("");

describe("getIdiomsBook", () => {
  const refs = idiomsBookLessons(2);
  beforeEach(() => {
    m.lessons.mockReset();
    m.items.mockReset();
  });

  it("ghép bài + nội dung thành Book: cụm theo thứ tự trong bài, ngày sửa Book là ngày mới nhất của các bài", async () => {
    m.lessons.mockResolvedValue([
      { id: refs[0]!.lessonId, title: "Lesson 6 · A", updatedAt: new Date("2026-12-10T00:00:00Z") },
      { id: refs[1]!.lessonId, title: "Lesson 7 · B", updatedAt: new Date("2026-12-12T00:00:00Z") },
    ]);
    m.items.mockResolvedValue([
      { lessonId: refs[0]!.lessonId, payload: { html: html(refs[0]!.anchors) } },
      { lessonId: refs[1]!.lessonId, payload: { html: html(refs[1]!.anchors) } },
    ]);
    const b = (await getIdiomsBook(2))!;
    expect(b.title).toBe("Out and About");
    expect(b.lessons.map((l) => l.lesson)).toEqual([6, 7]);
    expect(b.lessons[0]!.idioms.map((i) => i.anchor)).toEqual(refs[0]!.anchors);
    expect(b.updatedAt).toBe("2026-12-12T00:00:00.000Z");
  });

  it("chỉ hỏi bài đã đăng, không ẩn của khoá English Idioms", async () => {
    m.lessons.mockResolvedValue([]);
    m.items.mockResolvedValue([]);
    await getIdiomsBook(2);
    expect(m.lessons.mock.calls[0]![0].where).toMatchObject({ isHidden: false, module: { isHidden: false, course: { slug: "english-idioms", status: "published" } } });
  });

  it("bài chưa đăng/ẩn hoặc chưa có cụm nào thì bỏ qua; không còn bài nào thì không có Book", async () => {
    m.lessons.mockResolvedValue([{ id: refs[0]!.lessonId, title: "Lesson 6", updatedAt: new Date() }]);
    m.items.mockResolvedValue([{ lessonId: refs[0]!.lessonId, payload: { html: "<p>chưa có cụm</p>" } }]);
    expect(await getIdiomsBook(2)).toBeNull();
    expect(await getIdiomsBook(99)).toBeNull();
  });
});
