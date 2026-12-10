/**
 * Gắn tiếng đọc cho thẻ flashcard còn thiếu trong các bài của đề cương 6 cụm, lấy từ audio đã gắn trong bài. Chạy lặp được.
 *   tsx fill-card-audio.ts [--state <tệp>] [--dry-run]        (không có --state thì đọc prod/state.json cạnh tệp này)
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";
import { fillCardAudio } from "./card-audio";
import type { State } from "./apply-plan";

type Card = { term: string; audioUrl?: string };

async function main() {
  const dry = process.argv.includes("--dry-run");
  const at = process.argv.indexOf("--state");
  const state: State = JSON.parse(readFileSync(at >= 0 ? process.argv[at + 1]! : join(__dirname, "prod", "state.json"), "utf8"));
  const owner = await prisma.courseInstructor.findFirst({ where: { course: { slug: "english-idioms" }, role: "owner" }, select: { userId: true } });
  if (!owner) throw new Error("khoá english-idioms chưa có chủ");
  const lessons = await prisma.lesson.findMany({
    where: { id: { in: Object.values(state.lessons) } },
    select: { title: true, contentItems: { where: { type: { in: ["richtext", "vocab_list"] } }, orderBy: { orderIndex: "asc" }, select: { id: true, type: true, payload: true } } },
  });
  let filled = 0;
  let cards = 0;
  let voiced = 0;
  for (const lesson of lessons) {
    const html = lesson.contentItems.filter((c) => c.type === "richtext").map((c) => String((c.payload as { html?: string }).html ?? ""));
    for (const block of lesson.contentItems.filter((c) => c.type === "vocab_list")) {
      const payload = block.payload as { items: Card[] };
      const out = fillCardAudio(html, payload.items);
      cards += out.items.length;
      voiced += out.items.filter((i) => i.audioUrl).length;
      if (!out.filled) continue;
      filled += out.filled;
      if (!dry) await updateContentItem(owner.userId, block.id, { payload: { ...payload, items: out.items } }, prisma);
      console.log(`✔ ${lesson.title}: ${out.filled} thẻ`);
    }
  }
  console.log(`${dry ? "(dry-run) " : ""}thẻ vừa gắn tiếng ${filled} · thẻ có tiếng ${voiced}/${cards}`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
