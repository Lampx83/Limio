/**
 * Tệp Excel "Điểm danh" của trang tổng hợp: mỗi lớp một sheet, mỗi sinh viên một dòng, mỗi buổi một cột.
 * Cùng khuôn với các bảng điểm (khối tiêu đề, hàng tiêu đề cột ở hàng 5, STT, MSSV dạng chữ, đóng băng khung, bộ lọc).
 */
import ExcelJS from "exceljs";
import type { AttendanceOverviewRow } from "@feedbackme/core-lms";
import { ATTENDANCE_CELL_TEXT, meetingColumnLabels } from "./attendanceOverviewView";
import { formatDate, formatTime } from "./datetime";

export interface AttendanceClassSheet {
  label: string;
  /** Giờ bắt đầu các buổi, thẳng hàng với `cells` và `scores` của mỗi dòng. */
  startsAts: string[];
  rows: Array<
    Pick<AttendanceOverviewRow, "displayName" | "email" | "cells" | "scores" | "present" | "late" | "absent" | "excused" | "attendedRate"> & {
      /** Mã sinh viên do chính sinh viên khai; trống khi chưa khai. */
      mssv: string | null;
    }
  >;
}

export interface AttendanceWorkbookInput {
  courseTitle: string;
  exportedAt: Date;
  classes: AttendanceClassSheet[];
}

const HEADER_ROW = 5;
const solid = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const HEADER_FILL = solid("FFE2E8F0");
const STATUS_FILL = {
  present: solid("FFDCFCE7"),
  late: solid("FFFEF3C7"),
  absent: solid("FFFEE2E2"),
  excused: solid("FFDBEAFE"),
};

/** Tên sheet theo luật Excel: bỏ ký tự cấm, tối đa 31 ký tự, không trùng ("History" bị Excel giữ riêng). */
function sheetName(label: string, used: Set<string>): string {
  const clean = label.replace(/[\\/*?:[\]]/g, " ").replace(/\s+/g, " ").replace(/^'+|'+$/g, "").trim() || "Lớp";
  let name = clean.slice(0, 31).trim();
  for (let n = 2; used.has(name.toLowerCase()); n++) {
    const suffix = ` (${n})`;
    name = `${clean.slice(0, 31 - suffix.length).trim()}${suffix}`;
  }
  used.add(name.toLowerCase());
  return name;
}

function addClassSheet(wb: ExcelJS.Workbook, name: string, input: AttendanceWorkbookInput, cls: AttendanceClassSheet) {
  const ws = wb.addWorksheet(name);
  const meetings = meetingColumnLabels(cls.startsAts).map((l) => (l.time ? `${l.day} ${l.time}` : l.day));
  const cols = ["STT", "Sinh viên", "MSSV", "Email", ...meetings, "Có mặt", "Muộn", "Vắng", "Có phép", "Chuyên cần"];
  ws.columns = [6, 28, 14, 30, ...meetings.map(() => 15), 9, 9, 9, 10, 12].map((width) => ({ width }));

  const hasQuiz = cls.rows.some((r) => r.scores.some(Boolean));
  ws.getCell("A1").value = `Điểm danh: ${input.courseTitle}`;
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.getCell("A2").value = /^lớp /i.test(cls.label) ? cls.label : `Lớp: ${cls.label}`;
  ws.getCell("A3").value =
    `Xuất lúc ${formatTime(input.exportedAt)} ${formatDate(input.exportedAt)} · ${cls.rows.length} sinh viên · ${meetings.length} buổi`;
  ws.getCell("A4").value =
    "Chuyên cần = (có mặt + muộn) / (có mặt + muộn + vắng); có phép và chưa điểm danh (–) không tính." +
    (hasQuiz ? " Số trong ngoặc là điểm quiz (số câu đúng / số câu)." : "");
  for (const a of ["A3", "A4"]) ws.getCell(a).font = { color: { argb: "FF64748B" } };

  const header = ws.getRow(HEADER_ROW);
  header.values = cols;
  header.font = { bold: true };
  header.fill = HEADER_FILL;
  header.alignment = { vertical: "middle", horizontal: "center", wrapText: true };

  cls.rows.forEach((r, i) => {
    const marks = r.cells.map((status, k) => {
      const score = r.scores[k];
      const text = status ? ATTENDANCE_CELL_TEXT[status] : "–";
      return score ? `${text} (${score.correct}/${score.total})` : text;
    });
    const row = ws.getRow(HEADER_ROW + 1 + i);
    row.values = [i + 1, r.displayName, r.mssv ?? "", r.email, ...marks, r.present, r.late, r.absent, r.excused, r.attendedRate ?? ""];
    // MSSV giữ dạng chữ: Excel không được tự bỏ số 0 đầu.
    row.getCell(3).numFmt = "@";
    row.getCell(cols.length).numFmt = "0%";
    r.cells.forEach((status, k) => {
      const cell = row.getCell(5 + k);
      cell.alignment = { horizontal: "center" };
      if (status) cell.fill = STATUS_FILL[status];
    });
  });

  ws.views = [{ state: "frozen", ySplit: HEADER_ROW, xSplit: 2 }];
  if (cls.rows.length > 0) {
    ws.autoFilter = { from: { row: HEADER_ROW, column: 1 }, to: { row: HEADER_ROW + cls.rows.length, column: cols.length } };
  }
}

export function buildAttendanceWorkbook(input: AttendanceWorkbookInput): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "FeedBackMe";
  wb.created = input.exportedAt;
  const used = new Set(["history"]);
  for (const cls of input.classes) addClassSheet(wb, sheetName(cls.label, used), input, cls);
  return wb.xlsx.writeBuffer().then((b) => Buffer.from(b));
}
