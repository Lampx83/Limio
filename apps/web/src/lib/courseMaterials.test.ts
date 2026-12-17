import { describe, expect, it } from "vitest";
import { buildCourseBooks, buildSteps, lessonStates, liveStates, mergeSteps, overall, stepViews, withLiveCounts, type FlowItem, type LessonRow, type Report } from "./courseMaterials";
import { DEFAULT_PROFILES, mergeProfiles, stepsOf, type Profile } from "./courseProfiles";

const profile = (key: string) => DEFAULT_PROFILES.find((p) => p.key === key)!;
const full = { chu: true, tu: true, am: true, baitap: true, tranh: true, phim: true };

const row = (courseSlug: string, moduleTitle: string, lessonId: string, has: Partial<LessonRow["has"]> = {}, moduleOrder = 0): LessonRow => ({
  courseSlug,
  moduleTitle,
  moduleOrder,
  lessonId,
  lessonTitle: lessonId,
  lessonOrder: 0,
  has: { chu: false, tu: false, am: false, baitap: false, tranh: false, phim: false, ...has },
});

describe("buildCourseBooks", () => {
  const rows = [
    row("english-idioms", "Book 2: Out and About", "e2", {}, 88),
    row("english-idioms", "Book 1: Everyday Favorites", "e1", {}, 87),
    row("vietnamese-idioms", "Book 1: Nhà Bống", "v1"),
    row("hsk-1-goc", "Chủ đề 1 · 你好", "h1"),
    row("tieng-anh-6-tap-1", "Unit 1 · My New School", "g1"),
  ];

  it("gom bài thành Book theo luật mỗi giáo trình tự khai", () => {
    const labels = (k: string) => buildCourseBooks(profile(k), rows).map((b) => b.label);
    expect(labels("english-idioms")).toEqual(["Book 1", "Book 2"]);
    expect(labels("vietnamese-idioms")).toEqual(["Book 1"]);
    expect(labels("hsk")).toEqual(["HSK 1"]);
    expect(labels("english-global")).toEqual(["Lớp 6 · Tập 1"]);
  });

  it("HSK cấp đã tách quyển thì lấy các quyển, bỏ khoá gốc để không đếm đôi", () => {
    const books = buildCourseBooks(profile("hsk"), [row("hsk-4-goc", "Chủ đề 1", "goc"), row("hsk-4-quyen-2", "Chủ đề 6", "q2"), row("hsk-4-quyen-1", "Chủ đề 1", "q1")]);
    expect(books).toHaveLength(1);
    expect(books[0]!.lessons.map((l) => l.lessonId)).toEqual(["q1", "q2"]);
  });

  it("bỏ qua khoá không thuộc giáo trình (bản nháp, bản cũ, lớp riêng)", () => {
    const other = [row("hsk-2-goc-ban-cu", "Chủ đề 1", "a"), row("hsk-3-bai-1-8-vi", "Bài 1", "b"), row("tieng-anh-6-tap-1-v1-20261129", "Unit 1", "c")];
    expect(buildCourseBooks(profile("hsk"), other)).toEqual([]);
    expect(buildCourseBooks(profile("english-global"), other)).toEqual([]);
  });

  it("giáo trình không khai luật chia Book thì mỗi khoá là một Book", () => {
    const p: Profile = { key: "toan", title: "Toán", courses: "^toan-" };
    const books = buildCourseBooks(p, [{ ...row("toan-2", "m", "b"), courseTitle: "Toán 2" }, { ...row("toan-1", "m", "a"), courseTitle: "Toán 1" }]);
    expect(books.map((b) => b.label)).toEqual(["Toán 1", "Toán 2"]);
  });
});

