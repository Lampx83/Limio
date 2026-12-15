import { describe, expect, it } from "vitest";
import { phraseUsed } from "@feedbackme/core-feedback";
import { PracticeSpec, practiceProblems } from "../../../../../../packages/core-lms/scripts/practice-spec";
import syllabus from "../syllabus/syllabus.json";
import lessons from "./lessons-b2.json";
import said from "./talk-b2.said.json";
import talk from "./talk-b2.json";

/** «Talk with Rosie» cho Lesson 6–177 (mã 606–777, 15/12/2026): soạn bằng Qwen ở talk/gen_talk_b2.py, mỗi cụm có một câu mẫu tự nhiên trong talk-b2.said.json. */
const syl = new Map((syllabus as { lessons: { n: number; title: string; idioms: { i: string }[] }[] }).lessons.map((l) => [600 + l.n, l]));
const codes = Array.from({ length: 172 }, (_, k) => String(606 + k));
const words = (s: string) =>
  s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/'/g, "").split(/\s+/).filter(Boolean);
/** Chữ của cụm mục tiêu: cụm của đề cương bỏ mạo từ đầu và các chỗ người/vật (someone's, one's, your…) đã thành «…». */
const expectedWords = (idiom: string) => {
  let s = idiom.replace(/^(a|an|the|to) /i, "");
  if (/one's/i.test(s) && / one$/i.test(s)) s = s.slice(0, -4); // «keep one's wits about one»
  s = s.replace(/\bone sows\b/i, " sow"); // «reap what one sows» → «reap what you sow»
  return words(s.replace(/\b(one's|someone's|somebody's|oneself|someone|somebody|something|yourself|your|their)\b|\bone\b(?= (?:can|sows|goes)\b)/gi, " "));
};
/** Mẫu giữ đúng chữ của cụm; được phép thiếu MỘT từ ở giữa («fire in … belly» cho «fire in the belly», «shop till … drop» cho «shop till you drop»). */
const matchesIdiom = (got: string[], want: string[]) => {
  if (got.join(" ") === want.join(" ")) return true;
  return want.length >= 4 && got.length === want.length - 1 && want.some((_, cut) => cut > 0 && cut < want.length - 1 && want.filter((__, i) => i !== cut).join(" ") === got.join(" "));
};
const UNSAFE = /\b(kill\w*|die|dies|died|dead|death|murder\w*|blood\w*|gun|guns|shoot\w*|weapon\w*|knife|suicid\w*|drunk|beer|wine|alcohol\w*|cigarette\w*|drug\w*|sex\w*|naked|kiss\w*|boyfriend|girlfriend|romantic|crush|dating|bomb\w*|war|punch\w*|hurt\w*|fat|ugly|stupid|idiot\w*|hate\w*|scary|ghost\w*|monster\w*)\b/i;

const SEVERE = /\b(kill\w*|die|dies|died|dying|dead|death|murder\w*|drunk\w*|devil|ghost|blood\w*|bury|buried|hate\w*|sex\w*|poison\w*)\b/i;

describe("bài «Talk with Rosie» Lesson 6–177", () => {
  it("đủ 172 bài, mỗi bài một lesson riêng, tên khớp đề cương", () => {
    expect(Object.keys(talk)).toEqual(codes);
    expect(Object.keys(said)).toEqual(codes);
    expect(Object.keys(lessons)).toEqual(codes);
    expect(new Set(Object.values(talk).map((l) => l.lessonId)).size).toBe(172);
    for (const c of codes) {
      expect((lessons as Record<string, { title: string; lessonId: string }>)[c]!.title).toBe(syl.get(Number(c))!.title);
      expect((talk as Record<string, { lessonId: string }>)[c]!.lessonId).toBe((lessons as Record<string, { lessonId: string }>)[c]!.lessonId);
    }
  });

  it.each(codes)("bài %s đúng khuôn nhập Bài luyện, đủ cụm, cách nói tự nhiên được nhận ra, an toàn cho trẻ", (code) => {
    const lesson = (talk as Record<string, { lessonId: string; practice: unknown }>)[code]!;
    const idioms = syl.get(Number(code))!.idioms.map((x) => x.i);
    const spec = PracticeSpec.parse(lesson.practice);
    expect(practiceProblems(spec, code)).toEqual([]);
    expect(lesson.lessonId).toMatch(/^[0-9a-f-]{36}$/);
    expect(spec.title).toBe("Talk with Rosie");
    expect(spec.questions).toHaveLength(1);

    const free = spec.questions[0]!.freechat!;
    const targets = free.targets!;
    expect(targets).toHaveLength(idioms.length);
    targets.forEach((t, k) => {
      expect(matchesIdiom(words(t), expectedWords(idioms[k]!)), `${t} ↔ ${idioms[k]}`).toBe(true);
      expect(phraseUsed(t, (said as Record<string, string[]>)[code]![k]!), `${t} ← ${(said as Record<string, string[]>)[code]![k]}`).toBe(true);
    });
    // lời mở đầu, tình huống và gợi ý không được nói hộ cụm
    for (const text of [free.opening, free.scenario, ...(free.scaffold?.ideas ?? [])]) expect(targets.filter((t) => phraseUsed(t, text))).toEqual([]);
    // khung câu: một chỗ trống, chưa đủ cụm
    const frames = free.scaffold?.frames ?? [];
    expect(frames.length).toBeGreaterThanOrEqual(2); // khung từ câu mẫu Qwen soát chê bị bỏ nên có bài chỉ còn 2
    for (const f of frames) {
      expect(f.en, "khung câu không nói về chết, say rượu, giết…").not.toMatch(SEVERE);
      expect(f.en.split("___")).toHaveLength(2);
      expect(targets.filter((t) => phraseUsed(t, f.en))).toEqual([]);
    }
    expect(free.scaffold?.ideas).toHaveLength(4);
    expect(free.opening).toContain("?");
    expect(`${free.scenario} ${free.opening} ${(free.scaffold?.ideas ?? []).join(" ")}`).not.toMatch(UNSAFE);
    expect(JSON.stringify(lesson.practice)).not.toMatch(/[ăâđêôơưàảãạáèẻẽẹéìỉĩịíòỏõọóùủũụúỳỷỹỵý]/i);
  });
});
