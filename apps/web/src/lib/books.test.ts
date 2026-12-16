import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { bookFileType } from "@/lib/books";

/** Sách lật đăng trên Limio (/read/<sách>): cùng quyền vào như bài học của khoá. */
const who = vi.hoisted(() => ({ userId: null as string | null, allowed: true }));
const access = vi.hoisted(() => vi.fn(async () => who.allowed));
vi.mock("@/lib/auth", () => ({ auth: async () => (who.userId ? { user: { id: who.userId } } : null) }));
vi.mock("@feedbackme/core-lms", () => ({ canAccessProtectedMedia: access, enrollInCourse: vi.fn(async () => ({})) }));
vi.mock("@/lib/site-settings", () => ({ getPaymentEnabled: vi.fn(async () => true) }));
vi.mock("@feedbackme/db", () => ({
  prisma: { course: { findUnique: async ({ where }: { where: { slug: string } }) => (where.slug === "english-idioms" ? { id: "c1" } : null) } },
}));

let GET: typeof import("@/app/read/[slug]/[[...path]]/route").GET;
beforeAll(async () => {
  const root = mkdtempSync(join(tmpdir(), "sach-"));
  const dir = join(root, "private", "books", "english-idioms");
  mkdirSync(join(dir, "videos"), { recursive: true });
  writeFileSync(join(dir, "index.html"), "<p>sách lật</p>");
  writeFileSync(join(dir, "videos", "intro.mp4"), "0123456789");
  writeFileSync(join(dir, "videos", "bai601a-dictation.json"), '{"lines":[]}');
  process.env.UPLOADS_ROOT = root;
  delete process.env.S3_BUCKET;
  ({ GET } = await import("@/app/read/[slug]/[[...path]]/route"));
});

const open = (url: string, headers: Record<string, string> = {}) => {
  const [slug, ...path] = url.split("/");
  return GET(new Request(`http://localhost/read/${url}`, { headers }), { params: Promise.resolve({ slug: slug!, path: path.length ? path : undefined }) });
};

describe("đọc sách lật trên Limio", () => {
  beforeEach(() => {
    who.userId = "u1";
    who.allowed = true;
    access.mockClear();
  });

  it("link ngắn của sách đưa tới trang đọc để các đường dẫn tương đối đúng chỗ", async () => {
    const res = await open("english-idioms");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("/read/english-idioms/index.html");
  });

  it("người có quyền vào khoá đọc được, bản lưu đệm chỉ riêng người đó, không cho máy tìm kiếm", async () => {
    const res = await open("english-idioms/index.html");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("<p>sách lật</p>");
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(res.headers.get("cache-control")).toMatch(/^private/);
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
    expect(access).toHaveBeenCalledWith("u1", ["c1"]);
  });

  it("phim trong sách tua được (Range)", async () => {
    const res = await open("english-idioms/videos/intro.mp4", { range: "bytes=2-4" });
    expect(res.status).toBe(206);
    expect(await res.text()).toBe("234");
    expect(res.headers.get("cache-control")).toMatch(/^private/);
  });

  it("tệp .json của sách (lời bài hát, câu nghe chép) được đưa ra với đúng kiểu; đuôi lạ thì không", async () => {
    const res = await open("english-idioms/videos/bai601a-dictation.json");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(await res.json()).toEqual({ lines: [] });
    expect(bookFileType("videos/song1-l1-studio.json")).toBe("application/json; charset=utf-8");   // upload-book lọc theo hàm này: thiếu thì tệp không bao giờ lên
    for (const rel of ["videos/x.vtt", "videos/x.mp3", "videos/x.exe", "../x.json"]) expect(bookFileType(rel)).toBeNull();
    expect((await open("english-idioms/videos/x.exe")).status).toBe(404);
  });

  it("chưa đăng nhập: mở sách thì qua trang đăng nhập rồi quay lại; tệp lẻ thì không đưa ra", async () => {
    who.userId = null;
    who.allowed = false;
    const page = await open("english-idioms/index.html");
    expect(page.status).toBe(307);
    expect(page.headers.get("location")).toBe("/signin?callbackUrl=%2Fread%2Fenglish-idioms%2Findex.html");
    expect((await open("english-idioms/videos/intro.mp4")).status).toBe(403);
  });

  it("đăng nhập mà chưa vào khoá thì về trang khoá để đăng ký", async () => {
    who.allowed = false;
    const page = await open("english-idioms/index.html");
    expect(page.headers.get("location")).toBe("/catalog/english-idioms");
    expect((await open("english-idioms/videos/intro.mp4")).status).toBe(403);
  });

  it("sách lạ, đường dẫn lạ, tệp thiếu: không có", async () => {
    expect((await open("sach-la/index.html")).status).toBe(404);
    expect((await open("english-idioms/../secret.txt")).status).toBe(404);
    expect((await open("english-idioms/index.sh")).status).toBe(404);
    expect((await open("english-idioms/pages/99.jpg")).status).toBe(404);
  });
});

describe("sách của khoá", () => {
  it("trang khoá hỏi được khoá nào có sách để treo đường dẫn", async () => {
    const { bookForCourse } = await import("./books");
    expect(bookForCourse("english-idioms")).toBe("english-idioms");
    expect(bookForCourse("tieng-anh-6")).toBeNull();
    expect(bookForCourse("toString")).toBeNull();
  });
});

describe("danh sách sách lật", () => {
  it("HSK 1 có quyển mẫu gắn với khoá hsk-1-goc; khoá không có sách thì không", async () => {
    const { findBook, bookForCourse } = await import("@/lib/books");
    expect(findBook("hsk-1")).toEqual({ courseSlug: "hsk-1-goc" });
    expect(bookForCourse("hsk-1-goc")).toBe("hsk-1");
    expect(bookForCourse("hsk-4-goc")).toBeNull();
  });
});

describe("Book 2–36 đọc được trên web", () => {
  it("mỗi Book là một sách của khoá English Idioms; trang khoá vẫn mở Book 1", async () => {
    const { findBook, bookForCourse } = await import("@/lib/books");
    for (let n = 2; n <= 36; n++) expect(findBook(`english-idioms-${n}`), `Book ${n}`).toEqual({ courseSlug: "english-idioms", feedbackLanguage: "en" });
    expect(findBook("english-idioms-37")).toBeNull();
    expect(bookForCourse("english-idioms")).toBe("english-idioms");
  });
});
