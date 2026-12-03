/**
 * Attach the lecturer's own materials to "Programming for Data Science".
 *
 *   tsx scripts/attach-pds-drive-materials.ts <materials-dir> [--dry-run]
 *
 * <materials-dir> holds
 *   slides/overview.pdf, slides/full.pdf, slides/u01.pdf … u11.pdf   (the deck, cut per unit)
 *   videos/<lesson title>.mp4                                         (Module 2–3 recordings)
 *
 * What it adds (always at the END of a lesson, nothing existing is moved or edited):
 *   - Module 1 units 1.1–1.11: the slides of that unit as a PDF
 *   - Course Overview: the first two slides + the complete deck
 *   - Module 2–3 lessons: the recording, plus links to the lecturer's notebook and to the
 *     data files that lesson uses (hosted in the lecturer's Google Drive folder)
 *
 * Idempotent per item: a lesson that already has a PDF whose title starts with "Slides",
 * a video, or a link with the same URL is left alone. Files are uploaded before the row that
 * points at them is created, so a failed transfer leaves at worst an orphan blob.
 */
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { createContentItem } from "@feedbackme/core-lms";
import { storageFor } from "../src/lib/storage";
import { lessonPdfKey, lessonVideoKey } from "../src/lib/storage-keys";

const COURSE_SLUG = "programming-for-data-science";
const MAX_VIDEO_BYTES = 1024 * 1024 * 1024;

const drive = (id: string) => `https://drive.google.com/file/d/${id}/view`;
const colab = (id: string) => `https://colab.research.google.com/drive/${id}`;

const NB2 = "1vyrGD1DQ9AudknSaH_5FYDxY0v9jzuiu"; // Data Manipulation with NumPy and Pandas.ipynb
const NB3 = "1GuKfbQiAXiMahDlPJrnKA8VR3J4Eg9XO"; // module3_web_data.ipynb
const DATA = {
  books: { id: "1AZgptTOfmXW5kgpX4Gq85FYQN_3nDXcT", name: "books_page.html" },
  salesClean: { id: "1kjwyV1eHNP-deDrAPuOJ0WpCykRh-AqA", name: "coffee_sales_clean.csv" },
  sales: { id: "1UsWOBgFDtbMakds-Oo_ngvuryFXyriDb", name: "coffee_sales.csv" },
  customers: { id: "1m34ujABAfQ5pp-PMWOE3BKjl-xfv4N1m", name: "customers.csv" },
  weather: { id: "1I8U2jiJYJx0_8fqeB7vW82Fwa2QE2LZI", name: "weather_hanoi.json" },
};

interface Link {
  url: string;
  title: string;
}
const nb2: Link[] = [
  { url: colab(NB2), title: "Lecturer's notebook — open in Google Colab" },
  { url: drive(NB2), title: "Lecturer's notebook — download (.ipynb)" },
];
const nb3: Link[] = [
  { url: colab(NB3), title: "Lecturer's notebook — open in Google Colab" },
  { url: drive(NB3), title: "Lecturer's notebook — download (.ipynb)" },
];
const data = (...d: Array<(typeof DATA)[keyof typeof DATA]>): Link[] =>
  d.map((x) => ({ url: drive(x.id), title: `Data file — ${x.name}` }));

/** Slide file for each Module 1 unit, keyed by the start of the lesson title. */
const SLIDES: Array<{ lesson: string; file: string }> = [
  { lesson: "Course Overview", file: "overview.pdf" },
  { lesson: "1.1 ", file: "u01.pdf" },
  { lesson: "1.2 ", file: "u02.pdf" },
  { lesson: "1.3 ", file: "u03.pdf" },
  { lesson: "1.4 ", file: "u04.pdf" },
  { lesson: "1.5 ", file: "u05.pdf" },
  { lesson: "1.6 ", file: "u06.pdf" },
  { lesson: "1.7 ", file: "u07.pdf" },
  { lesson: "1.8 ", file: "u08.pdf" },
  { lesson: "1.9 ", file: "u09.pdf" },
  { lesson: "1.10 ", file: "u10.pdf" },
  { lesson: "1.11 ", file: "u11.pdf" },
];

