import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import EditContentItemForm from "./EditContentItemForm";
import { practiceBlockPayload } from "@/lib/practiceBlockPayload";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

const render = (payload: Record<string, unknown>) =>
  renderToStaticMarkup(<EditContentItemForm item={{ id: "i1", type: "exam_practice", payload }} lessonId="l1" onClose={() => undefined} />);
const checkbox = (html: string) => html.match(/<input[^>]*type="checkbox"[^>]*>/)?.[0] ?? "";

describe("sửa khối Bài luyện: «không bắt buộc»", () => {
  it("có ô đánh dấu, theo đúng giá trị đang lưu", () => {
    const on = render({ title: "Talk", optional: true });
    expect(on).toContain("Không bắt buộc để hoàn thành bài");
    expect(checkbox(on)).toContain("checked");
    expect(checkbox(render({ title: "Talk" }))).not.toContain("checked");
  });

  it("lưu khối giữ được cờ, và không ghi cờ khi khối bắt buộc", () => {
    expect(practiceBlockPayload(" Talk ", true)).toEqual({ title: "Talk", optional: true });
    expect(JSON.parse(JSON.stringify(practiceBlockPayload("  ", false)))).toEqual({});
  });
});
