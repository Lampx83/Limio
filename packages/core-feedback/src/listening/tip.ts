import { Prisma, prisma, type PrismaClient } from "@feedbackme/db";
import {
  LISTENING_BANDS, LearningEventType, PRE_GOALS,
  type ListeningAdviceBody, type ListeningPreEvidence, type ListeningStrategyCode, type PreGoal, type PreStrategy,
} from "@feedbackme/shared-types";
import { CODER_VERSION } from "../coding";
import { resolveFeedbackVariant } from "../variant";
import { LISTENING_STRATEGIES, STRATEGY_ORDER } from "./catalog";
import { ADJUSTMENT_RULE, bandOf } from "./rules";

/** Lời nhắc ngay sau phiếu Pre. Chỉ dùng quy tắc và câu soạn sẵn: sinh viên đang chờ vào nghe nên không gọi AI. */
export const LISTENING_TIP_VERSION = "a2-listening.tip.v1";

const GOAL_RULE: Record<PreGoal, ListeningStrategyCode> = {
  main_idea: "CL3", keywords: "CL12", details: "CL4", attitude: "CL16", argument: "CL9", inference: "CL11", dictation: "CL8", repeat: "CL7",
};
const STRATEGY_RULE: Record<PreStrategy, ListeningStrategyCode | null> = {
  main_first: "CL3", keywords: "CL12", linking: "CL7", no_subtitles: null, structured_notes: "CL12", inference: "CL11",
};
/** Câu trong bảng chiến lược viết cho bài sau; ở đây sinh viên đã qua phần từ khoá của Pre. */
const NOW: Partial<Record<ListeningStrategyCode, string>> = {
  CL10: "Trước khi bật audio, bạn quay lại phần từ khoá, nghe và đọc to mỗi từ hai lần.",
};
const MAX_ITEMS = 2;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Lớp đối chứng: một câu chung, giống nhau cho mọi người. */
export const MINIMAL_TIP: ListeningAdviceBody = { observation: "Bạn đã nộp phiếu Pre. Hãy nghe từng hội thoại và làm lần lượt ba bài tập.", items: [] };

export function chooseListeningTip({ pre, last }: ListeningPreEvidence): ListeningAdviceBody {
  const score = new Map<ListeningStrategyCode, number>();
  const add = (code: ListeningStrategyCode | null, n: number) => code && score.set(code, (score.get(code) ?? 0) + n);
  // Gợi ý của bài trước là việc cần thử ngay ở bài này nên đứng trước.
  last?.strategies.forEach((c) => add(c, 2));
  last?.adjustments.forEach((x) => add(ADJUSTMENT_RULE[x], 1));
  pre.goals.forEach((g) => add(GOAL_RULE[g], 1));
  pre.strategies.forEach((x) => add(STRATEGY_RULE[x], 1));
  if (pre.willSlowDown) add("CL5", 1);
  if (pre.prediction === "under50") add("CL5", 1);
  const codes = [...score.entries()].sort((a, b) => b[1] - a[1] || STRATEGY_ORDER.indexOf(a[0]) - STRATEGY_ORDER.indexOf(b[0])).slice(0, MAX_ITEMS).map(([c]) => c);

  const s: string[] = [];
  const kinds = last && last.form.dialoguesChecked >= 3 ? Object.values(last.form.byKind) : [];
  const total = kinds.reduce((n, k) => n + k.total, 0);
  if (total > 0) {
    const correct = total - kinds.reduce((n, k) => n + k.wrong, 0);
    const order = Object.keys(LISTENING_BANDS);
    const gap = order.indexOf(pre.prediction) - order.indexOf(bandOf(correct, total));
    const predicted = lower(LISTENING_BANDS[pre.prediction]);
    s.push(`Ở bài trước, lần kiểm tra đầu tiên bạn đúng ${correct}/${total} ô form.`);
    s.push(
      gap > 0 ? `Lần này bạn dự đoán nghe được ${predicted}, cao hơn kết quả đó, nên bạn hãy nghe thêm một lượt trước khi bấm kiểm tra.`
      : gap < 0 ? `Lần này bạn dự đoán nghe được ${predicted}, thấp hơn kết quả đó; bạn cứ bình tĩnh nghe và viết điều mình nghe được.`
      : "Lần này bạn dự đoán ở mức tương tự.",
    );
  } else {
    s.push(`Mục tiêu của bạn hôm nay là ${pre.goals.slice(0, 2).map((g) => lower(PRE_GOALS[g])).join("; ")}${pre.goals.length > 2 ? "; và các mục tiêu khác bạn đã chọn" : ""}.`);
  }
  if (pre.strategies.includes("no_subtitles")) s.push("Bạn chọn nghe không phụ đề lần 1, vì vậy hãy kiểm tra form xong rồi mới mở lời thoại.");
  return { observation: s.join(" "), items: codes.map((code) => ({ code, name: LISTENING_STRATEGIES[code].name, text: NOW[code] ?? LISTENING_STRATEGIES[code].action })) };
}

/** Lưu lời nhắc đúng một lần cho mỗi bài làm. `record` = false khi người sửa khoá làm thử. */
export async function generateListeningTip(
  input: { userId: string; progressId: string; contentItemId: string; lessonId: string; courseId: string; evidence: ListeningPreEvidence; record: boolean },
  db: PrismaClient = prisma,
): Promise<"created" | "exists"> {
  const { userId, progressId, contentItemId, lessonId, courseId } = input;
  const { variant, sectionId } = await resolveFeedbackVariant(userId, courseId, db);
  const personal = variant !== "minimal";
  const body = personal ? chooseListeningTip(input.evidence) : MINIMAL_TIP;
  const strategies = body.items.map((i) => i.code);
  return db.$transaction(async (tx) => {
    const claimed = await tx.listeningProgress.updateMany({ where: { id: progressId, preTip: { equals: Prisma.DbNull } }, data: { preTip: body as unknown as Prisma.InputJsonValue } });
    if (claimed.count === 0) return "exists";
    if (input.record) {
      await tx.feedbackDelivery.create({
        data: {
          userId,
          body: [body.observation, ...body.items.map((i) => `${i.name}: ${i.text}`)].join("\n"),
          remediationLessonIds: [],
          level: personal ? "process" : "task",
          levels: personal ? ["process", "self_regulation"] : ["task"],
          elaboration: personal ? "kh" : "kr",
          sourceKind: "rule_template",
          generationContext: {
            coderVersion: CODER_VERSION, kind: "listening_tip", templateScope: null, templateId: null, misconceptionCode: null, skillIds: [], remediationLessonIds: [], remediationExcludedCompleted: 0,
            variant, sectionId, contentItemId, lessonId, strategies, rulesVersion: LISTENING_TIP_VERSION,
          },
        },
      });
      await tx.learningEvent.create({
        data: { userId, courseId, eventType: LearningEventType.ListeningTipGenerated, eventKey: `listening.tip:${progressId}`, payload: { contentItemId, lessonId, progressId, strategies, rulesVersion: LISTENING_TIP_VERSION, variant } },
      });
    }
    return "created";
  });
}
