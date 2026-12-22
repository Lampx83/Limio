/**
 * Phần «suy nghĩ» của máy soạn: viết rồi tự soát. Mỗi món một vòng soạn, soát, sửa; không đụng database, gọi LLM qua `Ask`.
 */
import { AiGenerationError, mapWithLimit } from "@feedbackme/core-feedback";
import type { Ask } from "./ai";
import { cleanReading, cleanTerms, isThin, plain, questionInput, readingMarkdown, shuffleOptions, type Draft, type Reading, type Term } from "./content";
import { cleanOutline, lessonCount, outlinePrompt, type CourseOutline, type OutlineInput } from "./outline";
import { longSourceParts } from "./source";

const object = (properties: Record<string, unknown>) => ({ type: "object", additionalProperties: false, properties, required: Object.keys(properties) });
const list = (items: unknown) => ({ type: "array", items });
const STRING = { type: "string" };
const BOOLEAN = { type: "boolean" };
const lines = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join("\n\n");
const quote = (text: string) => `"""\n${text}\n"""`;

/** LLM dùng chung với trợ giảng của người học, nên máy soạn không chiếm hết 16 chỗ. */
const PARALLEL = 4;

// ---------- Dàn bài ----------

const OUTLINE_SYSTEM = [
  "Bạn là người thiết kế chương trình học. Từ tên khoá, mô tả người học và tài liệu (nếu có), soạn dàn bài gồm các chương, mỗi chương gồm các bài.",
  "Mỗi bài dạy một ý, học xong trong một buổi ngắn; sắp từ dễ đến khó.",
  "Tên bài nói rõ học cái gì, không đặt tên chung chung như «Giới thiệu» hay «Tổng quan».",
  "Có tài liệu thì bám theo tài liệu từ đầu đến cuối, không bỏ phần cuối, không thêm phần ngoài phạm vi của nó.",
  "Viết bằng tiếng Việt, trừ khi giảng viên yêu cầu ngôn ngữ khác. Không đánh số trong tên chương, tên bài.",
  "target: tổng số bài cả khoá phải có. Giảng viên nói số bài thì theo đúng số đó (nói khoảng thì lấy số lớn nhất); đang sửa dàn bài có sẵn thì giữ số bài hiện có, trừ khi được yêu cầu khác; không nói gì thì tự chọn theo lượng nội dung, thường 10–40.",
  "Số bài trong chapters phải khớp target. Tài liệu nhiều đề mục hơn số bài thì gộp các đề mục gần nhau vào một bài, bỏ chi tiết vụn, không cắt phần cuối.",
  "Trả JSON { target, chapters: [{ title, lessons: [tên bài] }] }.",
].join(" ");
const NUMBER = { type: "integer" };
const outlineSchema = (chapters?: number, lessons?: number) =>
  object({
    target: NUMBER,
    chapters: { ...list(object({ title: STRING, lessons: { ...list(STRING), ...(lessons && { maxItems: lessons }) } })), ...(chapters && { maxItems: chapters }) },
  });

const DIGEST_SYSTEM = [
  "Bạn đọc một khúc của giáo trình và ghi lại nó dạy những gì, để người khác soạn dàn bài mà không cần đọc lại.",
  "topics: 3–12 ý theo đúng thứ tự trong khúc, mỗi ý một dòng gồm tên đề mục và nội dung chính, tối đa 30 chữ. Chỉ ghi điều có trong khúc. Bỏ mục lục, lời cảm ơn, tài liệu tham khảo.",
  "Trả JSON.",
].join(" ");
const DIGEST_SCHEMA = object({ topics: list(STRING) });

