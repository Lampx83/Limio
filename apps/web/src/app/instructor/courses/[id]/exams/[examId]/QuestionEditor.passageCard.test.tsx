import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));

import QuestionEditor from "./QuestionEditor";
import QuestionTypePicker from "@/components/question-editor/QuestionTypePicker";

// docs/tieu-chi/them-bai-doc-de-thi.md — B: thẻ "Bài đọc + câu hỏi" ở màn hình Chọn loại câu hỏi.

const noop = () => undefined;
const CARD = "Bài đọc + câu hỏi";

describe("thẻ 'Bài đọc + câu hỏi'", () => {
  it("có khi thêm câu mới ngoài đoạn và có truyền lối vào", () => {
    const html = renderToStaticMarkup(<QuestionEditor mode="create" examId="e1" passageId={null} onClose={noop} onAddPassage={noop} />);
    expect(html).toContain(CARD);
  });

  it("không có khi không truyền lối vào", () => {
    const html = renderToStaticMarkup(<QuestionEditor mode="create" examId="e1" passageId={null} onClose={noop} />);
    expect(html).not.toContain(CARD);
  });

  it("không có khi thêm câu VÀO một đoạn (không có đoạn lồng trong đoạn)", () => {
    const html = renderToStaticMarkup(<QuestionEditor mode="create" examId="e1" passageId="p1" onClose={noop} onAddPassage={noop} />);
    expect(html).not.toContain(CARD);
  });

  it("không có trong Khảo sát và trong Bài luyện", () => {
    expect(renderToStaticMarkup(<QuestionEditor mode="create" examId="e1" passageId={null} onClose={noop} onAddPassage={noop} survey />)).not.toContain(CARD);
    expect(renderToStaticMarkup(<QuestionEditor mode="create" examId="e1" passageId={null} onClose={noop} onAddPassage={noop} practiceMode />)).not.toContain(CARD);
  });

  it("picker dùng chung cho Quiz và Ngân hàng không đổi: không truyền thì không có thẻ", () => {
    expect(renderToStaticMarkup(<QuestionTypePicker onPick={noop} onCancel={noop} />)).not.toContain(CARD);
    expect(renderToStaticMarkup(<QuestionTypePicker onPick={noop} onCancel={noop} onPickPassage={noop} />)).toContain(CARD);
  });
});
