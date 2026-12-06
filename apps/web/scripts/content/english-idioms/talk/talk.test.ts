import { describe, expect, it } from "vitest";
import { phraseUsed } from "@feedbackme/core-feedback";
import { PracticeSpec, practiceProblems } from "../../../../../../packages/core-lms/scripts/practice-spec";
import talk from "./talk.json";

/** Một câu tự nhiên cho từng cụm mục tiêu: người học nói vậy thì phải được đánh dấu ✓. */
const SAID: Record<string, string[]> = {
  "601": [
    "Don't worry, practice makes perfect.",
    "I can lend you a hand on Sunday.",
    "My brother is such a couch potato.",
    "Take it easy, Rosie.",
    "Soon it will be a piece of cake.",
    "We should get a move on.",
  ],
};

describe("bài luyện nói với nhà Rosie", () => {
  it.each(Object.entries(talk))("bài %s đúng khuôn nhập Bài luyện", (code, lesson) => {
    const spec = PracticeSpec.parse(lesson.practice);
    expect(practiceProblems(spec, code)).toEqual([]);
    expect(lesson.lessonId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it.each(Object.entries(talk))("bài %s: đủ sáu cụm, cách nói tự nhiên được nhận ra, khoá toàn tiếng Anh", (code, lesson) => {
    const free = PracticeSpec.parse(lesson.practice).questions[0]!.freechat!;
    expect(free.targets).toHaveLength(6);
    free.targets!.forEach((target, i) => expect(phraseUsed(target, SAID[code]![i]!), target).toBe(true));
    // lời mở đầu của Rosie và đoạn nói mẫu không được nói hộ hết cụm
    expect(free.targets!.filter((t) => phraseUsed(t, free.opening))).toEqual([]);
    expect(JSON.stringify(lesson.practice)).not.toMatch(/[ăâđêôơưàảãạáèẻẽẹéìỉĩịíòỏõọóùủũụúỳỷỹỵý]/i);
  });
});
