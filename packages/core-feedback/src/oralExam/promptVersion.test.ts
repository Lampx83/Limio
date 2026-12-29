import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { ORAL_EXAMINER_PROMPT_VERSION, buildOralSystemPrompt, type OralPhase } from "./examinerChat";
import { ORAL_GRADING_PROMPT_VERSION, buildGradingPrompt } from "./evaluation";

// Đổi lời đề mà quên đổi số phiên bản thì dữ liệu hai thời kỳ trộn lẫn mà không ai biết. Test này đỏ khi lời đề đổi:
// tăng số phiên bản, sửa mã băm, và thêm một dòng ở docs/du-lieu-nghien-cuu.md.
const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);

describe("phiên bản lời đề vấn đáp", () => {
  it("lời đề giám khảo", () => {
    const phases: OralPhase[] = ["warmup", "topic_intro", "first", "normal", "closing"];
    const all = (["vi", "en", "zh"] as const).flatMap((language) =>
      phases.flatMap((phase) =>
        (["exam", "coaching"] as const).map((feedbackMode) =>
          buildOralSystemPrompt({
            courseTitle: "K", examTitle: "D", contextChunks: ["c"], phase, language, examinerInstructions: "i",
            topic: { title: "t", brief: "b" }, timing: { durationMin: 20, elapsedMin: 5 }, feedbackMode, closingSummary: true,
          }),
        ),
      ),
    );
    expect([ORAL_EXAMINER_PROMPT_VERSION, hash(all.join("\n--\n"))]).toEqual(["oral-examiner-1", "e11f7bb58542f798"]);
  });

  it("lời đề chấm", () => {
    const p = buildGradingPrompt({
      courseTitle: "K", examTitle: "D", rubricText: "r", topic: { title: "t", brief: "b" },
      transcript: [{ role: "examiner", content: "q" }, { role: "student", content: "a" }],
    });
    expect([ORAL_GRADING_PROMPT_VERSION, hash(p)]).toEqual(["oral-grading-1", "b306334bc36f73a8"]);
  });
});
