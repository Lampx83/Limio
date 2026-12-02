import { beforeEach, describe, expect, it, vi } from "vitest";

// Trình chạy lô là phần ĐIỀU PHỐI: test bằng core-lms/AI giả để kiểm luật dừng/lỗi/bỏ qua (AC3, AC7, AC9).
// Phần DB thật (tạo lô, cursor, chốt) đã có test ở packages/core-lms/src/exam/__tests__/essayAiGradeBatch.test.ts.

type Outcome =
  | { kind: "done"; answerId: string; tokens: number }
  | { kind: "failed" | "skipped"; answerId: string; code: string; tokens?: number };

const state = vi.hoisted(() => ({
  batch: { id: "b1", examId: "e1", startedById: "u1", status: "running", stopRequested: false, queue: [] as string[], cursor: 0 },
  progress: [] as Outcome[],
  finished: [] as { status: string; haltReason?: string }[],
  graded: new Set<string>(),
  empty: new Set<string>(),
  onProgress: undefined as undefined | ((o: unknown) => void),
}));

vi.mock("@feedbackme/db", () => ({
  prisma: {
    examAnswer: {
      findUnique: async ({ where }: { where: { id: string } }) => ({
        needsGrading: !state.graded.has(where.id),
        manualScore: state.graded.has(where.id) ? 5 : null,
        answerJson: { text: state.empty.has(where.id) ? "  " : "Bài làm" },
      }),
    },
  },
}));

vi.mock("@feedbackme/core-lms", () => {
  class IntegrationError extends Error {
    constructor(public code: string) {
      super(code);
    }
  }
  return {
    IntegrationError,
    essayAnswerText: (j: { text?: string } | null) => j?.text ?? "",
    loadExamAiGradeBatchForRunner: async () => ({ ...state.batch, cursor: state.progress.length }),
    recordExamAiGradeBatchProgress: async (_id: string, o: Outcome) => {
      state.progress.push(o);
      state.onProgress?.(o);
    },
    finishExamAiGradeBatch: async (_id: string, o: { status: string; haltReason?: string }) => {
      state.finished.push(o);
      state.batch.status = o.status;
    },
  };
});

vi.mock("../examEssayAiSuggest", () => ({ suggestForExamAnswer: vi.fn() }));

import { AiTutorError } from "@feedbackme/core-feedback";
import { IntegrationError } from "@feedbackme/core-lms";
import { runExamAiGradeBatch } from "./examAiGradeBatchJob";

const suggest = vi.fn();
const run = (id = "b1") => runExamAiGradeBatch(id, suggest as never);
const ok = (tokens = 900) => ({ kind: "ok", suggestedScore: 7, reasoning: "Ổn", tokens, hadRubric: true });

beforeEach(() => {
  state.batch = { id: "b1", examId: "e1", startedById: "u1", status: "running", stopRequested: false, queue: ["a1", "a2", "a3"], cursor: 0 };
  state.progress = [];
  state.finished = [];
  state.graded = new Set();
  state.empty = new Set();
  state.onProgress = undefined;
  suggest.mockReset();
});