describe("khai báo giáo trình", () => {
  it("thêm giáo trình mới chỉ cần tên và slug, có đủ các bước của khuôn chung", () => {
    const all = mergeProfiles([{ key: "course-materials:toan", value: JSON.stringify({ title: "Toán 6", courses: "^toan-6$" }) }]);
    const p = all.find((x) => x.key === "toan")!;
    expect(stepsOf(p).map((s) => s.key)).toEqual(stepsOf(profile("english-global")).map((s) => s.key));
  });

  it("dòng khai sai bị bỏ qua", () => {
    const all = mergeProfiles([
      { key: "course-materials:a", value: "{hỏng" },
      { key: "course-materials:b", value: JSON.stringify({ title: "B", courses: "(" }) },
      { key: "course-materials:hsk", value: "null" },
    ]);
    expect(all).toHaveLength(DEFAULT_PROFILES.length);
  });

  it("bỏ một bước thì bước sau nối vào bước trước nó", () => {
    const assemble = stepsOf(profile("vietnamese-idioms")).find((s) => s.key === "assemble")!;
    expect(assemble.needs).toEqual(["frames"]);
  });
});

describe("lessonStates", () => {
  it("bài chỉ có bài tập (bài kiểm tra) thì không đòi tranh, phim, bài đọc", () => {
    expect(lessonStates(row("hsk-1-goc", "m", "t", { baitap: true }))).toEqual({ chu: "na", tu: "na", am: "na", baitap: "done", tranh: "na", phim: "na" });
  });
  it("bài thường thiếu gì thì ghi chưa có", () => {
    const s = lessonStates(row("hsk-1-goc", "m", "l", { chu: true, am: true }));
    expect(s.chu).toBe("done");
    expect(s.phim).toBe("todo");
  });
});

describe("số liệu và phần trăm", () => {
  const generic: Profile = { key: "g", title: "G", courses: "^g$", book: { in: "module", match: "^Book (\\d+)", number: "$1", label: "Book $1" }, plannedBooks: 10 };
  const books = buildCourseBooks(generic, [row("g", "Book 1", "a", full)]);

  it("Book chưa có trên web tính là chưa làm, món chưa có tính là 0", () => {
    const r = overall(buildSteps(generic, { books, flipbooks: 0, reports: [] }));
    // tranh: tranh minh hoạ 10%, chân dung cử động chưa có
    expect(r.parts.map((p) => Math.round(100 * p.p!))).toEqual([10, 5, 10, 0]);
    expect(r.pct).toBe(7);
  });

  it("có số chi tiết của English Idioms thì ra đúng cách tính cũ", () => {
    const f = (k: string, done: number, total: number) => ({ k, done, total, unit: "" });
    const steps = buildSteps(profile("english-idioms"), { books: [], flipbooks: 0, reports: [], flow: [f("script", 100, 100), f("pictures", 50, 100), f("clips", 10, 100), f("flipbook", 0, 35)] });
    const counted = steps.filter((s) => s.part === "kem" && s.counted !== false && s.done != null);
    expect(counted.map((s) => s.key)).toEqual(["flipbook"]);
    expect(overall(steps.filter((s) => ["script", "pictures", "clips", "flipbook"].includes(s.key))).pct).toBe(Math.round(15 * 1 + 15 * 0.5 + 50 * 0.1));
  });

  it("thiếu số liệu cả một phần thì không đưa ra con số tổng", () => {
    expect(overall([]).pct).toBeNull();
  });

  it("lấy số từ dòng máy báo theo tên", () => {
    const reports: Report[] = [{ updatedAt: "2026-12-09T00:00:00Z", progress: [{ label: "Mốc 3b: kịch bản phim 30 × 4 cảnh", done: 30, total: 30 }] }];
    const script = buildSteps(profile("vietnamese-idioms"), { books: [], flipbooks: 0, reports }).find((s) => s.key === "script")!;
    expect([script.done, script.total]).toEqual([30, 30]);
  });

  it("số máy gửi thẳng thì thay số đếm, bản ghi sai khuôn bị bỏ", () => {
    const base = buildSteps(generic, { books, flipbooks: 0, reports: [] });
    const merged = mergeSteps(base, [{ key: "song", done: 1, total: 10 }, { key: "x", label: "?", part: "la" as never, done: 1, total: 1 }, null as never]);
    expect(merged.find((s) => s.key === "song")!.done).toBe(1);
    expect(merged).toHaveLength(base.length);
  });
});

