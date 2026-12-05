/**
 * Đưa MỘT bài English Idioms đã có ảnh sang bố cục «video mở bài» (chạy trong container idiom-attach trên server):
 *
 *   npx tsx scripts/content/english-idioms/lesson-layout.ts --lesson "Bài 1 ·" --video f.mp4 --vtt f.vtt \
 *       --video-title "Video mở bài: 4 thành ngữ về món ăn" --seconds 27 --backup <thư mục> [--dry-run]
 *
 * 1. Video đầu bài → video mở bài (4 thành ngữ, không giải nghĩa). Tệp cũ vẫn nằm trong kho.
 * 2. Mục «Đoán trước»: đoán nhanh nối 4 thành ngữ với 4 nghĩa, bấm được (data-match), không tính điểm. Mục «Ôn nhanh»: mời xem lại video mở bài.
 * 3. Bài luyện tập mới: 4 câu đúng/sai đổi thành 4 câu nhìn tranh. Bài cũ chỉ ẨN (giữ lượt làm), không xoá.
 * 4. --idiom-videos <thư mục> --watch-prefix bai001: Video nhà Rosie thay tranh ở từng mục thành ngữ. Thư mục có <khoá>.mp4, .vtt, .jpg (ảnh bìa)
 *    với khoá bai001a…d theo thứ tự mục. Video đánh dấu data-watch-key nên phải xem đủ cả bốn mới hoàn thành bài; tranh cũ vẫn dùng ở bài tập
 *    (giữ đường dẫn trong data-picture). Mục chưa có tệp .mp4 thì giữ nguyên, chạy lại sau để gắn nốt; chạy lại thì thay video đang có.
 * 5. --idiom-pictures <thư mục> --watch-prefix bai001: <khoá>.jpg (mô tả trong alt.json) là hình của dàn nhân vật, thay tranh vẽ ở từng mục; tranh vẽ chuyển
 *    sang data-picture và vẫn dùng ở bài tập.
 * 6. --poster <tệp.jpg>: ảnh bìa của video đầu bài (kèm --video, hoặc đứng một mình để gắn cho video đang có).
 * Chạy lại được: chỉ thay video (khi đã chọn khuôn khác; bỏ --video thì giữ video cũ); phần chữ và bài tập đã đúng thì bỏ qua.
 * Nội dung trước khi sửa được chép ra <backup>/<bài>-<giờ>.json.
 */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { prisma } from "@feedbackme/db";
import { createQuestion, createQuiz, updateContentItem, updateQuiz } from "@feedbackme/core-lms";
import { storageFor } from "../../../src/lib/storage";
import { lessonImageKey, lessonTranscriptKey, lessonVideoKey } from "../../../src/lib/storage-keys";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const P = 'style="margin:.7rem 0;font-size:1.25rem;line-height:1.8"';
const LIST = 'style="margin:.7rem 0;padding-left:1.6rem;font-size:1.25rem;line-height:1.8"';
const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const GUESS = "Đoán nhanh:", REWATCH = "Xem lại video mở bài", MATCH = 'data-match="1"';
const WATCH_FIRST = "Xem video mở bài ở đầu trang: bốn hình, bốn cụm từ, chưa có lời giải.";

function must(value: string, re: RegExp, to: string, what: string): string {
  if (!re.test(value)) throw new Error(`không tìm thấy ${what}`);
  return value.replace(re, () => to);
}

