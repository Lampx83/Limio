/**
 * Đưa khối video (payload có `url` tới /api/lesson-media/videos/) lên đầu bài (orderIndex 0), các khối còn lại giữ thứ tự.
 *   tsx scripts/move-lesson-video-top.ts <backup.json> <courseSlug> [--dry-run]
 * Sao lưu thứ tự cũ của mọi khối trong các bài bị đụng vào <backup.json>. Không đọc cột `type`.
 */
import { writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

async function main() {
  const [backupFile, slug] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const dry = process.argv.includes("--dry-run");
  if (!backupFile || !slug) throw new Error("usage: move-lesson-video-top.ts <backup.json> <courseSlug> [--dry-run]");
  const rows = await prisma.$queryRawUnsafe<{ id: string; lessonId: string; orderIndex: number; isVideo: boolean }[]>(
    `select ci.id, ci."lessonId", ci."orderIndex", (ci.payload->>'url' like '/api/lesson-media/videos/%') as "isVideo"
     from "ContentItem" ci join "Lesson" l on l.id = ci."lessonId" join "Module" m on m.id = l."moduleId" join "Course" c on c.id = m."courseId"
     where c.slug = $1 order by ci."lessonId", ci."orderIndex"`,
    slug,
  );
  const byLesson = new Map<string, typeof rows>();
  for (const r of rows) {
    if (!byLesson.has(r.lessonId)) byLesson.set(r.lessonId, []);
    byLesson.get(r.lessonId)!.push(r);
  }
  const todo = [...byLesson.entries()].filter(([, rs]) => rs.some((r) => r.isVideo && r.orderIndex !== 0));
  console.log(`bài có video cần đưa lên đầu: ${todo.length} / ${byLesson.size}`);
  if (dry) { console.log("[dry-run] không ghi"); await prisma.$disconnect(); return; }
  writeFileSync(backupFile, JSON.stringify(todo.map(([lid, rs]) => ({ lessonId: lid, items: rs.map(({ id, orderIndex }) => ({ id, orderIndex })) })), null, 1));
  for (const [lid, rs] of todo) {
    const vid = rs.find((r) => r.isVideo)!;
    await prisma.$executeRawUnsafe(`update "ContentItem" set "orderIndex" = "orderIndex" + 1000 where "lessonId" = $1`, lid);
    await prisma.$executeRawUnsafe(`update "ContentItem" set "orderIndex" = "orderIndex" - 999 where "lessonId" = $1 and id <> $2`, lid, vid.id);
    await prisma.$executeRawUnsafe(`update "ContentItem" set "orderIndex" = 0 where id = $1`, vid.id);
  }
  console.log(`đã đưa video lên đầu ${todo.length} bài (sao lưu ${backupFile})`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
