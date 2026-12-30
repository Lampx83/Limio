import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import type { ListeningPreEvidence } from "@feedbackme/shared-types";
import { MINIMAL_TIP, chooseListeningTip, generateListeningTip } from "./tip";

const PRE: ListeningPreEvidence["pre"] = { sawTopic: true, activatedKnowledge: true, goals: ["details"], willSlowDown: false, prediction: "mid", strategies: ["main_first"] };
const LAST = (wrong: number): NonNullable<ListeningPreEvidence["last"]> => ({ form: { dialoguesChecked: 6, byKind: { number: { wrong, total: 30 } } }, strategies: ["CL1"], adjustments: ["preview_words"] });
const codes = (e: ListeningPreEvidence) => chooseListeningTip(e).items.map((i) => i.code);

describe("lời nhắc sau Pre", () => {
  it("bài đầu: theo mục tiêu và chiến lược đã chọn, không nhắc kết quả chưa có", () => {
    const t = chooseListeningTip({ pre: PRE, last: null });
    expect(t.items.map((i) => i.code)).toEqual(["CL3", "CL4"]);
    expect(t.observation).toBe("Mục tiêu của bạn hôm nay là nghe chi tiết cụ thể.");
  });
  it("gợi ý của bài trước đứng đầu, không quá hai việc", () => expect(codes({ pre: { ...PRE, goals: ["details", "repeat", "attitude"] }, last: LAST(20) })).toEqual(["CL1", "CL3"]));
  it("so dự đoán với bài trước", () => {
    expect(chooseListeningTip({ pre: { ...PRE, prediction: "over70" }, last: LAST(20) }).observation).toMatch(/10\/30.*cao hơn/);
    expect(chooseListeningTip({ pre: { ...PRE, prediction: "under50" }, last: LAST(0) }).observation).toMatch(/30\/30.*thấp hơn/);
    expect(chooseListeningTip({ pre: PRE, last: LAST(12) }).observation).toContain("mức tương tự");
  });
  it("dự đoán thấp và định nghe chậm thì nhắc giảm tốc độ; không phụ đề thì nhắc kiểm tra form trước", () => {
    const t = chooseListeningTip({ pre: { ...PRE, prediction: "under50", willSlowDown: true, strategies: ["no_subtitles"] }, last: null });
    expect(t.items[0]!.code).toBe("CL5");
    expect(t.observation).toContain("rồi mới mở lời thoại");
  });
  it("từ khoá: nói việc làm ngay, không nói 'ở phần Pre'", () => expect(chooseListeningTip({ pre: PRE, last: { ...LAST(0), strategies: ["CL10"] } }).items[0]!.text).toContain("Trước khi bật audio"));
});

async function setup(variant: "minimal" | "personalized") {
  const user = await prisma.user.create({ data: { email: `lt-${Math.random()}@e.com`, displayName: "L" } });
  const course = await prisma.course.create({ data: { slug: `lt-${Math.random()}`, title: "C", description: "x" } });
  const lesson = await prisma.lesson.create({ data: { title: "L", orderIndex: 0, module: { create: { title: "M", orderIndex: 0, courseId: course.id } } } });
  const item = await prisma.contentItem.create({ data: { lessonId: lesson.id, type: "listening_lesson", payload: {}, orderIndex: 0 } });
  const section = await prisma.courseSection.create({ data: { courseId: course.id, name: "S", feedbackVariant: variant } as never });
  await prisma.enrollment.create({ data: { userId: user.id, courseId: course.id, sectionId: section.id, status: "active", courseVersion: 1 } as never });
  const p = await prisma.listeningProgress.create({ data: { userId: user.id, contentItemId: item.id, courseId: course.id, lessonId: lesson.id, pre: PRE as never } });
  return { userId: user.id, progressId: p.id, contentItemId: item.id, lessonId: lesson.id, courseId: course.id, evidence: { pre: PRE, last: null }, record: true };
}
const saved = async (id: string) => (await prisma.listeningProgress.findUniqueOrThrow({ where: { id } })).preTip;

describe("lưu lời nhắc", () => {
  it("một lần cho mỗi bài, kèm toạ độ phản hồi và sự kiện", async () => {
    const i = await setup("personalized");
    expect(await Promise.all([generateListeningTip(i), generateListeningTip(i)]).then((x) => x.sort())).toEqual(["created", "exists"]);
    const d = await prisma.feedbackDelivery.findMany({ where: { userId: i.userId } });
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ level: "process", sourceKind: "rule_template", generationContext: { kind: "listening_tip", strategies: ["CL3", "CL4"] } });
    expect(await prisma.learningEvent.count({ where: { userId: i.userId, eventType: "listening.tip.generated" } })).toBe(1);
  });
  it("lớp đối chứng nhận câu chung; làm thử không ghi dữ liệu học", async () => {
    const m = await setup("minimal");
    await generateListeningTip(m);
    expect(await saved(m.progressId)).toEqual(MINIMAL_TIP);
    const t = { ...(await setup("personalized")), record: false };
    await generateListeningTip(t);
    expect(await saved(t.progressId)).not.toBeNull();
    expect(await prisma.feedbackDelivery.count({ where: { userId: t.userId } })).toBe(0);
    expect(await prisma.learningEvent.count({ where: { userId: t.userId } })).toBe(0);
  });
});
