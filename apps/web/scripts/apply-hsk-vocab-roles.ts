/**
 * Phân vai từ vựng kiểu HSK 4 cho hsk-2,3,5..9-goc (KHÔNG đụng HSK 4 và HSK 1):
 *   1) ghi chú thẻ từ: mở đầu bằng "Từ chủ động." hoặc "Từ nhận biết." rồi `Hán–Việt "…".` (nếu có), giữ nguyên ghi chú cũ;
 *   2) mục tiêu bài: "Hiểu và dùng N từ mới: …" → "Hiểu N từ mới của bài, trong đó dùng được K từ chủ động như …";
 *   3) tổng kết bài: "Từ vựng: N từ của bài khoá." → "Từ cần dùng được: … Từ cần nhận biết: …".
 * Dữ liệu vào do công cụ ngoài repo tạo: roles.json (khoá "<khoá>|<chủ đề>|<bài>" → {title, active[]}) và hv.json (từ → Hán–Việt).
 *   tsx scripts/apply-hsk-vocab-roles.ts <roles.json> <hv.json> <thư mục sao lưu> [--dry-run]
 * Idempotent: thẻ đã có tiền tố, mục tiêu/tổng kết đã đổi thì bỏ qua. Không đọc cột `type`.
 * Bài "Khởi động" (mục tiêu "Nhận ra N từ") thì mọi thẻ là "Từ nhận biết".
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const [rolesFile, hvFile, dir] = [process.argv[2], process.argv[3], process.argv[4]];
const dry = process.argv.includes("--dry-run");
if (!rolesFile || !hvFile || !dir) throw new Error("Cần <roles.json> <hv.json> <thư mục sao lưu>");
const roles = JSON.parse(readFileSync(rolesFile, "utf8")) as Record<string, { title: string; active: string[] }>;
const hv = JSON.parse(readFileSync(hvFile, "utf8")) as Record<string, string>;

const COURSES = [2, 3, 5, 6, 7, 8, 9];
const PREFIX = /^\s*(Từ chủ động\.|Từ nhận biết\.|\(?Từ chủ động\.|\(?Từ nhận biết\.)/;
const SPAN = (t: string) => `<span style="font-size:1.3em">${t}</span>`;
const tok = (term: string, reading?: string) => (reading && reading.trim() ? `{{${SPAN(term)}^${reading.trim()}}}` : SPAN(term));
const plain = (h: string) => h.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
const LI = /<li\b[^>]*>([\s\S]*?)<\/li>/g;

type Card = { term: string; reading?: string; note?: string };

function rewriteLis(html: string, label: string, fn: (text: string, inner: string) => string | null): { html: string; n: number } {
  const at = html.indexOf(label);
  if (at < 0) return { html, n: 0 };
  let n = 0;
  const head = html.slice(0, at);
  const tail = html.slice(at).replace(LI, (m, inner: string) => {
    const r = fn(plain(inner), inner);
    if (r === null) return m;
    n++;
    return m.replace(inner, r);
  });
  return { html: head + tail, n };
}

async function main() {
  mkdirSync(dir!, { recursive: true });
  const backups: any[] = [];
  const writes: { id: string; payload: any }[] = [];
  const stat = { lessons: 0, cardsActive: 0, cardsRecog: 0, withHv: 0, goals: 0, sums: 0, skippedTitle: 0, noKey: 0 };
  const samples: string[] = [];

  for (const n of COURSES) {
    const course = await prisma.course.findUnique({ where: { slug: `hsk-${n}-goc` }, select: { id: true } });
    if (!course) continue;
    const mods = await prisma.module.findMany({
      where: { courseId: course.id },
      orderBy: { orderIndex: "asc" },
      select: {
        lessons: {
          orderBy: { orderIndex: "asc" },
          select: { id: true, title: true, contentItems: { where: { isHidden: false }, orderBy: { orderIndex: "asc" }, select: { id: true, payload: true } } },
        },
      },
    });
    mods.forEach((m, mo) =>
      m.lessons.forEach((les, lo) => {
        const key = `${n}|${mo}|${lo}`;
        const role = roles[key];
        if (!role) { stat.noKey++; return; }
        if (role.title !== les.title) { stat.skippedTitle++; console.error(`bỏ qua ${key}: tiêu đề lệch (${role.title} ≠ ${les.title})`); return; }
        const active = new Set(role.active);
        const starter = les.contentItems.some((it) => typeof (it.payload as any)?.html === "string" && /Nhận ra \d+ từ/.test(plain((it.payload as any).html)));
        let lessonTouched = false;
        let cards: Card[] = [];
        for (const it of les.contentItems) if (Array.isArray((it.payload as any)?.items)) cards = cards.concat((it.payload as any).items);
        const activeCards = cards.filter((c) => active.has(c.term));
        const recogCards = cards.filter((c) => !active.has(c.term));
        for (const it of les.contentItems) {
          const p: any = it.payload;
          if (!p || typeof p !== "object") continue;
          const np: any = JSON.parse(JSON.stringify(p));
          let changed = false;
          if (Array.isArray(np.items)) {
            for (const c of np.items as Card[]) {
              if (PREFIX.test(c.note ?? "")) continue;
              const isActive = !starter && active.has(c.term);
              const h = hv[c.term];
              const old = (c.note ?? "").trim();
              const parts = [isActive ? "Từ chủ động." : "Từ nhận biết."];
              if (h && !/Hán–Việt/.test(old)) { parts.push(`Hán–Việt "${h}".`); stat.withHv++; }
              if (old) parts.push(old);
              c.note = parts.join(" ");
              if (isActive) stat.cardsActive++; else stat.cardsRecog++;
              changed = true;
              if (samples.length < 6) samples.push(`${key} ${c.term}: ${c.note}`);
            }
          }
          if (typeof np.html === "string" && !starter) {
            if (np.html.includes("Mục tiêu bài học")) {
              const r = rewriteLis(np.html, "Mục tiêu bài học", (t) => {
                const m = /^Hiểu và dùng (\d+) từ mới/.exec(t);
                if (!m || activeCards.length === 0) return null;
                const show = activeCards.slice(0, 6).map((c) => tok(c.term, c.reading)).join(", ");
                return `Hiểu ${cards.length} từ mới của bài, trong đó dùng được ${activeCards.length} từ chủ động như ${show}.`;
              });
              if (r.n) { np.html = r.html; stat.goals += r.n; changed = true; if (samples.length < 8) samples.push(`${key} goal ok`); }
            }
            if (np.html.includes("Tổng kết bài học")) {
              const r = rewriteLis(np.html, "Tổng kết bài học", (t) => {
                if (!/^Từ vựng: \d+ từ của bài khoá\.?$/.test(t)) return null;
                const list = (cs: Card[]) => cs.map((c) => tok(c.term, c.reading)).join(", ");
                const parts = [];
                if (activeCards.length) parts.push(`Từ cần dùng được: ${list(activeCards)}.`);
                if (recogCards.length) parts.push(`Từ cần nhận biết: ${list(recogCards)}.`);
                return parts.length ? parts.join(" ") : null;
              });
              if (r.n) { np.html = r.html; stat.sums += r.n; changed = true; }
            }
          }
          if (changed) { backups.push({ id: it.id, key, payload: p }); writes.push({ id: it.id, payload: np }); lessonTouched = true; }
        }
        if (lessonTouched) stat.lessons++;
      }),
    );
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
main().catch((e) => { console.error(e); process.exit(1); });
