import { describe, expect, it } from "vitest";
import type OpenAI from "openai";
import { AI_TRUNCATED, callJsonModel } from "../aiTutor/generators";

/** Mô hình tự host thỉnh thoảng in hàng nghìn khoảng trắng giữa JSON tới khi hết max_tokens (gặp 29/12/2026, câu L15 của Lily). */
function openai(tra: { content: string; finish?: string }[]) {
  let n = 0;
  const client = {
    chat: { completions: { create: async () => {
      const t = tra[Math.min(n++, tra.length - 1)]!;
      return { choices: [{ message: { content: t.content }, finish_reason: t.finish ?? "stop" }], usage: { prompt_tokens: 10, completion_tokens: 5 } };
    } } },
  } as unknown as OpenAI;
  return { client, soLan: () => n };
}
const goi = (c: OpenAI) => callJsonModel<{ a: number }>(c, "m", "s", "u", "x", {}, 100);
const chay = `{"a": 1${"\n".repeat(1300)}`;

describe("callJsonModel: JSON hỏng vì khoảng trắng chạy dài", () => {
  it("gọi lại đúng một lần và cộng token của cả hai lượt", async () => {
    const { client, soLan } = openai([{ content: chay, finish: "length" }, { content: '{"a": 2}' }]);
    await expect(goi(client)).resolves.toEqual({ data: { a: 2 }, inputTokens: 20, outputTokens: 10 });
    expect(soLan()).toBe(2);
  });

  it("vẫn hỏng lần hai thì báo lỗi, không gọi mãi", async () => {
    const { client, soLan } = openai([{ content: chay }]);
    await expect(goi(client)).rejects.toMatchObject({ code: "json_parse_failed" });
    expect(soLan()).toBe(2);
  });

  it("cụt vì văn bản dài thật thì không gọi lại, giữ mã báo cụt", async () => {
    const { client, soLan } = openai([{ content: '{"a": "văn bản dài', finish: "length" }]);
    await expect(goi(client)).rejects.toMatchObject({ code: "json_parse_failed", details: AI_TRUNCATED });
    expect(soLan()).toBe(1);
  });
});
