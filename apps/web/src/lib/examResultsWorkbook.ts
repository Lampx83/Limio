import ExcelJS from "exceljs";
import type { ExamResultRow, SessionRosterRow } from "@feedbackme/core-lms";
import { formatDate, formatDateTime } from "./datetime";
import { resultVerdict } from "./examResultStatus";

/**
 * File Excel "Bảng điểm" cho giáo viên.
 *
 * Hai sheet:
 *   - Tổng hợp: một dòng cho mỗi thí sinh/học viên, có điểm, tỉ lệ và trạng thái.
 *   - Theo câu: cùng thứ tự người, mỗi câu một cột, ô ghi điểm của câu đó (số thật,
 *     cộng được); câu còn chờ chấm ghi "Chờ chấm", chưa có bài ghi "—". Ô tô xanh khi
 *     được trọn điểm, đỏ khi 0 điểm.
 *
 * Số được ghi thành số thật (không phải chữ), tỉ lệ có định dạng %, để giáo viên
 * tự cộng, lọc, sắp xếp được ngay trong Excel.
 */

export interface ExamResultsWorkbookInput {
  examTitle: string;
  /** Null khi xuất tất cả ca. */
  sessionTitle: string | null;
  exportedAt: Date;
  questions: Array<{ number: number; points: number }>;
  /** Mỗi phần tử ứng với một dòng `row`; `cells[i]` là ô của câu thứ i. */
  rows: Array<{ row: ExamResultRow; cells: Array<number | string> }>;
  /** "Phần 1 40% · Phần 2 60%" khi tỉ lệ điểm tính theo trọng số; null/bỏ trống khi theo tỉ lệ điểm. */
  weightsNote?: string | null;
}

const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFE2E8F0" },
};

const CELL_FILL: Record<string, string> = {
  Đúng: "FFDCFCE7",
  Sai: "FFFEE2E2",
  "Chờ chấm": "FFFEF3C7",
};

const FULL_FILL = "FFDCFCE7";
const ZERO_FILL = "FFFEE2E2";

/** Màu ô điểm của một câu: xanh khi trọn điểm, đỏ khi 0, còn lại không tô. */
function cellFillFor(value: number | string, points: number): string | undefined {
  if (typeof value === "string") return CELL_FILL[value];
  if (points <= 0) return undefined;
  if (value >= points) return FULL_FILL;
  return value === 0 ? ZERO_FILL : undefined;
}

const VERDICT_FILL: Record<string, string> = {
  "Đã chấm": "FFDCFCE7",
  "Còn câu chờ chấm": "FFFEF3C7",
  "Đang làm": "FFDBEAFE",
};

const MUTED_FONT: Partial<ExcelJS.Font> = { color: { argb: "FF94A3B8" } };

export function buildExamResultsWorkbook(
  input: ExamResultsWorkbookInput,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "FeedBackMe";
  wb.created = input.exportedAt;

  addSummarySheet(wb, input);
  addPerQuestionSheet(wb, input);

  return wb.xlsx.writeBuffer().then((b) => Buffer.from(b));
}

