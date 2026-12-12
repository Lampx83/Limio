import { describe, expect, it } from "vitest";
import { ITEMS, cellFor, itemColumns, waitingFor, type ItemSource } from "./courseItems";
import { DEFAULT_PROFILES } from "./courseProfiles";
import type { LessonRow, StepView } from "./courseMaterials";

const lesson = (has: Partial<LessonRow["has"]>): LessonRow => ({
  courseSlug: "x",
  moduleTitle: "Book 1",
  moduleOrder: 0,
  lessonId: Math.random().toString(),
  lessonTitle: "Bài",
  lessonOrder: 0,
  has: { chu: true, tu: false, am: false, baitap: false, tranh: false, phim: false, ...has },
});

const step = (key: string, done: number | null, total: number | null, unit = "bài") => ({ key, done, total, unit }) as StepView;

const source = (key: string, over: Partial<ItemSource> = {}): ItemSource => ({
  profile: DEFAULT_PROFILES.find((p) => p.key === key) ?? { key, title: key, courses: `^${key}$` },
  steps: [],
  lessons: [],
  ...over,
});

const item = (key: string) => ITEMS.find((i) => i.key === key)!;

describe("ô trong bảng chọn việc", () => {
  it("đo theo bước sản xuất: đủ, một phần, chưa có", () => {
    expect(cellFor(item("audio"), source("hsk", { steps: [step("audio", 10, 10)] })).have).toBe("yes");
    expect(cellFor(item("audio"), source("hsk", { steps: [step("audio", 3, 10)] }))).toEqual({ have: "part", note: "3/10 bài" });
    expect(cellFor(item("audio"), source("hsk", { steps: [step("audio", 0, 10)] })).have).toBe("no");
  });

  it("giáo trình bỏ bước đó thì không áp dụng", () => {
    expect(cellFor(item("audio"), source("hsk")).have).toBe("na");
  });

  it("đếm số bài có loại nội dung", () => {
    const lessons = [lesson({ dethi: true }), lesson({}), lesson({})];
    expect(cellFor(item("exam"), source("hsk", { lessons }))).toEqual({ have: "part", note: "1/3 bài" });
  });

  it("lời khai của giáo trình thắng số đo", () => {
    expect(cellFor(item("writing"), source("hsk")).have).toBe("yes");
    expect(cellFor(item("writing"), source("english-idioms")).have).toBe("na");
  });

  it("giáo trình mới khai bằng dữ liệu cũng có cột, tính năng chưa khai thì là chưa có", () => {
    expect(cellFor(item("dub"), source("toan-6")).have).toBe("no");
  });

  it("khoá có từ điển khi ít nhất hai bài có bảng từ", () => {
    expect(cellFor(item("dictionary"), source("hsk", { lessons: [lesson({ tu: true })] })).have).toBe("no");
    expect(cellFor(item("dictionary"), source("hsk", { lessons: [lesson({ tu: true }), lesson({ tu: true })] })).have).toBe("yes");
  });

  it("HSK chưa có AI sửa câu tự đặt dù có bảng từ, vì tính năng mới chạy cho khoá tiếng Anh", () => {
    expect(cellFor(item("sentence"), source("hsk", { lessons: [lesson({ tu: true })] }))).toEqual({ have: "no", note: "mới chạy cho khoá tiếng Anh" });
    expect(cellFor(item("sentence"), source("english-idioms", { lessons: [lesson({ tu: true })] })).have).toBe("yes");
  });

  it("HSK khai máy vẽ tranh, để admin biết tích ô đó là có máy làm", () => {
    expect(source("hsk").profile.auto).toEqual(["pictures"]);
  });

  it("tích món mà món đứng trước chưa có thì báo đang chờ gì", () => {
    const cells = itemColumns(source("toan-6", { steps: [step("portraits", 0, 4), step("publish", 0, 4)] }));
    expect(waitingFor(item("film"), cells)).toEqual(["Nhân vật xuyên suốt"]);
  });
});

describe("món tốn GPU hay CPU", () => {
  it("chỉ khai món đã đọc từ mã; còn lại để trống (chưa xác minh)", () => {
    const by = (r: string) => ITEMS.filter((i) => i.resource === r).map((i) => i.key).sort();
    expect(by("gpu")).toEqual(["film", "live", "pictures", "portraits"]);
    expect(by("cpu")).toEqual(["cards", "flipbook"]);
    expect(ITEMS.find((i) => i.key === "audio")?.resource).toBeUndefined();
  });
});
