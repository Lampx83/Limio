import { describe, expect, it } from "vitest";
import {
  buildSystemPrompt,
  looksLikeExercise,
  resolveTutorFallbackLanguage,
  tutorLanguageRule,
  type LessonContext,
} from "../aiTutor/aiTutor";

/** Trợ giảng AI trả lời theo ngôn ngữ tin nhắn CUỐI của người học, không cứng tiếng Việt. */

function ctx(over: Partial<LessonContext> = {}): LessonContext {
  return {
    lessonId: "l1",
    lessonTitle: "Present perfect",
    courseTitle: "English for IT",
    courseLanguage: "en",
    uiLocale: "vi",
    contextText: "The present perfect connects the past with the present.",
    outline: "- Unit 1\n  - Present perfect (current lesson)\n  - Reported speech",
    skillStates: [
      { skillCode: "lesson.l1", skillName: "Present perfect", masteryProbability: 0.2 },
      { skillCode: "lesson.l0", skillName: "Past simple", masteryProbability: 0.9 },
    ],
    ...over,
  };
}

describe("buildSystemPrompt — ngôn ngữ trả lời", () => {
  it("có chỉ dẫn 'trả lời theo ngôn ngữ tin nhắn cuối' ở đầu và cuối prompt", () => {
    const p = buildSystemPrompt(ctx());
    expect(p.startsWith("LANGUAGE RULE")).toBe(true);
    expect(p).toContain("language of the user's LAST message");
    expect(p.trimEnd().endsWith(tutorLanguageRule(ctx()))).toBe(true);
    expect(p.split("LANGUAGE RULE").length - 1).toBe(2);
  });

  it("quy định cả câu hỏi quiz/Socratic, nhãn phương án, tiêu đề cùng ngôn ngữ", () => {
    const p = buildSystemPrompt(ctx());
    expect(p).toMatch(/quiz\/practice questions and their option labels, headings/);
  });

  it("truyền ngôn ngữ khoá học làm gợi ý dự phòng", () => {
    expect(buildSystemPrompt(ctx({ courseLanguage: "en" }))).toContain("answer in English (the course's language");
    expect(buildSystemPrompt(ctx({ courseLanguage: "vi", uiLocale: "en" }))).toContain("answer in Vietnamese (the course's language");
  });

  it("khoá học không có ngôn ngữ nhận diện được → dùng ngôn ngữ giao diện, rồi tiếng Việt", () => {
    expect(resolveTutorFallbackLanguage(null, "en")).toBe("English");
    expect(resolveTutorFallbackLanguage("xx", "en")).toBe("English");
    expect(resolveTutorFallbackLanguage("en-US", "vi")).toBe("English");
    expect(resolveTutorFallbackLanguage(undefined, undefined)).toBe("Vietnamese");
  });

  it("không còn câu lệnh cứng tiếng Việt: chỉ dẫn viết bằng tiếng Anh, không bắt trả lời tiếng Việt", () => {
    const p = buildSystemPrompt(ctx());
    // Mọi ký tự có dấu tiếng Việt trong prompt chỉ được đến từ dữ liệu, không phải từ chỉ dẫn.
    expect(p).not.toMatch(/[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]/i);
    expect(p).not.toMatch(/tiếng Việt|Trả lời/);
    expect(p).not.toMatch(/always (answer|reply|respond) in Vietnamese/i);
  });

  it("nội dung bài bằng tiếng Việt vẫn không đổi quy tắc ngôn ngữ", () => {
    const p = buildSystemPrompt(ctx({ contextText: "Thì hiện tại hoàn thành nối quá khứ với hiện tại.", skillStates: [] }));
    expect(p).toContain("NOT from the language of the lesson content");
    expect(p).toContain("Thì hiện tại hoàn thành");
  });

  it("vẫn mang ngữ cảnh bài học và tình trạng skill", () => {
    const p = buildSystemPrompt(ctx());
    expect(p).toContain('Course: "English for IT"');
    expect(p).toContain("weak: Present perfect (20%)");
    expect(p).toContain("Mastered: Past simple");
  });

  it("nội dung bài là ngữ cảnh, không phải ranh giới: không còn lệnh kéo người học về bài", () => {
    const p = buildSystemPrompt(ctx());
    expect(p).not.toMatch(/steer them back|do not stay generic/i);
    expect(p).toMatch(/context, not a boundary/i);
    expect(p).toMatch(/do NOT state the final answer/);
  });

  it("có mục lục khoá để chỉ đúng bài khác; bài không có chữ thì nói rõ là không có", () => {
    expect(buildSystemPrompt(ctx())).toContain("Reported speech");
    expect(buildSystemPrompt(ctx({ contextText: "", outline: "" }))).toContain("(this lesson has no text content)");
  });
});

describe("nhận ra bài tập để không đưa đáp án", () => {
  it("câu trắc nghiệm, điền chỗ trống, bài tính có số liệu cho sẵn", () => {
    for (const q of [
      "Tỉ lệ tối thiểu là bao nhiêu? A. 3:1 B. 4.5:1 C. 7:1 D. 21:1. Chọn đáp án giúp em",
      "Which of the following is a supervised method?",
      "A column has mean = 5 and std = 2. After standardization, what does the value x = 9 become?",
      "Điền vào chỗ trống: 我 ___ 去学校",
      "Đáp án câu 3 là gì ạ?",
      "Giải hộ em bài này với",
      "选词填空：来得及 / 来不及",
    ])
      expect(looksLikeExercise(q), q).toBe(true);
  });

  it("câu hỏi khái niệm, xin ví dụ, hỏi ý kiến thì không", () => {
    for (const q of [
      "Thuyết hành vi khác thuyết kiến tạo ở chỗ nào?",
      "Why can z-scores be negative but min-max values can't?",
      "Tại sao #767676 thì đạt mà #aaaaaa lại trượt?",
      "cho em thêm ví dụ khác",
      "Tóm tắt bài này giúp em trong 5 ý",
      "Phương án A và phương án B khác nhau thế nào?",
      "",
    ])
      expect(looksLikeExercise(q), q).toBe(false);
  });

  it("là bài tập thì lời dặn nhắc lại ngay trước quy tắc ngôn ngữ cuối; không phải thì không nhắc", () => {
    const p = buildSystemPrompt(ctx(), { exercise: true });
    expect(p).toMatch(/LOOKS LIKE A PRACTICE QUESTION/);
    expect(p.lastIndexOf("LANGUAGE RULE")).toBeGreaterThan(p.indexOf("LOOKS LIKE A PRACTICE QUESTION"));
    expect(buildSystemPrompt(ctx())).not.toMatch(/LOOKS LIKE A PRACTICE QUESTION/);
  });
});
