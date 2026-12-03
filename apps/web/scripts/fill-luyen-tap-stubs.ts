/**
 * Bổ sung câu hướng dẫn dưới tiêu đề "练习 · Luyện tập" còn trơ trọi (HSK 1 Khởi động).
 *   tsx scripts/fill-luyen-tap-stubs.ts <backup.json> [--dry-run]
 * Chỉ đụng khối html ngắn (<400 ký tự) chứa tiêu đề Luyện tập và không có đoạn văn nào sau tiêu đề.
 */
import { writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const LINE = `<p style="margin:0 0 1rem;line-height:1.7">Làm các bài tập dưới đây để củng cố những từ vừa học.</p>`;

async function main() {
  const [backupFile] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const dry = process.argv.includes("--dry-run");
  if (!backupFile) throw new Error("usage: fill-luyen-tap-stubs.ts <backup.json> [--dry-run]");
  const rows = await prisma.$queryRawUnsafe<{ id: string; html: string }[]>(
    `select ci.id, ci.payload->>'html' as html from "ContentItem" ci
     where ci.payload ? 'html' and length(ci.payload->>'html') < 400 and ci.payload->>'html' ilike '%Luyện tập%'
       and ci."lessonId" in (select l.id from "Lesson" l join "Module" m on m.id = l."moduleId" join "Course" c on c.id = m."courseId" where c.slug = 'hsk-1-goc')`,
  );
  const todo = rows.filter((r) => !r.html.includes("Làm các bài tập dưới đây"));
  console.log(`khối trơ trọi: ${todo.length}`);
  if (dry) { console.log("[dry-run] không ghi"); await prisma.$disconnect(); return; }
  writeFileSync(backupFile, JSON.stringify(todo, null, 1));
  for (const r of todo) {
    const html = r.html.replace(/<\/h2>\s*$/, `</h2>${LINE}`);
    await prisma.$executeRawUnsafe(
      `update "ContentItem" set payload = jsonb_set(payload, '{html}', to_jsonb($1::text)) where id = $2`,
      html,
      r.id,
    );
  }
  console.log(`đã bổ sung ${todo.length} khối (sao lưu ${backupFile})`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
