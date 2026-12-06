import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import { recordArFind } from "../ar";

/** Ống kính AR: ghi việc người học soi trúng một thành ngữ. DB thật. */

let seq = 0;
async function fx(o: { enrolled?: boolean; hidden?: boolean } = {}) {
  const n = ++seq;
  const user = await prisma.user.create({ data: { email: `ar-${Date.now()}-${n}@e.com`, passwordHash: "x", displayName: `HV ${n}` } });
  const course = await prisma.course.create({ data: { slug: `ar-${Date.now()}-${n}`, title: "English Idioms", description: "x", language: "en", status: "published" } });
  const section = await prisma.courseSection.create({ data: { courseId: course.id, name: "Lớp" } });
  if (o.enrolled !== false) await prisma.enrollment.create({ data: { userId: user.id, courseId: course.id, sectionId: section.id, courseVersion: 1 } });
  const book = await prisma.module.create({ data: { courseId: course.id, title: "Book 1", orderIndex: 0 } });
  const lesson = await prisma.lesson.create({ data: { moduleId: book.id, title: "Lesson 1", orderIndex: 0, isHidden: o.hidden ?? false } });
  const itemId = randomUUID();
  await prisma.contentItem.create({ data: { lessonId: lesson.id, type: "vocab_list", orderIndex: 0, payload: { items: [{ id: itemId, term: "couch potato", meaning: "m" }] } } });
  return { userId: user.id, courseId: course.id, lessonId: lesson.id, itemId };
}
const found = (userId: string) => prisma.learningEvent.findMany({ where: { userId, eventType: LearningEventType.ArTargetFound }, orderBy: { occurredAt: "asc" } });

describe("recordArFind", () => {
  it("ghi một lần mỗi thành ngữ mỗi ngày, không mang chữ", async () => {
    const f = await fx();
    const input = { lessonId: f.lessonId, itemId: f.itemId, film: true };
    await recordArFind(f.userId, f.courseId, input, new Date("2026-12-06T01:00:00Z"));
    await recordArFind(f.userId, f.courseId, input, new Date("2026-12-06T23:00:00Z"));
    await recordArFind(f.userId, f.courseId, input, new Date("2026-12-07T01:00:00Z"));
    const ev = await found(f.userId);
    expect(ev).toHaveLength(2);
    expect(ev[0]!.payload).toEqual({ courseId: f.courseId, lessonId: f.lessonId, itemId: f.itemId, film: true });
  });

  it.each([
    ["thiếu trường", { lessonId: "x", itemId: "y", film: "co" }, "validation_failed"],
    ["mục từ không thuộc bài", { itemId: randomUUID() }, "not_found"],
    ["bài của khoá khác", { lessonId: randomUUID() }, "not_found"],
  ])("%s thì từ chối", async (_name, change, code) => {
    const f = await fx();
    await expect(recordArFind(f.userId, f.courseId, { lessonId: f.lessonId, itemId: f.itemId, film: false, ...change })).rejects.toMatchObject({ code });
    expect(await found(f.userId)).toHaveLength(0);
  });

  it("bài đang ẩn: không ghi; chưa ghi danh: từ chối", async () => {
    const hidden = await fx({ hidden: true });
    await expect(recordArFind(hidden.userId, hidden.courseId, { lessonId: hidden.lessonId, itemId: hidden.itemId, film: false })).rejects.toMatchObject({ code: "not_found" });
    const outsider = await fx({ enrolled: false });
    await expect(recordArFind(outsider.userId, outsider.courseId, { lessonId: outsider.lessonId, itemId: outsider.itemId, film: false })).rejects.toMatchObject({ code: "not_enrolled" });
  });
});
