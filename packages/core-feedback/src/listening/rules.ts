import type {
  ListeningBand,
  ListeningEvidence,
  ListeningInfoKind,
  ListeningStrategyCode,
  PostAdjustment,
  PostDifficulty,
  PostEffective,
  PostError,
} from "@feedbackme/shared-types";
import { EFFECTIVE_STRATEGY, STRATEGY_ORDER } from "./catalog";

/** Đổi bảng dưới đây thì tăng phiên bản: mỗi gợi ý lưu kèm nó, hai phiên bản không so trực tiếp với nhau. */
export const LISTENING_RULES_VERSION = "a2-listening.v1";

const FORM_RULE: Record<ListeningInfoKind, ListeningStrategyCode> = { number: "CL1", spelling: "CL2", datetime: "CL4", person: "CL4", thing: "CL9", idea: "CL12" };
const ERROR_RULE: Record<PostError, ListeningStrategyCode> = {
  similar_sounds: "CL8", ending_sounds: "CL8", linking: "CL7", word_stress: "CL9", unknown_words: "CL10", meaning_in_context: "CL11", every_word: "CL3",
  main_vs_detail: "CL3", lost_focus: "CL14", subtitles: "CL13", slow_notes: "CL12", panic: "CL15", attitude: "CL16",
};
const DIFFICULTY_RULE: Record<PostDifficulty, ListeningStrategyCode> = { sounds: "CL8", speed: "CL5", new_words: "CL10", focus: "CL14", main_vs_detail: "CL3", attitude: "CL16" };
export const ADJUSTMENT_RULE: Record<PostAdjustment, ListeningStrategyCode> = { slow_first: "CL5", more_dictation: "CL8", relisten: "CL6", preview_words: "CL10", less_subtitles: "CL13", focus_notes: "CL12" };

/** Một dấu hiệu dẫn tới một chiến lược, vd `form:number`, `error:linking`. Chỉ là mã, không mang chữ sinh viên viết. */
export type ListeningSignal = `${"form" | "error" | "difficulty" | "plan" | "goal" | "result"}:${string}`;

export interface ListeningDecision {
  rulesVersion: string;
  strategies: Array<{ code: ListeningStrategyCode; score: number; signals: ListeningSignal[] }>;
  /** Điểm của mọi chiến lược có dấu hiệu, kể cả chiến lược không được chọn. */
  scores: Partial<Record<ListeningStrategyCode, number>>;
  /** Chiến lược đứng đầu đã được gợi ý ở cả hai bài liền trước. */
  persistent: boolean;
  /** Điều sinh viên báo hiệu quả, nên giữ. */
  keep: PostEffective[];
  /** Không có dấu hiệu nào: giữ cách đang dùng, hoặc đọc form trước khi nghe. */
  fallback: "keep_going" | "read_form_first" | null;
  /** Null khi mới kiểm tra form của dưới 3 hội thoại. `above`: dự đoán cao hơn thực tế. */
  prediction: { predicted: ListeningBand; actual: ListeningBand; outcome: "match" | "above" | "below" } | null;
  form: { correct: number; total: number; percent: number; weakKinds: ListeningInfoKind[] };
}

const BAND_ORDER: ListeningBand[] = ["under50", "mid", "over70"];
export function bandOf(correct: number, total: number): ListeningBand {
  const pct = total > 0 ? (correct / total) * 100 : 0;
  return pct < 50 ? "under50" : pct <= 70 ? "mid" : "over70";
}

export function chooseStrategies(e: ListeningEvidence): ListeningDecision {
  const signals = new Map<ListeningStrategyCode, { score: number; list: ListeningSignal[] }>();
  const add = (code: ListeningStrategyCode, points: number, signal: ListeningSignal) => {
    const cur = signals.get(code) ?? { score: 0, list: [] };
    signals.set(code, { score: cur.score + points, list: [...cur.list, signal] });
  };

  let wrong = 0;
  let total = 0;
  const weakKinds: ListeningInfoKind[] = [];
  for (const [kind, r] of Object.entries(e.form.byKind) as Array<[ListeningInfoKind, { wrong: number; total: number }]>) {
    wrong += r.wrong;
    total += r.total;
    if (r.wrong >= 2 && r.wrong / r.total >= 0.4) {
      weakKinds.push(kind);
      add(FORM_RULE[kind], 3, `form:${kind}`);
    }
  }
  const correct = total - wrong;
  const actual = bandOf(correct, total);

  const { pre, post } = e;
  for (const x of post.errors) add(ERROR_RULE[x], 2, `error:${x}`);
  for (const x of post.difficulties) add(DIFFICULTY_RULE[x], 1, `difficulty:${x}`);
  if (post.mainIdea === "no" || post.summary === "no") add("CL3", 1, "result:main_idea");
  if (pre.goals.includes("attitude") && post.attitude === "unclear") add("CL16", 1, "goal:attitude");
  if (pre.goals.includes("details") && total > 0 && actual === "under50") add("CL4", 1, "goal:details");
  for (const x of post.adjustments) add(ADJUSTMENT_RULE[x], 1, `plan:${x}`);

  const already = new Set(post.effective.map((x) => EFFECTIVE_STRATEGY[x]).filter(Boolean));
  const planned = new Set(post.adjustments.map((x) => ADJUSTMENT_RULE[x]));
  const lastSeen = (code: ListeningStrategyCode) => {
    const i = e.recent.findIndex((codes) => codes.includes(code));
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  const flag = (b: boolean) => (b ? 1 : 0);
  const ranked = [...signals.entries()]
    .filter(([code]) => !already.has(code))
    .map(([code, s]) => ({ code, score: s.score, signals: s.list, fromForm: s.list.some((x) => x.startsWith("form:")) }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        flag(b.fromForm) - flag(a.fromForm) ||
        flag(planned.has(b.code)) - flag(planned.has(a.code)) ||
        lastSeen(b.code) - lastSeen(a.code) ||
        STRATEGY_ORDER.indexOf(a.code) - STRATEGY_ORDER.indexOf(b.code),
    )
    .map(({ code, score, signals: list }) => ({ code, score, signals: list }));

  const top = ranked[0];
  let strategies: ListeningDecision["strategies"] = [];
  let fallback: ListeningDecision["fallback"] = null;
  let persistent = false;
  if (!top) {
    fallback = actual === "over70" ? "keep_going" : "read_form_first";
    if (fallback === "read_form_first") strategies = [{ code: "CL4", score: 0, signals: [] }];
  } else {
    persistent = e.recent.length >= 2 && e.recent.slice(0, 2).every((codes) => codes.includes(top.code));
    const second = ranked[1] && ranked[1].score >= 2 ? ranked[1] : undefined;
    const partner = persistent && top.code !== "CL6" ? (ranked.find((r) => r.code === "CL6") ?? { code: "CL6" as const, score: 0, signals: [] }) : second;
    strategies = partner ? [top, partner] : [top];
  }

  const gap = BAND_ORDER.indexOf(pre.prediction) - BAND_ORDER.indexOf(actual);
  return {
    rulesVersion: LISTENING_RULES_VERSION,
    strategies,
    scores: Object.fromEntries([...signals.entries()].map(([c, s]) => [c, s.score])),
    persistent,
    keep: post.effective,
    fallback,
    prediction: e.form.dialoguesChecked >= 3 ? { predicted: pre.prediction, actual, outcome: gap === 0 ? "match" : gap > 0 ? "above" : "below" } : null,
    form: { correct, total, percent: total > 0 ? Math.round((correct / total) * 100) : 0, weakKinds },
  };
}
