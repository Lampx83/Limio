/**
 * Tệp Excel "Kết quả Gameshow": sheet "Xếp hạng" (mỗi người một dòng, mỗi câu một cột) và sheet "Từng câu".
 * Cùng khuôn với các bảng điểm khác (khối tiêu đề, hàng tiêu đề cột ở hàng 5, đóng băng khung, bộ lọc).
 */
import ExcelJS from "exceljs";
import { formatDateTime } from "../datetime";
import { optionLetter, type GameResults } from "./results";

const HEADER_ROW = 5;
const solid = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const CORRECT_FILL = solid("FFDCFCE7");
const WRONG_FILL = solid("FFFEE2E2");

/** Giây, một chữ số thập phân; để trống khi không có số liệu để Excel không tính nhầm là 0. */
const seconds = (ms: number | null) => (ms === null ? "" : Math.round(ms / 100) / 10);

function addSheet(wb: ExcelJS.Workbook, name: string, r: GameResults, exportedAt: Date, note: string, cols: Array<[string, number]>) {
  const ws = wb.addWorksheet(name);
  ws.columns = cols.map(([, width]) => ({ width }));
  ws.getCell("A1").value = `Kết quả Gameshow: ${r.title}`;
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.getCell("A2").value = `Chơi lúc ${formatDateTime(r.startedAt)} · mã ${r.code}${r.ended ? "" : " · chưa kết thúc"}`;
  ws.getCell("A3").value =
    `${r.players.length} người chơi · ${r.questions.length}/${r.totalQuestions} câu đã chơi · xuất lúc ${formatDateTime(exportedAt)}`;
  ws.getCell("A4").value = note;
  for (const a of ["A3", "A4"]) ws.getCell(a).font = { color: { argb: "FF64748B" } };
  const header = ws.getRow(HEADER_ROW);
  header.values = cols.map(([label]) => label);
  header.font = { bold: true };
  header.fill = solid("FFE2E8F0");
  header.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  return ws;
}

function freezeAndFilter(ws: ExcelJS.Worksheet, rows: number, cols: number, xSplit: number) {
  ws.views = [{ state: "frozen", ySplit: HEADER_ROW, xSplit }];
  if (rows > 0) ws.autoFilter = { from: { row: HEADER_ROW, column: 1 }, to: { row: HEADER_ROW + rows, column: cols } };
}

export async function buildGameResultsWorkbook(r: GameResults, exportedAt: Date): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "FeedBackMe";
  wb.created = exportedAt;

  const base: Array<[string, number]> = [
    ["Hạng", 8],
    ["Người chơi", 28],
    ...(r.teamModeEnabled ? ([["Đội", 18]] as Array<[string, number]>) : []),
    ["Điểm", 10],
    ["Số câu đúng", 10],
    ["Số câu trả lời", 10],
    ["Trả lời trung bình (giây)", 14],
  ];
  const rankCols: Array<[string, number]> = [...base, ...r.questions.map((q): [string, number] => [`Câu ${q.number}`, 9])];
  const ranking = addSheet(wb, "Xếp hạng", r, exportedAt, "Cột từng câu ghi phương án đã chọn: ✓ đúng, ✗ sai, – không trả lời.", rankCols);
  r.players.forEach((p, i) => {
    const row = ranking.getRow(HEADER_ROW + 1 + i);
    row.values = [
      p.rank,
      p.displayName,
      ...(r.teamModeEnabled ? [p.teamName ?? ""] : []),
      p.totalScore,
      p.correctCount,
      p.answeredCount,
      seconds(p.avgResponseMs),
      ...p.marks.map((m) => (m ? `${m.letter} ${m.isCorrect ? "✓" : "✗"}`.trim() : "–")),
    ];
    p.marks.forEach((m, k) => {
      const cell = row.getCell(base.length + 1 + k);
      cell.alignment = { horizontal: "center" };
      if (m) cell.fill = m.isCorrect ? CORRECT_FILL : WRONG_FILL;
    });
  });
  freezeAndFilter(ranking, r.players.length, rankCols.length, 2);

  const maxOptions = Math.max(0, ...r.questions.map((q) => q.options.length));
  const questionCols: Array<[string, number]> = [
    ["Câu", 7],
    ["Nội dung", 60],
    ["Đáp án đúng", 45],
    ["Tỉ lệ đúng", 10],
    ["Số người trả lời", 10],
    ["Không trả lời", 10],
    ["Trả lời trung bình (giây)", 14],
    ...Array.from({ length: maxOptions }, (_, k): [string, number] => [`Chọn ${optionLetter(k)}`, 9]),
  ];
  const byQuestion = addSheet(wb, "Từng câu", r, exportedAt, "Tỉ lệ đúng tính trên số người có trả lời câu đó.", questionCols);
  r.questions.forEach((q, i) => {
    const row = byQuestion.getRow(HEADER_ROW + 1 + i);
    row.values = [
      q.number,
      q.prompt,
      q.options.filter((o) => o.isCorrect).map((o) => `${o.letter}. ${o.label}`).join("; "),
      q.correctRate ?? "",
      q.answeredCount,
      q.skippedCount,
      seconds(q.avgResponseMs),
      ...q.options.map((o) => o.count),
    ];
    row.getCell(4).numFmt = "0%";
    for (const c of [2, 3]) row.getCell(c).alignment = { wrapText: true, vertical: "top" };
    q.options.forEach((o, k) => {
      if (o.isCorrect) row.getCell(8 + k).fill = CORRECT_FILL;
    });
  });
  freezeAndFilter(byQuestion, r.questions.length, questionCols.length, 1);

  return Buffer.from(await wb.xlsx.writeBuffer());
}
