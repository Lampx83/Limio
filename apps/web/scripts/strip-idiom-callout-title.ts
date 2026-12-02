/**
 * Bỏ chữ lặp "Bẫy thường gặp" trong hộp cảnh báo của khoá English Idioms (nhãn hộp đã ghi sẵn dòng đó).
 *   tsx scripts/strip-idiom-callout-title.ts <backup-dir> [--dry-run]
 * Chỉ đụng khối richtext của khoá `english-idioms`; sao lưu payload cũ trước khi ghi.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const dir = process.argv[2];
const dry = process.argv.includes("--dry-run");
if (!dir) throw new Error("usage: <backup-dir> [--dry-run]");
const RE = /<strong>Bẫy thường gặp:?<\/strong>\s*/g;

async function main() {
  const items = await prisma.contentItem.findMany({
    where: { type: "richtext", lesson: { module: { course: { slug: "english-idioms" } } } },
    select: { id: true, payload: true },
  });
  const backups: { id: string; payload: unknown }[] = [];
  let changed = 0;
  for (const it of items) {
    const html = String((it.payload as { html?: string }).html ?? "");
    if (!RE.test(html)) continue;
    RE.lastIndex = 0;
    changed++;
    if (!dry) {
      backups.push({ id: it.id, payload: it.payload });
      await prisma.contentItem.update({ where: { id: it.id }, data: { payload: { ...(it.payload as object), html: html.replace(RE, "") } }, select: { id: true } });
    }
    RE.lastIndex = 0;
  }
  console.log(`${items.length} khối richtext, ${changed} khối ${dry ? "sẽ sửa (dry-run)" : "đã sửa"}`);
  if (backups.length) {
    mkdirSync(dir!, { recursive: true });
    writeFileSync(`${dir}/backup-${Date.now()}.json`, JSON.stringify(backups));
  }
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
