import { describe, expect, it } from "vitest";
import { meetingCards, qrClassBlocks } from "./qrClassBlocks";

describe("qrClassBlocks", () => {
  it("Q17: ngoài trung tâm có dữ liệu thì hiện chuyên cần và danh sách buổi", () => {
    expect(qrClassBlocks({ centerEnabled: false, hasAttendanceData: true, tab: null })).toEqual({ summary: true, meetingList: true });
    expect(qrClassBlocks({ centerEnabled: false, hasAttendanceData: false, tab: null })).toEqual({ summary: false, meetingList: false });
  });

  it("khoá trung tâm giữ hai tab: chuyên cần chỉ ở tab Học viên, không thêm danh sách buổi", () => {
    expect(qrClassBlocks({ centerEnabled: true, hasAttendanceData: true, tab: "hoc-vien" })).toEqual({ summary: true, meetingList: false });
    expect(qrClassBlocks({ centerEnabled: true, hasAttendanceData: false, tab: "hoc-vien" })).toEqual({ summary: true, meetingList: false });
    expect(qrClassBlocks({ centerEnabled: true, hasAttendanceData: true, tab: "lich-day" })).toEqual({ summary: false, meetingList: false });
  });

  it("thẻ kết thúc buổi và bắt đầu buổi chỉ cho buổi thường của khoá trung tâm", () => {
    expect(meetingCards({ centerCourse: false, adhoc: false })).toEqual({ checkIn: false, close: false });
    expect(meetingCards({ centerCourse: true, adhoc: true })).toEqual({ checkIn: false, close: false });
    expect(meetingCards({ centerCourse: true, adhoc: false })).toEqual({ checkIn: true, close: true });
  });
});
