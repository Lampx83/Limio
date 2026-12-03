/**
 * Xuất lời thoại của các bài khoá hsk-N-goc (chỉ đọc) ra JSON để công cụ ngoài sinh phần mở rộng.
 *   tsx scripts/export-hsk-dialogues.ts <ra.json> <N,N,...>
 * Mỗi mục: {key: "<khoá>|<chủ đề>|<bài>|<phần>", lesson, part, speakers, turns:[{speaker,text,reading,translation}], cards:[term...]}.
 * Không đọc cột `type`.
 */
import { writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const [out, list] = [process.argv[2], process.argv[3]];
if (!out || !list) throw new Error("Cần <ra.json> <N,N,...>");

async function main() {
  const res: any[] = [];
  for (const n of list!.split(",").map(Number)) {
    const course = await prisma.course.findUnique({ where: { slug: `hsk-${n}-goc` }, select: { id: true } });
    if (!course) continue;
    const mods = await prisma.module.findMany({
      where: { courseId: course.id },
      orderBy: { orderIndex: "asc" },
      select: { lessons: { orderBy: { orderIndex: "asc" }, select: { title: true, contentItems: { where: { isHidden: false }, orderBy: { orderIndex: "asc" }, select: { payload: true } } } } },
    });
    mods.forEach((m, mo) =>
      m.lessons.forEach((les, lo) => {
        if (!les.title.startsWith("Bài khoá")) return;
        const cards: string[] = [];
        for (const it of les.contentItems) for (const c of (it.payload as any)?.items ?? []) cards.push(c.term);
        let part = 0;
        for (const it of les.contentItems) {
          const p: any = it.payload;
          if (!Array.isArray(p?.turns)) continue;
          res.push({
            key: `${n}|${mo}|${lo}|${part}`,
            lesson: les.title,
            part: p.title,
            speakers: (p.speakers ?? []).map((s: any) => s.name),
            turns: p.turns.map((t: any) => ({ speaker: t.speaker, text: t.text, reading: t.reading ?? "", translation: t.translation ?? "" })),
            cards,
          });
          part++;
        }
      }),
    );
  }
  writeFileSync(out!, JSON.stringify(res));
  console.log(`Đã xuất ${res.length} phần hội thoại → ${out}`);
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
