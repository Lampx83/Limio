import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import {
  disableReviewReminderByToken,
  getReviewReminder,
  getReviewReminderByToken,
  reviewReminderToken,
  sendDueReviewReminders,
  setReviewReminder,
  type DueReviewReminder,
} from "../flashcardReminder";
import { vnDayStart } from "../flashcardSrs";

/**
 * Nhắc ôn thẻ qua email: chỉ gửi cho người học tự bật, chỉ khi có thẻ đến hạn, tối đa một thư mỗi ngày (giờ VN).
 */

const DAY = 24 * 60 * 60 * 1000;
// 07:00 giờ VN ngày 03/10/2026.
const NOW = new Date("2026-10-03T00:00:00Z");
const SECRET = "bi-mat-thu";

let seq = 0;

interface Fx {
  userId: string;
  courseId: string;
  enrollmentId: string;
}

/** Khoá đã xuất bản, một khối từ vựng 3 từ; `due` thẻ đầu đến hạn hôm nay, thẻ còn lại đến hạn sau 5 ngày. */
async function fx(opts: { due?: number; status?: "published" | "draft"; accessExpiresAt?: Date } = {}): Promise<Fx> {
  const n = ++seq;
  const due = opts.due ?? 2;
  const user = await prisma.user.create({
    data: { email: `rm-${Date.now()}-${n}@e.com`, passwordHash: "x", displayName: `HV ${n}` },
  });
  const course = await prisma.course.create({
    data: { slug: `rm-${Date.now()}-${n}`, title: "English Idioms", description: "x", language: "en", status: opts.status ?? "published" },
  });
  const section = await prisma.courseSection.create({ data: { courseId: course.id, name: "Lớp" } });
  const enrollment = await prisma.enrollment.create({
    data: { userId: user.id, courseId: course.id, sectionId: section.id, courseVersion: 1, accessExpiresAt: opts.accessExpiresAt },
  });
  const mod = await prisma.module.create({ data: { courseId: course.id, title: "Chương 1", orderIndex: 0 } });
  const lesson = await prisma.lesson.create({ data: { moduleId: mod.id, title: "Bài 1", orderIndex: 0 } });
  const items = ["lend a hand", "take it easy", "couch potato"].map((term) => ({ id: randomUUID(), term, meaning: `nghĩa ${term}` }));
  const block = await prisma.contentItem.create({
    data: { lessonId: lesson.id, type: "vocab_list", orderIndex: 0, payload: { items } },
  });
  for (const [i, it] of items.entries())
    await prisma.flashcardState.create({
      data: {
        userId: user.id, courseId: course.id, contentItemId: block.id, itemId: it.id,
        dueAt: new Date(vnDayStart(NOW).getTime() + (i < due ? 0 : 5 * DAY)),
        introducedAt: new Date(NOW.getTime() - 3 * DAY), lastReviewedAt: new Date(NOW.getTime() - 3 * DAY), lastRating: "good",
      },
    });
  return { userId: user.id, courseId: course.id, enrollmentId: enrollment.id };
}

/** Chạy một lượt gửi, trả về các thư được giao cho hàm gửi. */
async function run(now = NOW, deliver: (r: DueReviewReminder) => Promise<boolean> = async () => true) {
  const mails: DueReviewReminder[] = [];
  const result = await sendDueReviewReminders(async (r) => {
    mails.push(r);
    return deliver(r);
  }, now);
  return { mails, result };
}

const events = (userId: string, eventType: string) => prisma.learningEvent.findMany({ where: { userId, eventType } });

