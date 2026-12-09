import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import type { ExamResultRow, SessionRosterRow } from "@feedbackme/core-lms";
import {
  answerCell,
  buildExamResultsWorkbook,
  buildOralScoresWorkbook,
  buildSessionRosterWorkbook,
  contentDisposition,
  examResultsFilename,
} from "./examResultsWorkbook";

function row(over: Partial<ExamResultRow>): ExamResultRow {
  return {
    attemptId: "a1",
    displayName: "Nguyễn Văn A",
    identifier: "a@example.com",
    status: "submitted",
    score: 3,
    scorePct: 50,
    submittedAt: "2026-08-27T04:10:00.000Z", // 11:10 giờ Việt Nam
    sessionId: "s1",
    sessionTitle: "Ca sáng",
    roomId: null,
    roomName: "Phòng 1",
    needsGrading: false,
    ...over,
  };
}

async function readBack(buf: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  return wb;
}

const exportedAt = new Date("2026-10-14T03:00:00.000Z");

describe("buildExamResultsWorkbook", () => {
  it("có hai sheet đúng tên, tiêu đề cột tiếng Việt", async () => {
    const buf = await buildExamResultsWorkbook({
      examTitle: "Kỹ năng mềm 10 phút",
      sessionTitle: null,
      exportedAt,
      questions: [{ number: 1, points: 1 }, { number: 2, points: 2 }],
      rows: [{ row: row({}), cells: [1, 1] }],
    });
    const wb = await readBack(buf);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Tổng hợp", "Theo câu"]);

    const summary = wb.getWorksheet("Tổng hợp")!;
    expect(summary.getRow(5).getCell(2).value).toBe("Thí sinh / Học viên");
    expect(summary.getRow(5).getCell(3).value).toBe("MSSV");
    expect(summary.getRow(5).getCell(4).value).toBe("Email");
    expect(summary.getRow(5).getCell(5).value).toBe("Mã dự thi");
    expect(summary.getRow(5).getCell(12).value).toBe("Trạng thái");
    expect(summary.getRow(5).getCell(13).value).toBe("Số lần chuyển tab");
    expect(summary.getCell("A1").value).toBe("Bảng điểm: Kỹ năng mềm 10 phút");

    const perQ = wb.getWorksheet("Theo câu")!;
    expect(perQ.getRow(1).getCell(3).value).toBe("Câu 1 (tối đa 1đ)");
    expect(perQ.getRow(1).getCell(4).value).toBe("Câu 2 (tối đa 2đ)");
  });

  it("điểm và tỉ lệ là số thật, tỉ lệ có định dạng %", async () => {
    const buf = await buildExamResultsWorkbook({
      examTitle: "Đề",
      sessionTitle: null,
      exportedAt,
      questions: [{ number: 1, points: 1 }],
      rows: [{ row: row({ score: 3, scorePct: 50 }), cells: [1] }],
    });
    const ws = (await readBack(buf)).getWorksheet("Tổng hợp")!;
    const data = ws.getRow(6);
    expect(data.getCell(9).value).toBe(3);
    expect(data.getCell(11).value).toBe(0.5);
    expect(data.getCell(11).numFmt).toBe("0.0%");
  });

  it("có cột MSSV (giữ số 0 đầu) và số lần chuyển tab", async () => {
    const buf = await buildExamResultsWorkbook({
      examTitle: "Đề",
      sessionTitle: null,
      exportedAt,
      questions: [{ number: 1, points: 1 }],
      rows: [{ row: row({ mssv: "0123456", email: "sv@neu.edu.vn", accessCode: "ABCD2345", tabSwitchCount: 3 }), cells: [1] }],
    });
    const ws = (await readBack(buf)).getWorksheet("Tổng hợp")!;
    expect(ws.getRow(6).getCell(3).value).toBe("0123456");
    expect(ws.getRow(6).getCell(3).numFmt).toBe("@");
    expect(ws.getRow(6).getCell(4).value).toBe("sv@neu.edu.vn");
    expect(ws.getRow(6).getCell(5).value).toBe("ABCD2345");
    expect(ws.getRow(6).getCell(13).value).toBe(3);
  });

  it("dòng chưa làm để trống điểm và ghi 'Chưa làm'", async () => {
    const buf = await buildExamResultsWorkbook({
      examTitle: "Đề",
      sessionTitle: null,
      exportedAt,
      questions: [{ number: 1, points: 1 }],
      rows: [
        {
          row: row({
            attemptId: null,
            status: "not_started",
            score: null,
            scorePct: null,
            submittedAt: null,
            displayName: "Trần B",
          }),
          cells: ["—"],
        },
      ],
    });
    const ws = (await readBack(buf)).getWorksheet("Tổng hợp")!;
    const data = ws.getRow(6);
    expect(data.getCell(9).value).toBe("");
    expect(data.getCell(12).value).toBe("Chưa làm");
    // Chưa vào thi: để trống, không ghi 0 lần chuyển tab.
    expect(data.getCell(13).value).toBe("");
  });

  it("bài còn câu chờ chấm không được ghi là Đã chấm", async () => {
    const buf = await buildExamResultsWorkbook({
      examTitle: "Đề",
      sessionTitle: null,
      exportedAt,
      questions: [{ number: 1, points: 1 }],
      rows: [{ row: row({ needsGrading: true }), cells: ["Chờ chấm"] }],
    });
    const wb = await readBack(buf);
    expect(wb.getWorksheet("Tổng hợp")!.getRow(6).getCell(12).value).toBe(
      "Còn câu chờ chấm",
    );
    expect(wb.getWorksheet("Theo câu")!.getRow(2).getCell(3).value).toBe("Chờ chấm");
  });

  it("giờ nộp hiển thị theo giờ Việt Nam, cùng định dạng với các trang khác", async () => {
    const buf = await buildExamResultsWorkbook({
      examTitle: "Đề",
      sessionTitle: null,
      exportedAt,
      questions: [],
      rows: [{ row: row({}), cells: [] }],
    });
    const ws = (await readBack(buf)).getWorksheet("Tổng hợp")!;
    expect(ws.getRow(6).getCell(8).value).toBe("11:10 27/08/2026");
  });

  it("freeze dòng tiêu đề để cuộn không mất tên cột", async () => {
    const buf = await buildExamResultsWorkbook({
      examTitle: "Đề",
      sessionTitle: null,
      exportedAt,
      questions: [{ number: 1, points: 1 }],
      rows: [{ row: row({}), cells: [1] }],
    });
    const wb = await readBack(buf);
    const view = wb.getWorksheet("Tổng hợp")!.views[0] as { state?: string; ySplit?: number };
    expect(view.state).toBe("frozen");
    expect(view.ySplit).toBe(5);
  });
});

