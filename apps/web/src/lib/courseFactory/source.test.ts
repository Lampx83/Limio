import { describe, expect, it } from "vitest";
import { SOURCE_LIMIT } from "./outline";
import { longSourceParts, pickSource, splitSource } from "./source";

const filler = (topic: string, n: number) =>
  Array.from({ length: n }, (_, i) => `Đoạn ${i} nói về ${topic}, giải thích từng ý và nêu thêm vài nhận xét chung để người đọc theo kịp.`).join("\n\n");

describe("splitSource", () => {
  it("không mất chữ nào và không khúc nào quá cỡ", () => {
    const text = `${filler("biến cố", 40)}\n\n${"x".repeat(900)} ${"chữ ".repeat(800)}`;
    const pieces = splitSource(text, 1000);
    expect(Math.max(...pieces.map((p) => p.length))).toBeLessThanOrEqual(1000);
    expect(pieces.join("").replace(/\s/g, "")).toBe(text.replace(/\s/g, ""));
  });
});

describe("pickSource", () => {
  const book = [
    filler("lịch sử môn học", 150),
    filler("biến cố và phép thử", 150),
    "Định lý Bayes cho phép cập nhật xác suất khi có bằng chứng mới. Ví dụ xét nghiệm bệnh hiếm.",
    filler("phân phối chuẩn", 150),
  ].join("\n\n");

  it("tài liệu ngắn thì đưa nguyên", () => {
    expect(pickSource("ngắn", { lesson: "x", chapter: "y", position: 0 })).toBe("ngắn");
  });

  it("lấy được đoạn đúng chủ đề ở giữa cuốn dài, trong giới hạn", () => {
    const picked = pickSource(book, { lesson: "Định lý Bayes", chapter: "Xác suất có điều kiện", position: 0.6 }, 8000);
    expect(picked).toContain("cập nhật xác suất khi có bằng chứng mới");
    expect(picked.length).toBeLessThanOrEqual(8000);
  });

  it("tên bài không khớp chữ nào thì lấy theo vị trí của bài trong khoá", () => {
    const at = (position: number) => pickSource(book, { lesson: "Zzz", chapter: "Qqq", position }, 6000);
    expect(at(0)).toContain("lịch sử môn học");
    expect(at(1)).toContain("phân phối chuẩn");
  });
});

describe("longSourceParts", () => {
  it("vừa một lần đọc thì không chia; dài hơn thì chia hết cả cuốn", () => {
    expect(longSourceParts("ngắn")).toEqual([]);
    const text = filler("phân phối", 900);
    const parts = longSourceParts(text);
    expect(parts.length).toBe(Math.ceil(text.length / SOURCE_LIMIT));
    expect(parts.at(-1)).toContain("Đoạn 899");
  });
});
