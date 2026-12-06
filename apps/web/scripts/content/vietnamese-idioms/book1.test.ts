import { describe, expect, it } from "vitest";
import book from "./book1.json";
import cast from "./nhan-vat.json";

// Dữ liệu Book 1 của khoá Vietnamese Idioms (giả định tạm, chờ thầy chốt). Các luật dưới đây là luật cứng của thầy:
// không bịa nguồn gốc, tối đa 8 nhân vật, không đề tài nhạy cảm đã loại.
const idioms = book.idioms;

describe("Book 1: 30 thành ngữ", () => {
  it("5 bài × 6 thành ngữ, số thứ tự 1..30, không trùng", () => {
    expect(idioms).toHaveLength(30);
    expect(idioms.map((i) => i.n)).toEqual(Array.from({ length: 30 }, (_, k) => k + 1));
    expect(new Set(idioms.map((i) => i.idiom.toLowerCase())).size).toBe(30);
    for (let l = 1; l <= 5; l++) expect(idioms.filter((i) => i.lesson === l)).toHaveLength(6);
  });

  it("mục nào cũng có nghĩa tiếng Việt, tiếng Anh, nghĩa đen và độ chắc A hoặc B", () => {
    for (const i of idioms) {
      expect(i.meaning_vi.length, i.idiom).toBeGreaterThan(5);
      expect(i.meaning_en.length, i.idiom).toBeGreaterThan(5);
      expect(i.literal_vi.length, i.idiom).toBeGreaterThan(5);
      expect(["A", "B"], i.idiom).toContain(i.confidence);
      expect(["TN", "TgN"], i.idiom).toContain(i.type);
    }
  });

  it("chưa mục nào được ghi là đã xác minh nguồn gốc (không bịa)", () => {
    for (const i of idioms) expect(["khong_ro", "chua_xac_minh"], i.idiom).toContain(i.source.status);
  });

  it("không có thành ngữ nằm trong danh sách đã loại", () => {
    const loai = ["biển đông", "dã tràng", "chuột sa chĩnh gạo", "mèo mả gà đồng", "điếc không sợ súng", "thầy bói xem voi", "treo đầu dê", "giết gà dọa khỉ", "trọng nam khinh nữ"];
    for (const i of idioms) for (const x of loai) expect(i.idiom.toLowerCase(), i.idiom).not.toContain(x);
  });
});

describe("dàn nhân vật", () => {
  it("tối đa 8 nhân vật, id không trùng, đủ hồ sơ", () => {
    const nv = cast.nhan_vat;
    expect(nv.length).toBeLessThanOrEqual(8);
    expect(new Set(nv.map((n) => n.id)).size).toBe(nv.length);
    for (const n of nv) {
      expect(n.ten, n.id).toBeTruthy();
      expect(n.tuoi, n.id).toBeTruthy();
      expect(n.look.length, n.id).toBeGreaterThan(40);
      expect(n.vat_dung.length, n.id).toBeGreaterThan(0);
    }
  });

  it("mô tả vẽ không xin chữ trong hình", () => {
    for (const n of cast.nhan_vat) expect(n.look.toLowerCase(), n.id).not.toMatch(/\b(text|logo|sign reading|lettering)\b/);
  });
});
