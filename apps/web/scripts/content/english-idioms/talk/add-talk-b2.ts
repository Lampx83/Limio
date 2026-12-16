/**
 * Thêm «Talk with Rosie» (khối Bài luyện không bắt buộc) và dòng «🎙️ Speak with Rosie» vào Lesson 6–177 của English Idioms (mã 606–777).
 * Chạy trong container idiom-attach (có mã dự án và DB):
 *
 *   npx tsx scripts/content/english-idioms/talk/add-talk-b2.ts --backup /idiom-home/sao-luu-talk-1512 [--only 606 607] [--dry-run] [--hide]
 *
 * Nội dung ở talk-b2.json (do gen_talk_b2.py soạn), lessonId ở lessons-b2.json. Chạy lại không nhân đôi: bài đã có khối cùng tiêu đề thì
 * bỏ qua phần khối, bài đã có dòng Speak with Rosie thì bỏ qua phần dòng. Chỉ thêm vào cuối khối «Try speaking, try writing» (không viết lại
 * khối), đọc lại khối ngay trước khi ghi để không đè phần phiên khác vừa sửa; nội dung khối trước khi sửa được chép ra <backup>.
 * Không đụng Book 1 (mã 601–605, đã có từ trước) và không đụng HUST.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";
import { importPractice } from "../../../../../../packages/core-lms/scripts/import-course";
import { PracticeSpec, practiceProblems } from "../../../../../../packages/core-lms/scripts/practice-spec";
import lessonsB2 from "./lessons-b2.json";
import { withSpeakLine } from "./speak-line";
import talk from "./talk-b2.json";

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const flag = (name: string) => process.argv.includes(`--${name}`);

async function main() {
  const only = process.argv.includes("--only") ? process.argv.slice(process.argv.indexOf("--only") + 1).filter((x) => !x.startsWith("--")) : null;
  const backupDir = arg("backup");
  const dry = flag("dry-run"), hide = flag("hide");
  if (!backupDir) throw new Error("thiếu --backup <thư mục>");
  mkdirSync(backupDir, { recursive: true });
  const tally = { block: 0, line: 0, skipped: 0 };

  for (const [code, entry] of Object.entries(talk)) {
    if (only && !only.includes(code)) continue;
    const meta = (lessonsB2 as Record<string, { n: number; title: string; lessonId: string }>)[code];
    if (!meta || meta.lessonId !== entry.lessonId) throw new Error(`${code}: lessonId không khớp lessons-b2.json`);
    const spec = PracticeSpec.parse(entry.practice);
    const problems = practiceProblems(spec, code);
    if (problems.length) throw new Error(problems.join("\n"));

    const lesson = await prisma.lesson.findUniqueOrThrow({
      where: { id: entry.lessonId },
      select: { title: true, module: { select: { course: { select: { slug: true, instructors: { select: { userId: true }, take: 1 } } } } } },
    });
    if (lesson.module.course.slug !== "english-idioms" || lesson.title !== `Lesson ${meta.n} · ${meta.title}`) throw new Error(`${code}: bài trong DB là «${lesson.title}», không khớp «Lesson ${meta.n} · ${meta.title}»`);
    const actor = lesson.module.course.instructors[0]?.userId;
    if (!actor) throw new Error("khoá chưa có giảng viên để đứng tên khối mới");

    // 1) khối bài luyện
    const blocks = await prisma.$queryRaw<{ id: string; type: string; title: string | null; optional: boolean; orderIndex: number }[]>`
      SELECT id, type::text AS type, payload->>'title' AS title, coalesce((payload->>'optional')::boolean, false) AS optional, "orderIndex" FROM "ContentItem" WHERE "lessonId" = ${entry.lessonId} ORDER BY "orderIndex"`;
    const existing = blocks.find((b) => b.type === "exam_practice" && b.title === spec.title);
    // «không bắt buộc» (payload.optional) ghi thẳng bằng SQL: mã trong container idiom-attach (dựng 03/12) chưa biết khoá này nên updateContentItem từ chối
    const markOptional = (id: string) => prisma.$executeRaw`UPDATE "ContentItem" SET payload = payload || '{"optional": true}'::jsonb, "isHidden" = ${hide} WHERE id = ${id}`;
    if (existing) {
      tally.skipped++;
      if (!existing.optional && !dry) await markOptional(existing.id);
    } else if (dry) console.log(`${code} ${lesson.title}: sẽ thêm khối ở vị trí ${(blocks.at(-1)?.orderIndex ?? -1) + 1}`);
    else {
      const orderIndex = (blocks.at(-1)?.orderIndex ?? -1) + 1;
      await importPractice(actor, entry.lessonId, spec, orderIndex, ".");
      const added = await prisma.contentItem.findFirstOrThrow({ where: { lessonId: entry.lessonId, type: "exam_practice", orderIndex }, select: { id: true } });
      await markOptional(added.id);
      tally.block++;
    }

    // 2) dòng Speak with Rosie ở cuối khối «Try speaking, try writing» (đọc lại ngay trước khi ghi)
    const texts = await prisma.contentItem.findMany({ where: { lessonId: entry.lessonId, type: "richtext" }, orderBy: { orderIndex: "asc" } });
    const speak = texts.find((t) => ((t.payload as { html?: string }).html ?? "").includes('id="muc-noi-thu-viet-thu"'));
    if (!speak) { console.log(`${code}: KHÔNG thấy khối «Try speaking, try writing», bỏ qua dòng Speak with Rosie`); continue; }
    const payload = speak.payload as { html: string };
    const html = withSpeakLine(payload.html, meta.n, (entry.practice.questions[0]!.freechat!.targets ?? []).length);
    if (html === null) continue;
    if (dry) { console.log(`${code}: sẽ thêm dòng Speak with Rosie`); continue; }
    writeFileSync(join(backupDir, `${entry.lessonId}-${speak.id}-${Date.now()}.json`), JSON.stringify(speak, null, 1));
    await updateContentItem(actor, speak.id, { payload: { ...payload, html } });
    tally.line++;
    console.log(`${code} ${lesson.title}: đã thêm`);
  }
  console.log(`xong${dry ? " (dry-run)" : ""}: khối mới ${tally.block}, dòng mới ${tally.line}, đã có khối từ trước ${tally.skipped}`);
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
