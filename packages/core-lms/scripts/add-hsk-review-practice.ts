/**
 * Bổ sung bài luyện cho các bài ôn tập (复习) của hsk-2,3,5..9-goc (không đụng HSK 1 và HSK 4), dùng lại các câu "Luyện nhỏ"
 * đã qua kiểm máy của chính khoá đó. Mô-đun ôn tập ở chỉ số 4, 9, 14; mỗi mô-đun ôn khối 4 chủ đề đứng ngay trước nó.
 *   - Bài "Ôn ngữ pháp": thêm "Điền chỗ trống" (gap[1] của mỗi bài khoá, ≤ 20 câu) và "Chọn đáp án đúng" (mcq các bài ở vị trí chẵn, ≤ 16 câu).
 *   - Bài "Bài thi thử": thêm "Phần ngữ pháp · Thi thử (N câu)" = ≤ 10 câu điền (gap[2]) + ≤ 10 câu chọn (mcq các bài ở vị trí lẻ).
 * Không có nghe/nói/viết: tiêu đề nói đúng phạm vi. Khối mới đứng NGAY SAU bài luyện cuối hiện có của bài.
 * Dữ liệu vào: { "<khoá>|<chủ đề>|<bài>": { bai, title, gap:[{zh,blank,py,end,vi,note,alt?}×3], mcq:{hoi,dung,sai[3],giai_thich} } }
 *   tsx scripts/add-hsk-review-practice.ts <luyen-nho.json> <nhật ký> <email chủ> [--dry-run] [--only=<khoá>] [--rollback]
 * Idempotent (bài đã có bài luyện cùng tiền tố tên thì bỏ qua). Chỉ thêm hàng mới nên "sao lưu" là nhật ký id vừa tạo.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { prisma } from "@feedbackme/db";
import { reorderLessonActivities } from "../src/courses/lessonActivity";
import { deleteContentItem } from "../src/courses/contents";
import { importPractice } from "./import-course";

const args = process.argv.slice(2);
const [file, logFile, email] = args.filter((a) => !a.startsWith("--"));
const dry = args.includes("--dry-run");
const rollback = args.includes("--rollback");
const only = args.find((a) => a.startsWith("--only="))?.slice(7);
if (!file || !logFile || !email) throw new Error("Cần <luyen-nho.json> <nhật ký> <email chủ>");
mkdirSync(dirname(logFile), { recursive: true });

type Gap = { zh: string; blank: string; py: string; end: string; vi: string; note: string; alt?: string[] };
type Entry = { bai: string; title: string; gap: Gap[]; mcq: { hoi: string; dung: string; sai: string[]; giai_thich: string } };
const data = JSON.parse(readFileSync(file, "utf8")) as Record<string, Entry>;

/** Từ gần nghĩa dùng thay nhau được trong chỗ trống: chấp nhận cả nhóm để không chấm sai câu đúng (như add-hsk-luyen-nho.ts). */
const SYNONYMS = [
  ["虽然", "尽管"],
  ["如果", "要是", "假如", "倘若", "假使"],
  ["免得", "省得", "以免"],
  ["因为", "由于"],
  ["所以", "因此"],
  ["但是", "可是", "不过"],
];
const accepted = (b: string) => [b, ...(SYNONYMS.find((g) => g.includes(b))?.filter((x) => x !== b) ?? [])];

