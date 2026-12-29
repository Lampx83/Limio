import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { gradingGuardRules } from "./gradingGuard";
import { ASSIGNMENT_GRADING_PROMPT_VERSION } from "./generators";

// Quy tắc chống lệnh chèn dùng chung cho chấm bài tập và chấm tự luận: đổi chữ thì tăng CẢ hai số phiên bản, sửa mã băm
// và thêm dòng ở docs/du-lieu-nghien-cuu.md.
describe("phiên bản lời đề chấm bài viết", () => {
  it("quy tắc về bài làm", () => {
    const h = createHash("sha256").update(gradingGuardRules("mã")).digest("hex").slice(0, 16);
    expect([ASSIGNMENT_GRADING_PROMPT_VERSION, h]).toEqual(["assignment-grading-2", "079161a68cbcb574"]);
  });
});
