import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { registerUser } from "../../auth/register";
import { deleteUser } from "../../auth/deleteUser";
import { exportProfile } from "../../auth/profile";
import { enrollInCourse } from "../../learning/enroll";
import { createCourse, duplicateCourse } from "../courses";
import { createContentItem } from "../contents";
import {
  assertListeningAccess, checkListeningSheet, getListeningEvidence, getListeningOverview, getListeningPreEvidence, getListeningSteps, getListeningStudentReport, getListeningView, judgeListeningAnswer, openListeningTranscript, resetListeningTrial, saveListeningDraft, saveListeningShadowing,
  submitListeningPost, submitListeningPre,
} from "./index";

const BASE = "http://localhost:3000";
const PRE = { goals: ["main_idea"], prediction: "over70", strategies: ["main_first"] };
const POST = { mainIdea: "yes", attitude: "yes", summary: "yes", goalReached: "mid", difficulties: ["speed"], effective: ["main_first"], errors: [], noErrors: true, adjustments: ["relisten"] };
const dialogue = (id: string) => ({
  id, title: `Hotel ${id}`, audioUrl: "/api/lesson-media/audio/a.mp3",
  form: [
    { id: "name", label: "Full name", before: "Alessandro", kind: "spelling", answers: ["SecretRicci"] },
    { id: "phone", label: "Phone", kind: "number", answers: ["0915 678 234"] },
  ],
  transcript: [{ speaker: "Guest", text: "My name is Alessandro SecretRicci." }],
  dictation: [{ id: "q1", text: "How can I help you, SecretQuestion?" }],
});
const payload = (topic = "Personal information") => ({ topic, pre: { keywords: [{ word: "name" }], about: "Giving personal information", questions: ["Q?"] }, dialogues: [dialogue("d1"), dialogue("d2")] });

async function setup(slug: string) {
  const owner = await registerUser({ email: `ls-o-${slug}@e.com`, password: "password1234", displayName: "O" }, BASE);
  const { courseId } = await createCourse(owner.userId, { title: `L ${slug}`, description: "x", slug: `ls-${slug}` });
  await prisma.course.update({ where: { id: courseId }, data: { status: "published", publishedAt: new Date() } });
  const mod = await prisma.module.create({ data: { courseId, title: "M", orderIndex: 0 } });
  const item = async (n: number) => {
    const lesson = await prisma.lesson.create({ data: { moduleId: mod.id, title: `L${n}`, orderIndex: n } });
    return (await createContentItem(owner.userId, lesson.id, { type: "listening_lesson", orderIndex: 0, payload: payload(`Topic ${n}`) })).contentItemId;
  };
  const learner = await registerUser({ email: `ls-l-${slug}@e.com`, password: "password1234", displayName: "L" }, BASE);
  await enrollInCourse(learner.userId, courseId);
  return { ownerId: owner.userId, courseId, u: learner.userId, c: await item(1), c2: await item(2) };
}
const check = (u: string, c: string, attempt: number, values: Record<string, string>, extra: object = {}) => checkListeningSheet(u, c, { dialogueId: "d1", part: "form", attempt, values, ...extra });

