import { describe, expect, it } from "vitest";
import type { ListeningEvidence, ListeningInfoKind, PostChecklist, PreChecklist } from "@feedbackme/shared-types";
import { chooseStrategies } from "./rules";

const PRE: PreChecklist = { sawTopic: true, activatedKnowledge: true, goals: ["main_idea"], willSlowDown: false, prediction: "mid", strategies: ["main_first"] };
/** Phiếu trung tính: không sinh dấu hiệu nào ngoài điểm khó "tốc độ" (bắt buộc chọn ít nhất một). */
const POST: PostChecklist = { mainIdea: "yes", attitude: "yes", summary: "yes", goalReached: "mid", difficulties: ["speed"], effective: ["relisten_keywords"], errors: [], noErrors: true, adjustments: [], adjustmentsOther: "x" };

type Kinds = Partial<Record<ListeningInfoKind, [wrong: number, total: number]>>;
function ev(o: { pre?: Partial<PreChecklist>; post?: Partial<PostChecklist>; form?: Kinds; dialogues?: number; recent?: ListeningEvidence["recent"] } = {}): ListeningEvidence {
  const form = o.form ?? { number: [0, 5], spelling: [0, 5] };
  return {
    pre: { ...PRE, ...o.pre },
    post: { ...POST, ...o.post },
    form: { dialoguesChecked: o.dialogues ?? 6, byKind: Object.fromEntries(Object.entries(form).map(([k, v]) => [k, { wrong: v![0], total: v![1] }])) },
    recent: o.recent ?? [],
  };
}
const codes = (e: ListeningEvidence) => chooseStrategies(e).strategies.map((s) => s.code);
const score = (e: ListeningEvidence, code: string) => chooseStrategies(e).scores[code as "CL1"] ?? 0;
/** Bỏ điểm khó mặc định để nhìn riêng một dấu hiệu. */
const none = { difficulties: [] as PostChecklist["difficulties"] };

describe("bảng dấu hiệu §5.3", () => {
  it.each([["number", "CL1"], ["spelling", "CL2"], ["datetime", "CL4"], ["person", "CL4"], ["thing", "CL9"], ["idea", "CL12"]] as const)("form sai loại %s → %s 3 điểm", (kind, code) => {
    expect(score(ev({ post: none, form: { [kind]: [2, 5] } }), code)).toBe(3);
  });
  it("chưa đủ 2 ô hoặc chưa đủ 40% thì không tính", () => {
    expect(score(ev({ form: { number: [1, 1] } }), "CL1")).toBe(0);
    expect(score(ev({ form: { number: [2, 6] } }), "CL1")).toBe(0);
  });
  it.each([
    ["similar_sounds", "CL8"], ["ending_sounds", "CL8"], ["linking", "CL7"], ["word_stress", "CL9"], ["unknown_words", "CL10"], ["meaning_in_context", "CL11"], ["every_word", "CL3"],
    ["main_vs_detail", "CL3"], ["lost_focus", "CL14"], ["subtitles", "CL13"], ["slow_notes", "CL12"], ["panic", "CL15"], ["attitude", "CL16"],
  ] as const)("lỗi %s → %s 2 điểm", (err, code) => {
    expect(score(ev({ post: { ...none, errors: [err], noErrors: false } }), code)).toBe(2);
  });
  it.each([["sounds", "CL8"], ["speed", "CL5"], ["new_words", "CL10"], ["focus", "CL14"], ["main_vs_detail", "CL3"], ["attitude", "CL16"]] as const)("khó nhất %s → %s 1 điểm", (d, code) => {
    expect(score(ev({ post: { difficulties: [d] } }), code)).toBe(1);
  });
  it.each([["slow_first", "CL5"], ["more_dictation", "CL8"], ["relisten", "CL6"], ["preview_words", "CL10"], ["less_subtitles", "CL13"], ["focus_notes", "CL12"]] as const)("định điều chỉnh %s → %s 1 điểm", (a, code) => {
    expect(score(ev({ post: { ...none, adjustments: [a] } }), code)).toBe(1);
  });
  it("không hiểu ý chính HOẶC không tóm tắt được chỉ cộng một lần; 'một phần' không cộng", () => {
    expect(score(ev({ post: { ...none, mainIdea: "no", summary: "no" } }), "CL3")).toBe(1);
    expect(score(ev({ post: { ...none, summary: "no" } }), "CL3")).toBe(1);
    expect(score(ev({ post: { ...none, mainIdea: "partly" } }), "CL3")).toBe(0);
  });
  it("mục tiêu thái độ + chưa rõ → CL16; mục tiêu chi tiết + dưới 50% → CL4", () => {
    expect(score(ev({ pre: { goals: ["attitude"] }, post: { ...none, attitude: "unclear" } }), "CL16")).toBe(1);
    expect(score(ev({ post: { ...none, attitude: "unclear" } }), "CL16")).toBe(0);
    expect(score(ev({ pre: { goals: ["details"] }, post: none, form: { thing: [6, 10] } }), "CL4")).toBe(1);
    expect(score(ev({ pre: { goals: ["details"] }, post: none, form: { thing: [5, 10] } }), "CL4")).toBe(0);
  });
});