describe("examResultsFilename", () => {
  it("giữ dấu tiếng Việt, bỏ ký tự cấm trong tên file", () => {
    expect(
      examResultsFilename("Bảng điểm", "Kỹ năng mềm: 10 phút/?", new Date("2026-08-27T04:10:00Z"), "xlsx"),
    ).toBe("Bảng điểm - Kỹ năng mềm 10 phút - 27-08-2026.xlsx");
  });
});

describe("contentDisposition", () => {
  it("có cả bản ASCII lẫn bản UTF-8 cho tên tiếng Việt", () => {
    const h = contentDisposition("Bảng điểm - Đề 1.xlsx");
    expect(h).toContain('filename="Bang diem - De 1.xlsx"');
    expect(h).toContain(
      "filename*=UTF-8''" + encodeURIComponent("Bảng điểm - Đề 1.xlsx"),
    );
  });
});

function rosterRow(over: Partial<SessionRosterRow>): SessionRosterRow {
  return {
    displayName: "An",
    mssv: null,
    email: null,
    cohortCode: null,
    examClassCode: null,
    roomName: null,
    accessCode: null,
    status: "not_started",
    attemptId: null,
    attemptCount: 0,
    tabSwitchCount: 0,
    score: null,
    scorePct: null,
    submittedAt: null,
    needsGrading: false,
    ...over,
  };
}

