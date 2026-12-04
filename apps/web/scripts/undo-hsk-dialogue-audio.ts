/**
 * Hoàn tác `attach-hsk-dialogue-audio.ts`: gỡ ĐÚNG những liên kết audio script đó đã thêm (theo <dir>/media-map.json),
 * giữ nguyên mọi sửa đổi khác của khối. Tệp trong kho không bị xoá.
 *
 *   tsx --env-file=<env tạm> scripts/undo-hsk-dialogue-audio.ts --dir <out-dlg/hN> --level N [--apply]
 *
 * Mặc định CHẠY THỬ. Với HSK 1 (đã thay liên kết chết) thì dùng bản sao <dir>/backup-payload.json nếu muốn trả y nguyên.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

type Turn = Record<string, unknown> & { audioUrl?: string; startSec?: number };
type Payload = Record<string, unknown> & { turns: Turn[]; audioUrl?: string };

async function main() {
  const dir = arg("dir");
  const level = Number(arg("level"));
  const apply = process.argv.includes("--apply");
  if (!dir || ![1, 2, 3, 5, 6, 7, 8, 9].includes(level)) throw new Error("usage: --dir <out-dlg/hN> --level N [--apply]");
  const ours = new Set(Object.values(JSON.parse(readFileSync(join(dir, "media-map.json"), "utf8")) as Record<string, string>));
  const cids = Object.keys(JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as Record<string, unknown>);
  let blocks = 0, removed = 0;
  for (const cid of cids) {
    const rows = await prisma.$queryRaw<{ payload: Payload; slug: string }[]>`
      select ci.payload, c.slug from "ContentItem" ci join "Lesson" l on l.id = ci."lessonId" join "Module" mo on mo.id = l."moduleId" join "Course" c on c.id = mo."courseId"
      where ci.id = ${cid} and ci.type::text = 'dialogue'`;
    const row = rows[0];
    if (!row || row.slug !== `hsk-${level}-goc`) continue;
    const payload = row.payload;
    let n = 0;
    if (payload.audioUrl && ours.has(payload.audioUrl)) {
      delete payload.audioUrl;
      for (const t of payload.turns) delete t.startSec;
      n++;
    }
    for (const t of payload.turns) if (t.audioUrl && ours.has(t.audioUrl)) { delete t.audioUrl; n++; }
    if (!n) continue;
    blocks++; removed += n;
    if (apply) await prisma.$executeRaw`update "ContentItem" set payload = ${JSON.stringify(payload)}::jsonb where id = ${cid}`;
  }
  console.log(`HSK ${level}: ${apply ? "đã gỡ" : "sẽ gỡ"} ${removed} liên kết ở ${blocks} khối`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
