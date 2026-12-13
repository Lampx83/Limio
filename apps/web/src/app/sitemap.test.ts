import { describe, expect, it, vi } from "vitest";

const lessons = [
  { id: "hien", module: { isHidden: false, course: { slug: "k" } } },
  { id: "trong-module-an", module: { isHidden: true, course: { slug: "k" } } },
];

vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn }));
vi.mock("@feedbackme/db", () => ({
  prisma: {
    course: { findMany: async () => [{ slug: "k", publicAccess: true, updatedAt: new Date(), publishedAt: new Date() }] },
    // lọc theo đúng điều kiện được truyền vào, như Prisma sẽ làm
    lesson: {
      findMany: async ({ where }: { where: { module: { isHidden?: boolean } } }) =>
        lessons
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
});
