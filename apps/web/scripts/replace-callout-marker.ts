/**
 * Thay dấu đánh dấu "[!luu-y]" (cú pháp callout không được render) bằng nhãn "⚠️ Lưu ý:" trong ContentItem.payload.
 *   tsx scripts/replace-callout-marker.ts <backup.json> [--dry-run]
 * Sao lưu các khối bị sửa vào <backup.json> trước khi ghi. Không đọc cột `type` (enum vocab_list trên prod mới hơn client dev).
 */
import { writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const FROM = "[!luu-y]";
const TO = "⚠️ Lưu ý:";

async function main() {
  const [backupFile] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const dry = process.argv.includes("--dry-run");
  if (!backupFile) throw new Error("usage: replace-callout-marker.ts <backup.json> [--dry-run]");
  const rows = await prisma.$queryRawUnsafe<{ id: string; payload: unknown }[]>(
    `select id, payload from "ContentItem" where payload::text like $1`,
    `%${FROM}%`,
  );
  console.log(`khối có dấu: ${rows.length}`);
  const backup = rows.map((r) => ({ id: r.id, payload: structuredClone(r.payload) }));
  if (dry) {
    console.log("[dry-run] không ghi");
    await prisma.$disconnect();
    return;
  }
  writeFileSync(backupFile, JSON.stringify(backup, null, 1));
  let n = 0;
  for (const r of rows) {
    const s = JSON.stringify(r.payload).split(FROM).join(TO);
    await prisma.$executeRawUnsafe(`update "ContentItem" set payload = $1::jsonb where id = $2`, s, r.id);
    n++;
  }
  console.log(`đã sửa ${n} khối (sao lưu ${backupFile})`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