describe("runExamAiGradeBatch", () => {
  it("chạy hết hàng đợi, kết thúc completed, chấm với đúng người bấm nút (ví của họ) và truyền batchId", async () => {
    suggest.mockResolvedValue(ok());
    expect((await run()).status).toBe("completed");
    expect(state.progress).toEqual([
      { kind: "done", answerId: "a1", tokens: 900 },
      { kind: "done", answerId: "a2", tokens: 900 },
      { kind: "done", answerId: "a3", tokens: 900 },
    ]);
    expect(state.finished).toEqual([{ status: "completed" }]);
    expect(suggest.mock.calls[0]).toEqual(["u1", "a1", { batchId: "b1" }]);
  });

  it("AI trả sai khuôn là lỗi của bài đó (kèm token đã tiêu), không phải đề xuất; lô đi tiếp", async () => {
    suggest.mockResolvedValueOnce(ok()).mockResolvedValueOnce({ kind: "unreadable", tokens: 700 }).mockResolvedValueOnce(ok());
    expect((await run()).status).toBe("completed");
    expect(state.progress[1]).toEqual({ kind: "failed", answerId: "a2", code: "score_unreadable", tokens: 700 });
    expect(state.progress[2]).toEqual({ kind: "done", answerId: "a3", tokens: 900 });
  });

  it("lỗi một bài không dừng cả lô", async () => {
    suggest.mockResolvedValueOnce(ok()).mockRejectedValueOnce(new AiTutorError("openai_error")).mockResolvedValueOnce(ok());
    expect((await run()).status).toBe("completed");
    expect(state.progress[1]).toEqual({ kind: "failed", answerId: "a2", code: "openai_error" });
  });

  it("hết ví dừng sạch cả lô, bài sau không bị gọi", async () => {
    suggest.mockResolvedValueOnce(ok()).mockRejectedValueOnce(new AiTutorError("no_token_budget"));
    expect((await run()).status).toBe("halted");
    expect(state.finished).toEqual([{ status: "halted", haltReason: "no_token_budget" }]);
    expect(suggest).toHaveBeenCalledTimes(2);
  });

  it.each(["global_token_cap", "daily_token_cap", "rate_limited"] as const)("%s cũng dừng cả lô", async (code) => {
    suggest.mockRejectedValue(new AiTutorError(code));
    expect((await run()).status).toBe("halted");
    expect(state.finished[0]).toEqual({ status: "halted", haltReason: code });
  });

  it("thiếu khoá AI hoặc mất quyền sửa đề thì dừng cả lô", async () => {
    suggest.mockRejectedValue(new Error("openai_not_configured"));
    await run();
    expect(state.finished[0]).toEqual({ status: "halted", haltReason: "openai_not_configured" });

    state.finished = [];
    state.batch.status = "running";
    state.progress = [];
    suggest.mockReset();
    suggest.mockRejectedValue(new IntegrationError("key_not_found" as never));
    await run();
    expect(state.finished[0]).toEqual({ status: "halted", haltReason: "openai_not_configured" });

    state.finished = [];
    state.batch.status = "running";
    state.progress = [];
    suggest.mockReset();
    suggest.mockRejectedValue(Object.assign(new Error("forbidden"), { code: "forbidden" }));
    await run();
    expect(state.finished[0]).toEqual({ status: "halted", haltReason: "forbidden" });
    expect(suggest).toHaveBeenCalledTimes(1);
  });

  it("bài đã chốt tay trong lúc chạy hoặc bài bỏ trống thì bỏ qua và không tốn token", async () => {
    state.graded.add("a2");
    state.empty.add("a3");
    suggest.mockResolvedValue(ok());
    await run();
    expect(suggest).toHaveBeenCalledTimes(1);
    expect(state.progress[1]).toEqual({ kind: "skipped", answerId: "a2", code: "already_graded" });
    expect(state.progress[2]).toEqual({ kind: "skipped", answerId: "a3", code: "empty_answer" });
  });

  it("bài bị xoá giữa chừng là bỏ qua, không phải lỗi của AI", async () => {
    suggest
      .mockRejectedValueOnce(Object.assign(new Error("x"), { code: "answer_not_found" }))
      .mockResolvedValueOnce({ kind: "empty" })
      .mockResolvedValueOnce(ok());
    await run();
    expect(state.progress).toEqual([
      { kind: "skipped", answerId: "a1", code: "answer_not_found" },
      { kind: "skipped", answerId: "a2", code: "empty_answer" },
      { kind: "done", answerId: "a3", tokens: 900 },
    ]);
  });

  it("yêu cầu dừng: bài đang chạy xong rồi dừng, bài chưa chạy giữ nguyên", async () => {
    suggest.mockResolvedValue(ok());
    state.onProgress = () => {
      if (state.progress.length === 1) state.batch.stopRequested = true;
    };
    expect((await run()).status).toBe("stopped");
    expect(suggest).toHaveBeenCalledTimes(1);
    expect(state.finished).toEqual([{ status: "stopped" }]);
  });

  it("chạy tiếp từ cursor sau khi retry, không làm lại bài đã xử lý", async () => {
    suggest.mockResolvedValue(ok());
    state.progress = [{ kind: "done", answerId: "a1", tokens: 1 }];
    await run();
    expect(suggest.mock.calls.map((c) => c[1])).toEqual(["a2", "a3"]);
  });

  it("lô không còn running thì không làm gì", async () => {
    state.batch.status = "stopped";
    expect((await run()).status).toBe("stopped");
    expect(suggest).not.toHaveBeenCalled();
  });
});