/** Tài liệu dài hơn một lần đọc thì đọc song song từng khúc, ghép đề mục lại: AI thấy cả cuốn chứ không chỉ phần đầu. */
export async function digestSource(ask: Ask, source: string): Promise<string> {
  const parts = longSourceParts(source);
  if (!parts.length) return source;
  const results = await mapWithLimit(parts, PARALLEL, (part, i) =>
    ask<{ topics?: string[] }>({
      system: DIGEST_SYSTEM,
      user: `Khúc ${i + 1}/${parts.length}:\n${quote(part)}`,
      name: "source_digest",
      schema: DIGEST_SCHEMA,
      maxTokens: 2000,
    }),
  );
  return results
    .map((r, i) => {
      // Thiếu một khúc là dàn bài thủng một đoạn mà không ai biết, nên thà báo lỗi để làm lại.
      if (r.status === "rejected") throw r.reason;
      return `Phần ${i + 1}:\n${(r.value.topics ?? []).map((t) => `- ${t}`).join("\n")}`;
    })
    .join("\n\n");
}

export async function writeOutline(ask: Ask, input: OutlineInput): Promise<CourseOutline> {
  const source = input.source ? await digestSource(ask, input.source) : null;
  const draft = async (user: string, schema = outlineSchema()) => {
    const raw = await ask<{ target?: number }>({ system: OUTLINE_SYSTEM, user, name: "course_outline", schema, maxTokens: 6000 });
    return { target: raw.target ?? 0, outline: cleanOutline(raw) };
  };
  const { target, outline } = await draft(outlinePrompt({ ...input, source }));
  const count = lessonCount(outline);
  if (!count) throw new AiGenerationError("openai_error", "empty_outline");
  if (target < 1 || count <= target * 1.25) return outline;
  // AI hay chép mỗi đề mục thành một bài. Bảo «gộp lại» thì nó vẫn dư, nên khoá luôn số chương, số bài trong định dạng trả lời.
  const chapters = Math.max(1, Math.round(target / 4));
  const lessons = Math.ceil(target / chapters);
  const request = lines(
    input.request,
    `Dàn bài đang có ${count} bài, quá dài. Soạn lại còn đúng ${target} bài: tối đa ${chapters} chương, mỗi chương tối đa ${lessons} bài. Chia đều chỗ cho cả nội dung từ đầu đến cuối, phần cuối cũng phải có bài. Gộp ý gần nhau, tên bài ngắn gọn, không nối nhiều ý bằng dấu phẩy.`,
  );
  const shorter = (await draft(outlinePrompt({ ...input, source: null, current: outline, request }), outlineSchema(chapters, lessons))).outline;
  return lessonCount(shorter) ? shorter : outline;
}

// ---------- Bài đọc ----------

const READING_SYSTEM = [
  "Bạn là người biên soạn bài học. Viết bài đọc cho đúng một bài trong khoá, cho đúng người học được mô tả.",
  "Gồm: intro (2–4 câu nói bài này giúp làm được gì), 3–5 sections (heading ngắn, body vài đoạn markdown), summary (3–5 ý).",
  "Bài phải có ít nhất một ví dụ làm từng bước hoặc tình huống cụ thể gần với người học, và chỉ ra một chỗ hay nhầm.",
  "Câu ngắn, giải thích thuật ngữ ở lần dùng đầu. Công thức viết bằng chữ và ký hiệu thường (x², √, ≤, P(A)), không dùng LaTeX.",
  "Không lặp lại nội dung của bài khác trong dàn bài. Có tài liệu thì tên nút, tên mục, danh sách, con số, quy định phải lấy đúng từ tài liệu; tài liệu không nêu tên hay không nói rõ thì viết đúng mức nó nói, tuyệt đối không tự điền cho đủ. Không bịa số liệu, trích dẫn hay tên tài liệu; số trong ví dụ tự đặt thì nói rõ là ví dụ và phải tính đúng.",
  "Viết bằng tiếng Việt, trừ khi mô tả khoá yêu cầu ngôn ngữ khác. Trả JSON.",
].join(" ");
const READING_SCHEMA = object({ intro: STRING, sections: list(object({ heading: STRING, body: STRING })), summary: list(STRING) });

