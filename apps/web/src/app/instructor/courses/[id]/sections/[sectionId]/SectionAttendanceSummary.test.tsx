// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import SectionAttendanceSummary from "./SectionAttendanceSummary";

const summary = {
  meetingsHeld: 1,
  learners: [
    { userId: "u", displayName: "An", email: "an@e.com", present: 1, late: 0, absent: 0, excused: 0, attendedRate: 1, consecutiveAbsent: 0, needsAttention: false },
  ],
};

function render(overviewHref?: string) {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<SectionAttendanceSummary summary={summary} overviewHref={overviewHref} />);
  return host;
}

describe("SectionAttendanceSummary", () => {
  it("dẫn tới bảng tổng hợp từng buổi của đúng lớp", () => {
    const link = render("/instructor/courses/c1/diem-danh?lop=s1").querySelector("a")!;
    expect([link.textContent, link.getAttribute("href")]).toEqual(["Xem theo từng buổi", "/instructor/courses/c1/diem-danh?lop=s1"]);
  });

  it("không có đường dẫn thì không hiện liên kết", () => {
    expect(render().querySelector("a")).toBeNull();
  });
});
