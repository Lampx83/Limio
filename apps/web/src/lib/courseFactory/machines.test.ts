import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ saved: null as string | null, body: "bài đọc", cards: null as object | null, create: vi.fn(), terms: vi.fn(), update: vi.fn(), put: vi.fn(), scene: vi.fn(), check: vi.fn() }));
vi.mock("@feedbackme/db", async (original) => ({
  ...(await original<object>()),
  prisma: {
    lesson: { findUniqueOrThrow: async () => ({ id: "l1", title: "Phép thử", module: { title: "Chương 1", course: { modules: [] } } }) },
    contentItem: { findFirst: async ({ where }: { where: { type: string } }) => (where.type === "vocab_list" ? h.cards : { id: "c1", payload: { body: h.body } }) },
    courseInstructor: { findFirst: async () => ({ userId: "u1" }) },
    siteSetting: {
      findUnique: async () => (h.saved ? { value: h.saved } : null),
      upsert: async ({ create }: { create: { value: string } }) => void (h.saved = create.value),
      deleteMany: async () => void (h.saved = null),
    },
  },
}));
vi.mock("@feedbackme/core-lms", () => ({ createContentItem: h.create, updateContentItem: h.update }));
vi.mock("@/lib/narration/job", () => ({}));
vi.mock("@/lib/narration/tts", () => ({}));
vi.mock("@/lib/storage", () => ({ storageFor: () => ({ put: h.put }) }));
vi.mock("@/lib/storage-keys", () => ({ lessonImageKey: () => ({ key: "k" }) }));
vi.mock("./ai", () => ({ productionAsk: () => vi.fn() }));
vi.mock("./writer", () => ({ chooseScene: h.scene, checkPicture: h.check, writeTerms: h.terms }));

import { makeFlashcards, makePicture, type Job, type Tools } from "./machines";

const job = { id: "j1", item: "pictures", note: null, lesson: { id: "l1", title: "Phép thử" }, course: { id: "k", title: "Xác suất", brief: "", slug: "k" } } as unknown as Job;
const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: "white" } }).png().toBuffer();

function painter(states: Record<string, string[]> = {}) {
  let n = 0;
  return {
    submit: vi.fn(async () => `p${++n}`),
    state: vi.fn(async (id: string) => states[id]?.shift() ?? "done"),
    file: vi.fn(async () => png),
    remove: vi.fn(async () => undefined),
  };
}
const tools = (p: ReturnType<typeof painter>) => ({ openai: async () => ({}), painter: p, sleep: async () => undefined }) as unknown as Tools;

describe("makePicture", () => {
  beforeEach(() => {
    h.saved = null;
    for (const f of [h.update, h.put, h.scene, h.check]) f.mockReset();
    h.scene.mockResolvedValue({ scene: "a girl tosses a coin", alt: "Cô gái tung đồng xu" });
    h.check.mockResolvedValue("");
  });

  it("tranh đạt thì gắn vào đầu bài và quên mã tranh", async () => {
    const p = painter();
    await makePicture(job, tools(p));
    expect(p.submit).toHaveBeenCalledTimes(1);
    expect(h.update.mock.calls[0]![2].payload.body).toMatch(/^!\[Cô gái tung đồng xu\]/);
    expect(h.saved).toBeNull();
  });

  it("tranh bị chê thì vẽ lại, lời chê được đưa vào lời đề mới", async () => {
    h.check.mockResolvedValueOnce("có chữ trên tường");
    const p = painter();
    await makePicture(job, tools(p));
    expect(p.submit).toHaveBeenCalledTimes(2);
    expect(h.scene.mock.calls[1]![1].note).toContain("có chữ trên tường");
    expect(p.remove.mock.calls.flat()).toEqual(["p1", "p2"]);
  });

  it("bị chê mãi thì dừng ở bản thứ ba, không vẽ vô tận", async () => {
    h.check.mockResolvedValue("tay thừa ngón");
    const p = painter();
    await makePicture(job, tools(p));
    expect(p.submit).toHaveBeenCalledTimes(3);
    expect(h.update).toHaveBeenCalledTimes(1);
  });

  it("khởi động lại giữa chừng thì chờ tiếp tranh đang vẽ, không đặt thêm", async () => {
    h.saved = JSON.stringify({ id: "cu", alt: "Tranh cũ", tries: 2 });
    const p = painter({ cu: ["busy", "done"] });
    await makePicture(job, tools(p));
    expect(p.submit).not.toHaveBeenCalled();
    expect(p.file).toHaveBeenCalledWith("cu");
  });
});

describe("makeFlashcards", () => {
  it("gửi đúng định dạng mà core-lms chấp nhận", async () => {
    // createContentItem nhận kiểu unknown nên typecheck không bắt được chỗ thiếu trường.
    const { CreateContentInput, validateContentPayload } = await vi.importActual<typeof import("@feedbackme/core-lms")>("@feedbackme/core-lms");
    h.terms.mockResolvedValue([{ term: "phép thử", meaning: "việc có kết quả chưa biết trước", example: "Tung một đồng xu." }]);
    await makeFlashcards({ ...job, item: "flashcards" } as Job, tools(painter()));
    const sent = CreateContentInput.parse(h.create.mock.calls[0]![2]);
    expect(validateContentPayload(sent.type, sent.payload)).toMatchObject({ items: [{ term: "phép thử" }] });
  });
});
