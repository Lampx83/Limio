import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import SubmitReviewModal from "./SubmitReviewModal";

/** docs/superpowers/specs/2026-11-30-khung-phong-thi-thu-design.md — AC3: câu đã đánh dấu hiện trong hộp xác nhận nộp. */

const items = [
  { questionId: "q1", displayNumber: 1, groupLabel: "Nghe", answered: true },
  { questionId: "q2", displayNumber: 2, groupLabel: "Nghe", answered: false },
  { questionId: "q3", displayNumber: 3, groupLabel: "Nghe", answered: true },
];
const base = { open: true, items, submitting: false, onCancel: () => {}, onConfirm: () => {}, onJump: () => {} };

describe("SubmitReviewModal — câu đã đánh dấu", () => {
  it("liệt kê các câu đã đánh dấu khi được truyền flaggedIds", () => {
    const html = renderToStaticMarkup(<SubmitReviewModal {...base} flaggedIds={new Set(["q1", "q3"])} />);
    expect(html).toContain("2 câu đã đánh dấu để xem lại");
    expect(html).toContain("★ Câu 1");
    expect(html).toContain("★ Câu 3");
  });
  it("không truyền flaggedIds, hoặc tập rỗng: hộp xác nhận như cũ", () => {
    for (const flaggedIds of [undefined, new Set<string>()]) {
      const html = renderToStaticMarkup(<SubmitReviewModal {...base} flaggedIds={flaggedIds} />);
      expect(html).not.toContain("đã đánh dấu");
      expect(html).toContain("1 câu chưa trả lời");
    }
  });
  it("dấu của câu không còn trong đề bị bỏ qua", () => {
    const html = renderToStaticMarkup(<SubmitReviewModal {...base} flaggedIds={new Set(["zzz"])} />);
    expect(html).not.toContain("đã đánh dấu");
  });
});