function addSummarySheet(wb: ExcelJS.Workbook, input: ExamResultsWorkbookInput) {
  const ws = wb.addWorksheet("Tổng hợp");
  const total = input.questions.reduce((s, q) => s + q.points, 0);
  const cols = [
    "STT",
    "Thí sinh / Học viên",
    "MSSV",
    "Email",
    "Mã dự thi",
    "Ca thi",
    "Phòng",
    "Nộp lúc",
    "Điểm",
    `Tổng điểm`,
    "Tỉ lệ",
    "Trạng thái",
    "Số lần chuyển tab",
  ];
  const widths = [6, 28, 14, 30, 14, 24, 14, 18, 10, 12, 10, 20, 12];

  ws.getCell("A1").value = `Bảng điểm: ${input.examTitle}`;
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.getCell("A2").value = `Ca thi: ${input.sessionTitle ?? "Tất cả ca"}`;
  ws.getCell("A3").value =
    `Xuất lúc ${formatDateTime(input.exportedAt)} · ${input.rows.length} người · ` +
    `${input.rows.filter((x) => x.row.status !== "not_started").length} đã làm bài`;
  ws.getCell("A3").font = MUTED_FONT;
  if (input.weightsNote) {
    ws.getCell("A4").value = `Tỉ lệ tính theo trọng số: ${input.weightsNote}. Điểm là điểm thô, giữ nguyên.`;
    ws.getCell("A4").font = MUTED_FONT;
  }

  const headerRow = 5;
  const header = ws.getRow(headerRow);
  header.values = cols;
  header.font = { bold: true };
  header.fill = HEADER_FILL;
  header.alignment = { vertical: "middle", wrapText: true };
  ws.columns = widths.map((width) => ({ width }));

  input.rows.forEach(({ row: r }, i) => {
    const v = resultVerdict(r);
    const excelRow = ws.addRow([
      i + 1,
      r.displayName,
      r.mssv ?? "",
      r.email ?? "",
      r.accessCode ?? "",
      r.sessionTitle ?? "",
      r.roomName ?? "",
      r.submittedAt ? formatDateTime(new Date(r.submittedAt)) : "",
      r.score ?? "",
      total,
      r.scorePct != null ? r.scorePct / 100 : "",
      v.label,
      // Người chưa vào thi để trống, không ghi 0 như thể đã thi mà không rời tab.
      r.attemptId ? (r.tabSwitchCount ?? 0) : "",
    ]);
    // MSSV giữ dạng chữ: Excel không được tự bỏ số 0 đầu.
    excelRow.getCell(3).numFmt = "@";
    excelRow.getCell(5).numFmt = "@";
    excelRow.getCell(11).numFmt = "0.0%";
    const fill = VERDICT_FILL[v.label];
    if (fill) {
      excelRow.getCell(12).fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
    }
  });

  ws.views = [{ state: "frozen", ySplit: headerRow }];
  if (input.rows.length > 0) {
    ws.autoFilter = {
      from: { row: headerRow, column: 1 },
      to: { row: headerRow + input.rows.length, column: cols.length },
    };
  }
}

/** Sheet "Theo câu" chỉ cần tên và tổng điểm của mỗi người. */
type PerQuestionInput = {
  questions: Array<{ number: number; points: number }>;
  rows: Array<{ row: Pick<ExamResultRow, "displayName" | "score">; cells: Array<number | string> }>;
};

