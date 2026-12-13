import ExcelJS from "exceljs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CourseAuthzError } from "@feedbackme/core-lms";
import { GET } from "./route";

const requireUserId = vi.fn();
const overview = vi.fn();
const findUsers = vi.fn();

vi.mock("@/lib/session", () => ({ requireUserId: () => requireUserId() }));
vi.mock("@feedbackme/db", async (original) => ({
  ...(await original<typeof import("@feedbackme/db")>()),
  prisma: { user: { findMany: (...a: unknown[]) => findUsers(...a) } },
}));
vi.mock("@feedbackme/core-lms", async (original) => ({
  ...(await original<typeof import("@feedbackme/core-lms")>()),
  getCourseAttendanceOverview: (...a: unknown[]) => overview(...a),
}));

const sections = [
  { id: "s1", label: "K65A" },
  { id: "s2", label: "K65B" },
];

function viewOf(selected: string) {
  const one = selected !== "all";
  return {
    courseId: "c1",
    courseTitle: "UI/UX",
    sections,
    selected,
    meetings: one ? [{ id: `${selected}-m`, sectionId: selected, startsAt: "2026-12-03T01:00:00.000Z", lock: null }] : [],
    meetingCount: 1,
    rows: one
      ? [{ userId: `${selected}-u`, displayName: `SV ${selected}`, email: `${selected}@e.com`, sectionId: selected, sectionLabel: selected, cells: ["present"], scores: [null], present: 1, late: 0, absent: 0, excused: 0, attendedRate: 1, consecutiveAbsent: 0, needsAttention: false }]
      : [],
  };
}

const get = (query = "") => GET(new Request(`http://x/api/courses/c1/attendance-export${query}`), { params: Promise.resolve({ id: "c1" }) });

async function workbook(res: Response) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await res.arrayBuffer());
  return wb;
}

describe("GET /api/courses/[id]/attendance-export", () => {
  beforeEach(() => {
    requireUserId.mockReset().mockResolvedValue("gv");
    overview.mockReset().mockImplementation(async (_actor: string, _course: string, lop?: string) => viewOf(lop ?? "s1"));
    findUsers.mockReset().mockResolvedValue([{ id: "s1-u", studentCode: "0012" }]);
  });

  it("chưa đăng nhập: 401, không đọc dữ liệu", async () => {
    requireUserId.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
    expect(overview).not.toHaveBeenCalled();
  });

  it("không có quyền với khoá: 403, không đọc thông tin sinh viên", async () => {
    overview.mockRejectedValue(new CourseAuthzError("forbidden"));
    expect((await get("?lop=s1")).status).toBe(403);
    expect(findUsers).not.toHaveBeenCalled();
  });

  it("một lớp: tải .xlsx của đúng lớp đang xem, tên tệp có lớp và khoá, kèm MSSV", async () => {
    const res = await get("?lop=s1");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(decodeURIComponent(res.headers.get("content-disposition")!)).toMatch(/Điểm danh - K65A - UI UX - \d{2}-\d{2}-\d{4}\.xlsx/);
    const wb = await workbook(res);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["K65A"]);
    expect(wb.worksheets[0]!.getRow(6).getCell(2).value).toBe("SV s1");
    expect(wb.worksheets[0]!.getRow(6).getCell(3).value).toBe("0012");
    expect(overview).toHaveBeenCalledWith("gv", "c1", "s1");
  });

  it("Tất cả lớp: mỗi lớp được xem một sheet, có đủ cột buổi", async () => {
    const res = await get("?lop=all");
    const wb = await workbook(res);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["K65A", "K65B"]);
    expect(wb.worksheets[1]!.getRow(6).getCell(5).value).toBe("Có mặt");
    expect(decodeURIComponent(res.headers.get("content-disposition")!)).toContain("Điểm danh - Tất cả lớp - UI UX");
  });

  it("không có lớp nào để xem: 404", async () => {
    overview.mockResolvedValue({ ...viewOf("all"), sections: [], selected: null });
    expect((await get()).status).toBe(404);
  });
});