const REVIEW_KINDS = ["sai kiến thức", "tính sai", "trái tài liệu", "bịa", "lạc đề"] as const;
const REVIEW_SYSTEM = [
  "Bạn là chuyên gia môn học, đọc bài trước khi đưa cho người học. Chỉ báo lỗi chắc chắn, làm người học hiểu sai. Phần lớn bài viết ổn: không có lỗi thì trả danh sách rỗng, đừng cố tìm cho đủ.",
  "kind: «sai kiến thức»; «tính sai» (tự tính lại, chỉ báo khi kết quả khác); «trái tài liệu» (nói ngược với tài liệu của khoá); «bịa» (nói như thật một tên gọi, danh sách, con số, trích dẫn mà tài liệu của khoá không nêu); «lạc đề» (cả một mục không thuộc bài này).",
  "Ví dụ tự đặt để minh hoạ, kể cả số liệu giả định trong ví dụ, là cần thiết và KHÔNG phải bịa. Nhắc lại kiến thức cũ để dùng trong bài KHÔNG phải lạc đề. Không chê văn phong, cách gọi, độ dài, độ khó.",
  "quote: chép nguyên văn từ bài đọc câu hoặc cụm chứa lỗi, 5–30 chữ. check: kiểm lại chỗ đó (tính lại, đối chiếu tài liệu), tối đa 60 chữ. verdict: sau khi kiểm, chốt «lỗi» hay «không lỗi». fix: sai gì và sửa thế nào, tối đa 50 chữ; chỗ bịa thì bảo bỏ hoặc viết chung lại, không gợi ý tên hay số thay thế.",
  "example: «có» nếu bài có ít nhất một ví dụ cụ thể làm từng bước hoặc một tình huống cụ thể (môn tính toán thì phải có số), ngược lại «không».",
  "Trả JSON { example, problems: [{ kind, quote, check, verdict, fix }] }, tối đa 4 lỗi, nặng trước, mỗi chỗ một lần.",
].join(" ");
const SHORT = { type: "string", maxLength: 600 };
const REVIEW_SCHEMA = object({
  example: { type: "string", enum: ["có", "không"] },
  problems: { ...list(object({ kind: { type: "string", enum: REVIEW_KINDS }, quote: STRING, check: SHORT, verdict: { type: "string", enum: ["lỗi", "không lỗi"] }, fix: SHORT })), maxItems: 4 },
});
type Review = { example?: string; problems?: { kind: string; quote: string; verdict: string; fix: string }[] };

const REVISIONS = 2;

export type ReadingInput = {
  course: string;
  brief: string;
  outline: string;
  lesson: string;
  chapter: string;
  /** phần tài liệu thuộc về bài này */
  source?: string;
  previous?: string;
  note?: string | null;
};

