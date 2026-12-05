/**
 * Đưa đề cương 6 cụm (manifest.json do compose.py dựng) vào khoá english-idioms. Chạy trong container idiom-media trên server 224:
 *
 *   npx tsx .../syllabus/apply-syllabus.ts <manifest.json> --state <state.json> --dry-run   # soát, không ghi
 *   npx tsx .../syllabus/apply-syllabus.ts <manifest.json> --state <state.json>             # nhập chặng mới, đang ẩn; chạy tiếp được
 *   npx tsx .../syllabus/apply-syllabus.ts <manifest.json> --state <state.json> --swap      # mở chặng mới, ẩn chặng cũ, sửa bài mở đầu và mô tả
 *   npx tsx .../syllabus/apply-syllabus.ts <manifest.json> --state <state.json> --unswap    # trả lại như trước khi đổi
 *
 * Không xoá gì: bài, quiz và lượt làm cũ còn nguyên, chỉ ẩn. Tệp trạng thái là chỗ nối giữa các lần chạy và là bản lưu để hoàn tác: giữ lại.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";
import {
  CreateQuestionInput, createContentItem, createLesson, createModule, createQuestion, createQuiz,
  moveLessonToModule, updateContentItem, updateCourse, updateLesson, updateModule, VocabListPayload,
} from "@feedbackme/core-lms";
import { expandQuestion } from "../../../../../../packages/core-lms/scripts/import-course";
import { contentInput, importProblem, lessonTodo, swapModules, swapProblems, type Have, type Manifest, type State } from "./apply-plan";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

// chỉ chọn đúng cột cần: prod có kiểu mới hơn client trong image (xem memory prod-script-gotchas)
async function lessonsNow(ids: string[]): Promise<Map<string, Have & { quizId?: string }>> {
  const rows = await prisma.lesson.findMany({
    where: { id: { in: ids } },
    select: { id: true, contentItems: { select: { id: true } }, quizzes: { select: { id: true, questions: { select: { extra: true } } } } },
  });
  return new Map(rows.map((r) => [r.id, {
    contentCount: r.contentItems.length,
    hasQuiz: r.quizzes.length > 0,
    quizId: r.quizzes[0]?.id,
    keys: r.quizzes.flatMap((q) => q.questions.map((x) => String((x.extra as { manifestKey?: string } | null)?.manifestKey ?? ""))),
  }]));
}

async function main() {
  const file = process.argv[2], statePath = arg("state");
  if (!file || !statePath) throw new Error("thiếu <manifest.json> hoặc --state");
  const manifest = JSON.parse(readFileSync(file, "utf8")) as Manifest;
  const state: State = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : { modules: {}, lessons: {} };
  const save = () => { writeFileSync(`${statePath}.tmp`, JSON.stringify(state, null, 1)); renameSync(`${statePath}.tmp`, statePath); };

  const course = await prisma.course.findUniqueOrThrow({ where: { slug: "english-idioms" }, select: { id: true, description: true } });
  const owner = (await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: course.id, role: "owner" }, select: { userId: true } })).userId;

  if (flag("swap") || flag("unswap")) return flag("swap") ? swap() : unswap();

  // ── soát toàn bộ trước khi ghi dòng nào ──
  const codes = [...new Set(manifest.modules.flatMap((m) => m.lessons.flatMap((l) => l.quiz.questions.flatMap((q) => ((q.options as { misconception?: string }[] | undefined) ?? []).flatMap((o) => (o.misconception ? [o.misconception] : []))))))];
  const found = await prisma.misconception.findMany({ where: { code: { in: codes } }, select: { id: true, code: true } });
  const mcIds = new Map(found.map((m) => [m.code, m.id]));
  const problems = codes.filter((c) => !mcIds.has(c)).map((c) => `thiếu mã lỗi tư duy «${c}»`);
  for (const m of manifest.modules) for (const l of m.lessons) l.quiz.questions.forEach((q, i) => {
    const check = CreateQuestionInput.safeParse(expandQuestion(q as never, i, mcIds));
    if (!check.success) problems.push(`${l.title} / ${q.key}: ${check.error.issues.map((x) => x.message).join("; ")}`);
  });
  for (const m of manifest.modules) for (const l of m.lessons) for (const c of l.contents) {
    if (typeof c === "string") continue;
    const check = VocabListPayload.safeParse(c.payload);
    if (!check.success) problems.push(`${l.title} / bảng từ: ${check.error.issues.map((x) => `${x.path.join(".")} ${x.message}`).slice(0, 3).join("; ")}`);
  }
  const types = await prisma.$queryRaw<{ v: string }[]>`select unnest(enum_range(null::"ContentType"))::text as v`.catch(() => null);
  if (types && !types.some((t) => t.v === "vocab_list")) problems.push("cơ sở dữ liệu chưa có loại nội dung vocab_list");
  const extras = await prisma.quizQuestion.findMany({ where: { quiz: { courseId: course.id } }, select: { extra: true } });
  const refuse = importProblem(state, extras.map((x) => String((x.extra as { manifestKey?: string } | null)?.manifestKey ?? "")), manifest);
  if (refuse) problems.push(refuse);
  const total = manifest.modules.reduce((s, m) => s + m.lessons.length, 0);
  console.log(`${manifest.modules.length} chặng · ${total} bài · ${manifest.modules.reduce((s, m) => s + m.lessons.reduce((n, l) => n + l.quiz.questions.length, 0), 0)} câu hỏi · đã nhập ${Object.keys(state.lessons).length} bài`);
  if (problems.length) throw new Error(`${problems.length} vấn đề:\n${problems.slice(0, 40).join("\n")}`);
  if (flag("dry-run")) return console.log("[dry-run] manifest hợp lệ, không ghi gì");

  // ── nhập, chặng nào cũng ẩn ──
  for (const [mi, m] of manifest.modules.entries()) {
    let moduleId = state.modules[mi];
    if (!moduleId) {
      // lần trước tạo chặng rồi tắt trước khi kịp ghi trạng thái: nhận lại chặng rỗng cùng tên thay vì đẻ thêm
      const orphan = await prisma.module.findFirst({ where: { courseId: course.id, title: m.title, lessons: { none: {} } }, select: { id: true } });
      const top = await prisma.module.aggregate({ where: { courseId: course.id }, _max: { orderIndex: true } });
      moduleId = orphan?.id ?? (await createModule(owner, course.id, { title: m.title, orderIndex: (top._max.orderIndex ?? -1) + 1 })).moduleId;
      await updateModule(owner, moduleId, { isHidden: true });
      state.modules[mi] = moduleId;
      save();
    }
    for (const [li, l] of m.lessons.entries()) {
      const slot = `${mi}/${li}`;
      let lessonId = state.lessons[slot];
      if (!lessonId) {
        const orderIndex = mi === 0 ? li + 1 : li; // chặng đầu chừa chỗ 0 cho bài mở đầu
        const orphan = await prisma.lesson.findFirst({ where: { moduleId, orderIndex, title: l.title }, select: { id: true } });
        lessonId = orphan?.id ?? (await createLesson(owner, moduleId, { title: l.title, description: l.description, orderIndex, durationSec: l.durationMin * 60 })).lessonId;
        state.lessons[slot] = lessonId;
        save();
      }
      const have = (await lessonsNow([lessonId])).get(lessonId)!;
      const todo = lessonTodo(l, have);
      for (let i = todo.contentFrom; i < l.contents.length; i++) await createContentItem(owner, lessonId, contentInput(l.contents[i]!, i));
      if (!todo.questions.length) continue;
      const quizId = todo.quiz
        ? (await createQuiz(owner, { courseId: course.id, lessonId }, { title: l.quiz.title, passThresholdPct: l.quiz.passThresholdPct, requireConfidence: l.quiz.requireConfidence })).quizId
        : have.quizId!;
      for (const i of todo.questions) await createQuestion(owner, quizId, expandQuestion(l.quiz.questions[i] as never, i, mcIds));
      console.log(`✔ ${m.title} / ${l.title}`);
    }
  }
  console.log("xong: mọi chặng mới đang ẩn");

  async function checkImported() {
    const have = await lessonsNow(Object.values(state.lessons));
    const missing = swapProblems(manifest, state, (id) => have.get(id));
    if (missing.length) throw new Error(`chưa đổi được, ${missing.length} bài chưa đủ:\n${missing.slice(0, 20).join("\n")}`);
  }

  async function intro() {
    const item = await prisma.contentItem.findUniqueOrThrow({ where: { id: manifest.intro.contentItemId }, select: { payload: true } });
    const lesson = await prisma.lesson.findUniqueOrThrow({ where: { id: manifest.intro.lessonId }, select: { moduleId: true, orderIndex: true, description: true } });
    return { payload: item.payload as { html: string }, lesson };
  }

  async function swap() {
    await checkImported();
    const { payload, lesson } = await intro();
    if (payload.html !== manifest.intro.from && payload.html !== manifest.intro.html) throw new Error("bài mở đầu đã bị sửa sau khi dựng manifest: xuất lại khoá rồi ghép lại");
    const modules = await prisma.module.findMany({ where: { courseId: course.id }, select: { id: true, isHidden: true } });
    const newIds = manifest.modules.map((_, i) => state.modules[i]!);
    const plan = swapModules(modules, newIds);
    console.log(`đổi: mở ${plan.show.length} chặng mới, ẩn ${plan.hide.length} chặng cũ, chuyển bài mở đầu`);
    if (flag("dry-run")) return;
    state.swap ??= { hidden: plan.hide, introModuleId: lesson.moduleId, introOrderIndex: lesson.orderIndex, courseDescription: course.description, introDescription: lesson.description };
    save();
    await moveLessonToModule(owner, manifest.intro.lessonId, newIds[0]!);
    await updateLesson(owner, manifest.intro.lessonId, { orderIndex: 0, description: manifest.intro.description });
    if (payload.html !== manifest.intro.html) await updateContentItem(owner, manifest.intro.contentItemId, { payload: { ...payload, html: manifest.intro.html } });
    await updateCourse(owner, course.id, { description: manifest.course.description });
    for (const id of plan.show) await updateModule(owner, id, { isHidden: false });
    for (const id of plan.hide) await updateModule(owner, id, { isHidden: true });
    console.log("xong: khoá đang chạy đề cương mới");
  }

  async function unswap() {
    const back = state.swap;
    if (!back) throw new Error("tệp trạng thái không có lần đổi nào");
    console.log(`trả lại: mở ${back.hidden.length} chặng cũ, ẩn chặng mới`);
    if (flag("dry-run")) return;
    const { payload } = await intro();
    for (const id of back.hidden) await updateModule(owner, id, { isHidden: false });
    for (const id of Object.values(state.modules)) await updateModule(owner, id, { isHidden: true });
    await moveLessonToModule(owner, manifest.intro.lessonId, back.introModuleId);
    await updateLesson(owner, manifest.intro.lessonId, { orderIndex: back.introOrderIndex, description: back.introDescription });
    await updateContentItem(owner, manifest.intro.contentItemId, { payload: { ...payload, html: manifest.intro.from } });
    await updateCourse(owner, course.id, { description: back.courseDescription });
    delete state.swap;
    save();
    console.log("xong: khoá như trước khi đổi");
  }
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
