/**
 * Nhập một bài nghe ba giai đoạn (khối `listening_lesson`) từ tệp JSON trong docs/hoc-lieu/a2-listening-practice.
 *   pnpm import:listening <tệp.json> --audio <thư mục mp3> --owner <email> [--check]
 * --check: chỉ kiểm tệp, không ghi. Khoá chưa có thì tạo ở bản Nháp. Chạy lại thì cập nhật đúng khối cũ nên bài làm của sinh viên còn nguyên.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { prisma } from "@feedbackme/db";
import { createCourse } from "../src/courses/courses";
import { createModule } from "../src/courses/modules";
import { createLesson } from "../src/courses/lessons";
import { createContentItem, updateContentItem } from "../src/courses/contents";
import { ListeningLessonPayload } from "../src/courses/listening";
import { hasKeyword, matchesIdea } from "../src/courses/listening/grade";
import { storePublicFile } from "./practice-spec";

const [file, ...flags] = process.argv.slice(2);
const flag = (n: string) => (flags.includes(n) ? flags[flags.indexOf(n) + 1] : undefined);
if (!file) throw new Error("Thiếu tệp JSON.");
const path = resolve(process.env.INIT_CWD ?? process.cwd(), file);
const spec = JSON.parse(readFileSync(path, "utf8"));
const here = dirname(path);
const audioDir = resolve(here, flag("--audio") ?? ".");

const flat = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

function build(imageUrl: string | undefined, audioUrl: (name: string) => string) {
  const { image: _i, ...pre } = spec.content.pre;
  return ListeningLessonPayload.parse({
    ...spec.content,
    pre: { ...pre, ...(imageUrl ? { imageUrl } : {}) },
    dialogues: spec.content.dialogues.map(({ audio, ...d }: { audio: string }) => ({ ...d, audioUrl: audioUrl(audio) })),
  });
}

/** Lỗi soạn bài hay gặp: thiếu tệp, câu chép không có trong lời thoại, đáp án không nghe thấy trong bài. */
function problems(): string[] {
  const out: string[] = [];
  const image = spec.content.pre.image;
  if (image && !existsSync(resolve(here, image))) out.push(`không thấy ảnh ${image}`);
  for (const d of spec.content.dialogues) if (!existsSync(resolve(here, audioDir, d.audio))) out.push(`${d.id}: không thấy audio ${d.audio}`);
  for (const d of build(undefined, () => "/api/lesson-media/audio/check.mp3").dialogues) {
    const heard = flat(d.transcript.map((t) => t.text).join(" "));
    for (const q of d.dictation) if (!heard.includes(flat(q.text))) out.push(`${d.id}/${q.id}: câu chép không có trong lời thoại: ${q.text}`);
    for (const r of d.form) {
      if (r.keywords) {
        if (!matchesIdea(r.answers[0]!, r)) out.push(`${d.id}/${r.id}: câu mẫu không khớp từ khoá của chính nó`);
        const said = d.transcript.map((t) => t.text).join(" ");
        r.keywords.forEach((g, i) => { if (!g.some((k) => hasKeyword(said, k))) out.push(`${d.id}/${r.id}: ý ${i + 1} không có trong lời thoại: ${g.join(" | ")}`); });
      } else if (!r.answers.some((a) => heard.includes(flat(a)))) out.push(`${d.id}/${r.id}: đáp án không có trong lời thoại: ${r.answers.join(" | ")}`);
      for (const w of [r.before, r.after].flatMap((x) => x?.split(",") ?? [])) if (!heard.includes(flat(w))) out.push(`${d.id}/${r.id}: phần in sẵn không có trong lời thoại: ${w}`);
    }
  }
  return out;
}

async function main() {
  const bad = problems();
  if (bad.length > 0) throw new Error(`Tệp bài có lỗi:\n- ${bad.join("\n- ")}`);
  console.log(`Tệp hợp lệ: ${spec.content.dialogues.length} hội thoại.`);
  if (flags.includes("--check")) return;

  const owner = await prisma.user.findUniqueOrThrow({ where: { email: flag("--owner") ?? "" }, select: { id: true } });
  let course = await prisma.course.findUnique({ where: { slug: spec.course.slug }, select: { id: true } });
  if (!course) {
    const c = await createCourse(owner.id, { ...spec.course });
    course = { id: c.courseId };
    // `languageMode` cần lesson-as-tag nên bật cùng lúc; khoá vẫn là bản Nháp.
    await prisma.course.update({ where: { id: course.id }, data: { language: "en", languageMode: true, personalizationEnabled: true } });
  }
  const module = await prisma.module.findFirst({ where: { courseId: course.id, title: spec.module.title }, select: { id: true } });
  const moduleId = module?.id ?? (await createModule(owner.id, course.id, spec.module)).moduleId;
  const lesson = await prisma.lesson.findFirst({ where: { moduleId, title: spec.lesson.title }, select: { id: true, contentItems: { where: { type: "listening_lesson" }, select: { id: true } } } });
  const lessonId = lesson?.id ?? (await createLesson(owner.id, moduleId, { title: spec.lesson.title, orderIndex: spec.lesson.orderIndex, durationSec: spec.lesson.minutes * 60, languageSkill: "listening" })).lessonId;

  const image = spec.content.pre.image ? (await storePublicFile("lesson-media/images", resolve(here, spec.content.pre.image), owner.id)).filename : undefined;
  const audio = new Map<string, string>();
  for (const d of spec.content.dialogues) audio.set(d.audio, (await storePublicFile("lesson-media/audio", resolve(here, audioDir, d.audio), owner.id)).filename);
  const payload = build(image && `/api/lesson-media/images/${image}`, (a) => `/api/lesson-media/audio/${audio.get(a)}`);
  const old = lesson?.contentItems[0]?.id;
  if (old) await updateContentItem(owner.id, old, { payload });
  else await createContentItem(owner.id, lessonId, { type: "listening_lesson", payload, orderIndex: 0 });
  console.log(`${old ? "Đã cập nhật" : "Đã nhập"} "${spec.lesson.title}": /learn/${spec.course.slug}/lessons/${lessonId}`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
