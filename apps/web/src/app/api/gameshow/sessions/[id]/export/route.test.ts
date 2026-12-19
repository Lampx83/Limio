import ExcelJS from "exceljs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const requireUserId = vi.fn();
const findUnique = vi.fn();
vi.mock("@/lib/session", () => ({ requireUserId: () => requireUserId() }));
vi.mock("@feedbackme/db", async (original) => ({
  ...(await original<typeof import("@feedbackme/db")>()),
  prisma: { gameSession: { findUnique: (...a: unknown[]) => findUnique(...a) } },
}));

const question = (i: number) => ({
  orderIndex: i,
  prompt: `Câu hỏi ${i + 1}`,
  options: ["a", "b"].map((x, k) => ({ id: `q${i}${x}`, label: x.toUpperCase(), isCorrect: k === 1 })),
});
const gameSession = (over = {}) => ({
  hostId: "gv",
  title: "Tọa đàm 19/12",
  code: "ABC123",
  status: "ended",
  startedAt: new Date("2026-12-19T02:00:00.000Z"),
  currentQuestionIndex: 1,
  teamModeEnabled: false,
  teams: [],
  questions: [question(0), question(1)],
  participants: [
    { id: "p1", displayName: "An", avatarKey: "fox", teamId: null, totalScore: 900 },
    { id: "p2", displayName: "=1+1", avatarKey: "cat", teamId: null, totalScore: 0 },
  ],
  answers: [
    { participantId: "p1", questionIndex: 0, chosenOptionId: "q0b", isCorrect: true, responseTimeMs: 2340 },
    { participantId: "p2", questionIndex: 0, chosenOptionId: "q0a", isCorrect: false, responseTimeMs: 4000 },
  ],
  ...over,
});

const get = () => GET(new Request("http://x/"), { params: Promise.resolve({ id: "s1" }) });
const values = (ws: ExcelJS.Worksheet, n: number) => (ws.getRow(n).values as unknown[]).slice(1);

describe("GET /api/gameshow/sessions/[id]/export", () => {
  beforeEach(() => {
    requireUserId.mockReset().mockResolvedValue("gv");
    findUnique.mockReset().mockResolvedValue(gameSession());
  });

  it("chưa đăng nhập 401 (không đọc DB), người khác 403, không có phiên hoặc chưa bắt đầu 404", async () => {
    requireUserId.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
    expect(findUnique).not.toHaveBeenCalled();
    requireUserId.mockResolvedValue("nguoi-khac");
    expect((await get()).status).toBe(403);
    requireUserId.mockResolvedValue("gv");
    findUnique.mockResolvedValue(null);
    expect((await get()).status).toBe(404);
    findUnique.mockResolvedValue(gameSession({ startedAt: null }));
    expect((await get()).status).toBe(404);
  });

  it("hai sheet đúng số liệu; tên người chơi không bao giờ thành công thức", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(decodeURIComponent(res.headers.get("Content-Disposition")!)).toContain("Kết quả Gameshow - Tọa đàm 19 12 - 19-12-2026.xlsx");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await res.arrayBuffer());
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Xếp hạng", "Từng câu"]);

    const [ranking, byQuestion] = wb.worksheets as [ExcelJS.Worksheet, ExcelJS.Worksheet];
    expect(values(ranking, 5)).toEqual(["Hạng", "Người chơi", "Điểm", "Số câu đúng", "Số câu trả lời", "Trả lời trung bình (giây)", "Câu 1", "Câu 2"]);
    expect(values(ranking, 6)).toEqual([1, "An", 900, 1, 1, 2.3, "B ✓", "–"]);
    expect(values(ranking, 7)).toEqual([2, "=1+1", 0, 0, 1, 4, "A ✗", "–"]);
    expect(ranking.getRow(7).getCell(2).type).toBe(ExcelJS.ValueType.String);

    expect(values(byQuestion, 6)).toEqual([1, "Câu hỏi 1", "B. B", 0.5, 2, 0, 3.2, 1, 1]);
    // Chưa ai trả lời: để trống chứ không ghi 0%.
    expect(values(byQuestion, 7)).toEqual([2, "Câu hỏi 2", "B. B", "", 0, 2, "", 0, 0]);
  });

  it("chơi theo đội thì có cột Đội", async () => {
    findUnique.mockResolvedValue(
      gameSession({
        teamModeEnabled: true,
        teams: [{ id: "t", name: "Đội Cáo", colorKey: "red" }],
        participants: [{ id: "p1", displayName: "An", avatarKey: "fox", teamId: "t", totalScore: 900 }],
      }),
    );
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await (await get()).arrayBuffer());
    expect(values(wb.worksheets[0]!, 6).slice(0, 4)).toEqual([1, "An", "Đội Cáo", 900]);
  });
});
