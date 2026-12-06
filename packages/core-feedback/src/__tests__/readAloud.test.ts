import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type OpenAI from "openai";
import { prisma } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import { alignReadAloud, readAloudExample } from "../speaking/readAloud";

/** Đọc câu ví dụ của thẻ từ rồi so từng từ với chữ máy nghe được. Không lưu bản ghi, không đưa chữ vào sự kiện. */

const marks = (target: string, heard: string) => alignReadAloud(target, heard).words.map((w) => `${w.word}${w.heard ? "" : "✗"}`).join(" ");

describe("alignReadAloud", () => {
  it("không phân biệt hoa thường, dấu câu, dấu nháy cong", () => {
    const r = alignReadAloud("Don’t cry over spilled milk, Oscar!", "don't cry over spilled milk oscar");
    expect(r).toMatchObject({ matched: 6, total: 6 });
    expect(r.words[0]).toEqual({ word: "Don’t", heard: true });
  });
  it("đánh dấu đúng từ bị sót hoặc đọc thành từ khác, các từ sau vẫn khớp", () => {
    expect(marks("Practice makes perfect every day.", "practice make perfect day")).toBe("Practice makes✗ perfect every✗ day.");
  });
  it("tôn trọng thứ tự: nói đảo từ thì không được tính cả hai", () => {
    expect(alignReadAloud("wait and see", "see and wait").matched).toBe(1);
  });
  it("từ thừa người học chêm vào không làm mất điểm", () => {
    expect(alignReadAloud("take it easy", "um take it, uh, easy now")).toMatchObject({ matched: 3, total: 3 });
  });
  it("gạch nối tách thành hai từ ở cả hai phía; dấu đứng riêng không tính", () => {
    expect(alignReadAloud("A well-known idiom — really.", "a well known idiom really")).toMatchObject({ matched: 5, total: 5 });
  });
  it("không nghe được gì: không từ nào được tính", () => {
    expect(alignReadAloud("sleep on it", "")).toMatchObject({ matched: 0, total: 3 });
  });
});

let seq = 0;
async function fx(opts: { enrolled?: boolean; hidden?: boolean; example?: string | null; expired?: boolean } = {}) {
  const n = ++seq;
  const user = await prisma.user.create({ data: { email: `ra-${Date.now()}-${n}@e.com`, passwordHash: "x", displayName: `HV ${n}` } });
  const course = await prisma.course.create({ data: { slug: `ra-${Date.now()}-${n}`, title: "English Idioms", description: "x", language: "en", status: "published" } });
  const section = await prisma.courseSection.create({ data: { courseId: course.id, name: "Lớp" } });
  if (opts.enrolled !== false)
    await prisma.enrollment.create({
      data: { userId: user.id, courseId: course.id, sectionId: section.id, courseVersion: 1, accessExpiresAt: opts.expired ? new Date(Date.now() - 1000) : null },
    });
  const mod = await prisma.module.create({ data: { courseId: course.id, title: "Book 1", orderIndex: 0 } });
  const lesson = await prisma.lesson.create({ data: { moduleId: mod.id, title: "Lesson 1", orderIndex: 0 } });
  const itemId = randomUUID();
  const example = opts.example === undefined ? "Practice makes perfect." : opts.example;
  const block = await prisma.contentItem.create({
    data: {
      lessonId: lesson.id, type: "vocab_list", orderIndex: 0, isHidden: opts.hidden ?? false,
      payload: { items: [{ id: itemId, term: "practice makes perfect", meaning: "x", ...(example ? { example } : {}) }] },
    },
  });
  return { userId: user.id, courseId: course.id, contentItemId: block.id, itemId };
}

const AUDIO = { buffer: Buffer.from("fake"), mimeType: "audio/webm" };
const deps = (text: string, seen: string[] = []) => ({
  openai: {} as OpenAI,
  transcribe: async (_a: unknown, o: { language?: string }) => (
    seen.push(o.language ?? ""), { text, durationSec: 3, words: text.split(" ").map((_, i) => ({ start: i * 0.5, end: i * 0.5 + 0.4 })) }
  ),
});
const events = (userId: string) => prisma.learningEvent.findMany({ where: { userId, eventType: LearningEventType.VocabExampleReadAloud } });

describe("readAloudExample", () => {
  it("so với câu ví dụ lưu ở máy chủ, dùng ngôn ngữ khoá, phát event chỉ có số", async () => {
    const f = await fx();
    const seen: string[] = [];
    const r = await readAloudExample({ ...f, audio: AUDIO }, deps("practice makes", seen));
    expect(r).toMatchObject({ matched: 2, total: 3, heard: "practice makes" });
    expect(r.words.map((w) => w.heard)).toEqual([true, true, false]);
    expect(seen).toEqual(["en"]);
    const ev = await events(f.userId);
    expect(ev).toHaveLength(1);
    expect(ev[0]!.courseId).toBe(f.courseId);
    expect(ev[0]!.payload).toEqual({ courseId: f.courseId, contentItemId: f.contentItemId, itemId: f.itemId, matched: 2, total: 3, durationSec: 3 });
    expect(await prisma.aiUsageLog.count({ where: { userId: f.userId } })).toBeGreaterThan(0);
  });

  it("không nghe ra chữ nào: no_speech", async () => {
    const f = await fx();
    await expect(readAloudExample({ ...f, audio: AUDIO }, deps("   "))).rejects.toMatchObject({ code: "no_speech" });
    expect(await events(f.userId)).toHaveLength(0);
  });

  it("chưa ghi danh hoặc hết hạn truy cập: forbidden, chưa gọi máy nghe", async () => {
    for (const f of [await fx({ enrolled: false }), await fx({ expired: true })]) {
      const seen: string[] = [];
      await expect(readAloudExample({ ...f, audio: AUDIO }, deps("x", seen))).rejects.toMatchObject({ code: "forbidden" });
      expect(seen).toEqual([]);
    }
  });

  it("khối ẩn, thẻ không có câu ví dụ, mã thẻ lạ: not_found", async () => {
    const hidden = await fx({ hidden: true });
    const bare = await fx({ example: null });
    const ok = await fx();
    for (const f of [hidden, bare, { ...ok, itemId: randomUUID() }])
      await expect(readAloudExample({ ...f, audio: AUDIO }, deps("x"))).rejects.toMatchObject({ code: "not_found" });
  });
});
