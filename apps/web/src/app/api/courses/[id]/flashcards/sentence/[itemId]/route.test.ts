import { beforeEach, describe, expect, it, vi } from "vitest";
import { OwnSentenceError } from "@feedbackme/core-feedback";

const m = vi.hoisted(() => ({ requireUserId: vi.fn(), saveOwnSentence: vi.fn(), getOwnSentence: vi.fn(), get: vi.fn(), exists: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireUserId: m.requireUserId }));
vi.mock("@feedbackme/core-feedback", async (original) => ({
  ...(await original<typeof import("@feedbackme/core-feedback")>()),
  saveOwnSentence: m.saveOwnSentence,
  getOwnSentence: m.getOwnSentence,
}));
vi.mock("@/lib/openaiClient", () => ({ getOpenaiClient: vi.fn() }));
vi.mock("@/lib/i18n/server", () => ({ getUiLang: vi.fn(async () => "en") }));
vi.mock("@/lib/storage", () => ({ storageFor: () => ({ get: m.get, exists: m.exists }) }));

const ME = "11111111-2222-4333-8444-555555555555";
const KEY = "own-sentences/u/abc-1234abcd.webp";
const view = { sentence: "a b c", corrected: "A b c.", note: "", usesTerm: true, changed: true, picture: "ready", pictureKey: KEY };
const params = { params: Promise.resolve({ id: "c1", itemId: "i1" }) };
const url = "http://x/api/courses/c1/flashcards/sentence/i1";
const post = async (body: unknown) => (await import("./route")).POST(new Request(url, { method: "POST", body: JSON.stringify(body) }), params);
const get = async () => (await import("./route")).GET(new Request(url), params);
const picture = async () => (await import("./picture/route")).GET(new Request(`${url}/picture`), params);

describe("câu của tôi qua web", () => {
  beforeEach(() => {
    m.requireUserId.mockReset().mockResolvedValue(ME);
    m.saveOwnSentence.mockReset().mockResolvedValue({ ...view, reused: false });
    m.getOwnSentence.mockReset().mockResolvedValue(view);
    m.exists.mockReset().mockResolvedValue(true);
    m.get.mockReset().mockResolvedValue(Buffer.from("img"));
  });

  it("chưa đăng nhập → 401 ở cả ba đường", async () => {
    m.requireUserId.mockResolvedValue(null);
    for (const res of [await post({ sentence: "a b c" }), await get(), await picture()]) expect(res.status).toBe(401);
    expect(m.saveOwnSentence).not.toHaveBeenCalled();
  });

  it("lưu cho chính người đăng nhập, bỏ trường lạ, trả đường lấy hình thay cho khoá kho", async () => {
    const res = await post({ sentence: "a b c", userId: "ke-khac" });
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const body = await res.json();
    expect(body.own).toMatchObject({ corrected: "A b c.", picture: "ready", pictureUrl: "/api/courses/c1/flashcards/sentence/i1/picture?v=1234abcd" });
    expect(JSON.stringify(body)).not.toContain("own-sentences/");
    expect(m.saveOwnSentence.mock.calls[0]![0]).toEqual({ userId: ME, courseId: "c1", itemId: "i1", sentence: "a b c", feedbackLanguage: "en" });
  });

  it.each([["validation_failed", 400], ["not_enrolled", 403], ["card_not_in_deck", 404], ["control_group", 403], ["analysis_empty", 502]] as const)(
    "lỗi %s → %i",
    async (code, status) => {
      m.saveOwnSentence.mockRejectedValue(new OwnSentenceError(code));
      const res = await post({ sentence: "a b c" });
      expect(res.status).toBe(status);
      expect(await res.json()).toEqual({ error: code });
    },
  );

  it("chưa có câu thì own = null", async () => {
    m.getOwnSentence.mockResolvedValue(null);
    expect(await (await get()).json()).toEqual({ own: null });
    expect(m.getOwnSentence).toHaveBeenCalledWith(ME, "c1", "i1");
  });

  it("hình chỉ tra theo người đăng nhập; chưa có hình → 404", async () => {
    const res = await picture();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(res.headers.get("cache-control")).toContain("private");
    expect(m.getOwnSentence).toHaveBeenCalledWith(ME, "c1", "i1");
    m.getOwnSentence.mockResolvedValue({ ...view, pictureKey: null });
    expect((await picture()).status).toBe(404);
  });
});
