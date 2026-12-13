import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  requireUserId: vi.fn(),
  findItem: vi.fn(),
  course: vi.fn(),
  saveOwnSentence: vi.fn(),
  getOwnSentence: vi.fn(),
}));
vi.mock("@/lib/session", () => ({ requireUserId: m.requireUserId }));
vi.mock("@feedbackme/db", async (original) => ({
  ...(await original<typeof import("@feedbackme/db")>()),
  prisma: { course: { findUnique: m.course } },
}));
vi.mock("@feedbackme/core-feedback", async (original) => ({
  ...(await original<typeof import("@feedbackme/core-feedback")>()),
  findVisibleItemIdByTerm: m.findItem,
  saveOwnSentence: m.saveOwnSentence,
  getOwnSentence: m.getOwnSentence,
}));
vi.mock("@/lib/openaiClient", () => ({ getOpenaiClient: vi.fn() }));
const ui = vi.hoisted(() => ({ lang: "en" }));
vi.mock("@/lib/i18n/server", () => ({ getUiLang: vi.fn(async () => ui.lang) }));

const ME = "11111111-2222-4333-8444-555555555555";
const view = { sentence: "I lend a hand", corrected: "I lend a hand.", note: "Add a full stop.", usesTerm: true, changed: true, picture: "none", pictureKey: null };
const url = "http://x/api/books/english-idioms/own-sentence";
const params = { params: Promise.resolve({ slug: "english-idioms" }) };
const post = async (body: unknown, p = params) => (await import("./route")).POST(new Request(url, { method: "POST", body: JSON.stringify(body) }), p);
const get = async (term: string) => (await import("./route")).GET(new Request(`${url}?term=${encodeURIComponent(term)}`), params);

describe("Rosie trong sách lật đi đường «Câu của tôi»", () => {
  beforeEach(() => {
    m.requireUserId.mockReset().mockResolvedValue(ME);
    m.course.mockReset().mockResolvedValue({ id: "c1" });
    m.findItem.mockReset().mockResolvedValue("i9");
    m.saveOwnSentence.mockReset().mockResolvedValue({ ...view, reused: false });
    m.getOwnSentence.mockReset().mockResolvedValue(view);
  });

  it("chưa đăng nhập → 401, không gọi mô hình", async () => {
    m.requireUserId.mockResolvedValue(null);
    expect((await post({ term: "lend a hand", sentence: "I lend a hand" })).status).toBe(401);
    expect(m.saveOwnSentence).not.toHaveBeenCalled();
  });

  it("đổi tên thành ngữ ra thẻ của khoá rồi lưu cho chính người đăng nhập", async () => {
    const res = await post({ term: "lend a hand", sentence: "I lend a hand", userId: "ke-khac" });
    expect(res.status).toBe(200);
    expect((await res.json()).own).toMatchObject({ corrected: "I lend a hand.", note: "Add a full stop." });
    expect(m.findItem.mock.calls[0]!.slice(0, 3)).toEqual([ME, "c1", "lend a hand"]);
    expect(m.saveOwnSentence.mock.calls[0]![0]).toEqual({ userId: ME, courseId: "c1", itemId: "i9", sentence: "I lend a hand", feedbackLanguage: "en" });
  });

  it("sách Anh–Anh: Rosie nhận xét bằng tiếng Anh dù giao diện limio.vn để tiếng Việt", async () => {
    ui.lang = "vi";
    try {
      await post({ term: "lend a hand", sentence: "I lend a hand" });
      expect(m.saveOwnSentence.mock.calls[0]![0]).toMatchObject({ feedbackLanguage: "en" });
    } finally {
      ui.lang = "en";
    }
  });

  it("sách không đặt tiếng riêng (HSK) thì theo tiếng giao diện", async () => {
    ui.lang = "vi";
    try {
      await post({ term: "你好", sentence: "我 说 你好" }, { params: Promise.resolve({ slug: "hsk-1" }) });
      expect(m.saveOwnSentence.mock.calls[0]![0]).toMatchObject({ feedbackLanguage: "vi" });
    } finally {
      ui.lang = "en";
    }
  });

  it("thành ngữ không có trong khoá → 404 card_not_in_deck", async () => {
    m.findItem.mockResolvedValue(null);
    const res = await post({ term: "no such idiom", sentence: "a b c" });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "card_not_in_deck" });
  });

  it("sách lạ hoặc thiếu tên thành ngữ → 400", async () => {
    expect((await post({ term: "lend a hand", sentence: "a b c" }, { params: Promise.resolve({ slug: "khong-co" }) })).status).toBe(400);
    expect((await post({ sentence: "a b c" })).status).toBe(400);
    expect((await post({ term: "x".repeat(81), sentence: "a b c" })).status).toBe(400);
  });

  it("GET trả câu đã gửi trước", async () => {
    const res = await get("lend a hand");
    expect((await res.json()).own).toMatchObject({ corrected: "I lend a hand." });
  });
});
