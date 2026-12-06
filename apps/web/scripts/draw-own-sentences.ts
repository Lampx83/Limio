/**
 * Vẽ hình cho «câu của tôi» (docs/tieu-chi/cau-cua-toi.md). Chạy ở nơi có DATABASE_URL, S3_* của web và khoá Vidgen:
 *
 *   npx tsx scripts/draw-own-sentences.ts [--loop]
 *
 * Khoá đọc từ tệp VIDGEN_KEY_FILE (mặc định ~/.config/vidgen/limio-hsk-api.env), không in ra. Mã việc đang chờ ghi ở
 * VIDGEN_STATE_FILE để khởi động lại không gửi trùng.
 */
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { attachOwnSentencePicture, listOwnSentencesToDraw, markOwnSentencePictureFailed } from "@feedbackme/core-feedback";
import { drawRound, type DrawDeps } from "../src/lib/ownSentencePictures";
import { storageFor } from "../src/lib/storage";

// Cùng nét vẽ với hình thành ngữ của khoá (content/english-idioms/media/gen_media.py).
const STYLE =
  "loose brown ink linework and very pale flat watercolor washes on cream paper, warm muted palette with one small saturated accent, " +
  "simple clean background of only a few light ink strokes, plenty of empty cream paper, edges of the painting fading softly into the paper, " +
  "a few ink splatters, sharp focus, natural paper texture, wide 16:9 composition";
const NEG =
  "bokeh, depth of field, photographic blur, 3d render, smooth gradient, glow, photo, anime, chibi, black page border, book spine, notebook, " +
  "frame, text, letters, words, caption, logo, signboard, sign, label, nudity, blood, weapon";

const keyFile = process.env.VIDGEN_KEY_FILE ?? join(homedir(), ".config/vidgen/limio-hsk-api.env");
const env = Object.fromEntries(
  readFileSync(keyFile, "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")]),
);
const stateFile = process.env.VIDGEN_STATE_FILE ?? join(homedir(), "own-sentences-state.json");

async function call(method: string, path: string, body?: unknown): Promise<Response> {
  const res = await fetch(`${env.VIDGEN_API_BASE}${path}`, {
    method,
    headers: { authorization: `Bearer ${env.VIDGEN_API_KEY}`, "content-type": "application/json", "user-agent": "curl/8.7.1" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(180_000),
  });
  if (!res.ok) throw Object.assign(new Error(`${method} ${path.split("/")[1]} → ${res.status}`), { status: res.status });
  return res;
}

const deps: DrawDeps = {
  list: (limit) => listOwnSentencesToDraw(limit),
  attach: (job, key) => attachOwnSentencePicture(job, key),
  fail: (job) => markOwnSentencePictureFailed(job),
  vidgen: {
    submit: async (scene) => {
      const res = await call("POST", "/images", { prompt: `${scene}, ${STYLE}`, ratio: "16:9", count: 1, quality: "max", negative_prompt: NEG });
      return ((await res.json()) as { ids: string[] }).ids[0]!;
    },
    states: async () => {
      const { items = [] } = (await (await call("GET", "/images")).json()) as { items?: Array<{ id: string; state: string }> };
      return new Map(items.map((i) => [i.id, i.state]));
    },
    file: async (id) => Buffer.from(await (await call("GET", `/images/${id}/file`)).arrayBuffer()),
    remove: async (id) => void (await call("DELETE", `/images/${id}`).catch(() => undefined)),
  },
  toWebp: (image) => sharp(image).resize({ width: 960, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer(),
  store: async (key, body) => storageFor({ layer: "private", key }).put(key, body, "image/webp"),
};

function readPending(): Record<string, string> {
  try {
    return JSON.parse(readFileSync(stateFile, "utf8")) as Record<string, string>;
  } catch {
    return {};
  }
}

async function main() {
  const loop = process.argv.includes("--loop");
  const pending = readPending();
  do {
    try {
      const r = await drawRound(deps, pending);
      writeFileSync(`${stateFile}.tmp`, JSON.stringify(pending));
      renameSync(`${stateFile}.tmp`, stateFile);
      if (r.drawn || r.sent) console.log(new Date().toISOString(), JSON.stringify(r));
    } catch (e) {
      if (!loop) throw e;
      console.error(new Date().toISOString(), (e as Error).message);
    }
    if (loop) await new Promise((done) => setTimeout(done, 60_000));
  } while (loop);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