describe("buildSessionRosterWorkbook", () => {
  it("mỗi dòng một thí sinh, đủ cột mã lớp; em chưa làm vẫn có dòng; MSSV giữ số 0 đầu", async () => {
    const buf = await buildSessionRosterWorkbook({
      examTitle: "Giữa kỳ",
      sessionTitle: "Ca 1",
      exportedAt,
      totalPoints: 10,
      questions: [{ number: 1, points: 10 }],
      rows: [
        {
          row: rosterRow({
            displayName: "Nguyễn Văn An",
            mssv: "0123",
            cohortCode: "K65A",
            examClassCode: "P101",
            roomName: "P101",
            accessCode: "ABCD2345",
            status: "graded",
            score: 7,
            scorePct: 70,
            attemptCount: 2,
            attemptId: "att1",
            tabSwitchCount: 4,
          }),
          cells: ["7/10"],
        },
        { row: rosterRow({ displayName: "Trần Bình" }), cells: ["—"] },
      ],
    });
    const wb = await readBack(buf);
    const ws = wb.getWorksheet("Tổng hợp")!;
    expect((ws.getRow(5).values as unknown[]).slice(1)).toEqual([
      "STT", "Họ tên", "MSSV", "Email", "Mã lớp học", "Mã lớp thi", "Phòng", "Mã thi",
      "Trạng thái", "Điểm", "Điểm thang 10", "Nộp lúc", "Số lượt", "Số lần chuyển tab",
    ]);
    const r1 = (ws.getRow(6).values as unknown[]).slice(1);
    expect(r1.slice(0, 10)).toEqual([1, "Nguyễn Văn An", "0123", "", "K65A", "P101", "P101", "ABCD2345", "Đã chấm", 7]);
    expect(r1[12]).toBe(2);
    expect(r1[13]).toBe(4);
    // Chưa vào thi: để trống, không ghi 0.
    expect(ws.getRow(7).getCell(14).value).toBe("");
    // 7/10 điểm = 70% ⇒ 7,0 thang 10; số thật, hiện 1 chữ số thập phân.
    expect(ws.getRow(6).getCell(11).value).toBe(7);
    expect(ws.getRow(6).getCell(11).numFmt).toBe("0.0");
    expect(ws.getRow(7).getCell(11).value).toBe("");
    expect(ws.getRow(7).getCell(9).value).toBe("Chưa làm");
    expect(ws.getCell("A3").value).toContain("2 thí sinh · 1 đã làm bài · 1 chưa làm");

    const q = wb.getWorksheet("Theo câu")!;
    expect((q.getRow(2).values as unknown[]).slice(1)).toEqual([1, "Nguyễn Văn An", "7/10", 7]);
  });
});

describe("buildSessionRosterWorkbook — thang 10", () => {
  it("12/15 điểm ⇒ 8 thang 10; 2/3 điểm ⇒ 6,7 (làm tròn 1 chữ số)", async () => {
    const buf = await buildSessionRosterWorkbook({
      examTitle: "Đề",
      sessionTitle: "Ca",
      exportedAt,
      totalPoints: 15,
      questions: [],
      rows: [
        { row: rosterRow({ status: "graded", score: 12, scorePct: 80 }), cells: [] },
        { row: rosterRow({ status: "graded", score: 2, scorePct: (2 / 3) * 100 }), cells: [] },
      ],
    });
    const ws = (await readBack(buf)).getWorksheet("Tổng hợp")!;
    expect(ws.getRow(6).getCell(11).value).toBe(8);
    expect(ws.getRow(7).getCell(11).value).toBe(6.7);
  });
});

