// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AttendedMeetings from "./AttendedMeetings";

const base = { startsAt: "2026-12-03T00:00:00.000Z", marked: 3 };

function render(meetings: Parameters<typeof AttendedMeetings>[0]["meetings"]) {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<AttendedMeetings courseId="c1" sectionId="s1" meetings={meetings} />);
  return host;
}

const hrefs = (el: Element) => [...el.querySelectorAll("a")].map((a) => a.getAttribute("href"));

describe("AttendedMeetings", () => {
  it("mỗi buổi có liên kết trang điểm danh; chỉ buổi có phiên QR mới có liên kết phiên", () => {
    const items = [
      ...render([
        { ...base, id: "m1", adhoc: true, seq: null, lastQrSessionId: "q1" },
        { ...base, id: "m2", adhoc: false, seq: 4, lastQrSessionId: null },
      ]).querySelectorAll("li"),
    ];
    expect(items[0]!.textContent).toContain("Buổi điểm danh");
    expect(items[0]!.textContent).toContain("3 người đã ghi");
    expect(hrefs(items[0]!)).toEqual(["/instructor/courses/c1/sections/s1/meetings/m1", "/instructor/qr-attendance/q1"]);
    expect(items[1]!.textContent).toContain("Buổi 4");
    expect(hrefs(items[1]!)).toEqual(["/instructor/courses/c1/sections/s1/meetings/m2"]);
  });

  it("không có buổi nào thì không hiện gì", () => {
    expect(render([]).innerHTML).toBe("");
  });
});