describe("đáp án và lời thoại không rời máy chủ trước khi form chốt", () => {
  it("lần 1 chỉ báo đúng sai, lần 2 mới hiện", async () => {
    const s = await setup("leak");
    await expect(check(s.u, s.c, 0, {})).rejects.toMatchObject({ code: "pre_required" });
    await submitListeningPre(s.u, s.c, PRE);
    await check(s.u, s.c, 0, { name: "Richy", phone: "0915678234" });
    let v = await getListeningView(s.u, s.c);
    expect(JSON.stringify(v)).not.toContain("Secret");
    expect(v.dialogues[0]!.form).toMatchObject({ checks: 1, closed: false, first: { name: false, phone: true }, keys: null });
    expect(v.dialogues[0]!.transcript).toBeNull();
    await check(s.u, s.c, 1, { name: "secretricci" });
    v = await getListeningView(s.u, s.c);
    expect(v.dialogues[0]!.form).toMatchObject({ checks: 2, closed: true, first: { name: false }, last: { name: true }, keys: { name: "SecretRicci" } });
    expect(v.dialogues[0]!.transcript).toHaveLength(1);
    // Câu chép vẫn chưa lộ, và hội thoại 2 vẫn kín.
    expect(JSON.stringify(v)).not.toContain("SecretQuestion");
    expect(JSON.stringify(v.dialogues[1])).not.toContain("Secret");
  });
  it("ba phần mở sẵn sau Pre; lời thoại chỉ gửi khi bấm xem; xem trước form thì form không còn là bằng chứng", async () => {
    const s = await setup("open");
    await expect(openListeningTranscript(s.u, s.c, "d1")).rejects.toMatchObject({ code: "pre_required" });
    await expect(saveListeningShadowing(s.u, s.c, "d1", null)).rejects.toMatchObject({ code: "pre_required" });
    await submitListeningPre(s.u, s.c, PRE);
    await saveListeningDraft(s.u, s.c, { dialogueId: "d1", part: "dictation", values: { q1: "How" } });
    await saveListeningShadowing(s.u, s.c, "d1", null);
    expect(JSON.stringify(await getListeningView(s.u, s.c))).not.toContain("Secret");
    await openListeningTranscript(s.u, s.c, "d1");
    let v = await getListeningView(s.u, s.c);
    expect(v.dialogues[0]!.transcript).toHaveLength(1);
    expect(v.dialogues[0]!.form.keys).toBeNull();
    expect(JSON.stringify(v.dialogues[1])).not.toContain("Secret");
    expect((await check(s.u, s.c, 0, { name: "SecretRicci", phone: "0915678234" })).firstResults).toEqual([]);
    v = await getListeningView(s.u, s.c);
    expect(v).toMatchObject({ postOpen: true, formTotal: { total: 0, dialoguesChecked: 0, excluded: 1 } });
    // Hội thoại 2: đáp án chép câu lộ trước form cũng không tính.
    await checkListeningSheet(s.u, s.c, { dialogueId: "d2", part: "dictation", attempt: 0, values: {}, reveal: true });
    await checkListeningSheet(s.u, s.c, { dialogueId: "d2", part: "form", attempt: 0, values: {} });
    expect((await getListeningView(s.u, s.c)).formTotal).toMatchObject({ total: 0, excluded: 2 });
    // Xem lời thoại SAU lần kiểm tra đầu thì lần đầu vẫn tính.
    await submitListeningPre(s.u, s.c2, PRE);
    await check(s.u, s.c2, 0, { name: "x" });
    await openListeningTranscript(s.u, s.c2, "d1");
    expect((await getListeningView(s.u, s.c2)).formTotal).toMatchObject({ total: 2, dialoguesChecked: 1, excluded: 0 });
  });
  it("bấm đúp: yêu cầu thứ hai cùng số lần không chấm thêm", async () => {
    const s = await setup("double");
    await submitListeningPre(s.u, s.c, PRE);
    await Promise.all([check(s.u, s.c, 0, { name: "x" }), check(s.u, s.c, 0, { name: "SecretRicci" })]);
    const v = await getListeningView(s.u, s.c);
    expect(v.dialogues[0]!.form).toMatchObject({ checks: 1, closed: false });
  });
  it("ô trống tính sai nhưng không chặn; xem đáp án chốt ngay ở lần đầu; đúng hết cũng chốt", async () => {
    const s = await setup("blank");
    await submitListeningPre(s.u, s.c, PRE);
    const r = await check(s.u, s.c, 0, {}, { reveal: true });
    expect(r.firstResults).toEqual([false, false]);
    expect((await getListeningView(s.u, s.c)).dialogues[0]!.form.closed).toBe(true);
    await checkListeningSheet(s.u, s.c, { dialogueId: "d2", part: "form", attempt: 0, values: { name: "SecretRicci", phone: "0915-678-234" } });
    expect((await getListeningView(s.u, s.c)).dialogues[1]!.form).toMatchObject({ checks: 1, closed: true });
  });
});

it("quyền: người ngoài bị chặn, người sửa khoá làm thử không sinh sự kiện và xoá được", async () => {
  const s = await setup("authz");
  const other = await registerUser({ email: "ls-x@e.com", password: "password1234", displayName: "X" }, BASE);
  await expect(getListeningView(other.userId, s.c)).rejects.toMatchObject({ code: "forbidden" });
  await submitListeningPre(s.ownerId, s.c, PRE);
  await check(s.ownerId, s.c, 0, {});
  expect(await prisma.learningEvent.count({ where: { userId: s.ownerId, eventType: { startsWith: "listening." } } })).toBe(0);
  await resetListeningTrial(s.ownerId, s.c);
  expect((await getListeningView(s.ownerId, s.c)).pre).toBeNull();
  await submitListeningPre(s.u, s.c, PRE);
  await expect(resetListeningTrial(s.u, s.c)).rejects.toMatchObject({ code: "forbidden" });
  await prisma.contentItem.update({ where: { id: s.c }, data: { isHidden: true } });
  await expect(assertListeningAccess(s.u, s.c)).rejects.toMatchObject({ code: "not_found" });
});

