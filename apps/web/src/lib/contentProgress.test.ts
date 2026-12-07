import { describe, expect, it } from "vitest";
import { buildBooks, partOf, ranges, statsFor, type Group, type Project } from "./contentProgress";

const grp = (id: string, title: string, cols: string[], rows: [string, ...("done" | "partial" | "todo" | "na")[]][]): Group => ({
  id,
  title,
  columns: cols.map((label, i) => ({ key: `c${i}`, label })),
  rows: rows.map(([label, ...st]) => ({ label, cells: Object.fromEntries(st.map((s, i) => [`c${i}`, { state: s }])) })),
});

const hsk13 = (updatedAt: string): Project => ({
  id: updatedAt.endsWith("5Z") ? "hsk123" : "hsk-a-13",
  title: "HSK 1–3 (chạy tự động trên server)",
  updatedAt,
  stats: [
    { label: "HSK 2: chủ đề đã viết", value: "12/12" },
    { label: "HSK 3: chủ đề đã viết", value: "12/12" },
    { label: "Chủ đề đã lên Limio", value: "15/45" },
  ],
  groups: [
    grp("framework", "Khung theo cấp", ["Mạch truyện"], [["HSK 1", "done"], ["HSK 2", "done"], ["HSK 3", "partial"]]),
    grp("units-1", "HSK 1: từng Chủ đề", ["Soạn bài", "Ảnh cảnh + từ vựng", "Phim bài khoá (LTX)", "Lên Limio"], [["1. 你好", "done", "done", "partial", "done"]]),
    grp("units-2", "HSK 2: từng Chủ đề", ["Soạn bài", "Ảnh"], [["1. 开学", "done", "todo"]]),
    grp("units-3", "HSK 3: từng Chủ đề", ["Soạn bài", "Ảnh"], [["1. 开学", "todo", "todo"]]),
  ],
});

const hskGoc: Project = {
  id: "hsk-goc",
  title: "Khoá HSK bản gốc Limio · cấp 4–9",
  updatedAt: "2026-11-24T07:03:32Z",
  groups: [
    grp("framework", "Khung theo cấp", ["Mạch truyện"], [["HSK 4", "done"], ["HSK 5", "done"]]),
    grp("units-4", "HSK 4: từng Chủ đề", ["Soạn bài", "Lời nhắc ảnh", "Ảnh", "Âm thanh"], [["1. 搬进新家", "done", "done", "done", "todo"]]),
    grp("units-5", "HSK 5: từng Chủ đề", ["Đề cương", "Ảnh"], [["1. 搬进", "done", "todo"]]),
  ],
};

const english: Project = {
  id: "english-idioms",
  title: "English Idioms · Book 1",
  updatedAt: "2026-12-07T14:54:25Z",
  stats: [{ label: "Book 1 hoàn thành", value: "8%" }],
  groups: [
    grp("bai", "Book 1: từng bài", ["Khung hình", "Clip", "Ráp phim", "Lên web", "Sách lật"], [["Bài 1", "done", "partial", "todo", "todo", "done"]]),
    grp("phim", "Book 1: từng phim", ["Cảnh 1: ảnh", "Cảnh 1: clip"], [["1 · practice", "done", "todo"]]),
  ],
};

const vietnamese: Project = {
  id: "vietnamese-idioms",
  title: "Vietnamese Idioms · Book 1",
  updatedAt: "2026-12-07T13:55:00Z",
  progress: [
    { label: "Mốc 3b: kịch bản phim 30 × 4 cảnh", done: 30, total: 30 },
    { label: "Phim: khung hình 30×4", done: 4, total: 120 },
    { label: "Phim dựng bằng CPU (tràn khung 16:9)", done: 1, total: 30 },
    { label: "Sách lật Book 1", done: 1, total: 1 },
    { label: "Cả khoá: số Book đã có nội dung (mục tiêu 12)", done: 1, total: 12 },
  ],
};

