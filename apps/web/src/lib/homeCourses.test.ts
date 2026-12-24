import { describe, expect, it, vi } from "vitest";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn }));
vi.mock("@feedbackme/db", () => ({ prisma: { course: { findMany } } }));

import { getHomeCourses } from "./homeCourses";

describe("khoá ở trang chủ", () => {
  it("chỉ khoá đang mở trên máy chủ này; thiếu ảnh riêng thì lấy ảnh bìa khoá", async () => {
    findMany.mockResolvedValue([{ slug: "hsk-1-goc", coverUrl: "/bia.png" }, { slug: "english-idioms", coverUrl: null }]);
    const got = await getHomeCourses();
    expect(got.map((c) => [c.slug, c.href])).toEqual([["english-idioms", "/english-idioms"], ["hsk-1-goc", "/hsk"]]);
    expect(got[0]!.image).toMatch(/^\/brand\/idioms\//);
    expect(got[1]!.image).toBe("/bia.png");
  });
  it("cơ sở dữ liệu lỗi thì rỗng, không ném lỗi ra trang", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    findMany.mockRejectedValue(new Error("down"));
    expect(await getHomeCourses()).toEqual([]);
  });
});