it("hoàn thành chỉ khi đủ Pre, Post và cả ba phần của mọi hội thoại", async () => {
  const s = await setup("steps");
  expect(await getListeningSteps(s.u, [s.c])).toEqual({ done: 0, total: 8 });
  await submitListeningPre(s.u, s.c, PRE);
  await expect(submitListeningPost(s.u, s.c, POST)).rejects.toMatchObject({ code: "form_required" });
  await check(s.u, s.c, 0, {}, { reveal: true });
  await submitListeningPost(s.u, s.c, POST);
  expect(await getListeningSteps(s.u, [s.c])).toEqual({ done: 3, total: 8 });
  await saveListeningShadowing(s.u, s.c, "d1", null);
  await checkListeningSheet(s.u, s.c, { dialogueId: "d1", part: "dictation", attempt: 0, values: {}, reveal: true });
  await checkListeningSheet(s.u, s.c, { dialogueId: "d2", part: "form", attempt: 0, values: {}, reveal: true });
  await saveListeningShadowing(s.u, s.c, "d2", { audioKey: "practice-answers/p/a.webm", mimeType: "audio/webm" });
  expect(await getListeningSteps(s.u, [s.c])).toEqual({ done: 7, total: 8 });
  await checkListeningSheet(s.u, s.c, { dialogueId: "d2", part: "dictation", attempt: 0, values: {}, reveal: true });
  expect(await getListeningSteps(s.u, [s.c])).toEqual({ done: 8, total: 8 });
});

it("bằng chứng lấy kết quả lần đầu; phiếu Post khoá khi đã nộp Pre bài sau; bài sau thấy điều đã định", async () => {
  const s = await setup("evidence");
  await submitListeningPre(s.u, s.c, PRE);
  await saveListeningDraft(s.u, s.c, { dialogueId: "d1", part: "form", values: { name: "nháp" } });
  expect((await getListeningView(s.u, s.c)).dialogues[0]!.form.values).toEqual({ name: "nháp" });
  await check(s.u, s.c, 0, { name: "x", phone: "0915678234" });
  await check(s.u, s.c, 1, { name: "SecretRicci" });
  await submitListeningPost(s.u, s.c, POST);
  expect((await getListeningEvidence(s.u, s.c))!.evidence.form).toEqual({ dialoguesChecked: 1, byKind: { spelling: { wrong: 1, total: 1 }, number: { wrong: 0, total: 1 } } });
  await submitListeningPost(s.u, s.c, { ...POST, summary: "no" });
  expect((await getListeningView(s.u, s.c2)).previous).toMatchObject({ topic: "Topic 1", adjustments: ["relisten"], advice: null });
  await submitListeningPre(s.u, s.c2, PRE);
  await expect(submitListeningPost(s.u, s.c, POST)).rejects.toMatchObject({ code: "post_locked" });
  expect((await getListeningView(s.u, s.c)).postLocked).toBe(true);
});

it("phiếu sai quy định bị từ chối; sự kiện không mang chữ ở ô Khác", async () => {
  const s = await setup("valid");
  await expect(submitListeningPre(s.u, s.c, { ...PRE, goals: [] })).rejects.toMatchObject({ code: "validation_failed" });
  await submitListeningPre(s.u, s.c, PRE);
  await check(s.u, s.c, 0, {});
  for (const bad of [{ difficulties: ["sounds", "speed", "focus"] }, { errors: ["linking"], noErrors: true }, { noErrors: false }, { effective: [] }, { adjustmentsOther: "x".repeat(201) }]) {
    await expect(submitListeningPost(s.u, s.c, { ...POST, ...bad })).rejects.toMatchObject({ code: "validation_failed" });
  }
  await submitListeningPost(s.u, s.c, { ...POST, effectiveOther: "bí mật riêng" });
  const events = await prisma.learningEvent.findMany({ where: { userId: s.u, eventType: { startsWith: "listening." } } });
  expect(events).toHaveLength(3);
  expect(JSON.stringify(events.map((e) => e.payload))).not.toContain("bí mật");
});