describe("nhắc ôn qua email", () => {
  it("mặc định tắt: có thẻ đến hạn cũng không gửi cho người chưa bật", async () => {
    const f = await fx();
    expect(await getReviewReminder(f.userId, f.courseId)).toBe(false);
    expect((await run()).mails).toEqual([]);
  });

  it("bật rồi thì được nhắc, kèm số thẻ đến hạn và địa chỉ của đúng người", async () => {
    const f = await fx();
    await setReviewReminder(f.userId, f.courseId, true, NOW);
    const { mails, result } = await run();
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ enrollmentId: f.enrollmentId, userId: f.userId, courseId: f.courseId, dueCount: 2, courseTitle: "English Idioms", courseLanguage: "en" });
    expect(mails[0]!.email).toContain("@e.com");
    expect(result).toEqual({ sent: 1, failed: 0 });
    expect(await events(f.userId, LearningEventType.FlashcardReminderSent)).toHaveLength(1);
  });

  it("tối đa một thư mỗi ngày giờ Việt Nam", async () => {
    const f = await fx();
    await setReviewReminder(f.userId, f.courseId, true, NOW);
    await run();
    expect((await run(new Date(NOW.getTime() + 10 * 60 * 60 * 1000))).mails).toEqual([]);
    expect((await run(new Date(NOW.getTime() + DAY))).mails).toHaveLength(1);
  });

  it("hai lượt chạy chồng nhau chỉ gửi một thư", async () => {
    const f = await fx();
    await setReviewReminder(f.userId, f.courseId, true, NOW);
    const [a, b] = await Promise.all([run(), run()]);
    expect(a.mails.length + b.mails.length).toBe(1);
  });

  it("gửi lỗi thì không tính là đã nhắc, lượt sau gửi lại", async () => {
    const f = await fx();
    await setReviewReminder(f.userId, f.courseId, true, NOW);
    expect((await run(NOW, async () => false)).result).toEqual({ sent: 0, failed: 1 });
    expect((await run(NOW, async () => { throw new Error("mất mạng"); })).result).toEqual({ sent: 0, failed: 1 });
    expect(await events(f.userId, LearningEventType.FlashcardReminderSent)).toHaveLength(0);
    expect((await run()).mails).toHaveLength(1);
  });

  it("không có thẻ đến hạn, khoá chưa xuất bản hay hết hạn truy cập thì không gửi", async () => {
    for (const f of [await fx({ due: 0 }), await fx({ status: "draft" }), await fx({ accessExpiresAt: new Date(NOW.getTime() - DAY) })])
      await setReviewReminder(f.userId, f.courseId, true, NOW);
    expect((await run()).mails).toEqual([]);
  });

  it("bật, tắt đều ghi sự kiện, và bấm lại không ghi thêm", async () => {
    const f = await fx();
    await setReviewReminder(f.userId, f.courseId, true, NOW);
    await setReviewReminder(f.userId, f.courseId, true, NOW);
    expect(await getReviewReminder(f.userId, f.courseId)).toBe(true);
    await setReviewReminder(f.userId, f.courseId, false, NOW);
    await setReviewReminder(f.userId, f.courseId, false, NOW);
    expect(await getReviewReminder(f.userId, f.courseId)).toBe(false);
    expect(await events(f.userId, LearningEventType.FlashcardReminderEnabled)).toHaveLength(1);
    const off = await events(f.userId, LearningEventType.FlashcardReminderDisabled);
    expect(off).toHaveLength(1);
    expect(off[0]!.payload).toMatchObject({ enrollmentId: f.enrollmentId, courseId: f.courseId, source: "settings" });
    expect((await run()).mails).toEqual([]);
  });

  it("người chưa ghi danh không bật được", async () => {
    const f = await fx();
    const other = await fx();
    await expect(setReviewReminder(other.userId, f.courseId, true, NOW)).rejects.toMatchObject({ code: "not_enrolled" });
  });

  it("đường dẫn tắt trong thư chỉ nhận đúng mã của lượt ghi danh đó", async () => {
    const f = await fx();
    const other = await fx();
    await setReviewReminder(f.userId, f.courseId, true, NOW);
    const token = reviewReminderToken(f.enrollmentId, SECRET);
    expect(await disableReviewReminderByToken(f.enrollmentId, reviewReminderToken(other.enrollmentId, SECRET), SECRET)).toBe(false);
    expect(await disableReviewReminderByToken(f.enrollmentId, token + "x", SECRET)).toBe(false);
    expect(await disableReviewReminderByToken(f.enrollmentId, reviewReminderToken(f.enrollmentId, ""), "")).toBe(false);
    expect(await getReviewReminder(f.userId, f.courseId)).toBe(true);
    expect(await disableReviewReminderByToken(f.enrollmentId, token, SECRET)).toBe(true);
    expect(await getReviewReminder(f.userId, f.courseId)).toBe(false);
    const off = await events(f.userId, LearningEventType.FlashcardReminderDisabled);
    expect(off[0]!.payload).toMatchObject({ source: "email_link" });
  });

  it("trang tắt nhắc chỉ cho xem tên khoá khi mã đúng", async () => {
    const f = await fx();
    await setReviewReminder(f.userId, f.courseId, true, NOW);
    expect(await getReviewReminderByToken(f.enrollmentId, "sai", SECRET)).toBeNull();
    expect(await getReviewReminderByToken(f.enrollmentId, reviewReminderToken(f.enrollmentId, SECRET), SECRET)).toEqual({
      courseTitle: "English Idioms", courseLanguage: "en", enabled: true,
    });
  });
});
