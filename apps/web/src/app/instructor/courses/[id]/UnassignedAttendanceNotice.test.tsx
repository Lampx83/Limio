// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import UnassignedAttendanceNotice, { type UnassignedAttendance } from "./UnassignedAttendanceNotice";

const entry = (over: Partial<UnassignedAttendance> = {}): UnassignedAttendance => ({
  sectionId: "d1",
  unassigned: 5,
  hasData: false,
  hasOtherSections: true,
  ...over,
});

function render(unassigned: number, e: UnassignedAttendance | null) {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<UnassignedAttendanceNotice courseId="c1" unassigned={unassigned} entry={e} />);
  return host;
}

const links = (el: Element) => [...el.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")]);
const qr = ["Điểm danh QR", "/instructor/courses/c1/sections/d1/qr"];
const view = ["Xem điểm danh", "/instructor/courses/c1/diem-danh-chua-xep-lop"];

describe("UnassignedAttendanceNotice", () => {
  it("khoá chưa chia lớp: điểm danh QR cho cả khoá, không bảo 'mở một lớp bên dưới'", () => {
    const el = render(5, entry({ hasOtherSections: false }));
    expect(el.textContent).toContain("Khoá chưa chia lớp");
    expect(el.textContent).not.toContain("Mở một lớp");
    expect(links(el)).toEqual([qr]);
  });

  it("khoá đã chia lớp: nút nằm trong thông báo học viên chưa được xếp lớp", () => {
    const el = render(5, entry({ hasData: true }));
    expect(el.textContent).toContain("5 học viên chưa được xếp lớp");
    expect(links(el)).toEqual([qr, view]);
  });

  it("không còn ai nhưng đã có dữ liệu thì vẫn giữ liên kết", () => {
    expect(links(render(0, entry({ unassigned: 0, hasData: true })))).toEqual([view]);
  });

  it("không có người và không có dữ liệu thì không hiện gì", () => {
    expect(render(0, null).innerHTML).toBe("");
  });
});
