import { beforeEach, describe, expect, it, vi } from "vitest";
import { BOOK_CODES, bookLinkTarget } from "./bookLinks";
import { GET } from "@/app/q/[code]/route";

const COURSE = "/learn/english-idioms";
const at = (id: string, anchor: string) => `/learn/english-idioms/lessons/${id}#${anchor}`;
const CHEESE = at("10491245-172a-4af7-8e46-830a63eb4bbd", "muc-1-big-cheese");
const QUIZ = "/learn/english-idioms/lessons/e4c6922a-17d2-472e-85fa-3349bf4d2d0b?tab=tasks#bai-tap";

const session = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/lib/auth", () => ({ auth: async () => (session.userId ? { user: { id: session.userId } } : null) }));

const visit = (code: string) => GET(new Request(`http://localhost:3000/q/${code}`), { params: Promise.resolve({ code }) });

describe("đường ngắn in trong sách (mã QR)", () => {
  beforeEach(() => {
    session.userId = "u1";
  });

  it("video của từng thành ngữ dẫn tới đúng mục, nay mỗi cụm ở một bài của đề cương 6 cụm", () => {
    expect(bookLinkTarget("ei1a")).toBe(at("0ea37900-4e54-4609-acae-0719fdb81ace", "muc-2-smart-cookie"));
    expect(bookLinkTarget("ei1b")).toBe(at("f825053f-1f9b-4550-bfe1-b80d2725c276", "muc-2-the-apple-of-one-s-eye"));
    expect(bookLinkTarget("ei1c")).toBe(CHEESE);
    expect(bookLinkTarget("ei1d")).toBe(at("e4c6922a-17d2-472e-85fa-3349bf4d2d0b", "muc-5-couch-potato"));
  });

  it("bài 1 cũ đã tách ra: mã cả bài đưa về trang khoá, mã quiz mở khu bài tập của một trong bốn bài mới", () => {
    expect(bookLinkTarget("ei1")).toBe(COURSE);
    expect(bookLinkTarget("ei1q")).toBe(QUIZ);
  });

  it("sách lật Bài 1 sáu thành ngữ: sau lần xếp bài dễ lên trước, mỗi mã trỏ tới đúng mục ở bài mới", () => {
    const L7 = "fb4df631-bf2b-4164-90b5-c1f4a41f2a5a", L35 = "466dfb9d-0273-40bf-9e69-641b25b11f1c";
    expect(bookLinkTarget("ei501a")).toBe(at(L35, "muc-6-make-an-appearance"));
    expect(bookLinkTarget("ei501b")).toBe(at(L7, "muc-4-spread-like-wildfire"));
    expect(bookLinkTarget("ei501c")).toBe(at("7f8a2062-b24f-4ef5-bcf2-c0245469fac8", "muc-6-keep-one-s-ears-open"));
    expect(bookLinkTarget("ei501d")).toBe(at("84022ec4-2156-499a-910f-11c5ace6a9bc", "muc-1-lend-an-ear"));
    expect(bookLinkTarget("ei501e")).toBe(at(L35, "muc-3-beat-around-the-bush"));
    expect(bookLinkTarget("ei501f")).toBe(at(L35, "muc-5-spill-the-tea"));
    expect(bookLinkTarget("ei501")).toBe(COURSE);
    expect(bookLinkTarget("ei501q")).toBe(`${COURSE}/lessons/${L35}?tab=tasks#bai-tap`);
  });

  it("sách Book 1: mã của bài, của quiz, của từng cụm và của thẻ ôn", () => {
    const L1 = "a351768c-9840-45a0-ad89-1bee461da80b";
    expect(bookLinkTarget("ei601")).toBe(`${COURSE}/lessons/${L1}`);
    expect(bookLinkTarget("ei601a")).toBe(at(L1, "muc-1-practice-makes-perfect"));
    expect(bookLinkTarget("ei601f")).toBe(at(L1, "muc-6-get-a-move-on"));
    expect(bookLinkTarget("ei605q")).toBe(`${COURSE}/lessons/8f1ef221-9f38-4a64-9389-9729fe84dd2e?tab=tasks#bai-tap`);
    expect(bookLinkTarget("eir")).toBe(`${COURSE}/flashcards`);
  });

  it("máy quét viết hoa vẫn nhận", () => {
    expect(bookLinkTarget("EI1")).toBe(COURSE);
  });

  it("mã lạ thì không có đích", () => {
    expect(bookLinkTarget("zzz")).toBeNull();
    expect(bookLinkTarget("constructor")).toBeNull();
  });

  it("mọi mã đã in đều có đích trong khoá của sách (English Idioms hoặc HSK)", () => {
    expect(BOOK_CODES.length).toBeGreaterThanOrEqual(8);
    for (const code of BOOK_CODES) expect(bookLinkTarget(code)).toMatch(code.startsWith("hk") ? /hsk-1-goc/ : /english-idioms/);
  });

  it("chuyển hướng tạm thời bằng đường tương đối (sau proxy, host nội bộ không lộ ra)", async () => {
    const res = await visit("ei1c");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(CHEESE);
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("mã lạ đưa về trang khoá học thay vì báo lỗi", async () => {
    const res = await visit("zzz");
    expect(res.headers.get("location")).toBe("/catalog/english-idioms");
  });

  it("chưa đăng nhập thì qua trang đăng nhập mà vẫn nhớ đúng tab và mục", async () => {
    session.userId = null;
    for (const [code, target] of [["ei1q", QUIZ], ["ei1c", CHEESE]]) {
      const location = (await visit(code!)).headers.get("location")!;
      expect(location.startsWith("/signin?callbackUrl=")).toBe(true);
      expect(new URL(location, "http://x").searchParams.get("callbackUrl")).toBe(target);
    }
  });

  it("sách lật HSK 1 Quyển 1: mã cả khoá và mã từng bài dẫn tới đúng bài của khoá hsk-1-goc", () => {
    expect(bookLinkTarget("hk1")).toBe("/learn/hsk-1-goc");
    expect(bookLinkTarget("hk1q1l0")).toBe("/learn/hsk-1-goc/lessons/0c986271-0b21-4989-9aae-5cc9d64a8942");
    expect(bookLinkTarget("hk1q1l5")).toBe("/learn/hsk-1-goc/lessons/731e81de-b962-44e7-96d0-0f2afa249ed5");
    expect(bookLinkTarget("hk1q1l6")).toBeNull();
  });

  it("trang giới thiệu khoá thì ai cũng xem được, không bắt đăng nhập", async () => {
    session.userId = null;
    expect((await visit("ei")).headers.get("location")).toBe("/catalog/english-idioms");
  });
});

describe("sách lật Book 2–36 (thầy 16/12/2026: «sao chưa tạo flip book»)", () => {
  const lesson6 = "/learn/english-idioms/lessons/21b79ff7-ee4e-46a1-9a5d-a2205dd25111";

  it("mã của bài, của quiz, của phòng nói và của từng cụm trỏ đúng chỗ", () => {
    expect(bookLinkTarget("ei606")).toBe(lesson6);
    expect(bookLinkTarget("ei606a")).toBe(`${lesson6}#muc-1-foot-the-bill`);
    expect(bookLinkTarget("ei606f")).toBe(`${lesson6}#muc-6-go-dutch`);
    expect(bookLinkTarget("ei606q")).toBe(`${lesson6}?tab=tasks#bai-tap`);
    expect(bookLinkTarget("ei606t")).toBe("/talk/english-idioms/6");
    expect(bookLinkTarget("ei606g")).toBeNull();
  });

  it("đủ mọi Lesson từ 6 đến 177", () => {
    for (let n = 6; n <= 177; n++) for (const code of [`ei${600 + n}`, `ei${600 + n}a`, `ei${600 + n}q`, `ei${600 + n}t`]) expect(bookLinkTarget(code), code).not.toBeNull();
  });
});

describe("bài hát Lesson của Book 2–35", () => {
  it("mã eis<Book>l<Lesson> mở video bài hát trong sách lật của Book đó", () => {
    expect(bookLinkTarget("eis2l1")).toBe("/read/english-idioms-2/videos/song2-l1.mp4");
    expect(bookLinkTarget("eis35l5")).toBe("/read/english-idioms-35/videos/song35-l5.mp4");
    expect(bookLinkTarget("eis1l3")).toBe("/read/english-idioms/videos/song1-l3.mp4");
    expect(bookLinkTarget("eis36l1")).toBeNull();
    expect(bookLinkTarget("eis2l6")).toBeNull();
  });
});
