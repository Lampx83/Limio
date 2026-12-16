import { beforeEach, describe, expect, it, vi } from "vitest";
import { PracticeFeedbackError } from "@feedbackme/core-feedback";

const { requireUserId, readAloudExample } = vi.hoisted(() => ({ requireUserId: vi.fn(), readAloudExample: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireUserId }));
vi.mock("@feedbackme/core-feedback", async (original) => ({ ...(await original<typeof import("@feedbackme/core-feedback")>()), readAloudExample }));
vi.mock("@/lib/openaiClient", () => ({ getOpenaiClient: vi.fn() }));
vi.mock("@/lib/speechProvider", () => ({ resolveTranscriber: vi.fn(async () => undefined) }));

const ME = "11111111-2222-4333-8444-555555555555";
const post = async (bytes = 2000, type = "audio/webm") => {
  const { POST } = await import("./route");
  const form = new FormData();
  form.append("file", new File([new Uint8Array(bytes)], "a.webm", { type }));
  return POST(new Request("http://x/api/contents/c1/read-aloud/i1", { method: "POST", body: form }), { params: Promise.resolve({ contentId: "c1", itemId: "i1" }) });
};

describe("POST /api/contents/[contentId]/read-aloud/[itemId]", () => {
  beforeEach(() => {
    requireUserId.mockReset().mockResolvedValue(ME);
    readAloudExample.mockReset().mockResolvedValue({ words: [{ word: "Sleep", heard: true }], matched: 1, total: 1, heard: "sleep", durationSec: 2 });
  });

  it("chưa đăng nhập → 401", async () => {
    requireUserId.mockResolvedValue(null);
    expect((await post()).status).toBe(401);
    expect(readAloudExample).not.toHaveBeenCalled();
  });

  it("chấm cho chính người đăng nhập, trả kết quả không lưu đệm", async () => {
    const res = await post();
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await res.json()).toMatchObject({ matched: 1, total: 1, heard: "sleep" });
    expect(readAloudExample.mock.calls[0]![0]).toMatchObject({ userId: ME, contentItemId: "c1", itemId: "i1", audio: { mimeType: "audio/webm" } });
  });

  it("bản ghi quá lớn cho một câu → 413; không phải âm thanh → 415", async () => {
    expect((await post(3 * 1024 * 1024 + 1)).status).toBe(413);
    expect((await post(10, "text/plain")).status).toBe(415);
    expect(readAloudExample).not.toHaveBeenCalled();
  });

  it("lỗi của lõi đi ra đúng mã", async () => {
    readAloudExample.mockRejectedValue(new PracticeFeedbackError("forbidden"));
    expect((await post()).status).toBe(403);
    readAloudExample.mockRejectedValue(new PracticeFeedbackError("no_speech"));
    expect((await post()).status).toBe(422);
  });
});
