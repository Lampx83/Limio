/**
 * Dọn tiêu đề thừa/trống quanh khối "Luyện tập" của 9 khoá HSK (hsk-1..9-goc).
 *
 * Trang bài học gom MỌI khối Bài luyện của bài thành một khối nhiều tab đặt cuối bài, dưới tiêu đề "Luyện tập" do hệ thống tự thêm. Hệ quả:
 *   1) bài có sẵn `<h2 id="muc-luyen-tap">` trong nội dung bị HAI tiêu đề Luyện tập liền nhau (06 và 07);
 *   2) tiêu đề mục mà bài tập của nó bị kéo xuống khối cuối (Ôn từ / Đọc / Viết của bài tổng hợp…) hiện ra trống.
 * Script bỏ các thẻ <h2> đó (giữ nguyên mọi nội dung khác). Khối chữ nào rỗng sau khi bỏ thì ẩn (isHidden), không xoá.
 *
 *   tsx scripts/fix-hsk-practice-headings.ts <thư mục sao lưu> [--dry-run]
 *
 * Idempotent. Không đọc cột `type`: khối bài luyện nhận diện bằng payload chỉ có `title`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const dir = process.argv[2];
const dry = process.argv.includes("--dry-run");
if (!dir) throw new Error("Thiếu thư mục sao lưu");

type Tok =
  | { k: "h"; id: string; lvl: number; item: string; s: number; e: number }
  | { k: "t"; n: number; text: string }
  | { k: "p" }
  | { k: "c" };

const H2 = /<h([23]) id="(muc-[^"]+)"[^>]*>[\s\S]*?<\/h\1>/g;
const isH3 = (t: any) => t.k === "h" && t.lvl === 3;
const plain = (h: string) => h.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
const kindOf = (p: any): "html" | "practice" | "other" => {
  if (!p || typeof p !== "object") return "other";
  if (typeof p.html === "string") return "html";
  if ("items" in p || "turns" in p || "url" in p) return "other";
  return Object.keys(p).every((k) => k === "title") ? "practice" : "other";
};

async function main() {
  mkdirSync(dir!, { recursive: true });
  const slugs = Array.from({ length: 9 }, (_, i) => `hsk-${i + 1}-goc`);
  const summary: string[] = [];
  const leftover = new Map<string, number>();
  const byId = new Map<string, number>();
  const backups: any[] = [];
  const writes: { id: string; payload: any; hide: boolean }[] = [];

  for (const slug of slugs) {
    const course = await prisma.course.findUnique({ where: { slug }, select: { id: true } });
    if (!course) continue;
    const lessons = await prisma.lesson.findMany({
      where: { module: { courseId: course.id } },
      select: { id: true, title: true, contentItems: { where: { isHidden: false }, select: { id: true, payload: true, orderIndex: true }, orderBy: { orderIndex: "asc" } } },
    });
    let dupRemoved = 0, emptyRemoved = 0, hidden = 0, lessonsTouched = 0;
    for (const les of lessons) {
      const items = les.contentItems;
      const toks: Tok[] = [];
      for (const it of items) {
        const kd = kindOf(it.payload);
        if (kd === "practice") toks.push({ k: "p" });
        else if (kd === "html") {
          const h = (it.payload as any).html as string;
          let pos = 0;
          for (const m of h.matchAll(H2)) {
            const pre = plain(h.slice(pos, m.index!));
            if (pre) toks.push({ k: "t", n: pre.length, text: pre });
            toks.push({ k: "h", id: m[2]!, lvl: Number(m[1]), item: it.id, s: m.index!, e: m.index! + m[0].length });
            pos = m.index! + m[0].length;
          }
          const tail = plain(h.slice(pos));
          if (tail) toks.push({ k: "t", n: tail.length, text: tail });
        } else toks.push({ k: "c" });
      }
      if (!toks.some((t) => t.k === "p")) continue; // bài không có bài luyện: giữ nguyên
      const remove = new Map<string, { s: number; e: number; why: string }[]>();
      const mark = (t: Extract<Tok, { k: "h" }>, why: string) => {
        remove.set(t.item, [...(remove.get(t.item) ?? []), { s: t.s, e: t.e, why }]);
      };
      // Lặp tới khi hết thay đổi: bỏ tiêu đề con (h3) trống trước thì tiêu đề cha (h2) mới thành trống.
      const gone = new Set<number>();
      for (let changed = true; changed; ) {
        changed = false;
        for (let i = 0; i < toks.length; i++) {
          const t = toks[i]!;
          if (t.k !== "h" || gone.has(i)) continue;
          const seg: Tok[] = [];
          for (let j = i + 1; j < toks.length; j++) {
            const x = toks[j]!;
            if (x.k === "h") {
              // dừng ở tiêu đề kế tiếp (dù đã đánh dấu bỏ), trừ khi đó là tiêu đề con (h3) của mục h2 này
              if (isH3(x) && !isH3(t)) continue;
              break;
            }
            if (x.k !== "h") seg.push(x);
          }
          if (t.id === "muc-luyen-tap") {
            gone.add(i);
            mark(t, "dup");
            dupRemoved++;
            changed = true;
          } else if (seg.some((x) => x.k === "p") && seg.every((x) => x.k === "p" || (x.k === "t" && x.n < 300))) {
            gone.add(i);
            mark(t, "empty");
            byId.set(slug + " " + t.id, (byId.get(slug + " " + t.id) ?? 0) + 1);
            emptyRemoved++;
            changed = true;
            for (const x of seg) if (x.k === "t") leftover.set(x.text.slice(0, 80), (leftover.get(x.text.slice(0, 80)) ?? 0) + 1);
          }
        }
      }
      if (remove.size === 0) continue;
      lessonsTouched++;
      for (const it of items) {
        const rm = remove.get(it.id);
        if (!rm) continue;
        let h = (it.payload as any).html as string;
        for (const r of [...rm].sort((a, b) => b.s - a.s)) {
          let e = r.e;
          // Câu dẫn ngắn ngay sau tiêu đề trống ("Đọc đoạn văn rồi trả lời câu hỏi.") thừa vì tab bài tập đã nói rõ.
          if (r.why === "empty") {
            const pm = /^<p\b[^>]*>([\s\S]*?)<\/p>/.exec(h.slice(e));
            if (pm && plain(pm[1]!).length < 60) e += pm[0].length;
          }
          h = h.slice(0, r.s) + h.slice(e);
        }
        const hide = plain(h) === "" && !/<(img|video|iframe|table)\b/i.test(h);
        if (hide) hidden++;
        backups.push({ id: it.id, lesson: les.title, payload: it.payload });
        writes.push({ id: it.id, payload: { ...(it.payload as any), html: h }, hide });
      }
    }
    summary.push(`${slug}: bài sửa ${lessonsTouched} | bỏ tiêu đề Luyện tập thừa ${dupRemoved} | bỏ tiêu đề trống ${emptyRemoved} | khối chữ rỗng được ẩn ${hidden}`);
  }
  console.log(summary.join("\n"));
  console.log("Chữ còn lại sau tiêu đề trống (giữ nguyên):");
  [...leftover].sort((a, b) => b[1] - a[1]).slice(0, 15).forEach(([t, n]) => console.log(`  ${n}× ${t}`));
  if (process.argv.includes("--ids")) [...byId].sort().forEach(([k, n]) => console.log(`  ${n}× ${k}`));
  console.log(`Tổng khối chữ sẽ ghi: ${writes.length}`);
  if (dry) {
    console.log("DRY-RUN: chưa ghi gì.");
  } else {
    writeFileSync(`${dir}/backup.json`, JSON.stringify(backups));
    for (const w of writes) {
      await prisma.contentItem.update({ where: { id: w.id }, data: { payload: w.payload, ...(w.hide ? { isHidden: true } : {}) } });
    }
    console.log(`Đã ghi ${writes.length} khối; sao lưu ở ${dir}/backup.json`);
  }
  await prisma.$disconnect();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