export async function writeReading(ask: Ask, input: ReadingInput): Promise<{ reading: Reading; problems: string[] }> {
  const context = lines(
    `Khoá: ${input.course}`,
    `Người học và yêu cầu: ${input.brief}`,
    `Dàn bài cả khoá:\n${input.outline}`,
    input.source && `Tài liệu của khoá, phần liên quan tới bài này (bám theo):\n${quote(input.source)}`,
  );
  const task = `bài «${input.lesson}» (chương «${input.chapter}»)`;
  const write = async (previous: string | undefined, fix: string | undefined) =>
    cleanReading(
      await ask({
        system: READING_SYSTEM,
        user: lines(context, `Viết ${task}.`, previous && fix && `Bản trước:\n${quote(previous.slice(0, 12_000))}\nPhải sửa theo, giữ nguyên chỗ đang tốt:\n${fix}`),
        name: "lesson_reading",
        schema: READING_SCHEMA,
        maxTokens: 6000,
      }),
    );

  const review = async (reading: Reading) => {
    const page = readingMarkdown(reading);
    const { example, problems = [] } = await ask<Review>({
      system: REVIEW_SYSTEM,
      user: lines(context, input.note && `Giảng viên đã dặn: ${input.note}`, `Soát ${task}:\n${quote(page)}`),
      name: "reading_review",
      schema: REVIEW_SCHEMA,
      maxTokens: 2500,
    });
    // Lời chê phải chỉ được vào chỗ có thật trong bài; không có tài liệu thì không có gì để nói là trái hay bịa.
    const text = plain(page);
    const seen = new Set<string>();
    const real = problems.filter((p) => {
      const quote = plain(p.quote);
      const unfounded = p.verdict !== "lỗi" || !quote || !text.includes(quote) || seen.has(quote) || (!input.source && ["trái tài liệu", "bịa"].includes(p.kind));
      seen.add(quote);
      return !unfounded;
    });
    return [
      ...(isThin(reading) ? ["Bài quá ngắn: viết đủ 3–5 mục, mỗi mục vài đoạn."] : []),
      ...(example === "không" ? ["Chưa có ví dụ cụ thể: thêm một ví dụ làm từng bước, có số nếu là môn tính toán."] : []),
      ...real.map((p) => `Chỗ «${p.quote.trim()}» (${p.kind}): ${p.fix.trim()}`),
    ];
  };

  let reading = await write(input.previous, input.note ?? undefined);
  if (!reading.sections.length) throw new Error("AI trả bài đọc rỗng");
  const fixed: string[] = [];
  // Soát cả bản đã sửa: lúc sửa theo lời chê, AI có thể thêm chi tiết bịa.
  for (let round = 0; round < REVISIONS; round++) {
    const problems = await review(reading);
    if (!problems.length) break;
    const revised = await write(readingMarkdown(reading), lines(input.note, problems.map((p) => `- ${p}`).join("\n")));
    // Bản sửa hỏng (rỗng, cụt) thì giữ bản trước còn hơn.
    if (!revised.sections.length || (isThin(revised) && !isThin(reading))) break;
    reading = revised;
    fixed.push(...problems);
  }
  return { reading, problems: fixed };
}

// ---------- Bài tập ----------

const QUIZ_SYSTEM = [
  "Bạn là người ra bài tập. Từ bài đọc, viết câu hỏi kiểm tra xem người học đã hiểu và dùng được chưa, bằng ngôn ngữ của bài đọc.",
  "Ít nhất một nửa là câu vận dụng vào tình huống mới, không hỏi lại nguyên câu trong bài. Mỗi câu hỏi một ý khác nhau.",
  "type «mcq»: 4 lựa chọn, đúng 1; các lựa chọn sai phải là chỗ người học hay nhầm, dài ngang lựa chọn đúng; không dùng «tất cả đều đúng». type «true_false»: đúng 2 lựa chọn «Đúng», «Sai».",
  "Chỉ hỏi điều trả lời được từ bài đọc, không đưa vào tên gọi hay con số bài đọc không nêu; không viết «theo bài đọc». explanation giải thích vì sao đáp án đúng, 1–3 câu, không nhắc tới chữ A, B, C, D. Trả JSON.",
].join(" ");
const QUIZ_SCHEMA = object({
  questions: list(
    object({ type: { type: "string", enum: ["mcq", "true_false"] }, prompt: STRING, explanation: STRING, options: list(object({ label: STRING, isCorrect: BOOLEAN })) }),
  ),
});

const SOLVE_SYSTEM = [
  "Bạn làm bài kiểm tra dựa trên bài đọc. Với mỗi câu, tự suy luận rồi chọn; có tính toán thì tính lại.",
  "reason: lập luận ngắn, tối đa 40 chữ. correct: số thứ tự của MỌI lựa chọn đúng. doubt: để chuỗi rỗng khi câu hỏi rõ ràng; chỉ ghi một câu khi câu hỏi có nhiều cách hiểu hoặc bài đọc không đủ để trả lời.",
  "Trả JSON { answers: [{ question, reason, correct, doubt }] }, đủ mọi câu.",
].join(" ");
const SOLVE_SCHEMA = object({ answers: list(object({ question: NUMBER, reason: STRING, correct: list(NUMBER), doubt: STRING })) });

