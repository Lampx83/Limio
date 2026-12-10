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
  "602": [
    "Saying it is easier said than done, I know.",
    "Yes, you hit the nail on the head!",
    "Read it twice and you will get the picture.",
    "Don't judge a book by its cover.",
    "I think you miss the point, Rosie.",
    "You can learn it by heart, one line a day.",
  ],
  "603": [
    "Hello Rosie, long time no see!",
    "Oh, it is love at first sight.",
    "Everyone will fall in love with her.",
    "Let's play a game to break the ice.",
    "That would break her heart.",
    "That is none of her business.",
  ],
  "604": [
    "You don't have to make up your mind today.",
    "Why don't you sleep on it?",
    "Let's wait and see what the coach says.",
    "Don't get your hopes up yet.",
    "We'll cross that bridge when we come to it.",
    "Sometimes I just go with the flow.",
  ],
  "605": [
    "There is no need to cry over spilled milk.",
    "Was the bike the last straw?",
    "Try not to lose your temper.",
    "Are you green with envy?",
    "Were you scared to death last night?",
    "A quiet walk will give you peace of mind.",
  ],
};

describe("bài luyện nói với nhà Rosie", () => {
  it("đủ năm bài của Book 1, mỗi bài một lesson riêng", () => {
    expect(Object.keys(talk)).toEqual(["601", "602", "603", "604", "605"]);
    expect(new Set(Object.values(talk).map((l) => l.lessonId)).size).toBe(5);
  });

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
