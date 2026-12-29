import { describe, expect, it } from "vitest";
import { withAiCallLog, type AiCallRecord } from "./aiCallLog";

const ctx = { feature: "oral_exam.turn", userId: "u1", refType: "exam_attempt", refId: "a1" };
const URL_CHAT = "https://api.openai.com/v1/chat/completions";

function setup(base: typeof fetch) {
  const rows: AiCallRecord[] = [];
  let t = 1000;
  const f = withAiCallLog(base, ctx, (r) => rows.push(r), () => (t += 50));
  return { f, rows };
}
const chatBody = JSON.stringify({ model: "qwen-xin", messages: [{ role: "user", content: "bí mật" }] });

describe("withAiCallLog", () => {
  it("ghi mô hình xin và mô hình đã trả lời, token, độ trễ của phản hồi JSON", async () => {
    const { f, rows } = setup(async () =>
      Response.json({ model: "qwen-that", choices: [], usage: { prompt_tokens: 12, completion_tokens: 3 } }),
    );
    const res = await f(URL_CHAT, { method: "POST", body: chatBody });
    expect(((await res.json()) as { model: string }).model).toBe("qwen-that");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      feature: "oral_exam.turn", userId: "u1", refType: "exam_attempt", refId: "a1",
      kind: "chat", provider: "self_hosted", modelRequested: "qwen-xin", modelServed: "qwen-that",
      tokensInput: 12, tokensOutput: 3, status: "ok", httpStatus: 200, errorCode: null,
    });
    expect(rows[0]!.latencyMs).toBeGreaterThan(0);
  });

  it("không bao giờ mang nội dung hội thoại", async () => {
    const { f, rows } = setup(async () => Response.json({ model: "m", choices: [{ message: { content: "đáp án mật" } }] }));
    await (await f(URL_CHAT, { method: "POST", body: chatBody })).text();
    expect(JSON.stringify(rows)).not.toMatch(/bí mật|đáp án mật/);
  });

  it("đọc token ở cuối luồng SSE mà không đổi một byte nào của luồng", async () => {
    const sse =
      'data: {"model":"qwen-that","choices":[{"delta":{"content":"Chào"}}],"usage":null}\n\n' +
      'data: {"model":"qwen-that","choices":[],"usage":{"prompt_tokens":100,"completion_tokens":7}}\n\ndata: [DONE]\n\n';
    const bytes = new TextEncoder().encode(sse);
    const { f, rows } = setup(async () =>
      new Response(new ReadableStream({
        start(c) {
          // Cắt vụn giữa dòng: gói mạng thật không theo ranh giới dòng.
          for (let i = 0; i < bytes.length; i += 13) c.enqueue(bytes.slice(i, i + 13));
          c.close();
        },
      }), { headers: { "content-type": "text/event-stream" } }),
    );
    const res = await f(URL_CHAT, { method: "POST", body: chatBody });
    expect(rows).toHaveLength(0); // chưa đọc hết thì chưa xong lượt gọi
    expect(await res.text()).toBe(sse);
    expect(rows[0]).toMatchObject({ modelServed: "qwen-that", tokensInput: 100, tokensOutput: 7, status: "ok" });
  });

  it("người dùng bỏ giữa luồng thì ghi aborted, một dòng duy nhất", async () => {
    const { f, rows } = setup(async () =>
      new Response(new ReadableStream({ pull(c) { c.enqueue(new TextEncoder().encode("data: {}\n\n")); } }), {
        headers: { "content-type": "text/event-stream" },
      }),
    );
    const res = await f(URL_CHAT, { method: "POST", body: chatBody });
    const reader = res.body!.getReader();
    await reader.read();
    await reader.cancel();
    expect(rows.map((r) => r.status)).toEqual(["aborted"]);
  });

  it("mã lỗi HTTP và lỗi mạng đều thành một dòng error, lỗi vẫn ném ra như cũ", async () => {
    const a = setup(async () => new Response("hết tiền", { status: 429 }));
    expect((await a.f(URL_CHAT, { method: "POST", body: chatBody })).status).toBe(429);
    expect(a.rows[0]).toMatchObject({ status: "error", httpStatus: 429, errorCode: "http_429", modelRequested: "qwen-xin" });

    const boom = Object.assign(new Error("chi tiết riêng tư"), { name: "OpenaiBusyError" });
    const b = setup(async () => { throw boom; });
    await expect(b.f(URL_CHAT, { method: "POST", body: chatBody })).rejects.toBe(boom);
    expect(b.rows[0]).toMatchObject({ status: "error", httpStatus: null, errorCode: "OpenaiBusyError" });
    expect(JSON.stringify(b.rows)).not.toContain("riêng tư");
  });

  it("nhận ra embeddings của Ollama, chuyển chữ và đọc thành tiếng", async () => {
    const e = setup(async () => Response.json({ model: "qwen3-embedding", embeddings: [[1]], prompt_eval_count: 9 }));
    await (await e.f("http://h:8037/ollama/api/embed", { method: "POST", body: JSON.stringify({ model: "emb" }) })).json();
    expect(e.rows[0]).toMatchObject({ kind: "embedding", provider: "self_hosted", modelRequested: "emb", modelServed: "qwen3-embedding", tokensInput: 9 });

    const form = new FormData();
    form.set("model", "whisper-1");
    const s = setup(async () => Response.json({ text: "lời nói" }));
    await (await s.f("https://api.openai.com/v1/audio/transcriptions", { method: "POST", body: form })).json();
    expect(s.rows[0]).toMatchObject({ kind: "stt", provider: "openai", modelRequested: "whisper-1", modelServed: null });

    const v = setup(async () => new Response(new Uint8Array([1, 2]), { headers: { "content-type": "audio/mpeg" } }));
    expect((await (await v.f("https://api.openai.com/v1/audio/speech", { method: "POST", body: JSON.stringify({ model: "tts-1" }) })).arrayBuffer()).byteLength).toBe(2);
    expect(v.rows[0]).toMatchObject({ kind: "tts", modelRequested: "tts-1", status: "ok" });

    // Dịch vụ đọc của NEU không có tham số mô hình, chỉ có giọng.
    const n = setup(async () => new Response(new Uint8Array([1])));
    await (await n.f("http://h/v1/audio/speech", { method: "POST", body: JSON.stringify({ text: 'nói "voice": "x"', voice: "nu-bac" }) })).arrayBuffer();
    expect(n.rows[0]).toMatchObject({ kind: "tts", modelRequested: "voice:nu-bac" });
  });

  it("nơi ghi hỏng thì lượt gọi AI vẫn trả lời bình thường", async () => {
    const f = withAiCallLog(async () => Response.json({ model: "m" }), ctx, () => { throw new Error("DB sập"); });
    expect((await f(URL_CHAT, { method: "POST", body: chatBody })).status).toBe(200);
  });
});