export const QUIZ_SIZE = 5;
const QUIZ_MIN = 3;
type Question = NonNullable<ReturnType<typeof questionInput>>;

/** Một lượt LLM khác làm bài mà không thấy đáp án; câu nào nó làm ra khác đáp án thì bỏ. */
async function solvable(ask: Ask, body: string, questions: Question[]): Promise<Question[]> {
  const paper = questions.map((q, i) => `Câu ${i + 1}. ${q.prompt}\n${q.options.map((o, n) => `  ${n + 1}) ${o.label}`).join("\n")}`).join("\n\n");
  const { answers = [] } = await ask<{ answers?: { question: number; correct: number[]; doubt: string }[] }>({
    system: SOLVE_SYSTEM,
    user: lines(`Bài đọc:\n${quote(body)}`, paper),
    name: "quiz_check",
    schema: SOLVE_SCHEMA,
    maxTokens: 3000,
  });
  return questions.filter((q, i) => {
    const answer = answers.find((a) => a.question === i + 1);
    const key = q.options.flatMap((o, n) => (o.isCorrect ? [n + 1] : []));
    return !!answer && !answer.doubt.trim() && [...new Set(answer.correct)].sort((a, b) => a - b).join() === key.join();
  });
}

export async function writeQuestions(ask: Ask, input: { lesson: string; body: string; note?: string | null }): Promise<{ questions: Question[]; dropped: number }> {
  const body = input.body.slice(0, 14_000);
  const kept: Question[] = [];
  let dropped = 0;
  for (let round = 0; round < 2 && kept.length < QUIZ_SIZE; round++) {
    const data = await ask<{ questions?: Draft[] }>({
      system: QUIZ_SYSTEM,
      user: lines(
        input.note && `Góp ý của giảng viên: ${input.note}`,
        `Bài «${input.lesson}»:\n${quote(body)}`,
        kept.length > 0 && `Đã có các câu sau, viết câu khác:\n${kept.map((q) => `- ${q.prompt}`).join("\n")}`,
        // Xin dư vì có câu sẽ bị loại ở bước soát.
        `Viết ${QUIZ_SIZE - kept.length + 3} câu.`,
      ),
      name: "lesson_quiz",
      schema: QUIZ_SCHEMA,
      maxTokens: 5000,
    });
    const seen = new Set(kept.map((q) => q.prompt.toLowerCase()));
    const fresh = (data.questions ?? [])
      .flatMap((q) => questionInput(q) ?? [])
      .filter((q) => !seen.has(q.prompt.toLowerCase()) && seen.add(q.prompt.toLowerCase()))
      .map((q) => (q.type === "mcq" ? { ...q, options: shuffleOptions(q.options) } : q));
    if (!fresh.length) continue;
    const good = await solvable(ask, body, fresh);
    dropped += fresh.length - good.length;
    kept.push(...good);
  }
  if (kept.length < QUIZ_MIN) throw new Error(`Chỉ có ${kept.length} câu hỏi qua được bước soát đáp án`);
  return { questions: kept.slice(0, QUIZ_SIZE), dropped };
}

// ---------- Thẻ ôn ----------

const TERMS_SYSTEM = [
  "Từ bài đọc, chọn 5–12 thuật ngữ hoặc từ khoá người học cần nhớ, làm thẻ ôn.",
  "term: chép đúng như trong bài. meaning: giải thích một câu dễ hiểu, không lặp lại chính thuật ngữ. example: một câu dùng thuật ngữ trong tình huống cụ thể.",
  "Không chọn từ thông thường. Viết bằng ngôn ngữ của bài đọc. Trả JSON.",
].join(" ");
const TERMS_SCHEMA = object({ terms: list(object({ term: STRING, meaning: STRING, example: STRING })) });