async function main() {
  const prefix = arg("lesson"), video = arg("video"), vtt = arg("vtt"), title = arg("video-title"), backupDir = arg("backup");
  const seconds = Number(arg("seconds"));
  const dryRun = process.argv.includes("--dry-run");
  if (!prefix || !backupDir || (video && (!vtt || !title || !seconds))) throw new Error("thiếu tham số, xem đầu tệp");

  const lesson = await prisma.lesson.findFirstOrThrow({
    where: { title: { startsWith: prefix }, module: { course: { slug: "english-idioms" } } },
    select: { id: true, title: true, module: { select: { courseId: true } } },
  });
  const courseId = lesson.module.courseId;
  const owner = await prisma.courseInstructor.findFirstOrThrow({ where: { courseId, role: "owner" }, select: { userId: true } });
  const videos = await prisma.contentItem.findMany({ where: { lessonId: lesson.id, type: "video" }, orderBy: { orderIndex: "asc" } });
  const texts = await prisma.contentItem.findMany({ where: { lessonId: lesson.id, type: "richtext" }, orderBy: { orderIndex: "asc" } });
  const quizzes = await prisma.quiz.findMany({
    where: { lessonId: lesson.id, cuepointOnly: false },
    include: { questions: { orderBy: { orderIndex: "asc" }, include: { options: { orderBy: { orderIndex: "asc" } }, skillTags: true } } },
  });
  const html = (id: string) => (texts.find((t) => t.id === id)!.payload as { html: string }).html;
  const body = texts.find((t) => html(t.id).includes('id="muc-bon-thanh-ngu"'));
  const head = texts.find((t) => html(t.id).includes('aria-label="Mục tiêu bài học"'));
  if (videos.length !== 1 || !body || !head) throw new Error(`bài ${lesson.title}: cần đúng 1 video, khối mục tiêu và khối nội dung`);

  const main_ = html(body.id);
  // bốn thành ngữ theo thứ tự mục, kèm tranh đầu tiên của mục và nghĩa trong bảng Ôn nhanh
  const sections = main_.split(/(?=<h3 id="muc-\d-)/).slice(1);
  const review = main_.slice(main_.indexOf('id="muc-on-nhanh"'));
  const rows = [...review.matchAll(/<tr><td[^>]*><strong>(.*?)<\/strong><\/td><td[^>]*>(.*?)<\/td><\/tr>/g)];
  const idioms = sections.slice(0, 4).map((s) => {
    const name = unescape(/<h3[^>]*>\d\.\s*(.*?)<\/h3>/.exec(s)?.[1] ?? "");
    const image = (/data-picture="([^"]+)"/.exec(s) ?? /<img src="([^"]+)"/.exec(s))?.[1]; // data-picture giữ tranh vẽ khi mục đã đổi hình/video
    const meaning = unescape(rows.find((r) => unescape(r[1]!) === name)?.[2] ?? "");
    if (!name || !image || !meaning) throw new Error(`thiếu tên/tranh/nghĩa: "${name}"`);
    return { name, image, meaning };
  });
  if (idioms.length !== 4) throw new Error("bài không đủ 4 thành ngữ");

  mkdirSync(backupDir, { recursive: true });
  const backup = join(backupDir, `${lesson.id}-${Date.now()}.json`);
  writeFileSync(backup, JSON.stringify({ lesson, videos, texts, quizzes }, null, 1));
  console.log(`${lesson.title}${dryRun ? " (dry-run)" : ""} — bản cũ: ${backup}`);

  async function upload(file: string, kind: "video" | "transcript" | "image", mime: string): Promise<string> {
    if (dryRun) return `/dry-run/${file}`;
    const now = new Date();
    const filename = `${owner.userId}-${now.getTime()}-${randomBytes(8).toString("hex")}${extname(file).toLowerCase()}`;
    const key = { video: lessonVideoKey, transcript: lessonTranscriptKey, image: lessonImageKey }[kind](now, filename);
    await storageFor(key).put(key.key, readFileSync(file), mime);
    return `/api/lesson-media/${kind}s/${filename}`;
  }

  // 1. video mở bài
  const posterFile = arg("poster");
  const cover = posterFile ? { posterUrl: await upload(posterFile, "image", "image/jpeg") } : {};
  if (video) {
    const payload = { ...cover, url: await upload(video, "video", "video/mp4"), title, transcriptUrl: await upload(vtt!, "transcript", "text/vtt"), captionLang: "en", durationSec: Math.round(seconds) };
    console.log(`  video: ${(videos[0]!.payload as { url: string }).url}\n      → ${payload.url}`);
    if (!dryRun) await updateContentItem(owner.userId, videos[0]!.id, { payload });
  } else if (posterFile) {
    console.log(`  ảnh bìa video: ${cover.posterUrl}`);
    if (!dryRun) await updateContentItem(owner.userId, videos[0]!.id, { payload: { ...(videos[0]!.payload as object), ...cover } });
  } else console.log("  video: giữ nguyên");

  // 2. chữ trong bài
  let current = main_;
  if (!main_.includes(MATCH)) {
    const order = [1, 3, 0, 2]; // nghĩa A, B, C, D lấy của thành ngữ thứ mấy — không chữ nào trùng chỗ
    const list = (kind: "items" | "choices", ks: number[], text: (k: number) => string) =>
      `<ol ${kind === "choices" ? 'type="A" ' : ""}data-match-${kind}="1" ${LIST.replace("padding-left", `list-style:${kind === "choices" ? "upper-alpha" : "decimal"};padding-left`)}>${ks.map((k) => `<li data-key="m${k + 1}">${text(k)}</li>`).join("")}</ol>`;
    // Khối nối từ bấm được (lib/lessonMatch.ts); không chạy script thì vẫn là hai danh sách 1–4 và A–D.
    const guess =
      `<p ${P}><strong>${GUESS}</strong> nối mỗi cụm với một nghĩa rồi bấm Kiểm tra.</p>` +
      `<div ${MATCH}>${list("items", [0, 1, 2, 3], (k) => `<strong>${idioms[k]!.name}</strong>`)}${list("choices", order, (k) => idioms[k]!.meaning)}</div>` +
      `<p ${P}>Chưa cần đúng — đoán sai rồi mới thấy đáp án thường nhớ lâu hơn là đọc thẳng.</p>`;
    // thay phần giữa tiêu đề «Đoán trước» và tiêu đề «Bốn thành ngữ»
    const start = main_.indexOf("</h2>", main_.indexOf('id="muc-doan-truoc-1-phut"')) + 5;
    const end = main_.indexOf('<h2 id="muc-bon-thanh-ngu"');
    if (start < 5 || end < start) throw new Error("không thấy mục «Đoán trước»");
    let next = main_.slice(0, start) + guess + main_.slice(end);
    next = next.replace("so với bảng trên và với lựa chọn bạn đã ghi lúc đầu", "so với bảng trên và với lần đoán lúc đầu");
    console.log("  chữ: đoán nhanh nối từ bấm được");
    current = next;
    const goal = /Phân biệt câu dùng đúng và dùng sai từng thành ngữ\./;
    if (goal.test(html(head.id))) {
      console.log("  chữ: sửa mục tiêu thứ ba");
      if (!dryRun) await updateContentItem(owner.userId, head.id, { payload: { ...(head.payload as object), html: html(head.id).replace(goal, "Nhìn tranh và gọi đúng thành ngữ.") } });
    }
  } else console.log("  chữ: đã đổi từ trước");

  // Chỉ mời xem video mở bài khi đầu bài đã là video giới thiệu 4 thành ngữ (đang đưa lên, hoặc đưa lên từ trước).
  if (video && !current.includes(WATCH_FIRST)) {
    current = must(current, /<p [^>]*><strong>Đoán nhanh:<\/strong>/, `<p ${P}>${WATCH_FIRST}</p><p ${P}><strong>${GUESS}</strong>`, "dòng «Đoán nhanh»");
    console.log("  chữ: mời xem video mở bài");
  }
  if (video && !current.includes(REWATCH)) {
    const rewatch = `<p ${P}><strong>${REWATCH}</strong> ở đầu trang: mỗi khi một hình hiện lên, tự nói nghĩa và một câu có cụm đó, rồi so với bảng trên và với lần đoán lúc đầu.</p>`;
    current = must(current, /<h2 id="muc-noi-thu-viet-thu"/, `${rewatch}<h2 id="muc-noi-thu-viet-thu"`, "mục «Nói thử, viết thử»");
    console.log("  chữ: mời xem lại video mở bài");
  }

  // 2a. Hình của dàn nhân vật thay tranh ở từng mục (chưa có video thì dùng hình này)
  const pictures = arg("idiom-pictures");
  if (pictures) {
    if (!arg("watch-prefix")) throw new Error("--idiom-pictures cần --watch-prefix");
    const alts = JSON.parse(readFileSync(join(pictures, "alt.json"), "utf8")) as Record<string, string>;
    const parts = current.split(/(?=<h3 id="muc-\d-)/);
    for (let k = 0; k < 4; k++) {
      const key = `${arg("watch-prefix")}${"abcd"[k]}`;
      const alt = alts[key]?.replace(/"/g, "&quot;");
      if (!alt) throw new Error(`alt.json thiếu ${key}`);
      const url = await upload(join(pictures, `${key}.jpg`), "image", "image/jpeg");
      const img = `<img src="${url}" data-picture="${idioms[k]!.image}" alt="${alt}"`;
      parts[k + 1] = must(parts[k + 1]!, /<img src="[^"]+"(?: data-picture="[^"]+")? alt="[^"]*"/, img, `tranh của mục ${k + 1}`);
      console.log(`  hình mục ${k + 1} (${idioms[k]!.name}): ${url}`);
    }
    current = parts.join("");
  }

  // 2b. Video nhà Rosie thay tranh ở từng mục
  const folder = arg("idiom-videos"), watchPrefix = arg("watch-prefix");
  if (folder) {
    if (!watchPrefix) throw new Error("--idiom-videos cần --watch-prefix");
    const parts = current.split(/(?=<h3 id="muc-\d-)/);
    for (let k = 0; k < 4; k++) {
      const key = `${watchPrefix}${"abcd"[k]}`;
      const file = (ext: string) => join(folder, `${key}.${ext}`);
      if (!existsSync(file("mp4"))) { console.log(`  video mục ${k + 1} (${idioms[k]!.name}): chưa có ${key}.mp4, giữ nguyên`); continue; }
      const url = await upload(file("mp4"), "video", "video/mp4");
      const track = await upload(file("vtt"), "transcript", "text/vtt");
      const poster = await upload(file("jpg"), "image", "image/jpeg");
      const player =
        `<video controls playsinline preload="none" poster="${poster}" data-watch-key="${key}" data-picture="${idioms[k]!.image}" src="${url}" ` +
        `style="width:100%;max-width:52rem;aspect-ratio:16/9;background:#000;border-radius:.6rem;display:block;margin-inline:auto">` +
        `<track kind="captions" src="${track}" srclang="en" label="English"></video>`;
      const shown = /<img src="[^"]+"[^>]*>|<video [^>]*data-watch-key="[^"]*"[\s\S]*?<\/video>/;
      parts[k + 1] = must(parts[k + 1]!, shown, player, `tranh hoặc video của mục ${k + 1}`);
      console.log(`  video mục ${k + 1} (${idioms[k]!.name}): ${url}`);
    }
    current = parts.join("");
  }
  if (current !== main_ && !dryRun) await updateContentItem(owner.userId, body.id, { payload: { ...(body.payload as object), html: current } });

  // 3. bài luyện tập
  const live = quizzes.filter((q) => !q.isHidden);
  const isPicture = (q: { extra: unknown }) => /-p\d$/.test((q.extra as { manifestKey?: string } | null)?.manifestKey ?? "");
  if (live.some((q) => q.questions.some(isPicture))) console.log("  bài tập: đã có câu nhìn tranh");
  else {
    const old = live.find((q) => q.questions.filter((x) => x.type === "true_false").length === 4);
    if (!old) throw new Error("không thấy bài luyện tập có 4 câu đúng/sai");
    // Thay bằng bài mới thì lượt đã nộp nằm lại ở bài cũ bị ẩn, học viên thấy «chưa làm». Đã có người nộp thì để nguyên.
    const taken = await prisma.quizAttempt.count({ where: { quizId: old.id, status: "submitted" } });
    if (taken > 0 && !process.argv.includes("--thay-ca-bai-da-co-nguoi-lam")) {
      console.log(`  bài tập: GIỮ NGUYÊN bài cũ ${old.id}, đã có ${taken} lượt nộp`);
      await prisma.$disconnect();
      return;
    }
    const tf = old.questions.filter((x) => x.type === "true_false");
    const rest = old.questions.filter((x) => x.type !== "true_false");
    const misconception = rest.flatMap((x) => (x.type === "mcq" ? x.options : [])).find((o) => o.misconceptionId)?.misconceptionId ?? null;
    const lessonKey = /^(l\d+)-/.exec((tf[0]!.extra as { manifestKey?: string } | null)?.manifestKey ?? "")?.[1];
    if (!lessonKey) throw new Error("câu hỏi cũ không có manifestKey");
    const copy = (x: (typeof rest)[number]) => ({
      type: x.type, prompt: x.prompt, explanation: x.explanation ?? undefined, points: x.points, extra: x.extra as Record<string, unknown> | null,
      options: x.options.map((o) => ({ label: o.label, isCorrect: o.isCorrect, misconceptionId: o.misconceptionId, extra: o.extra as Record<string, unknown> | null })),
      skillIds: x.skillTags.map((s) => s.skillId),
    });
    const pictures = [2, 3, 0, 1].map((k, n) => ({
      type: "mcq",
      prompt: `<p>Nhìn tranh: thành ngữ nào hợp với tranh này?</p><p><img src="${idioms[k]!.image}" alt="Tranh gợi ý" style="max-width:100%;max-height:40vh;border-radius:.5rem"></p>`,
      explanation: `Đáp án: “${idioms[k]!.name}” — ${idioms[k]!.meaning}.`,
      points: 1,
      extra: { manifestKey: `${lessonKey}-p${n + 1}` },
      options: [0, 1, 2, 3].map((slot) => idioms[(k + slot + 4 - [1, 3, 0, 2][n]!) % 4]!).map((i) => ({ label: i.name, isCorrect: i === idioms[k], misconceptionId: i === idioms[k] ? null : misconception })),
      skillIds: tf[0]!.skillTags.map((s) => s.skillId),
    }));
    const cut = rest.findIndex((x) => x.type === "fill_in");
    const questions = [...rest.slice(0, cut).map(copy), ...pictures, ...rest.slice(cut).map(copy)];
    for (const q of pictures) console.log(`  câu tranh: ${q.options.map((o) => (o.isCorrect ? `[${o.label}]` : o.label)).join(" · ")}`);
    console.log(`  bài tập: ${questions.length} câu mới, ẩn bài cũ ${old.id}`);
    if (!dryRun) {
      const { quizId } = await createQuiz(owner.userId, { courseId, lessonId: lesson.id }, { title: old.title, requireConfidence: old.requireConfidence, scoringPolicy: old.scoringPolicy, randomizeOrder: old.randomizeOrder, isHidden: true });
      for (const [orderIndex, q] of questions.entries()) await createQuestion(owner.userId, quizId, { ...q, orderIndex });
      if (old.passThresholdPct !== 70) await prisma.quiz.update({ where: { id: quizId }, data: { passThresholdPct: old.passThresholdPct } });
      // đủ câu rồi mới đổi: hiện bài mới, ẩn bài cũ
      await updateQuiz(owner.userId, quizId, { isHidden: false });
      await updateQuiz(owner.userId, old.id, { isHidden: true });
      console.log(`  bài tập mới ${quizId}`);
    }
  }
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
