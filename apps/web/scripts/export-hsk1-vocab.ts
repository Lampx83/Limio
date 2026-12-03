/** Xuất (chỉ đọc) các khối từ vựng của khoá hsk-1-goc: id khối + term/example từng mục. Dùng để sinh audio giọng mới. */
import { writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

async function main() {
  const out = process.argv[2]!;
  const rows = await prisma.$queryRawUnsafe<Array<{ id: string; payload: any; lesson: string; module: string }>>(
    `select ci.id, ci.payload, l.title as lesson, m.title as module
       from "ContentItem" ci join "Lesson" l on l.id = ci."lessonId" join "Module" m on m.id = l."moduleId" join "Course" c on c.id = m."courseId"
      where c.slug = 'hsk-1-goc' and ci.type::text = 'vocab_list' order by m."orderIndex", l."orderIndex", ci."orderIndex"`,
  );
  const blocks = rows.map((r) => ({ id: r.id, lesson: r.lesson, module: r.module, audioUrl: r.payload.audioUrl ?? null, items: (r.payload.items ?? []).map((i: any) => ({ term: i.term, example: i.example ?? null, audioUrl: i.audioUrl ?? null, exampleAudioUrl: i.exampleAudioUrl ?? null })) }));
  writeFileSync(out, JSON.stringify(blocks, null, 1));
  console.log("blocks", blocks.length, "items", blocks.reduce((n, b) => n + b.items.length, 0), "withExample", blocks.reduce((n, b) => n + b.items.filter((i: any) => i.example).length, 0));
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
