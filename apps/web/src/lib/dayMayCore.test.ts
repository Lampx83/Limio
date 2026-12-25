import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

type Loai = "tao" | "le";
type Qua = { id: string; mau: number; dang: number; that: Loai; la?: boolean };
type DaDay = { id: string; mau: number; dang: number; nhan: Loai };

// Lõi dùng chung với widget nên là tệp trong public/, nạp như CommonJS.
const require = createRequire(import.meta.url);
const M = require(fileURLToPath(new URL("../../public/widgets/day-may-core.js", import.meta.url))) as {
  DAY: Qua[];
  THU: Qua[];
  KHAY: Qua[];
  doan(hoc: DaDay[], q: { mau: number; dang: number }): { nhan: Loai; gan: DaDay } | null;
  diem(hoc: DaDay[], thu: Qua[]): number;
};

const dungNhan = (ds: Qua[]): DaDay[] => ds.map((q) => ({ ...q, nhan: q.that }));

describe("máy học bằng cách tìm quả giống nhất", () => {
  it("chưa học quả nào thì không đoán được", () => {
    expect(M.doan([], M.THU[0]!)).toBeNull();
  });

  it("đoán theo nhãn của quả đã học giống nhất và chỉ ra quả đó", () => {
    const hoc: DaDay[] = [
      { id: "a", mau: 1, dang: 0, nhan: "tao" },
      { id: "b", mau: 0, dang: 1, nhan: "le" },
    ];
    expect(M.doan(hoc, { mau: 0.8, dang: 0.2 })).toMatchObject({ nhan: "tao", gan: { id: "a" } });
    expect(M.doan(hoc, { mau: 0.1, dang: 0.7 })).toMatchObject({ nhan: "le", gan: { id: "b" } });
  });
});

describe("bộ ảnh của hoạt động kể đúng câu chuyện dữ liệu", () => {
  const goc = dungNhan(M.DAY);

  it("bộ ảnh đầu toàn táo đỏ và lê xanh, đủ hai loại", () => {
    expect(M.DAY).toHaveLength(8);
    for (const q of M.DAY) expect(q.that === "tao" ? q.mau > 0.7 : q.mau < 0.4).toBe(true);
    expect(new Set(M.DAY.map((q) => q.that)).size).toBe(2);
  });

  it("học bộ đầu thì đoán sai đúng hai quả lạ: táo xanh và lê đỏ", () => {
    const sai = M.THU.filter((q) => M.doan(goc, q)!.nhan !== q.that);
    expect(sai.map((q) => q.id).sort()).toEqual(["thu-le-do", "thu-tao-xanh"]);
    expect(M.diem(goc, M.THU)).toBe(2);
  });

  it("dạy thêm táo xanh và lê đỏ thì đoán đúng cả bốn", () => {
    const them = M.KHAY.filter((q) => q.la);
    expect(them.length).toBeGreaterThanOrEqual(3);
    // chọn 3 quả lạ bất kỳ miễn có đủ hai loại
    for (let i = 0; i < them.length; i++)
      for (let j = i + 1; j < them.length; j++)
        for (let k = j + 1; k < them.length; k++) {
          const ba = [them[i]!, them[j]!, them[k]!];
          if (new Set(ba.map((q) => q.that)).size < 2) continue;
          expect(M.diem([...goc, ...dungNhan(ba)], M.THU)).toBe(4);
        }
  });

  it("dạy thêm quả giống hệt quả cũ thì không khá hơn", () => {
    const them = M.KHAY.filter((q) => !q.la);
    expect(them.length).toBeGreaterThanOrEqual(3);
    expect(M.diem([...goc, ...dungNhan(them)], M.THU)).toBe(2);
  });

  it("dán ngược hết nhãn thì máy đoán ngược theo: nhãn sai, máy học sai", () => {
    const nguoc = M.DAY.map((q) => ({ ...q, nhan: (q.that === "tao" ? "le" : "tao") as Loai }));
    expect(M.doan(nguoc, M.THU.find((q) => q.id === "thu-tao-do")!)!.nhan).toBe("le");
  });
});