export async function writeTerms(ask: Ask, input: { lesson: string; body: string; note?: string | null }): Promise<Term[]> {
  const raw = await ask<unknown>({
    system: TERMS_SYSTEM,
    user: lines(input.note && `Góp ý của giảng viên: ${input.note}`, `Bài «${input.lesson}»:\n${quote(input.body.slice(0, 14_000))}`),
    name: "lesson_terms",
    schema: TERMS_SCHEMA,
    maxTokens: 2500,
  });
  const found = cleanTerms(raw, input.body);
  if (!found.length) throw new Error("AI không chọn được thuật ngữ nào có trong bài");
  return found;
}

// ---------- Tranh ----------

const SCENE_SYSTEM = [
  "You choose one illustration for a lesson. Describe a single concrete, realistic everyday scene that makes the main idea easy to remember.",
  "At most two people, doing something ordinary and physically plausible. No text, letters, numbers, charts, screens with writing, or signs in the picture. Never show a child in danger.",
  "scene: one or two English sentences. alt: a short Vietnamese description of the picture. Return JSON.",
].join(" ");
const SCENE_SCHEMA = object({ scene: STRING, alt: STRING });

export function chooseScene(ask: Ask, input: { course: string; lesson: string; body: string; note?: string | null }): Promise<{ scene: string; alt: string }> {
  return ask({
    system: SCENE_SYSTEM,
    user: lines(`Course: ${input.course}\nLesson: ${input.lesson}`, input.note && `Feedback on the previous picture, avoid this: ${input.note}`, quote(input.body.slice(0, 4000))),
    name: "lesson_scene",
    schema: SCENE_SCHEMA,
    maxTokens: 600,
  });
}

const LOOK_SYSTEM = [
  "Bạn xem một tranh minh hoạ vẽ tay và trả lời đúng ba câu, chỉ dựa vào điều nhìn thấy rõ. Không chắc thì chọn «ổn».",
  "seen: một câu tả tranh.",
  "writing: chép lại chữ hoặc số đọc được trong tranh; không có thì để chuỗi rỗng. Hoa văn, nét mực, vệt màu không phải chữ.",
  "body: «hỏng» chỉ khi người hay con vật có tay, chân, đầu, đuôi thừa, đứt rời hoặc méo hẳn mà ai nhìn cũng thấy; bị che khuất, vẽ nhanh hay vẽ kiểu hoạt hình vẫn là «ổn».",
  "scene: «khác hẳn» chỉ khi nhân vật chính hoặc việc họ đang làm không phải cảnh được yêu cầu; lệch chi tiết nhỏ vẫn là «ổn».",
  "why: lý do nếu có câu không ổn, một câu; ổn cả thì để chuỗi rỗng. Trả JSON.",
].join(" ");
const verdict = (bad: string) => ({ type: "string", enum: ["ổn", bad] });
const LOOK_SCHEMA = object({ seen: STRING, writing: STRING, body: verdict("hỏng"), scene: verdict("khác hẳn"), why: STRING });

/** Trả câu nói lỗi của tranh, hoặc chuỗi rỗng khi tranh dùng được. */
export async function checkPicture(ask: Ask, jpeg: Buffer, alt: string): Promise<string> {
  const look = async () => {
    const r = await ask<{ writing: string; body: string; scene: string; why: string }>({
      system: LOOK_SYSTEM,
      user: [
        { type: "text", text: `Cảnh được yêu cầu: ${alt}` },
        { type: "image_url", image_url: { url: `data:image/jpeg;base64,${jpeg.toString("base64")}` } },
      ],
      name: "picture_check",
      schema: LOOK_SCHEMA,
      maxTokens: 500,
    });
    if (r.writing.trim()) return `trong tranh có chữ «${r.writing.trim().slice(0, 60)}»`;
    return r.body === "hỏng" || r.scene === "khác hẳn" ? r.why.trim() || `${r.body}, ${r.scene}` : "";
  };
  // Máy soát hay chê oan, mà mỗi lần vẽ lại tốn mấy phút GPU: hai lần nhìn đều thấy lỗi mới tính là lỗi.
  return (await look()) && (await look());
}
