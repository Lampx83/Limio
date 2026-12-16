/** Máy vẽ Vidgen. Khoá đọc từ tệp VIDGEN_KEY_FILE (VIDGEN_API_BASE, VIDGEN_API_KEY), không có tệp thì không vẽ. */
import { readFileSync } from "node:fs";

// Nét vẽ thầy đã duyệt cho tranh minh hoạ: mực nâu, màu nước nhạt, không nhoè, không chữ trong hình.
const STYLE =
  "loose brown ink linework and very pale flat watercolor washes on cream paper, warm muted palette with one small saturated accent, " +
  "simple clean background of only a few light ink strokes, plenty of empty cream paper, edges of the painting fading softly into the paper, " +
  "a few ink splatters, sharp focus, natural paper texture, wide 16:9 composition";
const NEGATIVE =
  "bokeh, depth of field, photographic blur, 3d render, smooth gradient, glow, photo, anime, chibi, black page border, book spine, notebook, " +
  "frame, text, letters, words, numbers, caption, logo, signboard, sign, label, nudity, blood, weapon";

export type Painter = {
  submit(scene: string): Promise<string>;
  state(id: string): Promise<"done" | "busy" | "failed">;
  file(id: string): Promise<Buffer>;
  remove(id: string): Promise<void>;
};

const DONE = new Set(["done", "ready", "succeeded", "completed"]);
const BUSY = new Set(["queued", "running", "processing", "pending"]);

function readKeys(path: string): Record<string, string> {
  try {
    return Object.fromEntries(
      readFileSync(path, "utf8")
        .split("\n")
        .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
        .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")]),
    );
  } catch {
    return {};
  }
}

export function vidgenPainter(keyFile = process.env.VIDGEN_KEY_FILE ?? ""): Painter | null {
  const { VIDGEN_API_BASE: base, VIDGEN_API_KEY: key } = readKeys(keyFile);
  if (!base || !key) return null;
  const call = async (method: string, path: string, body?: unknown): Promise<Response> => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "user-agent": "curl/8.7.1" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(180_000),
    });
    if (!res.ok) throw new Error(`Máy vẽ trả lỗi ${res.status}`);
    return res;
  };
  return {
    submit: async (scene) => {
      const res = await call("POST", "/images", { prompt: `${scene}, ${STYLE}`, ratio: "16:9", count: 1, quality: "max", negative_prompt: NEGATIVE });
      const id = ((await res.json()) as { ids?: string[] }).ids?.[0];
      if (!id) throw new Error("Máy vẽ không trả mã việc");
      return id;
    },
    state: async (id) => {
      const { items = [] } = (await (await call("GET", "/images")).json()) as { items?: { id: string; state: string }[] };
      const state = items.find((i) => i.id === id)?.state;
      return state && DONE.has(state) ? "done" : state && BUSY.has(state) ? "busy" : "failed";
    },
    file: async (id) => Buffer.from(await (await call("GET", `/images/${id}/file`)).arrayBuffer()),
    remove: async (id) => void (await call("DELETE", `/images/${id}`).catch(() => undefined)),
  };
}
