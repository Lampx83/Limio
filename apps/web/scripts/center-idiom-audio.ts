/** Căn giữa thanh phát âm trong khoá english-idioms. tsx scripts/center-idiom-audio.ts <backup-dir> [--dry-run] */
import { mkdirSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";
const dir = process.argv[2]; const dry = process.argv.includes("--dry-run");
if (!dir) throw new Error("usage: <backup-dir> [--dry-run]");
const OLD_P = '<p style="margin:.6rem 0"><audio controls';
const NEW_P = '<p style="margin:.6rem 0;text-align:center"><audio controls';
const OLD_S = 'style="width:100%;max-width:34rem">';
const NEW_S = 'style="width:100%;max-width:34rem;display:block;margin-inline:auto">';
async function main() {
  const items = await prisma.contentItem.findMany({ where: { type: "richtext", lesson: { module: { course: { slug: "english-idioms" } } } }, select: { id: true, payload: true } });
  const backups: unknown[] = []; let n = 0;
  for (const it of items) {
    const html = String((it.payload as { html?: string }).html ?? "");
    if (!html.includes(OLD_P)) continue;
    n++;
    if (!dry) {
      backups.push({ id: it.id, payload: it.payload });
      await prisma.contentItem.update({ where: { id: it.id }, data: { payload: { ...(it.payload as object), html: html.split(OLD_P).join(NEW_P).split(OLD_S).join(NEW_S) } }, select: { id: true } });
    }
  }
  console.log(`${n} khối ${dry ? "sẽ sửa" : "đã sửa"}`);
  if (backups.length) { mkdirSync(dir!, { recursive: true }); writeFileSync(`${dir}/audio-backup-${Date.now()}.json`, JSON.stringify(backups)); }
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
