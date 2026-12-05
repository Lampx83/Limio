import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { buildAttendanceWorkbook, type AttendanceClassSheet } from "./attendanceWorkbook";

type Row = AttendanceClassSheet["rows"][number];

const row = (displayName: string, over: Partial<Row> = {}): Row => ({
  displayName,
  email: "a@e.com",
  mssv: null,
  cells: [],
  scores: [],
  present: 0,
  late: 0,
  absent: 0,
  excused: 0,
  attendedRate: null,
  ...over,
});

const sheet = (over: Partial<AttendanceClassSheet> = {}): AttendanceClassSheet => ({
  label: "K65A",
  startsAts: ["2026-12-03T01:00:00.000Z", "2026-12-05T01:00:00.000Z", "2026-12-05T07:00:00.000Z"],
  rows: [
    row("An Nguyễn", { mssv: "0112233", cells: ["present", "late", null], scores: [{ correct: 2, total: 3 }, null, null], present: 1, late: 1, attendedRate: 1 }),
    row("Bình Trần", { cells: ["excused", "absent", "absent"], scores: [null, null, { correct: 0, total: 3 }], excused: 1, absent: 2, attendedRate: 0 }),
    row("Chi Lê", { cells: [null, null, null], scores: [null, null, null] }),
  ],
  ...over,
});

async function read(classes: AttendanceClassSheet[]) {
  const buf = await buildAttendanceWorkbook({ courseTitle: "UI/UX", exportedAt: new Date("2026-12-05T08:00:00.000Z"), classes });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  return wb;
}

const values = (ws: ExcelJS.Worksheet, n: number) => (ws.getRow(n).values as unknown[]).slice(1);
const fill = (c: ExcelJS.Cell) => (c.fill as ExcelJS.FillPattern | undefined)?.fgColor?.argb;

describe("buildAttendanceWorkbook", () => {
  it("một lớp: khối tiêu đề, hàng 5 là tiêu đề cột, mỗi buổi một cột (kèm giờ khi một ngày hai buổi)", async () => {
    const wb = await read([sheet()]);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["K65A"]);
    const ws = wb.worksheets[0]!;
    expect(ws.getCell("A1").value).toBe("Điểm danh: UI/UX");
    expect(ws.getCell("A2").value).toBe("Lớp: K65A");
    expect(ws.getCell("A3").value).toBe("Xuất lúc 15:00 05/12/2026 · 3 sinh viên · 3 buổi");
    expect(ws.getCell("A4").value).toContain("Chuyên cần = (có mặt + muộn) / (có mặt + muộn + vắng)");
    expect(values(ws, 5)).toEqual(["STT", "Sinh viên", "MSSV", "Email", "03/12", "05/12 08:00", "05/12 14:00", "Có mặt", "Muộn", "Vắng", "Có phép", "Chuyên cần"]);
  });

  it("ô buổi ghi bằng chữ như trên màn hình, buổi gắn quiz kèm số câu đúng, màu nền theo trạng thái", async () => {
    const ws = (await read([sheet()])).worksheets[0]!;
    expect(values(ws, 6).slice(4, 7)).toEqual(["Có mặt (2/3)", "Muộn", "–"]);
    expect(values(ws, 7).slice(4, 7)).toEqual(["Có phép", "Vắng", "Vắng (0/3)"]);
    expect([5, 6, 7].map((c) => fill(ws.getRow(6).getCell(c)))).toEqual(["FFDCFCE7", "FFFEF3C7", undefined]);
    expect(fill(ws.getRow(7).getCell(6))).toBe("FFFEE2E2");
    expect(fill(ws.getRow(7).getCell(5))).toBe("FFDBEAFE");
    expect(ws.getCell("A4").value).toContain("Số trong ngoặc là điểm quiz (số câu đúng / số câu)");
  });

  it("số đếm là số thật, chuyên cần là phần trăm, chưa có số liệu thì để trống, MSSV giữ dạng chữ", async () => {
    const ws = (await read([sheet()])).worksheets[0]!;
    expect(values(ws, 6).slice(7)).toEqual([1, 1, 0, 0, 1]);
    expect(ws.getRow(6).getCell(12).numFmt).toBe("0%");
    expect(ws.getRow(8).getCell(12).value).toBe("");
    expect(ws.getRow(6).getCell(3).value).toBe("0112233");
    expect(ws.getRow(6).getCell(3).numFmt).toBe("@");
  });

  it("tên lớp đã bắt đầu bằng chữ Lớp thì không lặp chữ", async () => {
    expect((await read([sheet({ label: "Lớp K65A" })])).worksheets[0]!.getCell("A2").value).toBe("Lớp K65A");
  });

  it("lớp chưa có quiz thì không chú thích điểm quiz", async () => {
    const ws = (await read([sheet({ rows: [row("Chi Lê", { cells: [null, null, null], scores: [null, null, null] })] })])).worksheets[0]!;
    expect(ws.getCell("A4").value).not.toContain("quiz");
  });

  it("nhiều lớp: mỗi lớp một sheet; tên sheet bỏ ký tự Excel cấm, tối đa 31 ký tự, không trùng", async () => {
    const long = "Lớp thực hành buổi tối thứ Ba và thứ Năm";
    const wb = await read([sheet({ label: "K65/A [1]" }), sheet({ label: long }), sheet({ label: `${long} (ca 2)` }), sheet({ label: "History" })]);
    const names = wb.worksheets.map((w) => w.name);
    expect(names[0]).toBe("K65 A 1");
    expect(names[1]).toBe(long.slice(0, 31).trim());
    expect(names[2]).toMatch(/ \(2\)$/);
    expect(names[3]).toBe("History (2)");
    expect(names.every((n) => n.length <= 31)).toBe(true);
    // Tên đầy đủ vẫn nằm trong khối tiêu đề.
    expect(wb.worksheets[0]!.getCell("A2").value).toBe("Lớp: K65/A [1]");
  });
});
