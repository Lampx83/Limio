/**
 * Xuất danh sách từ vựng của một khoá HSK để ve_tu.py vẽ tranh. Chỉ đọc DB.
 *
 *   tsx scripts/xuat-tu.ts <cấp> <tệp words.json>
 *
 * Cùng từ cùng nghĩa ở nhiều bài thì vẽ một lần: một mục, nhiều `targets`.
 */
import { renameSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

type Item = { id?: string; term?: string; reading?: string; meaning?: string; example?: string; exampleMeaning?: string };
type Word = Item & { id: string; lesson: string; targets: { contentItemId: string; itemId: string }[] };

async function main() {
  const [levelArg, out] = process.argv.slice(2);
  const level = Number(levelArg);
  if (!level || !out) throw new Error("usage: xuat-tu.ts <cấp> <words.json>");
  if (level === 4) throw new Error("Không đụng HSK 4");
  const blocks = await prisma.$queryRaw<{ id: string; topic: string; lesson: string; payload: { items?: Item[] } }[]>`
    select ci.id, m.title as topic, l.title as lesson, ci.payload
    from "ContentItem" ci join "Lesson" l on l.id = ci."lessonId" join "Module" m on m.id = l."moduleId" join "Course" c on c.id = m."courseId"
    where c.slug = ${`hsk-${level}-goc`} and ci.type::text = 'vocab_list' and not ci."isHidden" and not l."isHidden" and not m."isHidden"
    order by m."orderIndex", l."orderIndex", ci."orderIndex"`;
  const words = new Map<string, Word>();
  let items = 0;
  for (const b of blocks) {
    for (const it of b.payload.items ?? []) {
      if (!it.id || !it.term || !it.meaning) continue;
      items++;
      const key = `${it.term}\n${it.meaning}`;
      const word = words.get(key) ?? {
        id: it.id, term: it.term, reading: it.reading, meaning: it.meaning, example: it.example, exampleMeaning: it.exampleMeaning,
        lesson: `${b.topic} · ${b.lesson}`, targets: [],
      };
      word.targets.push({ contentItemId: b.id, itemId: it.id });
      words.set(key, word);
    }
  }
  writeFileSync(`${out}.tmp`, JSON.stringify([...words.values()], null, 1));
  renameSync(`${out}.tmp`, out);
  console.log(`HSK ${level}: ${blocks.length} khối, ${items} mục từ, ${words.size} từ cần tranh`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
