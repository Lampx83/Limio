import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import { openPalace, palaceRetention, placedItems, recordPalaceRecall } from "../palace";

/** Nhà 3D của Rosie: nửa số thành ngữ của mỗi bài được treo trong phòng, nửa kia để so sánh. DB thật. */

let seq = 0;
const TERMS = ["practice makes perfect", "lend a hand", "couch potato", "take it easy", "a piece of cake", "get a move on"];
async function fx(o: { enrolled?: boolean; expired?: boolean; status?: "published" | "draft" } = {}) {
  const n = ++seq;
  const user = await prisma.user.create({ data: { email: `pl-${Date.now()}-${n}@e.com`, passwordHash: "x", displayName: `HV ${n}` } });
  const course = await prisma.course.create({
    data: { slug: `pl-${Date.now()}-${n}`, title: "English Idioms", description: "x", language: "en", status: o.status ?? "published" },
  });
  const section = await prisma.courseSection.create({ data: { courseId: course.id, name: "Lớp" } });
  if (o.enrolled !== false)
    await prisma.enrollment.create({
      data: { userId: user.id, courseId: course.id, sectionId: section.id, courseVersion: 1, accessExpiresAt: o.expired ? new Date(Date.now() - 1000) : null },
    });
  const lessonOf = async (moduleId: string, orderIndex: number, title: string, hidden = false) => {
    const lesson = await prisma.lesson.create({ data: { moduleId, title, orderIndex, isHidden: hidden } });
    const items = TERMS.map((term) => ({ id: randomUUID(), term, meaning: `meaning of ${term}`, audioUrl: "/api/lesson-media/videos/a.mp4" }));
    await prisma.contentItem.create({ data: { lessonId: lesson.id, type: "vocab_list", orderIndex: 1, payload: { items } } });
    const html = TERMS.map((t, i) => `<h3>${t}</h3><figure><img src="/api/lesson-media/images/${i}.webp" alt="${i % 2 ? t : `Illustration: ${t}`}"></figure>`).join("");
    await prisma.contentItem.create({ data: { lessonId: lesson.id, type: "richtext", orderIndex: 0, payload: { html: `${html}<img src="https://evil.example/x.png" alt="couch potato">` } } });
    return { lessonId: lesson.id, items };
  };
  const book1 = await prisma.module.create({ data: { courseId: course.id, title: "Book 1", orderIndex: 0 } });
  const book2 = await prisma.module.create({ data: { courseId: course.id, title: "Book 2", orderIndex: 1 } });
  const a = await lessonOf(book1.id, 0, "Lesson 1");
  const b = await lessonOf(book1.id, 1, "Lesson 2");
  await lessonOf(book1.id, 2, "Hidden", true);
  await lessonOf(book2.id, 0, "Lesson 6");
  return { userId: user.id, courseId: course.id, a, b };
}
const events = (userId: string, eventType: string) => prisma.learningEvent.findMany({ where: { userId, eventType }, orderBy: { occurredAt: "asc" } });

describe("placedItems", () => {
  const ids = TERMS.map(() => randomUUID());
  it("nửa số mục, cố định theo người học; người khác được nửa khác", () => {
    const mine = placedItems("u1", ids);
    expect(mine).toHaveLength(3);
    expect(placedItems("u1", [...ids].reverse()).sort()).toEqual([...mine].sort());
    const others = new Set(Array.from({ length: 20 }, (_, i) => placedItems(`u${i}`, ids).sort().join()));
    expect(others.size).toBeGreaterThan(5);
    expect(placedItems("u1", ids.slice(0, 5))).toHaveLength(3);
  });
});