/** Module 2–3 lessons: recording + the notebook and data that lesson uses. */
const RECORDED: Array<{ lesson: string; caption: string; links: Link[] }> = [
  {
    lesson: "NumPy Arrays",
    caption: "Lecture recording: creating arrays, indexing, boolean masks, broadcasting and aggregations.",
    links: nb2,
  },
  {
    lesson: "Pandas DataFrames",
    caption: "Lecture recording: DataFrames, reading a CSV file, selecting, filtering and sorting.",
    links: [...nb2, ...data(DATA.sales)],
  },
  {
    lesson: "Data Cleaning and Transformation",
    caption: "Lecture recording: missing values, duplicates, messy text, data types, outliers, map and apply.",
    links: [...nb2, ...data(DATA.sales, DATA.customers)],
  },
  {
    lesson: "Aggregation and Exploratory Data Analysis in Jupyter",
    caption: "Lecture recording: groupby, agg, merge and answering business questions in a notebook.",
    links: [...nb2, ...data(DATA.sales, DATA.salesClean, DATA.customers)],
  },
  {
    lesson: "Retrieving Data via RESTful APIs",
    caption: "Lecture recording: HTTP requests, JSON responses, query parameters and handling errors.",
    links: [...nb3, ...data(DATA.weather)],
  },
  {
    lesson: "Web Scraping with BeautifulSoup",
    caption: "Lecture recording: parsing HTML, finding elements and collecting data from several pages.",
    links: [...nb3, ...data(DATA.books)],
  },
];

function durationOf(filePath: string): number {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", filePath],
    { encoding: "utf8" },
  );
  const sec = Math.round(parseFloat(out));
  if (!Number.isFinite(sec) || sec <= 0) throw new Error(`cannot read duration: ${filePath}`);
  return sec;
}

async function uploadPdf(filePath: string, ownerId: string): Promise<string> {
  const buf = await readFile(filePath);
  if (buf.byteLength === 0 || buf.subarray(0, 4).toString() !== "%PDF") throw new Error(`not a PDF: ${filePath}`);
  const now = new Date();
  const filename = `${ownerId}-${now.getTime()}-${randomBytes(8).toString("hex")}.pdf`;
  const key = lessonPdfKey(now, filename);
  await storageFor(key).put(key.key, buf, "application/pdf");
  return `/api/lesson-media/pdfs/${filename}`;
}

async function uploadVideo(filePath: string, ownerId: string): Promise<string> {
  const buf = await readFile(filePath);
  if (buf.byteLength === 0) throw new Error(`empty file: ${filePath}`);
  if (buf.byteLength > MAX_VIDEO_BYTES) throw new Error(`too large (${buf.byteLength}B): ${filePath}`);
  const now = new Date();
  const filename = `${ownerId}-${now.getTime()}-${randomBytes(8).toString("hex")}.mp4`;
  const key = lessonVideoKey(now, filename);
  await storageFor(key).put(key.key, buf, "video/mp4");
  return `/api/lesson-media/videos/${filename}`;
}

