import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ItemExplorer } from "./Items";
import type { CourseSummary, Word } from "./loadMaterials";

const lesson = (id: string, title: string) => ({ lessonId: id, lessonTitle: title, moduleTitle: "M", courseSlug: "hsk-1-goc", courseTitle: "HSK 1", moduleOrder: 1, lessonOrder: 1, has: {} });
const book = { n: 1, label: "HSK 1", lessons: [lesson("l1", "Bài 1"), lesson("l2", "Bài 2")] };
const course = { key: "hsk", profile: { key: "hsk", unit: "từ" }, books: [book] } as unknown as CourseSummary;
const words = new Map<string, Word[]>([
  ["l1", [{ term: "你好", reading: "nǐ hǎo", meaning: "xin chào", example: "你好！", audioUrl: "/a.mp3" }]],
  ["l2", []],
]);

describe("trang mỗi từ có gì", () => {
  const html = renderToStaticMarkup(<ItemExplorer course={course} book={book as never} words={words} lessonId="l1" parts={[{ type: "richtext", count: 2 }, { type: "video", count: 1 }]} />);

  it("ghi số mục của cả Book và thứ chưa mục nào có", () => {
    expect(html).toContain("Cả Book này có 1 từ");
    expect(html).toContain("chưa có mục nào");
  });

  it("mỗi mục một thẻ: có tiếng đọc thì ra trình phát, thiếu thì ghi chưa có", () => {
    expect(html).toContain("你好");
    expect(html).toContain('<audio controls="" preload="none" src="/a.mp3"');
    expect(html).toContain("chưa có");
  });

  it("thứ dùng chung cả bài ghi riêng", () => {
    expect(html).toContain("Dùng chung cả bài");
    expect(html).toContain("Bài đọc (2)");
    expect(html).toContain("Video");
  });

  it("bài không có mục thì ghi rõ, và Book không có mục nào thì báo", () => {
    expect(html).toContain("chưa có từ");
    const empty = renderToStaticMarkup(<ItemExplorer course={course} book={book as never} words={new Map()} parts={[]} />);
    expect(empty).toContain("chưa có từ nào trên web");
  });
});

describe("một khuôn cho mọi khoá", () => {
  const html = renderToStaticMarkup(<ItemExplorer course={course} book={book as never} words={words} lessonId="l1" parts={[]} />);

  it("thẻ mục chỉ liệt kê những thứ giáo trình có dùng, thứ không dùng không bị tính là thiếu", () => {
    expect(html).toContain("<dt class=\"text-muted\">Phiên âm</dt>");
    expect(html).not.toContain("<dt class=\"text-muted\">Hình</dt>");
    expect(html).toContain("1 từ, đủ cả");
  });
});

describe("một trang thay hai tab", () => {
  const html = renderToStaticMarkup(<ItemExplorer course={course} book={book as never} words={words} lessonId="l1" parts={[]} />);

  it("mỗi bài ở cột chọn bài có chấm có/chưa có từng thứ, thay cho tab «Mỗi bài có gì»", () => {
    expect(html).toContain("Bài 1 · Video");
    expect(html).toContain("Bài 2 · Bài đọc");
  });

  it("không còn nhắc tới tab «Mỗi bài có gì»", () => {
    const empty = renderToStaticMarkup(<ItemExplorer course={course} book={book as never} words={new Map()} parts={[]} />);
    expect(empty).not.toContain("Mỗi bài có gì");
  });
});

