import { describe, expect, it } from "vitest";
import syllabus from "../../scripts/content/english-idioms/syllabus/syllabus.json";
import { findTalkRoom, talkRoomPath } from "./talkRooms";

/** Từ 15/12/2026 mọi Lesson của English Idioms có phòng «Speak with Rosie» (trước đó chỉ Book 1). Cụm của phòng phải đúng cụm của đề cương = tên thẻ của bài. */
describe("phòng nói với Rosie của English Idioms", () => {
  const lessons = (syllabus as { lessons: { n: number; title: string; idioms: { i: string }[] }[] }).lessons;

  it("Lesson 1–177 đều có phòng", () => {
    for (let n = 1; n <= 177; n++) expect(findTalkRoom("english-idioms", n), `Lesson ${n}`).not.toBeNull();
    expect(findTalkRoom("english-idioms", 178)).toBeNull();
    expect(findTalkRoom("english-idioms", "6")?.lesson).toBe(6);
    expect(talkRoomPath("english-idioms", 6)).toBe("/talk/english-idioms/6");
  });

  it.each(lessons.filter((l) => l.n >= 6).map((l) => [l.n, l] as const))("Lesson %i: tên và các cụm khớp đề cương", (n, l) => {
    const room = findTalkRoom("english-idioms", n)!;
    expect(room.theme).toBe(l.title);
    expect(room.terms).toEqual(l.idioms.map((x) => x.i));
    expect(room.terms.length).toBeGreaterThanOrEqual(4);
    expect(room.terms.length).toBeLessThanOrEqual(6);
  });

  it("Book 1 giữ nguyên", () => {
    expect(findTalkRoom("english-idioms", 1)?.terms).toEqual(["practice makes perfect", "lend a hand", "couch potato", "take it easy", "a piece of cake", "get a move on"]);
  });
});
