import { describe, expect, it } from "vitest";
import { cleanOutline, lessonCount, outlinePrompt, SOURCE_LIMIT } from "./outline";

describe("cleanOutline", () => {
  it("bỏ số thứ tự AI tự thêm, bỏ mục rỗng và chương không có bài", () => {
    const outline = cleanOutline({
      chapters: [
        { title: "Chương 1. Biến cố", lessons: ["Bài 1: Phép thử", "  ", "Bài 2 - Công thức Bayes"] },
        { title: "Chương trống", lessons: [] },
        { title: "  ", lessons: ["Bài lạc"] },
      ],
    });
    expect(outline.chapters).toEqual([{ title: "Biến cố", lessons: ["Phép thử", "Công thức Bayes"] }]);
    expect(lessonCount(outline)).toBe(2);
  });

  it("giữ tên có chữ «Bài» thật và cắt tên quá dài", () => {
    const outline = cleanOutline({ chapters: [{ title: "Bài toán vận tải", lessons: ["x".repeat(500)] }] });
    expect(outline.chapters[0]?.title).toBe("Bài toán vận tải");
    expect(outline.chapters[0]?.lessons[0]).toHaveLength(200);
  });

  it("dữ liệu bậy thì thành dàn bài rỗng, không ném lỗi", () => {
    for (const raw of [null, "abc", { chapters: "x" }, { chapters: [null, 3] }]) {
      expect(cleanOutline(raw)).toEqual({ chapters: [] });
    }
  });
});

describe("outlinePrompt", () => {
  it("đưa tên, mô tả, tài liệu và yêu cầu sửa vào lời nhắc", () => {
    const prompt = outlinePrompt({
      title: "Xác suất cơ bản",
      brief: "Sinh viên năm 2",
      source: "Chương 1 trong đề cương",
      current: { chapters: [{ title: "Biến cố", lessons: ["Phép thử"] }] },
      request: "thêm bài ôn",
    });
    for (const part of ["Xác suất cơ bản", "Sinh viên năm 2", "Chương 1 trong đề cương", "Phép thử", "thêm bài ôn"]) {
      expect(prompt).toContain(part);
    }
  });

  it("cắt tài liệu dài cho vừa mô hình", () => {
    const prompt = outlinePrompt({ title: "t", brief: "b", source: "a".repeat(SOURCE_LIMIT + 5000) });
    expect(prompt.length).toBeLessThan(SOURCE_LIMIT + 1000);
  });
});
