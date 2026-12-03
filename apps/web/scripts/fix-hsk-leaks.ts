/**
 * Dọn chữ rò rỉ trong các khoá HSK (trừ HSK 4 — không đụng):
 *   1) câu "Mỗi người có vài dòng giới thiệu: … Họ nói tiếng Trung đời thường…" (lời nhắc của người soạn lọt vào bài mở đầu) → câu hướng dẫn cho học viên;
 *   2) "（hook）" lọt vào lượt thoại (chữ Hán + phiên âm);
 *   3) tên Latin (Mai, Cường, Hà, Q, Y) trong lời thoại tiếng Trung → tên Hán (阮梅, 方强, 唐河, 方强, 林雨) cả chữ lẫn phiên âm.
 *   tsx scripts/fix-hsk-leaks.ts <thư mục sao lưu> [--dry-run]
 * Idempotent. Không đọc cột `type`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const dir = process.argv[2];
const dry = process.argv.includes("--dry-run");
if (!dir) throw new Error("Thiếu thư mục sao lưu");

const SLUGS = [1, 2, 3, 5, 6, 7, 8, 9].map((n) => `hsk-${n}-goc`);
const INTRO_RE = /Mỗi người có vài dòng giới thiệu:[^.]*\.(?: Họ nói tiếng Trung đời thường[^.]*\.)?/g;
const INTRO_TO = "Hãy làm quen với họ trước khi vào bài khoá.";

const NAMES: Record<string, { han: string; py: string }> = {
  "Mai ơi": { han: "阮梅", py: "Ruǎn Méi" },
  Mai: { han: "阮梅", py: "Ruǎn Méi" },
  "Cường": { han: "方强", py: "Fāng Qiáng" },
  "Hà": { han: "唐河", py: "Táng Hé" },
  Q: { han: "方强", py: "Fāng Qiáng" },
  Y: { han: "林雨", py: "Lín Yǔ" },
};
// Tên Latin đứng riêng (không dính chữ cái Latin khác); không đụng U盘 hay chữ Việt trong ngoặc kép.
const NAME_RE = /(?<![A-Za-zÀ-ỹ])(Mai ơi|Mai|Cường|Hà|Q|Y)(?![A-Za-zÀ-ỹ])/g;
const NAME_TXT = / ?(?<![A-Za-zÀ-ỹ])(Mai ơi|Mai|Cường|Hà|Q|Y)(?![A-Za-zÀ-ỹ]) ?/g;
const HOOK_RE = /[（(]hook[）)]\s*/g;
const HOOK_T = /[（(]hook[）)]/;
const NAME_T = /(?<![A-Za-zÀ-ỹ])(Mai ơi|Mai|Cường|Hà|Q|Y)(?![A-Za-zÀ-ỹ])/;
const INTRO_T = /vài dòng giới thiệu/;

async function main() {
  mkdirSync(dir!, { recursive: true });
  const backups: any[] = [];
  const writes: { id: string; payload: any }[] = [];
  const stat: Record<string, number> = { intro: 0, hook: 0, names: 0 };
  const samples: string[] = [];

  for (const slug of SLUGS) {
    const course = await prisma.course.findUnique({ where: { slug }, select: { id: true } });
    if (!course) continue;
    const items = await prisma.contentItem.findMany({
      where: { lesson: { module: { courseId: course.id } } },
      select: { id: true, payload: true },
    });
    for (const it of items) {
      const p: any = it.payload;
      if (!p || typeof p !== "object") continue;
      let changed = false;
      const np: any = JSON.parse(JSON.stringify(p));
      if (typeof np.html === "string" && INTRO_T.test(np.html)) {
        INTRO_RE.lastIndex = 0;
        np.html = np.html.replace(INTRO_RE, INTRO_TO);
        stat.intro++;
        changed = true;
      }
      INTRO_RE.lastIndex = 0;
      if (Array.isArray(np.turns)) {
        for (const t of np.turns) {
          if (HOOK_T.test(t.text ?? "") || HOOK_T.test(t.reading ?? "")) {
            HOOK_RE.lastIndex = 0;
            t.text = String(t.text).replace(HOOK_RE, "");
            t.reading = String(t.reading ?? "").replace(HOOK_RE, "");
            stat.hook++;
            changed = true;
          }
          HOOK_RE.lastIndex = 0;
          if (NAME_T.test(t.text ?? "")) {
            NAME_RE.lastIndex = 0;
            const before = t.text;
            t.text = String(t.text).replace(NAME_TXT, (_m: string, n: string) => NAMES[n]!.han);
            if (typeof t.reading === "string") t.reading = t.reading.replace(NAME_RE, (m: string) => NAMES[m]!.py);
            // phiên âm đứng sát dấu câu ("Mai， nǐ") giữ nguyên khoảng trắng như cũ
            stat.names++;
            changed = true;
            if (samples.length < 8) samples.push(`${slug}: ${before} → ${t.text}`);
          }
          NAME_RE.lastIndex = 0;
        }
      }
      if (changed) {
        backups.push({ id: it.id, slug, payload: p });
        writes.push({ id: it.id, payload: np });
      }
    }
  }
  console.log(stat, "khối ghi:", writes.length);
  samples.forEach((s) => console.log("  ", s));
  if (dry) console.log("DRY-RUN: chưa ghi.");
  else {
    writeFileSync(`${dir}/backup-${Date.now()}.json`, JSON.stringify(backups));
    let failed = 0;
    for (const w of writes) {
      for (let a = 1; a <= 4; a++) {
        try { await prisma.contentItem.update({ where: { id: w.id }, data: { payload: w.payload }, select: { id: true } }); break; }
        catch (e: any) { if (a === 4) { failed++; console.error("lỗi ghi", w.id, String(e.message).split("\n").slice(-3).join(" ")); } else await new Promise((r) => setTimeout(r, 1500 * a)); }
      }
    }
    if (failed) console.log(`CÒN ${failed} khối chưa ghi — chạy lại script.`);
    console.log(`Đã ghi ${writes.length} khối; sao lưu trong ${dir}`);
  }
  await prisma.$disconnect();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
