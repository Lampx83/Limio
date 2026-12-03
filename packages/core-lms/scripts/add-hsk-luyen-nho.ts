/**
 * Thêm khối "Luyện nhỏ" (bài luyện ngữ pháp: 3 câu điền chỗ trống + 1 câu chọn đáp án) vào các bài khoá hsk-2,3,5..9-goc
 * (không đụng HSK 1 và HSK 4). Khối đứng NGAY TRƯỚC bài luyện đầu tiên của bài, như HSK 4.
 * Dữ liệu vào do công cụ ngoài repo tạo và đã kiểm (số âm tiết, chữ ngoài trình độ, chỗ trống xuất hiện đúng một lần):
 *   { "<khoá>|<chủ đề>|<bài>": { "bai": "<tiêu đề bài>", "title": "Luyện nhỏ · …", "gap": [{zh,blank,py,end,vi,note}×3], "mcq": {hoi,dung,sai[3],giai_thich} } }
 *   tsx scripts/add-hsk-luyen-nho.ts <luyen-nho.json> <tệp nhật ký> <email chủ> [--dry-run] [--only=<khoá>|<chủ đề>|<bài>]
 * Idempotent: bài đã có khối bài luyện tên "Luyện nhỏ · …" thì bỏ qua. Chỉ thêm hàng mới nên "sao lưu" là nhật ký id vừa tạo
 * (xoá các khối này là hoàn tác). Không đọc cột `type` của khối khác ngoài việc nhận ra bài luyện.
 */
import { readFileSync, writeFileSync } from "node:fs";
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

type Gap = { zh: string; blank: string; py: string; end: string; vi: string; note: string; alt?: string[] };
type Entry = { bai: string; title: string; gap: Gap[]; mcq: { hoi: string; dung: string; sai: string[]; giai_thich: string } };
const data = JSON.parse(readFileSync(file, "utf8")) as Record<string, Entry>;

/** Từ gần nghĩa dùng thay nhau được trong chỗ trống: chấp nhận cả nhóm để không chấm sai câu đúng. */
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

function buildSpec(key: string, e: Entry) {
  const gaps = e.gap.map((g) => {
    const i = g.zh.indexOf(g.blank);
    const prompt = `${g.zh.slice(0, i)}____${g.zh.slice(i + g.blank.length)}${g.end}（${g.vi.trim()}）`;
    const syl = g.py.trim().split(/\s+/);
    const reading = [...syl.slice(0, i), "____", ...syl.slice(i + g.blank.length)].join(" ") + g.end;
    return {
      type: "gap_fill" as const,
      prompt,
      blanks: [[...accepted(g.blank), ...(g.alt ?? []).filter((x) => x !== g.blank)]],
      explanation: `Điền ${g.blank}: ${g.note.trim()} Câu đầy đủ: ${g.zh}${g.end} (${g.vi.trim()})`,
      promptReading: reading,
      promptTranslation: g.vi.trim(),
    };
  });
  const opts = [{ label: `${e.mcq.dung}。`, isCorrect: true }, ...e.mcq.sai.map((s) => ({ label: `${s}。`, isCorrect: false }))];
  // Xáo vị trí đáp án đúng theo khoá bài để không lúc nào cũng đứng đầu (xác định, chạy lại ra cùng kết quả).
  const k = hash(key) % 4;
  const shuffled = [...opts.slice(1)];
  shuffled.splice(k, 0, opts[0]!);
  const mcq = { type: "mcq" as const, prompt: e.mcq.hoi.trim(), options: shuffled, explanation: e.mcq.giai_thich.trim() };
  return { title: e.title, passages: [], questions: [...gaps, mcq] };
}

async function main() {
  const actor = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!actor) throw new Error("không có người dùng " + email);
  if (rollback) {
    // Hoàn tác: xoá các khối trong nhật ký (đề ẩn đi theo khối).
    const prev = JSON.parse(readFileSync(logFile!, "utf8")) as { contentItemId: string }[];
    for (const r of prev) await deleteContentItem(actor.id, r.contentItemId);
    console.log(`đã xoá ${prev.length} khối theo nhật ký ${logFile}`);
    await prisma.$disconnect();
    return;
  }
  const log: { key: string; lessonId: string; contentItemId: string }[] = [];
  const stat = { added: 0, already: 0, badTitle: 0, noLesson: 0, failed: 0 };
  const courses = [...new Set(Object.keys(data).map((k) => Number(k.split("|")[0])))].filter((n) => n !== 1 && n !== 4);
  for (const n of courses) {
    const course = await prisma.course.findUnique({ where: { slug: `hsk-${n}-goc` }, select: { id: true } });
    if (!course) continue;
    const mods = await prisma.module.findMany({
      where: { courseId: course.id },
      orderBy: { orderIndex: "asc" },
      select: { lessons: { orderBy: { orderIndex: "asc" }, select: { id: true, title: true } } },
    });
    for (let mo = 0; mo < mods.length; mo++) {
      for (let lo = 0; lo < mods[mo]!.lessons.length; lo++) {
        const key = `${n}|${mo}|${lo}`;
        const e = data[key];
        if (!e || (only && only !== key)) continue;
        const les = mods[mo]!.lessons[lo]!;
        if (les.title !== e.bai) { stat.badTitle++; console.error("tiêu đề lệch", key); continue; }
        const items = await prisma.contentItem.findMany({ where: { lessonId: les.id }, orderBy: { orderIndex: "asc" }, select: { id: true, type: true, payload: true, orderIndex: true } });
        const practices = items.filter((it) => it.type === "exam_practice");
        if (practices.some((p) => String((p.payload as { title?: string } | null)?.title ?? "").startsWith("Luyện nhỏ"))) { stat.already++; continue; }
        if (dry) { stat.added++; continue; }
        try {
          const spec = buildSpec(key, e);
          const nextIdx = (items.at(-1)?.orderIndex ?? -1) + 1;
          await importPractice(actor.id, les.id, spec as never, nextIdx, ".");
          const created = await prisma.contentItem.findFirst({ where: { lessonId: les.id, orderIndex: nextIdx }, select: { id: true } });
          if (!created) throw new Error("không thấy khối vừa tạo");
          if (practices.length > 0) {
            const acts = await prisma.lessonActivity.findMany({ where: { lessonId: les.id }, orderBy: { orderIndex: "asc" }, select: { id: true, contentItemId: true } });
            const mine = acts.find((a) => a.contentItemId === created.id)!;
            const first = acts.find((a) => a.contentItemId === practices[0]!.id)!;
            const rest = acts.filter((a) => a.id !== mine.id);
            const at = rest.findIndex((a) => a.id === first.id);
            rest.splice(at, 0, mine);
            await reorderLessonActivities(actor.id, les.id, rest.map((a) => a.id));
          }
          log.push({ key, lessonId: les.id, contentItemId: created.id });
          stat.added++;
        } catch (err) {
          stat.failed++;
          console.error("lỗi", key, String((err as Error).message).split("\n").slice(0, 3).join(" "));
        }
        writeFileSync(logFile!, JSON.stringify(log, null, 1));
      }
    }
  }
  console.log(stat, dry ? "DRY-RUN: chưa ghi." : `nhật ký: ${logFile}`);
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
