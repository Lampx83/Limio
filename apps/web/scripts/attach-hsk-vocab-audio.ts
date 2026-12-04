/**
 * Gắn audio từ vựng + câu ví dụ (đã dựng bằng build_mp3.py) vào khối vocab_list của khoá HSK trên prod.
 *
 *   tsx --env-file=<env tạm> scripts/attach-hsk-vocab-audio.ts --dir <out/hN> --level N [--apply]
 *
 * Mặc định CHẠY THỬ (không tải lên, không ghi DB). `--apply` mới ghi. Sao lưu payload gốc của từng khối vào
 * <dir>/backup-payload.json trước khi ghi (chỉ ghi lần đầu cho mỗi khối).
 *
 * `--dead <file>`: danh sách tên tệp ĐÃ KIỂM CHỨNG là mất khỏi kho chính, bản sao và ổ máy chủ; chỉ liên kết trỏ tới các
 * tệp này được coi như chưa có audio và được thay.
 *
 * Idempotent: bảng tên→URL ở <dir>/media-map.json (không tải lại); chỉ điền trường còn thiếu
 * (item.audioUrl, item.exampleAudioUrl, item.trackStartSec, payload.audioUrl); không đụng trường đã có.
 * Chỉ dùng $queryRaw/$executeRaw trên ContentItem (prod có enum ContentType mới hơn client dev).
 * Không bao giờ chạy với level 4 (HSK 4 đang có học viên).
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { storageFor } from "../src/lib/storage";
import { lessonAudioKey } from "../src/lib/storage-keys";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

type Item = Record<string, unknown> & { id?: string; example?: unknown };
type Manifest = Record<string, { lesson: string; track: string; items: Record<string, { audio: string; example?: string }>; trackStart: Record<string, number> }>;

async function main() {
  const dir = arg("dir");
  const level = Number(arg("level"));
  const apply = process.argv.includes("--apply");
  if (!dir || !level) throw new Error("usage: --dir <out/hN> --level N [--apply]");
  if (level === 4) throw new Error("Không đụng HSK 4");
  const manifest: Manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  const mapFile = join(dir, "media-map.json");
  const map: Record<string, string> = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, "utf8")) : {};
  const bakFile = join(dir, "backup-payload.json");
  const bak: Record<string, unknown> = existsSync(bakFile) ? JSON.parse(readFileSync(bakFile, "utf8")) : {};
  const deadFile = arg("dead");
  const dead = new Set(deadFile ? readFileSync(deadFile, "utf8").split("\n").filter(Boolean) : []);
  const isDead = (u: unknown) => typeof u === "string" && dead.has(u.split("/").pop()!);
  console.log(`HSK ${level}: ${Object.keys(manifest).length} khối trong manifest — ${apply ? "GHI THẬT" : "chạy thử"}`);

  async function upload(file: string): Promise<string> {
    if (map[file]) return map[file]!;
    if (!apply) return `/dry-run/${file}`;
    const buf = readFileSync(join(dir!, file));
    const now = new Date();
    const filename = `hskaudio-${now.getTime()}-${randomBytes(8).toString("hex")}.mp3`;
    const key = lessonAudioKey(now, filename);
    await storageFor(key).put(key.key, buf, "audio/mpeg");
    const url = `/api/lesson-media/audio/${filename}`;
    map[file] = url;
    writeFileSync(mapFile, JSON.stringify(map, null, 2));
    return url;
  }

  let blocks = 0, filled = 0, skippedItems = 0;
  for (const [cid, m] of Object.entries(manifest)) {
    const rows = await prisma.$queryRaw<{ payload: { items?: Item[]; audioUrl?: string }; slug: string; type: string }[]>`
      select ci.payload, c.slug, ci.type::text as type
      from "ContentItem" ci join "Lesson" l on l.id = ci."lessonId" join "Module" mo on mo.id = l."moduleId" join "Course" c on c.id = mo."courseId"
      where ci.id = ${cid}`;
    const row = rows[0];
    if (!row) { console.warn(`khối ${cid} không còn`); continue; }
    if (row.type !== "vocab_list" || row.slug !== `hsk-${level}-goc`) throw new Error(`khối ${cid} không phải vocab_list của hsk-${level}-goc (${row.type}, ${row.slug})`);
    const payload = JSON.parse(JSON.stringify(row.payload)) as { items?: Item[]; audioUrl?: string };
    const items = payload.items ?? [];
    if (!(cid in bak)) { bak[cid] = row.payload; if (apply) writeFileSync(bakFile, JSON.stringify(bak)); }
    if (isDead(payload.audioUrl)) delete payload.audioUrl;
    for (const it of items) {
      if (isDead(it.audioUrl)) { delete it.audioUrl; delete it.trackStartSec; }
      if (isDead(it.exampleAudioUrl)) delete it.exampleAudioUrl;
    }
    let changed = 0;
    const trackUrl = await upload(m.track);
    for (const it of items) {
      const id = it.id;
      const a = id ? m.items[id] : undefined;
      if (!id || !a) { skippedItems++; continue; }
      if (!it.audioUrl) { it.audioUrl = await upload(a.audio); it.trackStartSec = m.trackStart[id]; changed++; }
      if (a.example && !it.exampleAudioUrl) { it.exampleAudioUrl = await upload(a.example); changed++; }
    }
    if (!payload.audioUrl && items.every((it) => typeof it.audioUrl === "string" && it.audioUrl)) {
      payload.audioUrl = trackUrl;
      // Tệp tổng mới ⇒ mốc của MỌI từ phải theo tệp này (dựng lại một từ làm xê dịch các từ sau).
      for (const it of items) if (it.id && m.trackStart[it.id] !== undefined) it.trackStartSec = m.trackStart[it.id];
      changed++;
    }
    if (changed === 0) continue;
    blocks++; filled += changed;
    if (apply) await prisma.$executeRaw`update "ContentItem" set payload = ${JSON.stringify(payload)}::jsonb where id = ${cid}`;
  }
  console.log(`${apply ? "đã ghi" : "sẽ ghi"}: ${blocks} khối, ${filled} trường; bỏ qua ${skippedItems} mục không có trong manifest`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
