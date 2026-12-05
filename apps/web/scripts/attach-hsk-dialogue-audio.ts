/**
 * Gắn audio hội thoại (dựng bằng build_dialogue.py) vào khối `dialogue` của khoá HSK trên prod, theo quy ước HSK 4:
 * `turns[].audioUrl`, `turns[].startSec` và `payload.audioUrl` (audio cả đoạn).
 *
 *   tsx --env-file=<env tạm> scripts/attach-hsk-dialogue-audio.ts --dir <out-dlg/hN> --level N [--apply]
 *
 * Mặc định CHẠY THỬ. Khối chỉ được ghi khi số lượt, id và chữ của từng lượt khớp manifest (chữ đã đổi sau khi sinh
 * giọng ⇒ bỏ qua và báo). Không thay `audioUrl` đã có; đã có audio cả đoạn thì giữ nguyên cả mốc.
 * `--dead <file>`: danh sách tên tệp ĐÃ KIỂM CHỨNG là mất khỏi kho chính, bản sao và ổ máy chủ; liên kết trỏ tới các tệp
 * này được coi như chưa có audio và được thay. Liên kết khác không bị đụng.
 * Sao lưu payload gốc ở <dir>/backup-payload.json; idempotent qua <dir>/media-map.json. Không bao giờ chạy cấp 4.
 * Chỉ dùng $queryRaw/$executeRaw (prod có enum ContentType mới hơn client dev).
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

type Turn = Record<string, unknown> & { id: string; text: string; audioUrl?: string; startSec?: number };
type Payload = Record<string, unknown> & { turns: Turn[]; audioUrl?: string };
type Manifest = Record<string, { lesson: string; track: string; turns: { id: string; text: string; file: string | null; startSec: number }[] }>;

async function main() {
  const dir = arg("dir");
  const level = Number(arg("level"));
  const apply = process.argv.includes("--apply");
  if (!dir || ![1, 2, 3, 5, 6, 7, 8, 9].includes(level)) throw new Error("usage: --dir <out-dlg/hN> --level 1|2|3|5..9 [--apply]");
  const manifest: Manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  const mapFile = join(dir, "media-map.json");
  const map: Record<string, string> = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, "utf8")) : {};
  const bakFile = join(dir, "backup-payload.json");
  const bak: Record<string, unknown> = existsSync(bakFile) ? JSON.parse(readFileSync(bakFile, "utf8")) : {};
  const deadFile = arg("dead");
  const dead = new Set(deadFile ? readFileSync(deadFile, "utf8").split("\n").filter(Boolean) : []);
  const isDead = (u: unknown) => typeof u === "string" && dead.has(u.split("/").pop()!);
  console.log(`HSK ${level}: ${Object.keys(manifest).length} hội thoại trong manifest — ${apply ? "GHI THẬT" : "chạy thử"}`);

  async function upload(file: string): Promise<string> {
    if (map[file]) return map[file]!;
    const buf = readFileSync(join(dir!, file));
    if (!apply) return `/dry-run/${file}`;
    const now = new Date();
    const filename = `hskdlg-${now.getTime()}-${randomBytes(8).toString("hex")}.mp3`;
    const key = lessonAudioKey(now, filename);
    await storageFor(key).put(key.key, buf, "audio/mpeg");
    map[file] = `/api/lesson-media/audio/${filename}`;
    writeFileSync(mapFile, JSON.stringify(map, null, 2));
    return map[file]!;
  }

  let blocks = 0, turnsFilled = 0, tracks = 0, done = 0;
  const problems: string[] = [];
  for (const [cid, m] of Object.entries(manifest)) {
    const rows = await prisma.$queryRaw<{ payload: Payload; slug: string; type: string }[]>`
      select ci.payload, c.slug, ci.type::text as type
      from "ContentItem" ci join "Lesson" l on l.id = ci."lessonId" join "Module" mo on mo.id = l."moduleId" join "Course" c on c.id = mo."courseId"
      where ci.id = ${cid}`;
    const row = rows[0];
    if (!row) { problems.push(`${cid}: không còn`); continue; }
    if (row.type !== "dialogue" || row.slug !== `hsk-${level}-goc`) throw new Error(`khối ${cid} không phải dialogue của hsk-${level}-goc (${row.type}, ${row.slug})`);
    const payload = JSON.parse(JSON.stringify(row.payload)) as Payload;
    const same = payload.turns.length === m.turns.length && payload.turns.every((t, i) => t.id === m.turns[i]!.id && t.text === m.turns[i]!.text);
    if (!same) { problems.push(`${cid} (${m.lesson}): lượt thoại đã đổi so với lúc sinh giọng`); continue; }
    if (isDead(payload.audioUrl)) delete payload.audioUrl;
    for (const t of payload.turns) if (isDead(t.audioUrl)) delete t.audioUrl;
    const needTurns = payload.turns.map((t, i) => ({ t, file: m.turns[i]!.file })).filter((x) => !x.t.audioUrl);
    const needTrack = !payload.audioUrl;
    if (needTurns.length === 0 && !needTrack) { done++; continue; }
    if (needTurns.some((x) => !x.file)) { problems.push(`${cid}: lượt thiếu audio nhưng manifest không có tệp`); continue; }
    const urls = await Promise.all(needTurns.map((x) => upload(x.file!)));
    needTurns.forEach((x, i) => (x.t.audioUrl = urls[i]));
    if (needTrack) {
      payload.audioUrl = await upload(m.track);
      payload.turns.forEach((t, i) => (t.startSec = m.turns[i]!.startSec));
      tracks++;
    }
    blocks++; turnsFilled += needTurns.length;
    if (apply) {
      if (!(cid in bak)) { bak[cid] = row.payload; writeFileSync(bakFile, JSON.stringify(bak)); }
      await prisma.$executeRaw`update "ContentItem" set payload = ${JSON.stringify(payload)}::jsonb where id = ${cid}`;
    }
  }
  console.log(`${apply ? "đã ghi" : "sẽ ghi"}: ${blocks} khối, ${turnsFilled} lượt, ${tracks} audio cả đoạn; đủ từ trước ${done}; vấn đề ${problems.length}`);
  for (const p of problems.slice(0, 10)) console.log("  ! " + p);
  if (problems.length) process.exitCode = 2;
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