describe("buildSessionRosterWorkbook — trọng số và cột điểm từng phần", () => {
  it("có trọng số: ghi chú nói tính theo trọng số, mỗi phần một cột kèm điểm thô; chưa chấm xong ghi Chờ chấm", async () => {
    const buf = await buildSessionRosterWorkbook({
      examTitle: "Đề",
      sessionTitle: "Ca",
      exportedAt,
      totalPoints: 50,
      weightsNote: "Trắc nghiệm 40% · Tự luận 60%",
      sections: [
        { title: "Trắc nghiệm", maxPoints: 30, weight: 40 },
        { title: "Tự luận", maxPoints: 20, weight: 60 },
      ],
      questions: [],
      rows: [
        { row: rosterRow({ displayName: "An", status: "graded", score: 39, scorePct: 77 }), cells: [], sectionCells: [24, 15] },
        { row: rosterRow({ displayName: "Bình", status: "submitted", score: 24 }), cells: [], sectionCells: [24, "Chờ chấm"] },
        { row: rosterRow({ displayName: "Chi" }), cells: [], sectionCells: ["—", "—"] },
      ],
    });
    const ws = (await readBack(buf)).getWorksheet("Tổng hợp")!;
    expect(ws.getCell("A2").value).toContain("tính theo trọng số: Trắc nghiệm 40% · Tự luận 60%");
    expect((ws.getRow(5).values as unknown[]).slice(15)).toEqual(["Trắc nghiệm (tối đa 30đ, 40%)", "Tự luận (tối đa 20đ, 60%)"]);
    expect((ws.getRow(6).values as unknown[]).slice(15)).toEqual([24, 15]);
    expect((ws.getRow(7).values as unknown[]).slice(15)).toEqual([24, "Chờ chấm"]);
    expect(ws.getRow(6).getCell(11).value).toBe(7.7);
  });

  it("không có trọng số: ghi chú dùng công thức tỉ lệ điểm, không có cột phần khi đề chưa chia phần", async () => {
    const buf = await buildSessionRosterWorkbook({
      examTitle: "Đề",
      sessionTitle: "Ca",
      exportedAt,
      totalPoints: 20,
      questions: [],
      rows: [{ row: rosterRow({}), cells: [] }],
    });
    const ws = (await readBack(buf)).getWorksheet("Tổng hợp")!;
    expect(ws.getCell("A2").value).toContain("Điểm thang 10 = điểm ÷ 20 × 10");
    expect((ws.getRow(5).values as unknown[]).length - 1).toBe(14);
  });
});

describe("sheet Theo câu: ô điểm là số thật, tô theo trọng điểm", () => {
  it("ô số cộng được; xanh khi trọn điểm, đỏ khi 0, không tô khi điểm giữa; chờ chấm vẫn là chữ", async () => {
    const buf = await buildExamResultsWorkbook({
      examTitle: "Đề",
      sessionTitle: null,
      exportedAt,
      questions: [{ number: 1, points: 2 }, { number: 2, points: 2 }, { number: 3, points: 2 }, { number: 4, points: 2 }],
      rows: [{ row: row({}), cells: [2, 0, 1.5, "Chờ chấm"] }],
    });
    const ws = (await readBack(buf)).getWorksheet("Theo câu")!;
    const r = ws.getRow(2);
    expect([r.getCell(3).value, r.getCell(4).value, r.getCell(5).value, r.getCell(6).value]).toEqual([2, 0, 1.5, "Chờ chấm"]);
    const argb = (c: number) => (r.getCell(c).fill as { fgColor?: { argb?: string } } | undefined)?.fgColor?.argb;
    expect(argb(3)).toBe("FFDCFCE7");
    expect(argb(4)).toBe("FFFEE2E2");
    expect(argb(5)).toBeUndefined();
    expect(argb(6)).toBe("FFFEF3C7");
  });
});

describe("answerCell", () => {
  const g = (autoScore: number | null, manualScore: number | null = null) => ({ autoScore, manualScore, needsGrading: false });

  it("ghi số điểm của câu; chờ chấm thắng điểm tự chấm; chưa có bài thì —", () => {
    expect(answerCell(undefined, 2)).toBe("—");
    expect(answerCell({ autoScore: 1, manualScore: null, needsGrading: true }, 2)).toBe("Chờ chấm");
    expect(answerCell(g(2), 2)).toBe(2);
    expect(answerCell(g(0), 2)).toBe(0);
    expect(answerCell(g(0, 1), 2)).toBe(1);
  });

  it("câu tự luận cũng ra số, đã gọt đuôi số thực", () => {
    expect(answerCell(g(null, 1.9), 2)).toBe(1.9);
    expect(answerCell(g(null, 0.7 + 0.1), 2)).toBe(0.8);
  });

  it("câu tối đa 0 điểm ghi —", () => {
    expect(answerCell(g(0), 0)).toBe("—");
    expect(answerCell(g(null, 0), 0)).toBe("—");
  });
});

