import { describe, expect, it, vi } from "vitest";
import { idiomsBookLessons } from "@/lib/idiomsBooks";

const BOOK2_LESSON = idiomsBookLessons(2)[0]!;
const lessons = [
  { id: "hien", module: { isHidden: false, course: { slug: "k" } } },
  { id: "trong-module-an", module: { isHidden: true, course: { slug: "k" } } },
  // bài đầu của Book 2 English Idioms: khách đọc được qua /english-idioms/book-2
  { id: BOOK2_LESSON.lessonId, module: { isHidden: false, course: { slug: "english-idioms" } } },
];

vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn }));
vi.mock("@feedbackme/db", () => ({
  prisma: {
    course: { findMany: async () => [{ slug: "thu", title: "[TEST] Khoá thử", description: "Mô tả đủ dài để không bị coi là khoá mỏng vì thiếu chữ." }, { slug: "k", title: "K", description: "Mô tả đủ dài để không bị coi là khoá mỏng vì thiếu chữ.", publicAccess: true, updatedAt: new Date(), publishedAt: new Date() }] },
    // lọc theo đúng điều kiện được truyền vào, như Prisma sẽ làm
    lesson: {
      findMany: async ({ where }: { where: { id?: { in: string[] }; module: { isHidden?: boolean } } }) =>
        lessons
          .filter((l) => !where.id || where.id.in.includes(l.id))
          .filter((l) => where.module.isHidden === undefined || l.module.isHidden === where.module.isHidden)
          .map((l) => ({ id: l.id, updatedAt: new Date(), module: l.module })),
    },
  },
}));

import sitemap from "./sitemap";

describe("sitemap", () => {
  it("không liệt kê bài nằm trong module ẩn (khách mở vào chỉ thấy trang trống)", async () => {
    const urls = (await sitemap()).map((r) => r.url);
    expect(urls.some((u) => u.endsWith("/learn/k/lessons/hien"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/learn/k/lessons/trong-module-an"))).toBe(false);
  });

  it("liệt kê trang Book và từng thành ngữ English Idioms có bài đọc được, kèm ngày sửa thật của bài", async () => {
    const rows = await sitemap();
    const book = rows.find((r) => r.url.endsWith("/english-idioms/book-2"));
    expect(book).toBeDefined();
    expect(book!.lastModified).toBeInstanceOf(Date);
    const idioms = rows.filter((r) => /\/english-idioms\/book-2\/[a-z0-9-]+$/.test(r.url));
    expect(idioms).toHaveLength(BOOK2_LESSON.anchors.length);
    // Book khác không có bài đọc được thì không có URL nào (không khai link hỏng)
    expect(rows.some((r) => r.url.endsWith("/english-idioms/book-3"))).toBe(false);
  });

  it("khoá thử không có trong sitemap", async () => {
    const urls = (await sitemap()).map((r) => r.url);
    expect(urls.some((u) => u.endsWith("/catalog/k"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/catalog/thu"))).toBe(false);
  });

  it("không đưa sách lật /read/… (cần đăng nhập)", async () => {
    expect((await sitemap()).some((r) => r.url.includes("/read/"))).toBe(false);
  });
});
