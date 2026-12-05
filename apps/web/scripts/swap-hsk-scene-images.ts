/**
 * Thay ảnh cảnh bài khoá HSK 6–9 đã gắn bằng bản mới (đổi đúng `src` của ảnh đã chèn, không đổi gì khác trong khối).
 *
 *   tsx --env-file=<env tạm> scripts/swap-hsk-scene-images.ts --level N --base <hsk69-images> [--apply | --restore]
 *
 * Mặc định CHẠY THỬ. Ảnh cũ trong khối = <img> có src `/api/lesson-media/images/…` KHÔNG có trong HTML gốc trước khi
 * gắn (backup-hN.json của lần gắn đầu); mỗi khối phải có đúng một ảnh như vậy, nếu không thì dừng và không ghi gì.
 * Bản mới: <base>/web-nhat/h<N>-<key>.webp. Sao lưu HTML hiện tại ở <base>/backup-swap-h<N>.json (không đè bản cũ);
 * `--restore` ghi lại đúng HTML đó. Tệp ảnh cũ trong kho KHÔNG bị xoá. Idempotent qua <base>/swap-map-h<N>.json.
 * Chỉ $queryRaw/$executeRaw (prod có enum ContentType mới hơn client dev). Chỉ nhận cấp 6–9.
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { storageFor } from "../src/lib/storage";
import { lessonImageKey } from "../src/lib/storage-keys";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const SRC = /<img\b[^>]*?\ssrc="(\/api\/lesson-media\/images\/[^"]+)"/g;
const srcs = (html: string) => [...html.matchAll(SRC)].map((m) => m[1]!);

async function main() {
  const level = Number(arg("level"));
  const base = arg("base");
  const apply = process.argv.includes("--apply");
  const restore = process.argv.includes("--restore");
  if (![6, 7, 8, 9].includes(level) || !base) throw new Error("usage: --level 6..9 --base <dir> [--apply|--restore]");
  const orig: { cid: string; key: string; html: string }[] = JSON.parse(readFileSync(join(base, `backup-h${level}.json`), "utf8"));
  const bakFile = join(base, `backup-swap-h${level}.json`);
  const mapFile = join(base, `swap-map-h${level}.json`);
  const bak: Record<string, string> = existsSync(bakFile) ? JSON.parse(readFileSync(bakFile, "utf8")) : {};
  const map: Record<string, string> = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, "utf8")) : {};

  // Một khối có thể nhận nhiều ảnh → gom theo khối.
  const byCid = new Map<string, { keys: string[]; origHtml: string }>();
  for (const o of orig) {
    const e = byCid.get(o.cid);
    if (e) e.keys.push(o.key);
    else byCid.set(o.cid, { keys: [o.key], origHtml: o.html });
  }

  const plan: { cid: string; cur: string; next: string; n: number }[] = [];
  const problems: string[] = [];
  let already = 0;
  for (const [cid, e] of byCid) {
    const rows = await prisma.$queryRaw<{ html: string; slug: string; type: string }[]>`
      select ci.payload->>'html' as html, c.slug, ci.type::text as type
      from "ContentItem" ci join "Lesson" l on l.id = ci."lessonId" join "Module" mo on mo.id = l."moduleId" join "Course" c on c.id = mo."courseId"
      where ci.id = ${cid}`;
    const row = rows[0];
    if (!row || row.slug !== `hsk-${level}-goc` || row.type !== "richtext") { problems.push(`${cid}: không phải richtext của hsk-${level}-goc`); continue; }
    if (restore) { if (bak[cid]) plan.push({ cid, cur: row.html, next: bak[cid]!, n: e.keys.length }); continue; }
    if (e.keys.every((k) => map[k] && row.html.includes(map[k]!))) { already += e.keys.length; continue; }
    const had = new Set(srcs(e.origHtml));
    const added = srcs(row.html).filter((s) => !had.has(s));
    if (added.length !== e.keys.length) { problems.push(`${cid} (${e.keys.join(",")}): thấy ${added.length} ảnh đã chèn, cần ${e.keys.length}`); continue; }
    for (const k of e.keys) if (!existsSync(join(base, "web-nhat", `h${level}-${k}.webp`))) problems.push(`thiếu ảnh mới h${level}-${k}.webp`);
    plan.push({ cid, cur: row.html, next: row.html, n: e.keys.length });
    const p = plan[plan.length - 1]!;
    for (const [i, k] of e.keys.entries()) {
      let url = map[k];
      if (!url) {
        if (!apply) url = `/dry-run/h${level}-${k}.webp`;
        else if (problems.length === 0) {
          const now = new Date();
          const filename = `hskscene-${now.getTime()}-${randomBytes(8).toString("hex")}.webp`;
          const key = lessonImageKey(now, filename);
          await storageFor(key).put(key.key, readFileSync(join(base, "web-nhat", `h${level}-${k}.webp`)), "image/webp");
          url = `/api/lesson-media/images/${filename}`;
          map[k] = url;
          writeFileSync(mapFile, JSON.stringify(map, null, 2));
        } else url = added[i]!;
      }
      p.next = p.next.replace(`"${added[i]}"`, `"${url}"`);
    }
  }

  console.log(`HSK ${level}: ${byCid.size} khối, ${orig.length} ảnh; sẽ đổi ${plan.reduce((s, p) => s + p.n, 0)} ảnh trong ${plan.length} khối; đã đổi từ trước ${already}; vấn đề ${problems.length}`);
  for (const p of problems.slice(0, 10)) console.log("  ! " + p);
  if (problems.length) { process.exitCode = 2; return; }
  if (!apply && !restore) { console.log("Chạy thử — chưa ghi gì."); return; }
  for (const p of plan) {
    if (apply && !bak[p.cid]) { bak[p.cid] = p.cur; writeFileSync(bakFile, JSON.stringify(bak)); }
    await prisma.$executeRaw`update "ContentItem" set payload = jsonb_set(payload, '{html}', to_jsonb(${p.next}::text)) where id = ${p.cid}`;
  }
  console.log(`${restore ? "đã hoàn tác" : "đã ghi"} ${plan.length} khối`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