describe("trạng thái từng bước", () => {
  const p = profile("english-idioms");
  const now = Date.parse("2026-12-11T16:00:00Z");
  const reports: Report[] = [
    {
      updatedAt: "2026-12-11T15:46:00Z",
      workers: [
        { name: "idiom-film", state: "busy", steps: { clips: { state: "run", label: "Đang quay", items: ["clip «take it easy» · Book 1 · Lesson 1"] } } },
        { name: "idiom-books-film", state: "busy", steps: { frames: { state: "wait", label: "Đang xếp hàng" } } },
        { name: "idiom-video-en", state: "on" },
      ],
    },
  ];
  const step = (key: string, done: number, total: number, needs: string[] = []) => ({ key, label: key, part: "phim" as const, needs, done, total, unit: "" });
  const views = () =>
    stepViews([step("portraits", 34, 35), step("frames", 1, 10, ["portraits"]), step("clips", 1, 10, ["frames"]), step("publish", 1, 10, ["clips"]), step("ar", 0, 10)], liveStates(p, reports, now));
  const of = (key: string) => views().find((v) => v.key === key)!;

  it("nói đúng máy đang làm món nào", () => {
    expect(of("clips").status).toBe("run");
    expect(of("clips").items[0]).toContain("take it easy");
    expect(of("frames").statusLabel).toBe("Đang xếp hàng");
  });

  it("máy đang bận việc khác thì bước còn dở là đang chờ; máy bật là tự chạy", () => {
    expect(of("portraits").status).toBe("wait");
    expect(of("publish").status).toBe("auto");
  });

  it("không máy nào lo thì ghi chưa có", () => {
    expect(of("ar").statusLabel).toBe("Chưa có");
  });

  it("xếp bước theo phụ thuộc", () => {
    expect(views().map((v) => v.stage)).toEqual([1, 2, 3, 4, 1]);
    expect(of("clips").needsLabels).toEqual([{ label: "frames", ready: false }]);
  });

  it("đủ số mà máy chỉ báo chung chung 'đang làm' thì ghi Đã xong, không ghi Đang làm", () => {
    const only: Report[] = [{ updatedAt: "2026-12-11T15:46:00Z", workers: [{ name: "idiom-books-film", state: "busy", last: "đã xếp 2 việc" }] }];
    const v = stepViews([step("portraits", 35, 35), step("frames", 4200, 4200, ["portraits"]), step("live", 420, 420, ["portraits"])], liveStates(p, only, now));
    expect(v.map((x) => x.statusLabel)).toEqual(["Đã xong", "Đã xong", "Đã xong"]);
  });

  it("máy báo đang làm loại việc nào (doing) thì chỉ bước đó là đang làm, bước còn dở khác là chờ", () => {
    const only: Report[] = [{ updatedAt: "2026-12-11T15:46:00Z", workers: [{ name: "idiom-books-film", state: "busy", doing: ["frames"] }] }];
    const v = stepViews([step("portraits", 30, 35), step("frames", 1, 10, ["portraits"]), step("live", 420, 420, ["portraits"])], liveStates(p, only, now));
    expect(v.map((x) => x.status)).toEqual(["wait", "run", "done"]);
  });

  it("đủ số mà máy đang làm lại các mục cụ thể thì nói rõ số mục", () => {
    const redo: Report[] = [{ updatedAt: "2026-12-11T15:46:00Z", workers: [{ name: "idiom-books-film", state: "busy", steps: { frames: { state: "run", label: "Đang vẽ", items: ["ảnh a", "ảnh b"] } } }] }];
    const v = stepViews([step("frames", 4200, 4200)], liveStates(p, redo, now))[0]!;
    expect(v.status).toBe("run");
    expect(v.statusLabel).toBe("Đủ số, đang làm lại 2 mục");
    expect(v.items).toEqual(["ảnh a", "ảnh b"]);
  });

  it("máy bật mà không báo việc: ghi bật và lần cuối ghi nhật ký, không giả vờ là «tự chạy» bình thường", () => {
    const quiet: Report[] = [{ updatedAt: "2026-12-11T15:46:00Z", workers: [{ name: "idiom-video-en", state: "idle", at: "2026-12-11T14:30:00+00:00", last: "đã gắn video" }] }];
    const l = liveStates(p, quiet, now).get("publish")!;
    expect(l.label).toBe("Máy bật, đang rảnh");
    expect(l.note).toContain("nhật ký ghi lần cuối 21:30 ngày 11/12");
  });

  it("máy tắt hoặc im: ghi không thấy máy báo từ giờ nào", () => {
    const off: Report[] = [{ updatedAt: "2026-12-11T15:46:00Z", workers: [{ name: "idiom-video-en", state: "off", at: "2026-12-11T10:05:00+00:00" }] }];
    const l = liveStates(p, off, now).get("publish")!;
    expect(l.label).toBe("Không thấy máy báo");
    expect(l.note).toContain("không thấy idiom-video-en báo từ 17:05 ngày 11/12");
    const never: Report[] = [{ updatedAt: "2026-12-11T15:46:00Z", workers: [{ name: "idiom-video-en", state: "off" }] }];
    expect(liveStates(p, never, now).get("publish")!.note).toContain("chưa thấy idiom-video-en báo lần nào");
  });

  it("máy im hơn 90 phút thì không nói là đang làm", () => {
    expect(liveStates(p, reports, now + 3 * 3600_000).size).toBe(0);
  });
});

