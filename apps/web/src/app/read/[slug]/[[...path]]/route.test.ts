import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  course: vi.fn(),
  canAccess: vi.fn(),
  canGrade: vi.fn(),
  enroll: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ auth: m.auth }));
vi.mock("@feedbackme/db", () => ({ prisma: { course: { findUnique: m.course } } }));
vi.mock("@feedbackme/core-lms", () => ({ canAccessProtectedMedia: m.canAccess, canGradeCourse: m.canGrade, enrollInCourse: m.enroll }));
vi.mock("@/lib/site-settings", () => ({ getPaymentEnabled: vi.fn(async () => true) }));
vi.mock("@/lib/storage-serve", () => ({ resolveKey: vi.fn(async () => null), streamStorageWithRange: vi.fn(), streamWithRange: vi.fn() }));

const get = async (path: string[], query = "") =>
  (await import("./route")).GET(new Request(`http://x/read/english-idioms/${path.join("/")}${query}`), { params: Promise.resolve({ slug: "english-idioms", path }) });
const where = (res: Response) => res.headers.get("location");

/** Từ landing bấm vào sách: đăng nhập xong phải về đúng trang sách (thầy Lâm 08/12/2026). */
describe("mở sách lật khi chưa có quyền", () => {
  beforeEach(() => {
    m.auth.mockReset().mockResolvedValue(null);
    m.course.mockReset().mockResolvedValue({ id: "c1" });
    m.canAccess.mockReset().mockResolvedValue(false);
    m.enroll.mockReset().mockResolvedValue({ enrollmentId: "e1", courseVersion: 1, created: true });
  });

  it("chưa đăng nhập → trang đăng nhập, quay về đúng trang sách kèm tham số", async () => {
    const res = await get(["index.html"], "?lang=vi");
    expect(res.status).toBe(307);
    expect(where(res)).toBe(`/signin?callbackUrl=${encodeURIComponent("/read/english-idioms/index.html?lang=vi")}`);
    expect(m.enroll).not.toHaveBeenCalled();
  });

  it("đã đăng nhập, chưa ghi danh khoá miễn phí → ghi danh rồi mở lại chính trang sách", async () => {
    m.auth.mockResolvedValue({ user: { id: "u1" } });
    m.canAccess.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const res = await get(["index.html"]);
    expect(m.enroll).toHaveBeenCalledWith("u1", "c1", undefined, expect.objectContaining({ skipPaymentCheck: false }));
    expect(where(res)).toBe("/read/english-idioms/index.html");
  });

  it("khoá thu phí hoặc chỉ nhận link mời (ghi danh bị từ chối) → về trang khoá như cũ", async () => {
    m.auth.mockResolvedValue({ user: { id: "u1" } });
    m.enroll.mockRejectedValue(Object.assign(new Error("payment_required"), { code: "payment_required" }));
    expect(where(await get(["index.html"]))).toBe("/catalog/english-idioms");
  });

  it("ghi danh xong mà vẫn chưa mở được (ghi danh cũ hết hạn) → trang khoá, không lặp chuyển hướng", async () => {
    m.auth.mockResolvedValue({ user: { id: "u1" } });
    m.enroll.mockResolvedValue({ enrollmentId: "e1", courseVersion: 1, created: false });
    expect(where(await get(["index.html"]))).toBe("/catalog/english-idioms");
  });

  it("tệp khác index.html khi chưa có quyền → 403, không ghi danh", async () => {
    m.auth.mockResolvedValue({ user: { id: "u1" } });
    expect((await get(["pages", "01.jpg"])).status).toBe(403);
    expect(m.enroll).not.toHaveBeenCalled();
  });
});

/** Trang «Mỗi thành ngữ có gì» (thầy Lâm 09/12/2026): công việc nội bộ, chỉ người dạy khoá mở được, học viên đã ghi danh cũng không. */
describe("sách chỉ dành cho người dạy (english-idioms-xem)", () => {
  const staff = async (path: string[]) =>
    (await import("./route")).GET(new Request(`http://x/read/english-idioms-xem/${path.join("/")}`), { params: Promise.resolve({ slug: "english-idioms-xem", path }) });
  beforeEach(() => {
    m.auth.mockReset().mockResolvedValue(null);
    m.course.mockReset().mockResolvedValue({ id: "c1" });
    m.canAccess.mockReset().mockResolvedValue(true); // học viên ghi danh: sách thường sẽ mở
    m.canGrade.mockReset().mockResolvedValue(false);
    m.enroll.mockReset();
  });

  it("chưa đăng nhập → mời đăng nhập, quay về trang chính", async () => {
    const res = await staff(["d", "index.json"]);
    expect(res.status).toBe(307);
    expect(where(res)).toBe(`/signin?callbackUrl=${encodeURIComponent("/read/english-idioms-xem/index.html")}`);
  });

  it("học viên đã ghi danh nhưng không dạy khoá → 404, không ghi danh thêm", async () => {
    m.auth.mockResolvedValue({ user: { id: "u1" } });
    const res = await staff(["index.html"]);
    expect(res.status).toBe(404);
    expect(m.enroll).not.toHaveBeenCalled();
  });

  it("người dạy khoá được qua cổng quyền (tệp chưa có thì 404 của kho, không phải 403)", async () => {
    m.auth.mockResolvedValue({ user: { id: "teacher" } });
    m.canGrade.mockResolvedValue(true);
    const res = await staff(["index.html"]);
    expect(m.canGrade).toHaveBeenCalledWith("teacher", "c1");
    expect(res.status).toBe(404);
  });
});
