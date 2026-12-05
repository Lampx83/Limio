import { describe, expect, it } from "vitest";
import { filterSortRows, meetingColumnLabels, overviewTotals } from "./attendanceOverviewView";

const row = (displayName: string, over: Partial<{ email: string; present: number; late: number; absent: number; attendedRate: number | null; needsAttention: boolean }> = {}) => ({
  displayName,
  email: `${displayName}@e.com`,
  present: 0,
  late: 0,
  absent: 0,
  attendedRate: null as number | null,
  needsAttention: false,
  ...over,
});

const rows = [
  row("Đặng Hà", { present: 1, absent: 1, attendedRate: 0.5 }),
  row("An Nguyễn", { present: 2, attendedRate: 1, email: "an.sv@truong.edu.vn" }),
  row("Chi Lê", {}),
  row("Bình Trần", { absent: 2, attendedRate: 0, needsAttention: true }),
];
const names = (list: Array<{ displayName: string }>) => list.map((r) => r.displayName);

describe("filterSortRows", () => {
  const byName = { key: "name", dir: "asc" } as const;

  it("tìm không phân biệt dấu theo tên, và theo email", () => {
    expect(names(filterSortRows(rows, "dang ha", byName))).toEqual(["Đặng Hà"]);
    expect(names(filterSortRows(rows, "  TRUONG.edu ", byName))).toEqual(["An Nguyễn"]);
    expect(filterSortRows(rows, "không có ai", byName)).toEqual([]);
  });

  it("sắp theo tên, số buổi vắng, chuyên cần; người chưa có số luôn đứng cuối", () => {
    expect(names(filterSortRows(rows, "", byName))).toEqual(["An Nguyễn", "Bình Trần", "Chi Lê", "Đặng Hà"]);
    expect(names(filterSortRows(rows, "", { key: "absent", dir: "desc" }))).toEqual(["Bình Trần", "Đặng Hà", "An Nguyễn", "Chi Lê"]);
    expect(names(filterSortRows(rows, "", { key: "rate", dir: "asc" }))).toEqual(["Bình Trần", "Đặng Hà", "An Nguyễn", "Chi Lê"]);
    expect(names(filterSortRows(rows, "", { key: "rate", dir: "desc" }))).toEqual(["An Nguyễn", "Đặng Hà", "Bình Trần", "Chi Lê"]);
  });

  it("không đổi mảng gốc", () => {
    const before = names(rows);
    filterSortRows(rows, "", byName);
    expect(names(rows)).toEqual(before);
  });
});

describe("meetingColumnLabels", () => {
  it("ngày theo giờ Việt Nam, thêm giờ khi một ngày có hai buổi", () => {
    expect(meetingColumnLabels(["2026-12-02T18:00:00.000Z", "2026-12-05T01:00:00.000Z", "2026-12-05T07:30:00.000Z"])).toEqual([
      { day: "03/12", time: null },
      { day: "05/12", time: "08:00" },
      { day: "05/12", time: "14:30" },
    ]);
  });
});

describe("overviewTotals", () => {
  it("chuyên cần gộp mọi lượt, đếm người cần chú ý", () => {
    expect(overviewTotals(rows)).toEqual({ learners: 4, rate: 0.5, attention: 1 });
  });

  it("chưa có lượt nào thì không có tỉ lệ", () => {
    expect(overviewTotals([row("A")])).toEqual({ learners: 1, rate: null, attention: 0 });
  });
});