it("nhân bản khoá mang theo khối nhưng không mang bài làm; xoá tài khoản xoá bài làm và trả khoá tệp", async () => {
  const s = await setup("clone");
  await submitListeningPre(s.u, s.c, PRE);
  await check(s.u, s.c, 0, {}, { reveal: true });
  await saveListeningShadowing(s.u, s.c, "d1", { audioKey: "practice-answers/p1/a.webm", mimeType: "audio/webm" });
  const copy = await duplicateCourse(s.ownerId, s.courseId);
  const copied = await prisma.contentItem.findMany({ where: { type: "listening_lesson", lesson: { module: { courseId: copy.courseId } } }, include: { listeningProgress: true } });
  expect(copied).toHaveLength(2);
  expect(copied.every((c) => c.listeningProgress.length === 0)).toBe(true);
  expect((await exportProfile(s.u)).listeningProgress).toHaveLength(1);
  const admin = await registerUser({ email: "ls-admin@e.com", password: "password1234", displayName: "A" }, BASE);
  const role = await prisma.role.findUniqueOrThrow({ where: { name: "admin" } });
  await prisma.userRole.create({ data: { userId: admin.userId, roleId: role.id } });
  expect((await deleteUser(admin.userId, s.u)).removedFiles).toContain("practice-answers/p1/a.webm");
  expect(await prisma.listeningProgress.count({ where: { userId: s.u } })).toBe(0);
});

it("ô trả lời bằng ý: máy không so được thì chờ sinh viên tự so, không tính sai và không vào mô hình người học", async () => {
  const s = await setup("idea");
  const p = payload();
  p.dialogues[0]!.form = [
    { id: "phone", label: "Phone", kind: "number", answers: ["12"] },
    { id: "why", label: "Why", kind: "idea", answers: ["SecretSample: more freedom"], keywords: [["freedom"]] },
    { id: "feel", label: "Feeling", kind: "idea", answers: ["SecretHappy: happy"], keywords: [["happy"]] },
  ] as never;
  await prisma.contentItem.update({ where: { id: s.c }, data: { payload: p as never } });
  await submitListeningPre(s.u, s.c, PRE);
  const r = await check(s.u, s.c, 0, { phone: "12", why: "she wants to be free", feel: "" });
  expect(r.firstResults).toEqual([true, false]); // ô bỏ trống là sai; ô chờ so thì không gửi
  let v = await getListeningView(s.u, s.c);
  expect(v.dialogues[0]!.form.judged).toEqual({ why: { sample: "SecretSample: more freedom", verdict: "pending" } });
  expect(JSON.stringify(v)).not.toContain("SecretHappy");
  expect(v.formTotal).toMatchObject({ correct: 1, total: 2 });
  await judgeListeningAnswer(s.u, s.c, { dialogueId: "d1", rowId: "feel", right: true }); // không phải ô đang chờ
  expect((await getListeningView(s.u, s.c)).formTotal).toMatchObject({ correct: 1, total: 2 });
  await judgeListeningAnswer(s.u, s.c, { dialogueId: "d1", rowId: "why", right: true });
  await judgeListeningAnswer(s.u, s.c, { dialogueId: "d1", rowId: "why", right: false }); // đã kết luận thì không đổi
  v = await getListeningView(s.u, s.c);
  expect(v.formTotal).toMatchObject({ correct: 2, total: 3 });
  await check(s.u, s.c, 1, { feel: "sad" });
  v = await getListeningView(s.u, s.c);
  expect(v.dialogues[0]!.form).toMatchObject({ closed: true, first: { why: true, feel: false }, last: { why: true, feel: false }, judged: { why: { verdict: "right" }, feel: { verdict: "pending" } } });
  await judgeListeningAnswer(s.u, s.c, { dialogueId: "d1", rowId: "feel", right: true });
  v = await getListeningView(s.u, s.c);
  expect(v.dialogues[0]!.form).toMatchObject({ first: { feel: false }, last: { feel: true } });
  const events = await prisma.learningEvent.findMany({ where: { userId: s.u, eventType: { in: ["listening.sheet.checked", "listening.answer.judged"] } }, orderBy: { occurredAt: "asc" } });
  expect(events).toHaveLength(4);
  expect(events[0]!.payload).toMatchObject({ toJudge: 1, wrongByKind: { idea: 1 } });
  expect(JSON.stringify(events.map((e) => e.payload))).not.toContain("free");
});