describe("số đếm thẳng từ database đè số cũ trong bản dựng sẵn", () => {
  // bản dựng sẵn (d/index.json) dùng bản xuất database cũ 6 ngày: ghi 1001/1050 tranh khi database đã đủ 1050 (17/12/2026)
  const flow: FlowItem[] = [
    { k: "web", done: 1050, total: 1050, unit: "thành ngữ có bài trên web", note: "35/35 Book" },
    { k: "pictures", done: 1001, total: 1050, unit: "tranh mực" },
    { k: "audio", done: 1050, total: 1050, unit: "thành ngữ có tiếng đọc" },
    { k: "ipa", done: 1014, total: 1050, unit: "thành ngữ có IPA", note: "mẹo nhớ 1014/1050" },
    { k: "clips", done: 236, total: 4200, unit: "clip" },
  ];
  const counts = { parts: 1050, pictures: 1050, audio: 1050, ipa: 1041 };

  it("tranh, tiếng đọc, IPA, bài trên web lấy số đếm thật; bước khác giữ nguyên", () => {
    const got = withLiveCounts(flow, counts)!;
    const of = (k: string) => got.find((x) => x.k === k)!;
    expect([of("pictures").done, of("pictures").total]).toEqual([1050, 1050]);
    expect([of("audio").done, of("audio").total]).toEqual([1050, 1050]);
    expect([of("ipa").done, of("ipa").total]).toEqual([1041, 1050]);
    expect(of("web").done).toBe(1050);
    expect(of("clips")).toEqual(flow[4]);
    expect(of("pictures").note).toContain("database");
    expect(of("ipa").note).not.toContain("1014");
  });

  it("không có số đếm hoặc không có bản dựng sẵn thì để nguyên", () => {
    expect(withLiveCounts(flow, null)).toBe(flow);
    expect(withLiveCounts(null, counts)).toBeNull();
  });

  it("đủ cả tử lẫn mẫu cùng một danh sách: không bao giờ vượt 100%", () => {
    const got = withLiveCounts(flow, { parts: 1050, pictures: 1059, audio: 1050, ipa: 1050 })!;
    const p = got.find((x) => x.k === "pictures")!;
    expect(p.done!).toBeLessThanOrEqual(p.total!);
  });
});
