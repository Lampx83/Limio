/**
 * CENTER.C2-QR — cài đặt phiên, câu hỏi soạn nhanh, bản cho sinh viên và đếm câu đúng (hàm thuần).
 */
import { describe, expect, it } from "vitest";
import { QR_QUESTION_TYPES } from "../qrAttendance/constants";
import { buildQuickQuestion, countCorrect, drawQuestionIds, resolveQrSettings, toStudentQuestion, type QrQuestion } from "../qrAttendance/questions";

const q = (id: string, type: QrQuestion["type"], config: unknown): QrQuestion => ({ id, type, prompt: `câu ${id}`, config, points: 2, bankQuestionId: null });

const opts = [
  { id: "a", label: "A", isCorrect: true },
  { id: "b", label: "B", isCorrect: true },
  { id: "c", label: "C", isCorrect: false },
];
const multiAB = q("m", "multi", { options: opts, explanation: "vì" });
const allTypes: QrQuestion[] = [
  q("s", "mcq", { options: [opts[0], opts[2]], explanation: "vì" }),
  multiAB,
  q("t", "true_false_notgiven", { correct: "true", explanation: "vì" }),
  q("g", "gap_fill", { blanks: [{ id: "g1", acceptedAnswers: ["đúng"], matchMode: "case_insensitive" }] }),
  q("o", "ordering", { items: [{ id: "1", label: "một" }, { id: "2", label: "hai" }] }),
  q("p", "matching", { pairs: [{ id: "1", left: "a", right: "b" }, { id: "2", left: "c", right: "d" }] }),
  q("n", "numerical", { expected: 42, tolerance: 0.5 }),
  q("d", "drag_drop_fill", { tokens: [{ id: "1", label: "x", blankIndex: 1 }, { id: "2", label: "y", blankIndex: null }] }),
];
const five = Array.from({ length: 5 }, (_, i) => q(`k${i}`, "true_false_notgiven", { correct: "true" }));

describe("cài đặt phiên", () => {
  it("cài đặt mặc định và giới hạn", () => {
    expect(resolveQrSettings({}, 3)).toEqual({ perStudent: 3, durationSec: 90, intakeMin: 5, minCorrect: 0, requireRescan: false });
    expect(resolveQrSettings({ perStudent: 1 }, 5).durationSec).toBe(30);
    expect(resolveQrSettings({}, 20).durationSec).toBe(600);
    expect(resolveQrSettings({ perStudent: 2, durationSec: 15, intakeMin: 30, minCorrect: 2, requireRescan: true }, 3)).toEqual({
      perStudent: 2,
      durationSec: 15,
      intakeMin: 30,
      minCorrect: 2,
      requireRescan: true,
    });
    for (const bad of [{ perStudent: 0 }, { perStudent: 4 }, { durationSec: 14 }, { durationSec: 901 }, { intakeMin: 0 }, { intakeMin: 31 }, { minCorrect: 4 }, { minCorrect: -1 }, { perStudent: 1.5 }])
      expect(() => resolveQrSettings(bad, 3), JSON.stringify(bad)).toThrow("validation_failed");
    expect(() => resolveQrSettings({}, 0)).toThrow("validation_failed");
    expect(() => resolveQrSettings({}, 21)).toThrow("validation_failed");
  });
});

describe("câu soạn nhanh", () => {
  const quick = (kind: "single" | "multi", flags: boolean[]) => ({ kind, prompt: " Câu hỏi? ", options: flags.map((isCorrect, i) => ({ label: `đáp án ${i}`, isCorrect })) });

  it("một đáp án thành mcq, nhiều đáp án thành multi", () => {
    const one = buildQuickQuestion(quick("single", [true, false]));
    expect(one).toMatchObject({ type: "mcq", prompt: "Câu hỏi?", points: 1, bankQuestionId: null });
    const many = buildQuickQuestion(quick("multi", [true, true, false]));
    expect(many.type).toBe("multi");
    expect(many.id).not.toBe(one.id);
    const ids = (many.config as { options: Array<{ id: string }> }).options.map((o) => o.id);
    expect(new Set(ids).size).toBe(3);
  });

  it("từ chối câu thiếu đề, thiếu hoặc thừa đáp án, đánh dấu đúng sai kiểu", () => {
    for (const bad of [
      { ...quick("single", [true, false]), prompt: "  " },
      quick("single", [true]),
      quick("single", [true, false, false, false, false, false, false]),
      quick("single", [true, true]),
      quick("single", [false, false]),
      quick("multi", [false, false]),
    ])
      expect(() => buildQuickQuestion(bad)).toThrow("validation_failed");
  });
});

describe("bản cho sinh viên", () => {
  it("Q8: không lộ đáp án, mọi dạng được phép đều có", () => {
    expect(allTypes.map((x) => x.type).sort()).toEqual([...QR_QUESTION_TYPES].sort());
    const json = JSON.stringify(allTypes.map((x) => toStudentQuestion(x, "att1")));
    for (const k of ["isCorrect", "acceptedAnswers", "explanation", "\"correct\"", "blankIndex", "expected", "tolerance", "bankQuestionId"])
      expect(json).not.toContain(k);
  });

  it("chỉ câu trắc nghiệm có thứ tự đáp án xáo, đủ mọi đáp án và ổn định theo lượt", () => {
    const a = toStudentQuestion(multiAB, "att1");
    expect([...a.optionOrder!].sort()).toEqual(["a", "b", "c"]);
    expect(toStudentQuestion(multiAB, "att1")).toEqual(a);
    expect(toStudentQuestion(allTypes[6]!, "att1").optionOrder).toBeUndefined();
  });

  it("rút đúng k câu, ổn định theo lượt, khác nhau giữa các lượt", () => {
    expect(drawQuestionIds(five, 2, "att1")).toHaveLength(2);
    expect(drawQuestionIds(five, 2, "att1")).toEqual(drawQuestionIds(five, 2, "att1"));
    expect(new Set(drawQuestionIds(five, 5, "att1")).size).toBe(5);
    const draws = new Set(Array.from({ length: 20 }, (_, i) => drawQuestionIds(five, 2, `att${i}`).join()));
    expect(draws.size).toBeGreaterThan(3);
  });
});

describe("đếm câu đúng", () => {
  it("đúng một phần tính là sai; không trả lời là sai", () => {
    expect(countCorrect([multiAB], ["m"], { m: { optionIds: ["a"] } })).toBe(0);
    expect(countCorrect([multiAB], ["m"], { m: { optionIds: ["a", "b"] } })).toBe(1);
    expect(countCorrect([multiAB], ["m"], {})).toBe(0);
    expect(countCorrect(allTypes, allTypes.map((x) => x.id), {})).toBe(0);
  });

  it("chỉ đếm câu đã rút; câu 0 điểm bỏ trống không được tính đúng", () => {
    const zero = { ...multiAB, id: "z", points: 0 };
    expect(countCorrect([multiAB, zero], ["z"], {})).toBe(0);
    expect(countCorrect([multiAB, zero], ["z"], { z: { optionIds: ["b", "a"] }, m: { optionIds: ["a", "b"] } })).toBe(1);
  });

  it("câu trả lời dị dạng tính là sai chứ không làm lỗi cả lượt", () => {
    expect(countCorrect([multiAB], ["m"], { m: { optionIds: "a" } })).toBe(0);
    expect(countCorrect(allTypes, allTypes.map((x) => x.id), Object.fromEntries(allTypes.map((x) => [x.id, 5])))).toBe(0);
  });
});