describe("chọn 1–2 chiến lược", () => {
  it("chiến lược thứ hai chỉ lấy khi được từ 2 điểm", () => {
    expect(codes(ev({ form: { number: [3, 5] } }))).toEqual(["CL1"]);
    expect(codes(ev({ form: { number: [3, 5] }, post: { errors: ["linking"], noErrors: false } }))).toEqual(["CL1", "CL7"]);
  });
  it("bằng điểm: bằng chứng form → điều định điều chỉnh → lâu chưa gợi ý → thứ tự mã", () => {
    // CL8 = 2 (lỗi) + 1 (khó) = 3 bằng CL2 = 3 từ form.
    expect(codes(ev({ form: { spelling: [3, 5] }, post: { difficulties: ["sounds"], errors: ["ending_sounds"], noErrors: false } }))[0]).toBe("CL2");
    // CL10 và CL13 cùng 3; chỉ CL13 trùng điều định điều chỉnh.
    expect(codes(ev({ post: { difficulties: ["new_words"], errors: ["unknown_words", "subtitles"], noErrors: false, adjustments: ["less_subtitles"] } }))[0]).toBe("CL13");
    expect(codes(ev({ post: { ...none, errors: ["linking", "panic"], noErrors: false }, recent: [["CL7"]] }))).toEqual(["CL15", "CL7"]);
    expect(codes(ev({ post: { ...none, errors: ["linking", "panic"], noErrors: false } }))).toEqual(["CL7", "CL15"]);
  });
  it("gợi ý hai bài liền mà vẫn đứng đầu thì ghép CL6 và báo còn kéo dài", () => {
    const e = ev({ form: { number: [4, 5] }, post: { errors: ["linking"], noErrors: false }, recent: [["CL1"], ["CL1", "CL7"]] });
    expect(codes(e)).toEqual(["CL1", "CL6"]);
    expect(chooseStrategies(e).persistent).toBe(true);
    expect(chooseStrategies({ ...e, recent: [["CL1"], ["CL7"]] }).persistent).toBe(false);
  });
  it("chiến lược sinh viên báo hiệu quả thì nhắc giữ, không gợi ý lại như điều mới", () => {
    const d = chooseStrategies(ev({ post: { effective: ["slow_down"], difficulties: ["speed"], errors: ["linking"], noErrors: false } }));
    expect(d.strategies.map((s) => s.code)).toEqual(["CL7"]);
    expect(d.keep).toEqual(["slow_down"]);
  });
  it("không có dấu hiệu: trên 70% thì giữ cách đang dùng, còn lại dùng CL4", () => {
    const good = chooseStrategies(ev({ post: none, form: { number: [1, 5] } }));
    expect(good.strategies).toEqual([]);
    expect(good.fallback).toBe("keep_going");
    const ok = chooseStrategies(ev({ post: none, form: { number: [1, 2], spelling: [1, 2] } }));
    expect(ok.strategies.map((s) => s.code)).toEqual(["CL4"]);
    expect(ok.fallback).toBe("read_form_first");
  });
});

describe("so dự đoán với thực tế", () => {
  it.each([["over70", 5, "above"], ["mid", 5, "match"], ["under50", 5, "below"], ["mid", 3, "match"], ["mid", 2, "below"], ["mid", 6, "above"]] as const)("dự đoán %s, sai %i/10 → %s", (prediction, wrong, outcome) => {
    expect(chooseStrategies(ev({ pre: { prediction }, form: { number: [wrong, 10] } })).prediction?.outcome).toBe(outcome);
  });
  it("dưới 3 hội thoại thì không so", () => {
    expect(chooseStrategies(ev({ dialogues: 2 })).prediction).toBeNull();
  });
});

it("mười bộ phiếu khác nhau cho ra ít nhất chín kết quả khác nhau", () => {
  const cases = [
    ev({ form: { number: [4, 6] } }),
    ev({ form: { spelling: [4, 6] } }),
    ev({ form: { thing: [2, 3] }, post: { errors: ["word_stress"], noErrors: false } }),
    ev({ post: { errors: ["linking"], noErrors: false } }),
    ev({ post: { errors: ["every_word"], noErrors: false, mainIdea: "no", difficulties: ["main_vs_detail"] } }),
    ev({ post: { errors: ["unknown_words"], noErrors: false, difficulties: ["new_words"] } }),
    ev({ post: { errors: ["lost_focus"], noErrors: false, difficulties: ["focus"] } }),
    ev({ post: { errors: ["subtitles", "slow_notes"], noErrors: false } }),
    ev({ post: { errors: ["panic"], noErrors: false } }),
    ev({ form: { number: [4, 6], spelling: [4, 6] } }),
  ];
  expect(new Set(cases.map((c) => codes(c).join("+"))).size).toBeGreaterThanOrEqual(9);
});
