/** Liệt kê thành ngữ của khoá english-idioms còn thiếu tranh hoặc tiếng đọc, ghi ra tệp JSON: tsx thieu-media.ts <tệp ra> */
import { writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";
import { missingMedia } from "./thieu";

async function main() {
  const lessons = await prisma.lesson.findMany({
    where: { module: { course: { slug: "english-idioms" } } },
    select: { id: true, title: true, contentItems: { where: { type: "richtext" }, orderBy: { orderIndex: "asc" }, select: { payload: true } } },
  });
  const out = lessons.flatMap((l) =>
    missingMedia(l.contentItems.map((c) => String((c.payload as { html?: string }).html ?? "")).join("")).map((m) => ({ lessonId: l.id, lessonTitle: l.title, ...m })),
  );
  writeFileSync(process.argv[2]!, JSON.stringify(out, null, 1));
  console.log(`thiếu tranh ${out.filter((m) => m.picture).length}, thiếu tiếng ${out.filter((m) => m.audio).length}`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