function addPerQuestionSheet(wb: ExcelJS.Workbook, input: PerQuestionInput) {
  const ws = wb.addWorksheet("Theo câu");
  const cols = [
    "STT",
    "Thí sinh / Học viên",
    ...input.questions.map((q) => `Câu ${q.number} (tối đa ${q.points}đ)`),
    "Tổng điểm",
  ];
  ws.columns = cols.map((_, i) => ({
    width: i === 0 ? 6 : i === 1 ? 28 : 16,
  }));

  const headerRow = ws.getRow(1);
  headerRow.values = cols;
  headerRow.font = { bold: true };
  headerRow.fill = HEADER_FILL;
  headerRow.alignment = { vertical: "middle", wrapText: true, horizontal: "center" };
  headerRow.height = 32;

  input.rows.forEach(({ row: r, cells }, i) => {
    const excelRow = ws.addRow([
      i + 1,
      r.displayName,
      ...cells,
      r.score ?? "",
    ]);
    cells.forEach((value, j) => {
      const cell = excelRow.getCell(j + 3);
      cell.alignment = { horizontal: "center" };
      const fill = cellFillFor(value, input.questions[j]?.points ?? 0);
      if (fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
      if (value === "—") cell.font = MUTED_FONT;
    });
    excelRow.getCell(cols.length).alignment = { horizontal: "center" };
  });

  ws.views = [{ state: "frozen", ySplit: 1, xSplit: 2 }];
}

/**
 * Ô của một câu trên sheet "Theo câu": SỐ ĐIỂM của câu đó (số thật, để cộng và
 * lọc trong Excel), "Chờ chấm" khi câu còn chờ chấm tay, hoặc "—" khi chưa có bài
 * hay câu không tính điểm (tối đa 0đ).
 *
 * Câu còn chờ chấm tay luôn ghi "Chờ chấm" dù đã có điểm tự chấm một phần, vì
 * điểm đó chưa phải điểm cuối. Trước đây trắc nghiệm ghi "Đúng"/"Sai" và tự luận
 * cũng bị ghi như vậy dù chấm theo thang điểm; một kiểu ghi chung là số điểm.
 */
export function answerCell(
  ans: { autoScore: number | null; manualScore: number | null; needsGrading: boolean } | undefined,
  points: number,
): number | string {
  if (!ans) return "—";
  if (ans.needsGrading) return "Chờ chấm";
  const awarded = ans.manualScore ?? ans.autoScore;
  if (awarded == null || points <= 0) return "—";
  return Math.round(awarded * 100) / 100;
}

export interface SessionRosterWorkbookInput {
  examTitle: string;
  sessionTitle: string;
  exportedAt: Date;
  totalPoints: number;
  /** "Phần 1 40% · Phần 2 60%" khi điểm tính theo trọng số; null khi theo tỉ lệ điểm. */
  weightsNote?: string | null;
  /** Đề chia từ 2 phần trở lên thì mỗi phần một cột điểm (điểm thô của phần). */
  sections?: Array<{ title: string; maxPoints: number; weight: number | null }>;
  questions: Array<{ number: number; points: number }>;
  /** `sectionCells[i]` là ô của phần thứ i: điểm thô, "Chờ chấm" hoặc "—". */
  rows: Array<{ row: SessionRosterRow; cells: Array<number | string>; sectionCells?: Array<number | string> }>;
}

/**
 * "Bảng điểm ca thi": mỗi dòng một thí sinh của ca (kể cả em chưa vào thi), có
 * mã lớp học / mã lớp thi. Sheet "Theo câu" cùng thứ tự người.
 */
export function buildSessionRosterWorkbook(input: SessionRosterWorkbookInput): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "FeedBackMe";
  wb.created = input.exportedAt;

  const ws = wb.addWorksheet("Tổng hợp");
  const cols = [
    "STT",
    "Họ tên",
    "MSSV",
    "Email",
    "Mã lớp học",
    "Mã lớp thi",
    "Phòng",
    "Mã thi",
    "Trạng thái",
    "Điểm",
    "Điểm thang 10",
    "Nộp lúc",
    "Số lượt",
    "Số lần chuyển tab",
  ];
  const widths = [6, 28, 14, 30, 14, 14, 16, 12, 18, 9, 12, 18, 9, 12];
  const sections = input.sections ?? [];
  const pct = (w: number) => `${String(Math.round(w * 100) / 100).replace(".", ",")}%`;
  for (const sec of sections) {
    cols.push(`${sec.title} (tối đa ${sec.maxPoints}đ${sec.weight !== null ? `, ${pct(sec.weight)}` : ""})`);
    widths.push(18);
  }
  const done = input.rows.filter((x) => x.row.status !== "not_started").length;

  ws.getCell("A1").value = `Bảng điểm: ${input.examTitle}`;
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.getCell("A2").value =
    `Ca thi: ${input.sessionTitle} · Tổng điểm bài thi: ${input.totalPoints} · ` +
    (input.weightsNote
      ? `Điểm thang 10 tính theo trọng số: ${input.weightsNote}, làm tròn 1 chữ số`
      : `Điểm thang 10 = điểm ÷ ${input.totalPoints} × 10, làm tròn 1 chữ số`);
  ws.getCell("A3").value =
    `Xuất lúc ${formatDateTime(input.exportedAt)} · ${input.rows.length} thí sinh · ${done} đã làm bài · ` +
    `${input.rows.length - done} chưa làm`;
  ws.getCell("A3").font = MUTED_FONT;

  const headerRow = 5;
  const header = ws.getRow(headerRow);
  header.values = cols;
  header.font = { bold: true };
  header.fill = HEADER_FILL;
  header.alignment = { vertical: "middle", wrapText: true };
  ws.columns = widths.map((width) => ({ width }));

  input.rows.forEach(({ row: r, sectionCells }, i) => {
    const v = resultVerdict(r);
    const excelRow = ws.addRow([
      i + 1,
      r.displayName,
      r.mssv ?? "",
      r.email ?? "",
      r.cohortCode ?? "",
      r.examClassCode ?? "",
      r.roomName ?? "",
      r.accessCode ?? "",
      v.label,
      r.score ?? "",
      // Từ scorePct (chỉ có khi đã chấm xong) nên bài còn câu chờ chấm để trống.
      r.scorePct != null ? Math.round(r.scorePct) / 10 : "",
      r.submittedAt ? formatDateTime(new Date(r.submittedAt)) : "",
      r.attemptCount,
      // Người chưa vào thi để trống, không ghi 0 như thể đã thi mà không rời tab.
      r.attemptId ? r.tabSwitchCount : "",
      ...sections.map((_, k) => sectionCells?.[k] ?? "—"),
    ]);
    // MSSV và mã thi giữ dạng chữ: Excel không được tự bỏ số 0 đầu.
    excelRow.getCell(3).numFmt = "@";
    excelRow.getCell(8).numFmt = "@";
    excelRow.getCell(11).numFmt = "0.0";
    const fill = VERDICT_FILL[v.label];
    if (fill) excelRow.getCell(9).fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
    if (r.status === "not_started") excelRow.getCell(9).font = MUTED_FONT;
  });

  ws.views = [{ state: "frozen", ySplit: headerRow, xSplit: 2 }];
  if (input.rows.length > 0) {
    ws.autoFilter = {
      from: { row: headerRow, column: 1 },
      to: { row: headerRow + input.rows.length, column: cols.length },
    };
  }

  addPerQuestionSheet(wb, input);

  return wb.xlsx.writeBuffer().then((b) => Buffer.from(b));
}