describe("buildOralScoresWorkbook", () => {
  const base = {
    displayName: "Nguyễn Văn A",
    mssv: "01234567",
    email: "a@example.com",
    sessionTitle: "Ca sáng" as string | null,
    className: "Lớp K17A" as string | null,
    tabSwitchCount: 2,
    attemptNo: 1,
    counted: true,
    graded: true,
    score: 85,
    aiScore: 80,
    reviewLabel: "Đã sửa (khác AI)",
    submittedAt: new Date("2026-08-27T04:10:00.000Z"),
    gradedAt: new Date("2026-08-28T04:10:00.000Z"),
    aiSummary: "Nắm vững kiến thức.",
    instructorNotes: "Tốt.",
  };

  it("cùng khuôn với bảng điểm đề thi: hai sheet, khối tiêu đề, hàng tiêu đề ở hàng 5, STT, MSSV chữ, thang 10", async () => {
    const buf = await buildOralScoresWorkbook({
      examTitle: "Vấn đáp dược",
      exportedAt,
      showAttempts: false,
      totalPoints: 100,
      rows: [base, { ...base, displayName: "Trần B", mssv: null, graded: false, score: null, aiScore: 70, reviewLabel: "Chờ duyệt", gradedAt: null }],
    });
    const wb = await readBack(buf);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Tổng hợp", "Nhận xét"]);
    const ws = wb.getWorksheet("Tổng hợp")!;
    expect(ws.getCell("A1").value).toBe("Bảng điểm vấn đáp: Vấn đáp dược");
    expect(String(ws.getCell("A3").value)).toContain("2 lượt · 1 đã chấm · 1 chờ chấm");
    expect(ws.getRow(5).values).toEqual([
      undefined, "STT", "Họ tên", "MSSV", "Email", "Lớp học", "Ca thi", "Trạng thái", "Điểm", "Điểm thang 10", "Điểm AI đề xuất", "Trạng thái duyệt", "Nộp lúc", "Chấm lúc", "Số lần chuyển tab",
    ]);
    const r1 = ws.getRow(6);
    expect(r1.getCell(1).value).toBe(1);
    expect(r1.getCell(3).value).toBe("01234567");
    expect(r1.getCell(5).value).toBe("Lớp K17A");
    expect(r1.getCell(6).value).toBe("Ca sáng");
    expect(r1.getCell(7).value).toBe("Đã chấm");
    expect(r1.getCell(8).value).toBe(85);
    expect(r1.getCell(9).value).toBe(8.5);
    expect(r1.getCell(9).numFmt).toBe("0.0");
    expect(r1.getCell(14).value).toBe(2);
    // Lượt chưa chốt: để trống điểm và điểm thang 10, KHÔNG lấy điểm AI thay vào.
    const r2 = ws.getRow(7);
    expect(r2.getCell(7).value).toBe("Chờ chấm");
    expect(r2.getCell(8).value ?? "").toBe("");
    expect(r2.getCell(9).value ?? "").toBe("");
    expect(r2.getCell(10).value).toBe(70);
    expect(ws.views[0]).toMatchObject({ state: "frozen", ySplit: 5, xSplit: 2 });
  });

  it("thi nhiều lượt thì thêm cột Lượt và Tính điểm", async () => {
    const buf = await buildOralScoresWorkbook({
      examTitle: "X",
      exportedAt,
      showAttempts: true,
      totalPoints: 100,
      rows: [base],
    });
    const ws = (await readBack(buf)).getWorksheet("Tổng hợp")!;
    expect(ws.getRow(5).getCell(7).value).toBe("Lượt");
    expect(ws.getRow(5).getCell(8).value).toBe("Tính điểm");
    expect(ws.getRow(6).getCell(8).value).toBe("✓ (cao nhất)");
    expect(ws.getRow(5).getCell(9).value).toBe("Trạng thái");
  });

  it("sheet Nhận xét cùng thứ tự người, có nhận xét AI và của giảng viên", async () => {
    const buf = await buildOralScoresWorkbook({ examTitle: "X", exportedAt, showAttempts: false, totalPoints: 100, rows: [base] });
    const ws = (await readBack(buf)).getWorksheet("Nhận xét")!;
    expect(ws.getRow(1).values).toEqual([undefined, "STT", "Họ tên", "Điểm", "Điểm AI đề xuất", "Nhận xét AI", "Nhận xét của giảng viên"]);
    expect(ws.getRow(2).getCell(5).value).toBe("Nắm vững kiến thức.");
    expect(ws.getRow(2).getCell(6).value).toBe("Tốt.");
  });
});
