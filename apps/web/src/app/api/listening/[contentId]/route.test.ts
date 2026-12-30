import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ userId: "u1" as string | null }));
vi.mock("@/lib/session", () => ({ requireUserId: async () => state.userId }));
const lms = vi.hoisted(() => ({ checkListeningSheet: vi.fn(), getListeningView: vi.fn(), submitListeningPost: vi.fn(), getListeningEvidence: vi.fn(), submitListeningPre: vi.fn(), getListeningPreEvidence: vi.fn(), saveListeningDraft: vi.fn() }));
vi.mock("@feedbackme/core-lms", async () => ({ ...(await vi.importActual<object>("@feedbackme/core-lms")), ...lms }));
const fb = vi.hoisted(() => ({ generateListeningAdvice: vi.fn(), generateListeningTip: vi.fn(), updateLearnerStateForLessonObservation: vi.fn() }));
vi.mock("@feedbackme/core-feedback", async () => ({ ...(await vi.importActual<object>("@feedbackme/core-feedback")), ...fb }));
vi.mock("@/lib/storage", () => ({ storageFor: vi.fn() }));

import { ListeningError } from "@feedbackme/core-lms";
import { POST } from "./route";

const call = (body: unknown) => POST(new Request("http://localhost/api/listening/c1", { method: "POST", body: JSON.stringify(body) }), { params: Promise.resolve({ contentId: "c1" }) });
const CHECK = { action: "check", dialogueId: "d1", part: "form", values: { a: "x" }, attempt: 0 };

beforeEach(() => {
  state.userId = "u1";
  for (const f of [...Object.values(lms), ...Object.values(fb)]) f.mockReset();
  lms.getListeningView.mockResolvedValue({ ok: "view" });
  lms.getListeningEvidence.mockResolvedValue({ progressId: "p", courseId: "k", lessonId: "l", role: "learner", topic: "T", evidence: {} });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("POST /api/listening/[contentId]", () => {
  it("chưa đăng nhập → 401; thao tác lạ → 400", async () => {
    expect((await call({ action: "xoa" })).status).toBe(400);
    state.userId = null;
    expect((await call(CHECK)).status).toBe(401);
    expect(lms.checkListeningSheet).not.toHaveBeenCalled();
  });
  it("lần kiểm tra đầu của học viên vào BKT; lỗi BKT không làm hỏng bài làm", async () => {
    lms.checkListeningSheet.mockResolvedValue({ firstResults: [true, false], lessonId: "l", role: "learner" });
    fb.updateLearnerStateForLessonObservation.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("x"));
    const r = await call(CHECK);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: "view" });
    expect(fb.updateLearnerStateForLessonObservation.mock.calls.map((c) => c[2])).toEqual([true, false]);
  });
  it("người dạy làm thử: không vào BKT, gợi ý không ghi dữ liệu học", async () => {
    lms.checkListeningSheet.mockResolvedValue({ firstResults: [true], lessonId: "l", role: "staff" });
    await call(CHECK);
    expect(fb.updateLearnerStateForLessonObservation).not.toHaveBeenCalled();
    lms.getListeningEvidence.mockResolvedValue({ progressId: "p", courseId: "k", lessonId: "l", role: "staff", topic: "T", evidence: {} });
    await call({ action: "post", checklist: {} });
    expect(fb.generateListeningAdvice.mock.calls[0]![0]).toMatchObject({ record: false, maxAdvice: 4 });
  });
  it("lỗi của lõi được đổi thành mã HTTP", async () => {
    lms.submitListeningPost.mockRejectedValue(new ListeningError("post_locked"));
    const r = await call({ action: "post", checklist: {} });
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ error: "post_locked" });
    expect(fb.generateListeningAdvice).not.toHaveBeenCalled();
  });
  it("nộp Pre: sinh lời nhắc ngay; lời nhắc lỗi không chặn vào nghe; làm thử không ghi dữ liệu học", async () => {
    const ctx = { progressId: "p", courseId: "k", lessonId: "l", evidence: {} };
    lms.getListeningPreEvidence.mockResolvedValueOnce({ ...ctx, role: "learner" }).mockResolvedValueOnce({ ...ctx, role: "staff" }).mockResolvedValueOnce(null);
    fb.generateListeningTip.mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce("created");
    expect((await call({ action: "pre", checklist: {} })).status).toBe(200);
    expect((await call({ action: "pre", checklist: {} })).status).toBe(200);
    expect((await call({ action: "pre", checklist: {} })).status).toBe(200);
    expect(fb.generateListeningTip.mock.calls.map((c) => c[0].record)).toEqual([true, false]);
  });
});