/** Tên file tiếng Việt có dấu, ví dụ "Bảng điểm - Kỹ năng mềm 10 phút - 27-08-2026.xlsx". */
export function examResultsFilename(
  label: string,
  examTitle: string,
  date: Date,
  ext: "xlsx" | "csv",
): string {
  const title = examTitle.replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim();
  const stamp = formatDate(date).replace(/\//g, "-");
  return `${label} - ${title.slice(0, 80)} - ${stamp}.${ext}`;
}

/**
 * Content-Disposition có cả bản ASCII lẫn bản UTF-8 (RFC 5987), để tên có dấu
 * tải về đúng ở mọi trình duyệt.
 */
export function contentDisposition(name: string): string {
  const ascii = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^\x20-\x7e]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

// ─── Bảng điểm vấn đáp ───────────────────────────────────────────────────────────────────────────────────
// Cùng khuôn với "Bảng điểm" của đề thi (khối tiêu đề, hàng tiêu đề cột ở hàng 5, STT, MSSV dạng chữ, "Điểm thang 10",
// ô trạng thái tô màu, đóng băng khung, bộ lọc) để giáo viên đọc hai loại file như một.

export interface OralScoresRow {
  displayName: string;
  /** Mã sinh viên do chính sinh viên khai (không xác thực); trống khi chưa khai. */
  mssv: string | null;
  email: string | null;
  /** Ca thi / lịch thi của lượt (tên, rơi về mã); trống khi lượt không gắn ca. */
  sessionTitle: string | null;
  /** Lớp học của sinh viên trong khoá (để phân biệt các lớp thi chung một mã); trống khi không có lớp riêng. */
  className: string | null;
  /** Số lần rời tab trong lúc thi (sự kiện tab_blur), đếm như file đề thi. */
  tabSwitchCount: number;
  /** Số thứ tự lượt của sinh viên này (chỉ có nghĩa khi đề có người thi nhiều lượt). */
  attemptNo: number;
  /** Lượt được tính điểm của sinh viên (điểm cao nhất). */
  counted: boolean;
  graded: boolean;
  /** Điểm giảng viên chốt, 0–100. Chưa chốt thì null, KHÔNG thay bằng điểm AI. */
  score: number | null;
  aiScore: number | null;
  reviewLabel: string;
  submittedAt: Date | null;
  gradedAt: Date | null;
  aiSummary: string;
  instructorNotes: string;
}

export interface OralScoresWorkbookInput {
  examTitle: string;
  exportedAt: Date;
  /** Có người thi nhiều lượt thì thêm cột "Lượt" và "Tính điểm". */
  showAttempts: boolean;
  /** Thang điểm của vấn đáp (100). */
  totalPoints: number;
  rows: OralScoresRow[];
}

const ORAL_STATUS_FILL: Record<string, string> = {
  "Đã chấm": "FFDCFCE7",
  "Chờ chấm": "FFFEF3C7",
};

export function buildOralScoresWorkbook(input: OralScoresWorkbookInput): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "FeedBackMe";
  wb.created = input.exportedAt;

  const ws = wb.addWorksheet("Tổng hợp");
  const cols = ["STT", "Họ tên", "MSSV", "Email", "Lớp học", "Ca thi"];
  const widths = [6, 28, 14, 30, 20, 24];
  if (input.showAttempts) {
    cols.push("Lượt", "Tính điểm");
    widths.push(9, 14);
  }
  const statusCol = cols.length + 1;
  cols.push("Trạng thái", "Điểm", "Điểm thang 10", "Điểm AI đề xuất", "Trạng thái duyệt", "Nộp lúc", "Chấm lúc", "Số lần chuyển tab");
  widths.push(14, 9, 12, 14, 20, 18, 18, 12);

  const graded = input.rows.filter((r) => r.graded).length;
  ws.getCell("A1").value = `Bảng điểm vấn đáp: ${input.examTitle}`;
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.getCell("A2").value =
    `Tổng điểm: ${input.totalPoints} · Điểm thang 10 = điểm ÷ ${input.totalPoints} × 10, làm tròn 1 chữ số · ` +
    `Điểm là điểm giảng viên đã chốt; điểm AI chỉ là đề xuất`;
  ws.getCell("A3").value =
    `Xuất lúc ${formatDateTime(input.exportedAt)} · ${input.rows.length} lượt · ${graded} đã chấm · ` +
    `${input.rows.length - graded} chờ chấm`;
  ws.getCell("A3").font = MUTED_FONT;

  const headerRow = 5;
  const header = ws.getRow(headerRow);
  header.values = cols;
  header.font = { bold: true };
  header.fill = HEADER_FILL;
  header.alignment = { vertical: "middle", wrapText: true };
  ws.columns = widths.map((width) => ({ width }));

  input.rows.forEach((r, i) => {
    const label = r.graded ? "Đã chấm" : "Chờ chấm";
    const excelRow = ws.addRow([
      i + 1,
      r.displayName,
      r.mssv ?? "",
      r.email ?? "",
      r.className ?? "",
      r.sessionTitle ?? "",
      ...(input.showAttempts ? [r.attemptNo, r.counted ? "✓ (cao nhất)" : ""] : []),
      label,
      r.score ?? "",
      r.score != null ? Math.round((r.score / input.totalPoints) * 100) / 10 : "",
      r.aiScore ?? "",
      r.reviewLabel,
      r.submittedAt ? formatDateTime(r.submittedAt) : "",
      r.gradedAt ? formatDateTime(r.gradedAt) : "",
      r.tabSwitchCount,
    ]);
    // MSSV giữ dạng chữ: Excel không được tự bỏ số 0 đầu.
    excelRow.getCell(3).numFmt = "@";
    excelRow.getCell(statusCol + 2).numFmt = "0.0";
    const fill = ORAL_STATUS_FILL[label];
    if (fill) excelRow.getCell(statusCol).fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
  });

  ws.views = [{ state: "frozen", ySplit: headerRow, xSplit: 2 }];
  if (input.rows.length > 0) {
    ws.autoFilter = {
      from: { row: headerRow, column: 1 },
      to: { row: headerRow + input.rows.length, column: cols.length },
    };
  }

  // Sheet 2 thay cho "Theo câu" của đề thi: vấn đáp không có câu cố định, nên ghi nhận xét theo từng lượt, cùng thứ tự người.
  const notes = wb.addWorksheet("Nhận xét");
  const noteCols = ["STT", "Họ tên", "Điểm", "Điểm AI đề xuất", "Nhận xét AI", "Nhận xét của giảng viên"];
  notes.columns = [6, 28, 9, 14, 60, 60].map((width) => ({ width }));
  const noteHeader = notes.getRow(1);
  noteHeader.values = noteCols;
  noteHeader.font = { bold: true };
  noteHeader.fill = HEADER_FILL;
  noteHeader.alignment = { vertical: "middle", wrapText: true, horizontal: "center" };
  noteHeader.height = 32;
  input.rows.forEach((r, i) => {
    const row = notes.addRow([i + 1, r.displayName, r.score ?? "", r.aiScore ?? "", r.aiSummary, r.instructorNotes]);
    row.alignment = { vertical: "top", wrapText: true };
    row.getCell(3).alignment = { horizontal: "center", vertical: "top" };
    row.getCell(4).alignment = { horizontal: "center", vertical: "top" };
  });
  notes.views = [{ state: "frozen", ySplit: 1, xSplit: 2 }];

  return wb.xlsx.writeBuffer().then((b) => Buffer.from(b));
}