describe("partOf", () => {
  it("xếp công đoạn vào đúng phần của Book", () => {
    expect(partOf("Lời nhắc ảnh")).toBe("bai");
    expect(partOf("Mốc 3b: kịch bản phim 30 × 4 cảnh")).toBe("bai");
    expect(partOf("Phim: khung hình 30×4")).toBe("anh");
    expect(partOf("Cảnh 3: ảnh")).toBe("anh");
    expect(partOf("Cảnh 3: clip")).toBe("phim");
    expect(partOf("Ráp phim")).toBe("phim");
    expect(partOf("Phim bài khoá (LTX)")).toBe("phim");
    expect(partOf("Lên Limio")).toBe("web");
    expect(partOf("Sách lật Book 1")).toBe("sach");
    expect(partOf("Âm thanh")).toBe("am");
    expect(partOf("Bài hát Book 1 (lời, nhạc, karaoke)")).toBe("khac");
    expect(partOf("AR trong sách")).toBe("khac");
    expect(partOf("Soạn bài")).toBe("bai");
  });
});

describe("buildBooks", () => {
  const { families, others } = buildBooks([hsk13("2026-12-07T15:03:04Z"), hsk13("2026-12-07T15:03:25Z"), hskGoc, english, vietnamese]);
  const fam = (id: string) => families.find((f) => f.family.id === id)!;

  it("gộp HSK 1–3 và 4–9 thành một họ HSK, mỗi cấp một Book, bỏ dự án trùng", () => {
    const hsk = fam("hsk");
    expect(hsk.books.map((b) => b.label)).toEqual(["HSK 1", "HSK 2", "HSK 3", "HSK 4", "HSK 5"]);
    expect(hsk.notStarted).toEqual([6, 7, 8, 9]);
    expect(hsk.books[0]!.project.id).toBe("hsk123"); // dự án cập nhật sau thắng
    expect(others).toEqual([]);
  });

  it("Book HSK mang hàng khung của đúng cấp đó", () => {
    const hsk4 = fam("hsk").books.find((b) => b.number === 4)!;
    expect(hsk4.groups.map((g) => g.id)).toEqual(["framework", "units-4"]);
    expect(hsk4.groups[0]!.rows.map((r) => r.label)).toEqual(["HSK 4"]);
    expect(hsk4.parts.bai).toEqual({ done: 3, partial: 0, total: 3 }); // Mạch truyện + Soạn bài + Lời nhắc ảnh
    expect(hsk4.parts.am).toEqual({ done: 0, partial: 0, total: 1 });
  });

  it("English Idioms: Book 1 lấy % của chính dự án, Book 2–33 chưa bắt đầu", () => {
    const en = fam("english-idioms");
    expect(en.books.map((b) => b.number)).toEqual([1]);
    expect(en.books[0]!.pct).toBe(8);
    expect(en.notStarted).toHaveLength(32);
    expect(en.books[0]!.parts.anh).toEqual({ done: 2, partial: 0, total: 2 });
    expect(en.books[0]!.parts.phim).toEqual({ done: 0, partial: 1, total: 3 });
  });

  it("Vietnamese Idioms: đếm theo công đoạn, bỏ mục cả khoá", () => {
    const vi = fam("vietnamese-idioms").books[0]!;
    expect(vi.parts.anh).toEqual({ done: 4, partial: 0, total: 120 });
    expect(vi.parts.phim).toEqual({ done: 1, partial: 0, total: 30 });
    expect(vi.progress.some((it) => /cả khoá/i.test(it.label))).toBe(false);
    // trung bình 4 phần: bài 1, ảnh 4/120, phim 1/30, sách 1
    expect(vi.pct).toBe(Math.round((100 * (1 + 4 / 120 + 1 / 30 + 1)) / 4));
    expect(fam("vietnamese-idioms").notStarted).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it("ô số liệu HSK chỉ giữ ô của đúng cấp", () => {
    const hsk2 = fam("hsk").books.find((b) => b.number === 2)!;
    expect(statsFor(hsk2).map((s) => s.label)).toEqual(["HSK 2: chủ đề đã viết", "Chủ đề đã lên Limio"]);
  });

  it("dự án lạ vẫn hiện riêng", () => {
    const r = buildBooks([{ id: "pds", title: "Programming for Data Science", updatedAt: "2026-12-01T00:00:00Z" }]);
    expect(r.others.map((p) => p.id)).toEqual(["pds"]);
  });
});

describe("ranges", () => {
  it("rút gọn dãy số", () => {
    expect(ranges([2, 3, 4, 7, 9, 10])).toBe("2–4, 7, 9–10");
    expect(ranges([])).toBe("");
  });
});