async function main() {
  const dir = process.argv[2];
  const dryRun = process.argv.includes("--dry-run");
  if (!dir || dir.startsWith("--")) {
    console.error("usage: attach-pds-drive-materials.ts <materials-dir> [--dry-run]");
    process.exit(1);
  }
  const need = [
    "slides/full.pdf",
    ...SLIDES.map((s) => `slides/${s.file}`),
    ...RECORDED.map((r) => `videos/${r.lesson}.mp4`),
  ];
  for (const f of need) if (!existsSync(join(dir, f))) throw new Error(`missing: ${f}`);

  const course = await prisma.course.findUnique({ where: { slug: COURSE_SLUG } });
  if (!course) throw new Error(`no course ${COURSE_SLUG}`);
  const owner = await prisma.courseInstructor.findFirst({
    where: { courseId: course.id, role: "owner" },
    select: { userId: true },
  });
  if (!owner) throw new Error("course has no owner");
  const actor = owner.userId;

  const lessons = await prisma.lesson.findMany({
    where: { module: { courseId: course.id } },
    select: {
      id: true,
      title: true,
      contentItems: { select: { type: true, orderIndex: true, payload: true }, orderBy: { orderIndex: "asc" } },
    },
  });
  const find = (prefix: string, exact: boolean) => {
    const hits = lessons.filter((l) => (exact ? l.title === prefix : l.title.startsWith(prefix)));
    if (hits.length !== 1) throw new Error(`expected 1 lesson for "${prefix}", found ${hits.length}`);
    return hits[0]!;
  };
  const nextOrder = (l: (typeof lessons)[number]) => Math.max(-1, ...l.contentItems.map((c) => c.orderIndex)) + 1;

  let added = 0;

  // ── slides ──
  for (const s of SLIDES) {
    const l = find(s.lesson, s.lesson === "Course Overview");
    const has = l.contentItems.some(
      (c) => c.type === "pdf" && String((c.payload as { title?: string }).title ?? "").startsWith("Slides"),
    );
    if (has) {
      console.log(`skip slides (present): ${l.title}`);
      continue;
    }
    const isOverview = s.lesson === "Course Overview";
    const title = isOverview ? "Slides — Course overview" : `Slides — ${l.title}`;
    if (dryRun) {
      console.log(`would add slides to "${l.title}" <- ${s.file}${isOverview ? " + full deck" : ""}`);
      continue;
    }
    let order = nextOrder(l);
    const url = await uploadPdf(join(dir, "slides", s.file), actor);
    await createContentItem(actor, l.id, { type: "pdf", payload: { url, title }, orderIndex: order++ }, prisma);
    added++;
    if (isOverview) {
      const full = await uploadPdf(join(dir, "slides", "full.pdf"), actor);
      await createContentItem(
        actor,
        l.id,
        { type: "pdf", payload: { url: full, title: "Slides — complete deck, Module 1 (65 slides)" }, orderIndex: order++ },
        prisma,
      );
      added++;
    }
    console.log(`slides -> "${l.title}"`);
  }

  // ── Module 2–3 recordings + notebooks + data ──
  for (const r of RECORDED) {
    const l = find(r.lesson, true);
    const file = join(dir, "videos", `${r.lesson}.mp4`);
    const hasVideo = l.contentItems.some((c) => c.type === "video");
    const knownUrls = new Set(l.contentItems.map((c) => (c.payload as { url?: string }).url));
    const links = r.links.filter((k) => !knownUrls.has(k.url));
    if (dryRun) {
      console.log(
        `would add to "${l.title}": ${hasVideo ? "(video present)" : `video ${Math.round(durationOf(file) / 60)} min`} + ${links.length} link(s)`,
      );
      continue;
    }
    let order = nextOrder(l);
    if (!hasVideo) {
      const durationSec = durationOf(file);
      const url = await uploadVideo(file, actor);
      await createContentItem(
        actor,
        l.id,
        { type: "video", payload: { url, durationSec, title: l.title, caption: r.caption }, orderIndex: order++ },
        prisma,
      );
      added++;
    }
    for (const k of links) {
      await createContentItem(actor, l.id, { type: "external_link", payload: { url: k.url, title: k.title }, orderIndex: order++ }, prisma);
      added++;
    }
    console.log(`"${l.title}": ${hasVideo ? "" : "video, "}${links.length} link(s)`);
  }

  console.log(dryRun ? "\nDry run — nothing written." : `\nAdded ${added} content items.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
