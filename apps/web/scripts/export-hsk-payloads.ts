/**
 * Xuất toàn bộ payload (chỉ đọc) của các bài hsk-N-goc ra JSON để công cụ ngoài rà soát (ví dụ chữ đa âm).
 *   tsx scripts/export-hsk-payloads.ts <ra.json> <N,N,...>
 * Mỗi phần tử: {key: "<khoá>|<chủ đề>|<bài>", title, items:[{id, payload}]}. Không đọc cột `type`.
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
      select: { lessons: { orderBy: { orderIndex: "asc" }, select: { title: true, contentItems: { where: { isHidden: false }, orderBy: { orderIndex: "asc" }, select: { id: true, payload: true } } } } },
    });
    mods.forEach((m, mo) =>
      m.lessons.forEach((les, lo) => res.push({ key: `${n}|${mo}|${lo}`, title: les.title, items: les.contentItems.map((it) => ({ id: it.id, payload: it.payload })) })),
    );
  }
  writeFileSync(out!, JSON.stringify(res));
  console.log(`Đã xuất ${res.length} bài → ${out}`);
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