function hash(s: string): number {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

function gapQuestion(e: Entry, g: Gap) {
  const i = g.zh.indexOf(g.blank);
  const prompt = `${g.zh.slice(0, i)}____${g.zh.slice(i + g.blank.length)}${g.end}（${g.vi.trim()}）`;
  const syl = g.py.trim().split(/\s+/);
  const reading = [...syl.slice(0, i), "____", ...syl.slice(i + g.blank.length)].join(" ") + g.end;
  return {
    type: "gap_fill" as const,
    prompt,
    blanks: [[...accepted(g.blank), ...(g.alt ?? []).filter((x) => x !== g.blank)]],
    explanation: `Điền ${g.blank}: ${g.note.trim()} Câu đầy đủ: ${g.zh}${g.end} (${g.vi.trim()}) — ${e.bai}`,
    promptReading: reading,
    promptTranslation: g.vi.trim(),
  };
}

function mcqQuestion(key: string, e: Entry) {
  const opts = [{ label: `${e.mcq.dung}。`, isCorrect: true }, ...e.mcq.sai.map((s) => ({ label: `${s}。`, isCorrect: false }))];
  const shuffled = [...opts.slice(1)];
  shuffled.splice(hash(key) % 4, 0, opts[0]!);
  return { type: "mcq" as const, prompt: e.mcq.hoi.trim(), options: shuffled, explanation: `${e.mcq.giai_thich.trim()} — ${e.bai}` };
}

/** Lấy đều tối đa `cap` phần tử, giữ thứ tự. */
function spread<T>(xs: T[], cap: number): T[] {
  if (xs.length <= cap) return xs;
  return Array.from({ length: cap }, (_, i) => xs[Math.floor((i * xs.length) / cap)]!);
}

type Spec = { prefix: string; title: string; questions: unknown[] };

function specsFor(kind: "grammar" | "mock", n: number, r: number, block: number[], topicRange: string): Spec[] {
  const pool: { key: string; e: Entry }[] = [];
  for (const mo of block) {
    for (let lo = 0; lo < 40; lo++) {
      const key = `${n}|${mo}|${lo}`;
      if (data[key]) pool.push({ key, e: data[key]! });
    }
  }
  const even = pool.filter((_, i) => i % 2 === 0);
  const odd = pool.filter((_, i) => i % 2 === 1);
  if (kind === "grammar") {
    const fill = spread(pool, 20).map((p) => gapQuestion(p.e, p.e.gap[1]!));
    const pick = spread(even, 16).map((p) => mcqQuestion(`${p.key}|r${r}`, p.e));
    const out: Spec[] = [];
    if (fill.length) out.push({ prefix: "Ôn ngữ pháp · Điền chỗ trống", title: `Ôn ngữ pháp · Điền chỗ trống (${topicRange})`, questions: fill });
    if (pick.length) out.push({ prefix: "Ôn ngữ pháp · Chọn đáp án đúng", title: `Ôn ngữ pháp · Chọn đáp án đúng (${topicRange})`, questions: pick });
    return out;
  }
  const fill = spread(pool, 10).map((p) => gapQuestion(p.e, p.e.gap[2]!));
  const pick = spread(odd, 10).map((p) => mcqQuestion(`${p.key}|m${r}`, p.e));
  const qs = [...fill, ...pick];
  return qs.length ? [{ prefix: "Phần ngữ pháp · Thi thử", title: `Phần ngữ pháp · Thi thử (${qs.length} câu, ${topicRange})`, questions: qs }] : [];
}

async function main() {
  const actor = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!actor) throw new Error("không có người dùng " + email);
  if (rollback) {
    const prev = JSON.parse(readFileSync(logFile!, "utf8")) as { contentItemId: string }[];
    for (const r of prev) await deleteContentItem(actor.id, r.contentItemId);
    console.log(`đã xoá ${prev.length} khối theo nhật ký ${logFile}`);
    await prisma.$disconnect();
    return;
  }
  const log: { key: string; lessonId: string; contentItemId: string }[] = [];
  const stat = { practices: 0, questions: 0, already: 0, noLesson: 0, failed: 0 };
  for (const n of [2, 3, 5, 6, 7, 8, 9]) {
    if (only && only !== String(n)) continue;
    const course = await prisma.course.findUnique({ where: { slug: `hsk-${n}-goc` }, select: { id: true } });
    if (!course) continue;
    const mods = await prisma.module.findMany({
      where: { courseId: course.id },
      orderBy: { orderIndex: "asc" },
      select: { title: true, lessons: { orderBy: { orderIndex: "asc" }, select: { id: true, title: true } } },
    });
    let prevReview = -1;
    for (let r = 0; r < mods.length; r++) {
      if (!/复习/.test(mods[r]!.title)) continue;
      const block = Array.from({ length: r - prevReview - 1 }, (_, i) => prevReview + 1 + i);
      prevReview = r;
      const nums = block.map((m) => Number(/Chủ đề (\d+)/.exec(mods[m]!.title)?.[1] ?? NaN)).filter((x) => !Number.isNaN(x));
      const topicRange = nums.length ? `Chủ đề ${nums[0]}–${nums.at(-1)}` : "khối trước";
      for (const [kind, lead] of [["grammar", "Ôn ngữ pháp"], ["mock", "Bài thi thử"]] as const) {
        const les = mods[r]!.lessons.find((l) => l.title.startsWith(lead));
        if (!les) { stat.noLesson++; console.error("không thấy bài", lead, "ở", n, r); continue; }
        const specs = specsFor(kind, n, r, block, topicRange);
        const items = await prisma.contentItem.findMany({ where: { lessonId: les.id }, orderBy: { orderIndex: "asc" }, select: { id: true, type: true, payload: true, orderIndex: true } });
        const practices = items.filter((it) => it.type === "exam_practice");
        const todo = specs.filter((s) => !practices.some((p) => String((p.payload as { title?: string } | null)?.title ?? "").startsWith(s.prefix)));
        stat.already += specs.length - todo.length;
        if (!todo.length) continue;
        if (dry) { stat.practices += todo.length; stat.questions += todo.reduce((a, s) => a + s.questions.length, 0); continue; }
        try {
          let nextIdx = (items.at(-1)?.orderIndex ?? -1) + 1;
          const createdIds: string[] = [];
          for (const s of todo) {
            await importPractice(actor.id, les.id, { title: s.title, passages: [], questions: s.questions } as never, nextIdx, ".");
            const created = await prisma.contentItem.findFirst({ where: { lessonId: les.id, orderIndex: nextIdx }, select: { id: true } });
            if (!created) throw new Error("không thấy khối vừa tạo");
            createdIds.push(created.id);
            log.push({ key: `${n}|${r}|${kind}|${s.prefix}`, lessonId: les.id, contentItemId: created.id });
            writeFileSync(logFile!, JSON.stringify(log, null, 1));
            stat.practices++;
            stat.questions += s.questions.length;
            nextIdx++;
          }
          if (practices.length > 0) {
            const acts = await prisma.lessonActivity.findMany({ where: { lessonId: les.id }, orderBy: { orderIndex: "asc" }, select: { id: true, contentItemId: true } });
            const mine = createdIds.map((cid) => acts.find((a) => a.contentItemId === cid)!);
            const rest = acts.filter((a) => !mine.some((m) => m.id === a.id));
            const anchor = rest.findIndex((a) => a.contentItemId === practices.at(-1)!.id);
            rest.splice(anchor + 1, 0, ...mine);
            await reorderLessonActivities(actor.id, les.id, rest.map((a) => a.id));
          }
        } catch (err) {
          stat.failed++;
          console.error("lỗi", n, r, kind, String((err as Error).message).split("\n").slice(0, 3).join(" "));
        }
      }
    }
  }
  console.log(stat, dry ? "DRY-RUN: chưa ghi." : `nhật ký: ${logFile}`);
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