describe("openPalace", () => {
  it("chỉ Book 1, mỗi bài một phòng ba bức, có hình của đúng thành ngữ; ghi việc chia nhóm một lần, không mang chữ", async () => {
    const f = await fx();
    const view = await openPalace(f.userId, f.courseId);
    expect(view.enrolled).toBe(true);
    expect(view.rooms.map((r) => r.title)).toEqual(["Lesson 1", "Lesson 2"]);
    for (const room of view.rooms) {
      expect(room.loci).toHaveLength(3);
      for (const l of room.loci) {
        expect(l.meaning).toBe(`meaning of ${l.term}`);
        expect(l.imageUrl).toBe(`/api/lesson-media/images/${TERMS.indexOf(l.term)}.webp`);
        expect(l.audioUrl).toBe("/api/lesson-media/videos/a.mp4");
      }
    }
    const again = await openPalace(f.userId, f.courseId);
    expect(again.rooms).toEqual(view.rooms);
    const ev = await events(f.userId, LearningEventType.PalaceItemsAssigned);
    expect(ev).toHaveLength(2);
    const first = ev.map((e) => e.payload as { lessonId: string; placed: string[]; held: string[] }).find((p) => p.lessonId === f.a.lessonId)!;
    expect(first.placed.sort()).toEqual(view.rooms[0]!.loci.map((l) => l.itemId).sort());
    expect([...first.placed, ...first.held].sort()).toEqual(f.a.items.map((i) => i.id).sort());
    expect(JSON.stringify(ev.map((e) => e.payload))).not.toMatch(/potato/);
  });

  it("chưa ghi danh hoặc hết hạn: không phòng, không sự kiện; khoá nháp: không phòng", async () => {
    for (const o of [{ enrolled: false }, { expired: true }]) {
      const f = await fx(o);
      expect(await openPalace(f.userId, f.courseId)).toEqual({ enrolled: false, rooms: [] });
      expect(await events(f.userId, LearningEventType.PalaceItemsAssigned)).toHaveLength(0);
    }
    const d = await fx({ status: "draft" });
    expect((await openPalace(d.userId, d.courseId)).rooms).toEqual([]);
  });
});

describe("recordPalaceRecall", () => {
  it("ghi nhớ hay quên cho bức đang treo, gửi lại cùng mã không ghi hai lần", async () => {
    const f = await fx();
    const itemId = (await openPalace(f.userId, f.courseId)).rooms[0]!.loci[0]!.itemId;
    const recallId = randomUUID();
    await recordPalaceRecall(f.userId, f.courseId, { itemId, remembered: false, recallId });
    await recordPalaceRecall(f.userId, f.courseId, { itemId, remembered: false, recallId });
    const ev = await events(f.userId, LearningEventType.PalaceItemRecalled);
    expect(ev).toHaveLength(1);
    expect(ev[0]!.payload).toMatchObject({ courseId: f.courseId, lessonId: f.a.lessonId, itemId, remembered: false });
  });

  it("bức không treo trong nhà, dữ liệu sai, người chưa ghi danh: từ chối", async () => {
    const f = await fx();
    const placed = new Set((await openPalace(f.userId, f.courseId)).rooms[0]!.loci.map((l) => l.itemId));
    const held = f.a.items.find((i) => !placed.has(i.id))!.id;
    const ok = { remembered: true, recallId: randomUUID() };
    await expect(recordPalaceRecall(f.userId, f.courseId, { itemId: held, ...ok })).rejects.toMatchObject({ code: "not_in_palace" });
    await expect(recordPalaceRecall(f.userId, f.courseId, { itemId: [...placed][0], remembered: "yes", recallId: randomUUID() })).rejects.toMatchObject({ code: "validation_failed" });
    const g = await fx({ enrolled: false });
    await expect(recordPalaceRecall(g.userId, g.courseId, { itemId: g.a.items[0]!.id, ...ok })).rejects.toMatchObject({ code: "not_enrolled" });
  });
});

describe("palaceRetention", () => {
  it("so lượt ôn thẻ đầu tiên sau ít nhất 7 ngày: bức có treo và bức không treo", async () => {
    const f = await fx();
    await openPalace(f.userId, f.courseId);
    const assigned = (await events(f.userId, LearningEventType.PalaceItemsAssigned)).map((e) => ({ p: e.payload as { placed: string[]; held: string[] }, at: e.occurredAt }));
    const review = (itemId: string, rating: string, days: number) =>
      prisma.learningEvent.create({
        data: { userId: f.userId, courseId: f.courseId, eventType: LearningEventType.FlashcardReviewed, eventKey: `t:${randomUUID()}`, occurredAt: new Date(assigned[0]!.at.getTime() + days * 86_400_000), payload: { itemId, rating } },
      });
    const { placed, held } = assigned[0]!.p;
    await review(placed[0]!, "again", 3); // chưa đủ 7 ngày: bỏ
    await review(placed[0]!, "good", 8);
    await review(placed[0]!, "again", 20); // chỉ tính lượt đầu sau mốc
    await review(placed[1]!, "again", 9);
    await review(held[0]!, "again", 7.5);
    expect(await palaceRetention(f.courseId)).toEqual({ learners: 1, placed: { reviewed: 2, remembered: 1 }, held: { reviewed: 1, remembered: 0 } });
  });
});
