import { beforeEach, describe, expect, it, vi } from "vitest";
import { BOOK_CODES, bookLinkTarget } from "./bookLinks";
import { GET } from "@/app/q/[code]/route";

const LESSON = "/learn/english-idioms/lessons/15d99af4-1f5b-4268-a813-31cfb5a8d2a3";

const session = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/lib/auth", () => ({ auth: async () => (session.userId ? { user: { id: session.userId } } : null) }));

const visit = (code: string) => GET(new Request(`http://localhost:3000/q/${code}`), { params: { code } });

describe("đường ngắn in trong sách (mã QR)", () => {
  beforeEach(() => {
    session.userId = "u1";
  });

  it("video của từng thành ngữ dẫn tới đúng mục trong bài", () => {
    expect(bookLinkTarget("ei1a")).toBe(`${LESSON}#muc-1-smart-cookie`);
    expect(bookLinkTarget("ei1d")).toBe(`${LESSON}#muc-4-couch-potato`);
  });

  it("mã quiz mở tab bài tập và đưa tới đúng chỗ làm", () => {
    expect(bookLinkTarget("ei1q")).toBe(`${LESSON}?tab=tasks#bai-tap`);
  });

  it("máy quét viết hoa vẫn nhận", () => {
    expect(bookLinkTarget("EI1")).toBe(LESSON);
  });

  it("mã lạ thì không có đích", () => {
    expect(bookLinkTarget("zzz")).toBeNull();
    expect(bookLinkTarget("constructor")).toBeNull();
  });

  it("mọi mã đã in đều có đích trong khoá English Idioms", () => {
    expect(BOOK_CODES.length).toBeGreaterThanOrEqual(8);
    for (const code of BOOK_CODES) expect(bookLinkTarget(code)).toMatch(/english-idioms/);
  });

  it("chuyển hướng tạm thời bằng đường tương đối (sau proxy, host nội bộ không lộ ra)", async () => {
    const res = await visit("ei1q");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(`${LESSON}?tab=tasks#bai-tap`);
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("mã lạ đưa về trang khoá học thay vì báo lỗi", async () => {
    const res = await visit("zzz");
    expect(res.headers.get("location")).toBe("/catalog/english-idioms");
  });

  it("chưa đăng nhập thì qua trang đăng nhập mà vẫn nhớ đúng tab và mục", async () => {
    session.userId = null;
    for (const [code, target] of [["ei1q", `${LESSON}?tab=tasks#bai-tap`], ["ei1c", `${LESSON}#muc-3-big-cheese`]]) {
      const location = (await visit(code!)).headers.get("location")!;
      expect(location.startsWith("/signin?callbackUrl=")).toBe(true);
      expect(new URL(location, "http://x").searchParams.get("callbackUrl")).toBe(target);
    }
  });

  it("trang giới thiệu khoá thì ai cũng xem được, không bắt đăng nhập", async () => {
    session.userId = null;
    expect((await visit("ei")).headers.get("location")).toBe("/catalog/english-idioms");
  });
});