describe("kết quả luyện nghe cho người dạy", () => {
  it("quyền theo lớp: chủ khoá thấy mọi lớp, giảng viên chỉ dạy thấy lớp được xếp, học viên và người ngoài bị chặn", async () => {
    const s = await setup("report-authz");
    const mk = async (n: string) => (await registerUser({ email: `ls-${n}-ra@e.com`, password: "password1234", displayName: n }, BASE)).userId;
    const [teacher, outsider, other] = [await mk("T"), await mk("X"), await mk("B")];
    await enrollInCourse(other, s.courseId);
    await prisma.courseInstructor.create({ data: { courseId: s.courseId, userId: teacher, role: "non-editing-teacher" } });
    const mine = await prisma.courseSection.create({ data: { courseId: s.courseId, name: "Lớp A", instructorId: teacher } });
    const theirs = await prisma.courseSection.create({ data: { courseId: s.courseId, name: "Lớp B" } });
    await prisma.enrollment.updateMany({ where: { courseId: s.courseId, userId: s.u }, data: { sectionId: mine.id } });
    await prisma.enrollment.updateMany({ where: { courseId: s.courseId, userId: other }, data: { sectionId: theirs.id } });
    const v = await getListeningOverview(teacher, s.courseId);
    expect(v.sections.map((x) => x.id)).toEqual([mine.id]);
    expect(v.rows.map((r) => r.userId)).toEqual([s.u]);
    await expect(getListeningOverview(teacher, s.courseId, theirs.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(getListeningStudentReport(teacher, s.courseId, other)).rejects.toMatchObject({ code: "not_found" });
    expect((await getListeningStudentReport(teacher, s.courseId, s.u)).student.userId).toBe(s.u);
    expect((await getListeningStudentReport(s.ownerId, s.courseId, other)).student.userId).toBe(other);
    for (const who of [s.u, outsider]) {
      await expect(getListeningOverview(who, s.courseId)).rejects.toMatchObject({ code: "forbidden" });
      await expect(getListeningStudentReport(who, s.courseId, s.u)).rejects.toMatchObject({ code: "forbidden" });
    }
  });
  it("số liệu lần đầu, câu trả lời, trạng thái; không có bản ghi âm; nháp chưa kiểm tra không hiện", async () => {
    const s = await setup("report-data");
    await submitListeningPre(s.u, s.c, PRE);
    await check(s.u, s.c, 0, { name: "Richy", phone: "0915678234" });
    await check(s.u, s.c, 1, { name: "secretricci" });
    await saveListeningShadowing(s.u, s.c, "d1", { audioKey: "practice-answers/x/secret-key.webm", mimeType: "audio/webm" });
    await saveListeningDraft(s.u, s.c, { dialogueId: "d2", part: "form", values: { name: "đang gõ dở" } });
    const o = await getListeningOverview(s.ownerId, s.courseId);
    expect(o.lessons).toHaveLength(2);
    expect(o.rows[0]).toMatchObject({ finished: 0, first: { correct: 1, total: 2 }, weakest: null, cells: [{ state: "doing", steps: { done: 3, total: 8 }, first: { correct: 1, total: 2 } }, { state: "none" }] });
    const r = await getListeningStudentReport(s.ownerId, s.courseId, s.u);
    expect(r.lessons[0]!.dialogues[0]).toMatchObject({ formChecks: 2, shadowing: "recorded", form: [{ given: "secretricci", key: "SecretRicci", first: false, last: true }, { first: true, last: true }] });
    expect(JSON.stringify(r)).not.toContain("secret-key");
    expect(JSON.stringify(r)).not.toContain("đang gõ dở");
  });
  it("bằng chứng sau Pre lấy bài nghe liền trước", async () => {
    const s = await setup("pre-evidence");
    expect(await getListeningPreEvidence(s.u, s.c)).toBeNull();
    await submitListeningPre(s.u, s.c, PRE);
    expect((await getListeningPreEvidence(s.u, s.c))!.evidence.last).toBeNull();
    await check(s.u, s.c, 0, { name: "Richy", phone: "0915678234" });
    await submitListeningPost(s.u, s.c, POST);
    await submitListeningPre(s.u, s.c2, PRE);
    expect((await getListeningPreEvidence(s.u, s.c2))!.evidence.last).toMatchObject({ form: { dialoguesChecked: 1, byKind: { spelling: { wrong: 1, total: 1 }, number: { wrong: 0, total: 1 } } }, adjustments: ["relisten"] });
  });
});
