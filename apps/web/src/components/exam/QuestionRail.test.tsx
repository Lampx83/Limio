import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import QuestionRail from "./QuestionRail";
import FlagButton from "./FlagButton";
import ExamRoomFrame from "./ExamRoomFrame";
import type { RailItem } from "@/lib/examRoomFrame";

/** docs/superpowers/specs/2026-11-30-khung-phong-thi-thu-design.md — AC1, AC2, AC3, AC4, AC6, AC9. */

const railItem = (n: number, group: string, over: Partial<RailItem> = {}): RailItem => ({
  questionId: `q${n}`,
  displayNumber: n,
  group,
  groupLabel: `Đoạn ${group}`,
  answered: false,
  active: false,
  flagged: false,
  ...over,
});

describe("QuestionRail", () => {
  it("mỗi câu là một nút có nhãn đọc được, có tiêu đề nhóm và đánh dấu câu đang làm", () => {
    const html = renderToStaticMarkup(
      <QuestionRail items={[railItem(1, "a", { answered: true }), railItem(2, "a", { active: true, flagged: true }), railItem(3, "b")]} onJump={() => {}} />,
    );
    expect(html).toContain("Đoạn a");
    expect(html).toContain("Đoạn b");
    expect(html).toContain('aria-label="Câu 1 — đã trả lời"');
    expect(html).toContain('aria-label="Câu 2 — chưa trả lời, đã đánh dấu, đang làm"');
    expect(html).toMatch(/aria-current="true"[^>]*>|aria-label="Câu 2[^"]*"[^>]*aria-current="true"/);
    expect((html.match(/<button/g) ?? []).length).toBe(3);
  });
  it("đề rỗng không ném lỗi", () => {
    expect(() => renderToStaticMarkup(<QuestionRail items={[]} onJump={() => {}} />)).not.toThrow();
  });
});

describe("FlagButton", () => {
  it("nhãn và aria-pressed đổi theo trạng thái", () => {
    const off = renderToStaticMarkup(<FlagButton n={4} flagged={false} onToggle={() => {}} />);
    expect(off).toContain('aria-label="Đánh dấu câu 4"');
    expect(off).toContain('aria-pressed="false"');
    const on = renderToStaticMarkup(<FlagButton n={4} flagged onToggle={() => {}} />);
    expect(on).toContain('aria-label="Bỏ đánh dấu câu 4"');
    expect(on).toContain('aria-pressed="true"');
  });
});

describe("ExamRoomFrame", () => {
  const render = (fontSize: "sm" | "md" | "lg") =>
    renderToStaticMarkup(
      <ExamRoomFrame rail={() => <p>RAIL</p>} top={<p>TOP</p>} fontSize={fontSize} onFontSize={() => {}}>
        <p>NỘI DUNG</p>
      </ExamRoomFrame>,
    );
  it("có cột trái chứa rail, thanh đầu, nút Số câu cho màn hẹp và nội dung", () => {
    const html = render("md");
    expect(html).toContain("<aside");
    expect(html).toContain("RAIL");
    expect(html).toContain("TOP");
    expect(html).toContain("NỘI DUNG");
    expect(html).toContain("Số câu");
  });
  it("màn hẹp đang gõ tự luận: đầu trang thôi dính và nút Số câu ẩn đi (lớp CSS ở globals.css)", () => {
    const html = render("md");
    expect(html).toMatch(/class="exam-sticky-strip sticky/);
    expect(html).toMatch(/class="exam-palette-strip fixed/);
  });
  it("ba mức cỡ chữ, mức đang chọn có aria-pressed và lớp cỡ chữ nằm ở vùng nội dung", () => {
    const html = render("lg");
    for (const l of ["Lớn", "Vừa", "Nhỏ"]) expect(html).toContain(l);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Lớn/);
    expect(html).toMatch(/style="zoom:1\.2"[^>]*>\s*<p>NỘI DUNG/);
    expect(render("md")).not.toContain("zoom");
  });
});
