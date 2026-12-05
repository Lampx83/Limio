import { describe, expect, it } from "vitest";
import type { MeetingItem } from "@feedbackme/core-lms";
import { meetingToItem } from "./calendarData";

const meeting = (over: Partial<MeetingItem>): MeetingItem => ({
  id: "m1",
  sectionId: "s1",
  sectionName: "Lớp A",
  courseId: "c1",
  seq: null,
  startsAt: "2026-12-05T01:00:00.000Z",
  endsAt: "2026-12-05T03:30:00.000Z",
  room: null,
  plannedTeacherId: null,
  plannedTeacherName: null,
  status: "planned",
  cancelReason: null,
  makeupOfId: null,
  locked: false,
  adhoc: false,
  plan: null,
  planCustomized: false,
  planTopic: null,
  ...over,
});

describe("tên buổi trên lịch", () => {
  it("buổi tự tạo khi điểm danh không bị gọi là buổi dạy bù", () => {
    expect(meetingToItem(meeting({ adhoc: true }), "/x").title).toBe("Buổi điểm danh");
  });

  it("buổi dạy bù và buổi có số giữ tên cũ", () => {
    expect(meetingToItem(meeting({}), "/x").title).toBe("Buổi dạy bù");
    expect(meetingToItem(meeting({ seq: 2 }), "/x").title).toBe("Buổi 2");
  });
});
