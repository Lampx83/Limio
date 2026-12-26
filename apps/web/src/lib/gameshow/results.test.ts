import { describe, expect, it, vi } from "vitest";
import { buildGameResults, loadGameResults, type QuestionResult, type ResultsInput } from "./results";
import { formatRate, formatSeconds, mostWrongFirst } from "./resultsView";

const findUnique = vi.fn();
vi.mock("@feedbackme/db", () => ({ prisma: { gameSession: { findUnique: (...a: unknown[]) => findUnique(...a) } } }));

const question = (i: number) => ({
  orderIndex: i,
  prompt: `Câu hỏi ${i + 1}`,
  options: ["a", "b", "c"].map((x, k) => ({ id: `q${i}${x}`, label: `Phương án ${x}`, isCorrect: k === 1 })),
});
const player = (id: string, totalScore: number, teamId: string | null = null) => ({
  id,
  displayName: id,
  avatarKey: "fox",
  teamId,
  totalScore,
});
const answer = (participantId: string, questionIndex: number, opt: "a" | "b" | "c", responseTimeMs: number) => ({
  participantId,
  questionIndex,
  chosenOptionId: `q${questionIndex}${opt}`,
  isCorrect: opt === "b",
  responseTimeMs,
});

const input = (over: Partial<ResultsInput> = {}): ResultsInput => ({
  title: "Tọa đàm",
  code: "ABC123",
  status: "ended",
  startedAt: new Date("2026-12-19T02:00:00.000Z"),
  currentQuestionIndex: 1,
  teamModeEnabled: false,
  teams: [],
  questions: [question(1), question(0)],
  participants: [player("Bình", 500), player("An", 900), player("Chi", 500), player("Dung", 0)],
  answers: [answer("An", 0, "b", 2000), answer("An", 1, "b", 4000), answer("Bình", 0, "b", 3000), answer("Bình", 1, "a", 5000), answer("Chi", 0, "c", 1000)],
  ...over,
});

describe("buildGameResults", () => {
  it("xếp hạng đủ mọi người, bằng điểm thì cùng hạng, người không trả lời vẫn có mặt", () => {
    const r = buildGameResults(input());
    expect(r.players.map((p) => [p.rank, p.displayName])).toEqual([[1, "An"], [2, "Bình"], [2, "Chi"], [4, "Dung"]]);
    expect(r.players[3]).toMatchObject({ correctCount: 0, answeredCount: 0, avgResponseMs: null, marks: [null, null] });
  });

  it("mỗi người: số câu đúng, thời gian trung bình, phương án đã chọn theo đúng thứ tự câu", () => {
    const r = buildGameResults(input());
    expect(r.players[0]).toMatchObject({ correctCount: 2, answeredCount: 2, avgResponseMs: 3000 });
    expect(r.players[1]!.marks).toEqual([{ letter: "B", isCorrect: true }, { letter: "A", isCorrect: false }]);
    expect(r.players[2]!.marks).toEqual([{ letter: "C", isCorrect: false }, null]);
  });

  it("từng câu: đếm phương án, tỉ lệ đúng tính trên số người có trả lời", () => {
    const [q1, q2] = buildGameResults(input()).questions;
    expect(q1).toMatchObject({ number: 1, prompt: "Câu hỏi 1", answeredCount: 3, skippedCount: 1, correctCount: 2, avgResponseMs: 2000 });
    expect(q1!.options.map((o) => [o.letter, o.count])).toEqual([["A", 0], ["B", 2], ["C", 1]]);
    expect(q1!.correctRate).toBeCloseTo(2 / 3);
    expect(q2).toMatchObject({ answeredCount: 2, skippedCount: 2, correctRate: 0.5 });
  });

  it("kết thúc sớm: câu chưa chiếu tới không tính", () => {
    const r = buildGameResults(input({ currentQuestionIndex: 0, answers: [answer("An", 0, "b", 2000)] }));
    expect(r.questions).toHaveLength(1);
    expect(r.totalQuestions).toBe(2);
    expect(r.players[0]!.marks).toHaveLength(1);
    expect(r.correctRate).toBe(1);
  });

  it("chưa ai trả lời: tỉ lệ là null chứ không phải 0", () => {
    const r = buildGameResults(input({ answers: [] }));
    expect(r.correctRate).toBeNull();
    expect(r.questions[0]).toMatchObject({ correctRate: null, avgResponseMs: null, skippedCount: 4 });
  });

  it("không có người chơi: không lỗi", () => {
    expect(buildGameResults(input({ participants: [], answers: [] }))).toMatchObject({ players: [], correctRate: null });
  });

  it("chơi theo đội: điểm đội là trung bình cộng, đội trống không hiện", () => {
    const teams = ["Cáo", "Ếch", "Rùa"].map((name, i) => ({ id: `t${i}`, name, colorKey: "red" }));
    const r = buildGameResults(
      input({ teamModeEnabled: true, teams, participants: [player("An", 900, "t0"), player("Bình", 100, "t0"), player("Chi", 700, "t1")] }),
    );
    expect(r.teams.map((t) => [t.rank, t.name, t.avgScore, t.memberCount])).toEqual([[1, "Ếch", 700, 1], [2, "Cáo", 500, 2]]);
    expect(r.players[0]!.teamName).toBe("Cáo");
  });
});

describe("mostWrongFirst", () => {
  const q = (number: number, correctCount: number, answeredCount: number) =>
    ({ number, correctCount, answeredCount, correctRate: answeredCount ? correctCount / answeredCount : null }) as QuestionResult;
  const order = (qs: QuestionResult[]) => mostWrongFirst(qs).map((x) => x.number);

  it("tỉ lệ đúng thấp nhất lên đầu, không sửa mảng gốc", () => {
    const qs = [q(1, 9, 10), q(2, 3, 10), q(3, 6, 10)];
    expect(order(qs)).toEqual([2, 3, 1]);
    expect(qs.map((x) => x.number)).toEqual([1, 2, 3]);
  });

  it("bằng tỉ lệ: nhiều lượt sai hơn trước, rồi theo số câu", () => {
    expect(order([q(1, 1, 2), q(2, 5, 10), q(3, 5, 10)])).toEqual([2, 3, 1]);
  });

  it("câu chưa ai trả lời xuống cuối, sau cả câu đúng 100%; câu sai hết lên đầu", () => {
    expect(order([q(1, 0, 0), q(2, 10, 10), q(3, 0, 4)])).toEqual([3, 2, 1]);
  });
});

describe("loadGameResults", () => {
  it("không có phiên hoặc phiên chưa bắt đầu: null", async () => {
    findUnique.mockResolvedValueOnce(null);
    expect(await loadGameResults("x")).toBeNull();
    findUnique.mockResolvedValueOnce({ ...input(), hostId: "gv", startedAt: null });
    expect(await loadGameResults("x")).toBeNull();
  });

  it("trả kèm hostId để nơi gọi kiểm quyền", async () => {
    findUnique.mockResolvedValueOnce({ ...input(), hostId: "gv" });
    expect(await loadGameResults("x")).toMatchObject({ hostId: "gv", results: { title: "Tọa đàm", ended: true } });
  });
});

describe("cách viết số", () => {
  it("phần trăm và giây kiểu Việt; không có số liệu thì gạch ngang", () => {
    expect([formatRate(2 / 3), formatRate(0), formatRate(null)]).toEqual(["67%", "0%", "–"]);
    expect([formatSeconds(2345), formatSeconds(null)]).toEqual(["2,3 giây", "–"]);
  });
});
