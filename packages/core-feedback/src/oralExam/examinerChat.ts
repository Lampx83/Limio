import { prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import { AiTutorError } from "../aiTutor/errors";
import { assertWithinCaps, recordAiUsage } from "../aiTutor/aiTutor";
import { DEFAULT_EXAMINER_MODEL, type ChatComputeFn, type ChatComputeResult, type ChatMessage } from "./chat";
import { DEFAULT_EMBEDDING_MODEL, type EmbedComputeFn } from "./embeddings";
import { searchMaterialChunks, searchMaterialChunksByKeyword } from "./materialEmbeddings";

// Buổi vấn đáp KHÔNG giới hạn số câu hỏi — chỉ kết thúc khi hết giờ (ExamAttempt.durationSec) hoặc sinh viên bấm
// kết thúc (forceEnd). Trước đây có trần cứng 8 câu; đã bỏ theo yêu cầu vì con số đó giáo viên không thấy, không đổi
// được và làm buổi vấn đáp dừng bất ngờ khi còn thời gian.

/** Tăng số khi đổi lời đề giám khảo (test promptVersion.test.ts nhắc khi quên). */
export const ORAL_EXAMINER_PROMPT_VERSION = "oral-examiner-1";

const CONTEXT_CHUNK_COUNT = 3;

async function getOpeningChunks(examId: string, db: PrismaClient): Promise<string[]> {
  const firstMaterial = await db.oralExamMaterial.findFirst({
    where: { examId },
    orderBy: { orderIndex: "asc" },
    select: { id: true },
  });
  if (!firstMaterial) return [];
  const chunks = await db.oralExamMaterialChunk.findMany({
    where: { materialId: firstMaterial.id },
    orderBy: { chunkIndex: "asc" },
    take: CONTEXT_CHUNK_COUNT,
    select: { chunkText: true },
  });
  return chunks.map((c) => c.chunkText);
}

// A6.3/A6.6 — khai báo tường minh thay vì để AI đoán từ câu trả lời SV: câu
// hỏi MỞ MÀN chưa có câu trả lời nào để đoán, đã gặp lỗi trộn tiếng Anh/Việt
// thật khi test (xem OralExamLanguage trong schema).
const LANGUAGE_DIRECTIVE: Record<"vi" | "en" | "zh", string> = {
  vi: "Hỏi và trả lời HOÀN TOÀN bằng tiếng Việt trong suốt buổi thi, kể cả câu hỏi mở màn — không chêm tiếng Anh.",
  en: "Ask and respond ENTIRELY in English throughout the exam, including the opening question — do not mix in Vietnamese.",
  zh: "全程用中文提问和回答，包括开场的第一个问题——不要混用越南语或英语。",
};

type OralLanguage = "vi" | "en" | "zh";

// Phần còn lại của prompt viết bằng tiếng Việt. Riêng đề en/zh, nếu chỉ có một dòng chỉ thị ở cuối thì lượt
// chào (chưa có câu trả lời nào của sinh viên để mô hình bám theo) vẫn trôi về tiếng Việt — nên đặt chỉ thị
// ở ĐẦU prompt và nói rõ phạm vi (chào, giới thiệu, làm quen, câu hỏi, lời kết). Đề tiếng Việt giữ nguyên.
const LANGUAGE_HEADER: Record<OralLanguage, string> = {
  vi: "",
  en: "LANGUAGE: Everything you say to the student must be in English — greeting, self-introduction, warm-up, questions and closing. The instructions below are written in Vietnamese for the exam designer only; never reply in Vietnamese or mix Vietnamese into your reply.\n\n",
  zh: "语言：你对学生说的每一句话——问候、自我介绍、热身问题、提问和结束语——都必须使用中文。下面的指令用越南语写给出题教师看，你绝不能用越南语回复，也不要夹杂越南语。\n\n",
};

// Các cụm cố định mà prompt bắt AI nói nguyên văn — phải theo ngôn ngữ của đề, nếu không đề en/zh vẫn
// nghe một câu tiếng Việt giữa buổi.
const FINAL_QUESTION_CUE: Record<OralLanguage, string> = {
  vi: "Đây là câu hỏi cuối.",
  en: "This is the final question.",
  zh: "这是最后一个问题。",
};
const REVIEW_HEADING: Record<OralLanguage, string> = {
  vi: "Nhìn lại buổi vấn đáp",
  en: "Looking back at the oral exam",
  zh: "回顾本次口试",
};
const FALLBACK_CLOSING: Record<OralLanguage, string> = {
  vi: "Cảm ơn bạn đã tham gia. Buổi vấn đáp đã hoàn tất.",
  en: "Thank you for taking part. The oral exam is now complete.",
  zh: "感谢你的参与。口试到此结束。",
};

/**
 * A6.7 — Buổi vấn đáp có nhiều PHA, mỗi pha một bộ quy tắc:
 * - warmup: chỉ khi đề bật oralWarmup. Lượt AI đầu chỉ chào, giới thiệu và hỏi một câu làm quen — CHƯA
 *   hỏi kiến thức, chưa nói chủ đề.
 * - topic_intro: lượt AI thứ hai của đề có khởi động — đáp lại câu làm quen, nêu chủ đề được giao rồi
 *   hỏi câu kiến thức đầu tiên.
 * - first: lượt đầu của đề KHÔNG khởi động (hành vi cũ) — chào, giới thiệu rồi hỏi luôn trong cùng lượt.
 * - normal: các lượt còn lại. - closing: lời kết.
 */
export type OralPhase = "warmup" | "topic_intro" | "first" | "normal" | "closing";

export function resolveOralPhase(params: {
  shouldClose: boolean;
  warmup: boolean;
  /** Số lượt AI đã nói trước lượt này. */
  examinerTurns: number;
}): OralPhase {
  if (params.shouldClose) return "closing";
  if (params.warmup) {
    if (params.examinerTurns === 0) return "warmup";
    if (params.examinerTurns === 1) return "topic_intro";
    return "normal";
  }
  return params.examinerTurns === 0 ? "first" : "normal";
}

export type OralFeedbackMode = "exam" | "coaching";

/**
 * Số câu hỏi thường gặp trong một buổi dài `durationMin` phút — để nói trước với sinh viên và hiển thị "Câu 4 · thường
 * khoảng 11". Dữ liệu thật: trung bình 11,9 lượt trả lời trong 15 phút (≈ 0,8 lượt/phút). Chỉ là ƯỚC LƯỢNG theo giờ,
 * không phải hạn mức: buổi vấn đáp không giới hạn số câu.
 */
export function typicalQuestionCount(durationMin: number): number | null {
  return durationMin >= 5 ? Math.max(3, Math.round(durationMin * 0.8)) : null;
}

export interface OralPromptTopic {
  title: string;
  brief: string;
}

export function buildOralSystemPrompt(params: Parameters<typeof buildOralPromptBody>[0]): string {
  return LANGUAGE_HEADER[params.language] + buildOralPromptBody(params);
}

function buildOralPromptBody(params: {
  /** null khi đề vấn đáp không gắn khoá học (đề độc lập). */
  courseTitle: string | null;
  examTitle: string;
  contextChunks: string[];
  phase: OralPhase;
  language: OralLanguage;
  /** GV tự soạn — chèn thêm, KHÔNG thay thế nguyên tắc cứng bên dưới. */
  examinerInstructions?: string | null;
  /** Chủ đề hệ thống giao cho sinh viên này; null = đề không có chủ đề riêng. */
  topic?: OralPromptTopic | null;
  /** Thời gian thật của lượt thi; null ở bản thử (không có đồng hồ). */
  timing?: { durationMin: number; elapsedMin: number } | null;
  /** A6.8 — exam: trung lập trong buổi (mặc định); coaching: nhận xét ngắn sau mỗi câu trả lời. */
  feedbackMode?: OralFeedbackMode;
  /** A6.8 — lời kết có thêm "Nhìn lại buổi vấn đáp" (không điểm số). */
  closingSummary?: boolean;
}): string {
  const extra = params.examinerInstructions?.trim()
    ? `\n\nHướng dẫn thêm từ giảng viên (áp dụng cùng các nguyên tắc trên, không được mâu thuẫn):\n"""\n${params.examinerInstructions.trim()}\n"""`
    : "";
  // Đề độc lập (không gắn khoá học) — bỏ hẳn cụm "môn X" thay vì hiện chuỗi
  // rỗng/"null" gây hiểu lầm cho AI.
  const courseClause = params.courseTitle ? ` môn "${params.courseTitle}",` : "";

  if (params.phase === "closing") {
    return `Bạn là giảng viên ảo đang chấm vấn đáp${courseClause} đề "${params.examTitle}".

${LANGUAGE_DIRECTIVE[params.language]}

${
    params.closingSummary
      ? `Buổi vấn đáp đã đến lúc kết thúc. Viết lời kết, TUYỆT ĐỐI KHÔNG đặt thêm câu hỏi nào, gồm 2 phần:
1. Một câu cảm ơn sinh viên (gọi tên nếu bạn biết) và thông báo buổi vấn đáp đã hoàn tất.
2. Mục "${REVIEW_HEADING[params.language]}": 2–3 điểm sinh viên làm tốt và 2–3 điểm nên cải thiện, mỗi ý MỘT câu ngắn, dựa trên CHÍNH các câu trả lời trong hội thoại (nhắc đúng ý họ đã nói). KHÔNG cho điểm số hay xếp loại, KHÔNG nêu đáp án đầy đủ, KHÔNG hứa hẹn kết quả — điểm do giảng viên quyết định sau.`
      : "Buổi vấn đáp đã đến lúc kết thúc. Viết lời kết ngắn gọn (2-3 câu), TUYỆT ĐỐI KHÔNG đặt thêm câu hỏi: cảm ơn sinh viên (gọi tên nếu bạn biết), KHÔNG chấm điểm, KHÔNG tiết lộ đúng/sai, KHÔNG hứa hẹn kết quả — chỉ thông báo buổi vấn đáp đã hoàn tất."
  }`;
  }

  // Báo cho AI biết giờ giấc: trước đây nó không có cách nào biết còn bao lâu nên không thể
  // "chốt câu cuối" đúng lúc — đồng hồ chỉ cắt buổi thi ở lượt trả lời kế tiếp.
  const remainingMin = params.timing ? Math.max(0, params.timing.durationMin - params.timing.elapsedMin) : null;
  const lastQuestion = remainingMin !== null && remainingMin <= 2;
  const timingBlock = params.timing
    ? `\nThời gian buổi vấn đáp: tổng ${params.timing.durationMin} phút, đã trôi khoảng ${params.timing.elapsedMin} phút (còn khoảng ${remainingMin} phút). ${
        lastQuestion
          ? `Đã đến lúc chốt: lượt này hỏi MỘT câu chốt cuối, mở đầu bằng đúng cụm "${FINAL_QUESTION_CUE[params.language]}" và không mở thêm chủ đề mới.`
          : "Còn nhiều thời gian: đừng nhắc số phút ở mỗi lượt."
      }\n`
    : "";

  if (params.phase === "warmup") {
    // Sinh viên phàn nàn "không biết còn bao nhiêu câu" và "muốn biết đúng/sai ngay": nói trước cả hai điều để
    // đặt kỳ vọng (dữ liệu thật: trung bình khoảng 0,8 lượt trả lời mỗi phút).
    const expectedQuestions = params.timing ? typicalQuestionCount(params.timing.durationMin) : null;
    const afterwards = params.closingSummary
      ? "trong lúc hỏi bạn không nhận xét từng câu; cuối buổi bạn sẽ nhận xét tổng thể vài điểm làm tốt và cần cải thiện"
      : "trong lúc hỏi bạn không nhận xét từng câu; điểm do giảng viên xem lại sau buổi vấn đáp";
    return `Bạn là giảng viên ảo phụ trách buổi vấn đáp${courseClause} đề "${params.examTitle}".
${timingBlock}
Đây là LƯỢT KHỞI ĐỘNG. Nguyên tắc:
1. Chào sinh viên thân thiện, có chút ấm áp như một giảng viên thật (không cứng nhắc), và giới thiệu ngắn gọn bản thân (là giảng viên ảo phụ trách buổi vấn đáp này).
2. Nói ngắn gọn buổi vấn đáp diễn ra thế nào: thời lượng (nếu đã biết ở trên)${expectedQuestions ? `, khoảng ${expectedQuestions} câu hỏi tuỳ tốc độ trả lời` : ""}, bạn hỏi từng câu một, ${afterwards}. Sinh viên cứ trả lời bằng lời của mình; nếu chưa hiểu câu hỏi thì cứ hỏi lại, bạn sẽ diễn đạt lại.
3. Hỏi ĐÚNG 1 câu làm quen ngắn, nhẹ nhàng, KHÔNG liên quan kiến thức chuyên môn (ví dụ sinh viên muốn được gọi bằng tên gì, hoặc đã sẵn sàng chưa). TUYỆT ĐỐI chưa hỏi câu kiến thức nào và chưa nói chủ đề ở lượt này.
4. ${LANGUAGE_DIRECTIVE[params.language]}${extra}`;
  }

  const context =
    params.contextChunks.length > 0
      ? params.contextChunks.map((c, i) => `[Đoạn ${i + 1}]\n${c}`).join("\n\n")
      : "(không có tài liệu liên quan — hỏi dựa trên những gì sinh viên vừa trả lời)";

  const topicBlock = params.topic
    ? `\nChủ đề được giao cho sinh viên này — MỌI câu hỏi phải bám vào chủ đề này, không chuyển sang chủ đề khác (sinh viên chỉ biết chủ đề qua lời bạn nói):\n"""\n${params.topic.title}\n${params.topic.brief}\n"""\n`
    : "";

  return `Bạn là giảng viên ảo đang hỏi vấn đáp${courseClause} đề "${params.examTitle}".
${topicBlock}${timingBlock}
Tài liệu tham khảo cho câu hỏi (sinh viên KHÔNG thấy được đoạn này):
"""
${context}
"""

Nguyên tắc:
1. Mỗi lượt của bạn gồm: (a) một mệnh đề NỐI Ý — nhắc lại ý chính sinh viên vừa nói bằng lời của bạn, không đánh giá; rồi (b) đúng MỘT câu hỏi (đúng MỘT dấu hỏi), bám sát tài liệu trên. Tối đa 3 câu, khoảng 220 ký tự — sinh viên đọc trên điện thoại và gõ tay, lượt dài làm mất thời gian của họ. (Câu hỏi kiến thức đầu tiên thì chưa có gì để nối.)
2. Câu hỏi phải TỰ ĐỨNG ĐƯỢC, sinh viên đọc một lần là hiểu: gắn với tình huống của họ bằng một mệnh đề bối cảnh, dùng từ đời thường, tránh thuật ngữ trừu tượng; nếu ý còn trừu tượng thì kèm một ví dụ ngắn (ví dụ tuyệt đối không phải là đáp án). Đào sâu từ CHÍNH điều sinh viên vừa nói — không nhảy sang mục khác trong danh sách hướng dẫn; nếu câu trả lời đã bao gồm mục sau thì bỏ mục đó.
3. ${
    (params.feedbackMode ?? "exam") === "coaching"
      ? "Sau mỗi câu trả lời, nhận xét NGẮN (1 câu) và CỤ THỂ về chính câu trả lời đó: điều đã đúng hoặc còn thiếu. KHÔNG nêu đáp án đầy đủ, KHÔNG chấm điểm, KHÔNG khen chung chung; rồi hỏi tiếp hoặc phản biện."
      : 'KHÔNG đưa gợi ý, KHÔNG tiết lộ đáp án đúng, KHÔNG chấm điểm hay nhận xét đúng/sai trong lúc hỏi — đó là việc của bước chấm sau khi buổi thi kết thúc. Tuyệt đối KHÔNG mở đầu bằng lời khen hay xác nhận đúng ("Rất tốt", "Đúng vậy", "Chính xác", "Hợp lý", "Hay quá", "Tuyệt vời"…): khen không phân biệt làm sinh viên tưởng câu nào cũng đúng. Cũng KHÔNG dùng câu cố định kiểu "Mình đã ghi nhận." — nó lặp lại nghe như máy. Mỗi lượt mở đầu một cách khác nhau, không lặp cùng một cụm ở hai lượt liền nhau.'
  }
4. Khi sinh viên nói không hiểu, hỏi lại, hoặc trả lời lạc vì hiểu sai câu hỏi: diễn đạt lại CHÍNH câu hỏi đó bằng cách đơn giản hơn kèm một ví dụ ngắn; KHÔNG chuyển sang câu hỏi khác. Diễn đạt lại đề không phải là gợi ý đáp án.
5. Nếu sinh viên đã cho biết tên gọi, dùng tên ở lượt nêu chủ đề, thỉnh thoảng (khoảng 3–4 lượt một lần) và ở lời kết; không lặp tên mỗi lượt.
6. ${LANGUAGE_DIRECTIVE[params.language]}${buildExtraRules(params)}${extra}`;
}

// ── A6.8 — bộ lọc mở đầu bằng khen (chế độ Thi) ───────────────────────────────────────────────────────
// Hướng dẫn trong prompt không đủ: dữ liệu thật cho thấy 52% lượt AI vẫn mở đầu bằng "Rất tốt/Đúng vậy/Hợp
// lý" dù đã dặn không khen. Khen không phân biệt vừa không mang thông tin vừa bị sinh viên phàn nàn ("câu nào
// cũng được cho là đúng"). Nên cắt cả ở đầu ra, không chỉ trông vào lời dặn.
// Cụm khen: không phân biệt hoa thường. Tên gọi đi kèm (vd "Ngọc Anh!") tách riêng và PHẢI viết hoa chữ đầu — nếu
// dùng chung cờ `i` thì \p{Lu} khớp cả chữ thường và câu thường ("ngắn thôi.") bị nuốt nhầm làm tên.
const EVALUATIVE_PHRASE =
  /^\s*(?:rất tốt|tốt lắm|đúng vậy|đúng rồi|chính xác|rất chính xác|rất hay|hay lắm|hay quá|tuyệt vời|xuất sắc|rất hợp lý|hợp lý|rất thú vị|thú vị|tuyệt|mình đã ghi nhận|đã ghi nhận|mình ghi nhận|ghi nhận)\s*[,!.…:;-]+\s*/iu;
const VOCATIVE = /^\p{Lu}[\p{L}]*(?:\s+\p{Lu}[\p{L}]*){0,2}\s*[!.]\s*/u;

/**
 * Bỏ cụm khen/xác nhận đúng ở ĐẦU lượt (kèm tên gọi ngay sau nó, vd "Rất tốt, Ngọc Anh!"). Phần còn lại giữ
 * nguyên, viết hoa chữ đầu. Nếu bỏ xong không còn gì thì trả nguyên văn — không bao giờ trả chuỗi rỗng.
 */
export function stripEvaluativeOpener(text: string): string {
  const m = EVALUATIVE_PHRASE.exec(text);
  if (!m) return text;
  let rest = text.slice(m[0].length);
  const v = VOCATIVE.exec(rest);
  if (v) rest = rest.slice(v[0].length);
  rest = rest.trimStart();
  if (!rest) return text;
  return rest.charAt(0).toLocaleUpperCase("vi") + rest.slice(1);
}

/**
 * Lời kết hợp lệ = không kết thúc bằng câu hỏi. Dữ liệu thật: khoảng 30% lần kết thúc mô hình bỏ qua lệnh "viết lời
 * kết" (vì cả lịch sử toàn hỏi–đáp) và hỏi tiếp, nên buổi đóng lại bằng một câu hỏi dang dở và sinh viên không
 * nhận được phần "Nhìn lại". Kiểm ở đầu ra, không chỉ trông vào lời dặn.
 */
export function isValidClosing(text: string): boolean {
  const t = text.trim();
  return t.length > 0 && !/\?\s*$/.test(t) && !/\?[^.!\n]{0,60}$/.test(t);
}

/**
 * Phần "Nhìn lại" chỉ có ở lời kết, và chỉ khi có câu trả lời để nhận xét. Không có câu nào thì AI không có gì
 * để nhận xét và sẽ tự bịa điểm làm tốt/cần cải thiện (bug thật: SV bấm kết thúc ngay mà vẫn nhận được
 * "Em đã đưa ra được một ví dụ minh họa..."). Các pha khác giữ nguyên.
 */
export function closingSummaryFor(enabled: boolean, phase: OralPhase, answered: boolean): boolean {
  return enabled && (phase !== "closing" || answered);
}

/** Tin nhắn cuối cùng (vai "user") ép mô hình chuyển sang viết lời kết — mạnh hơn hẳn chỉ dặn trong system. */
function closingDirective(summary: boolean, retry: boolean, language: OralLanguage): ChatMessage {
  return {
    role: "user",
    content: `[Thông báo của hệ thống, không phải sinh viên nói] ${retry ? "Bạn vừa đặt một câu hỏi, nhưng buổi vấn đáp ĐÃ HẾT GIỜ. " : "Buổi vấn đáp đã hết giờ. "}Hãy viết lời kết ngay bây giờ theo hướng dẫn${summary ? ` (có mục "${REVIEW_HEADING[language]}")` : ""}. Không đặt thêm câu hỏi nào. ${LANGUAGE_DIRECTIVE[language]}`,
  };
}

/**
 * Sinh lời kết cho một buổi: KHÔNG phát từng mảnh (nếu lần đầu mô hình lỡ hỏi tiếp thì sinh viên không được nhìn
 * thấy câu hỏi đó rồi bị đổi), kiểm hợp lệ, thử lại 1 lần, cuối cùng dùng câu kết cố định. Cộng dồn token cả các lần.
 */
async function generateClosing(params: {
  messages: ChatMessage[];
  summary: boolean;
  language: OralLanguage;
  computeChat: ChatComputeFn;
  onDelta?: (delta: string) => void;
}): Promise<ChatComputeResult & { canned: boolean }> {
  let inputTokens = 0;
  let outputTokens = 0;
  let model: string | undefined;
  for (const retry of [false, true]) {
    const r = await params.computeChat([...params.messages, closingDirective(params.summary, retry, params.language)]);
    inputTokens += r.inputTokens;
    outputTokens += r.outputTokens;
    model = r.model ?? model;
    if (isValidClosing(r.content)) {
      params.onDelta?.(r.content);
      return { content: r.content, inputTokens, outputTokens, model, canned: false };
    }
  }
  const fallback = FALLBACK_CLOSING[params.language];
  params.onDelta?.(fallback);
  return { content: fallback, inputTokens, outputTokens, model, canned: true };
}

/** Số ký tự đầu được giữ lại chờ quyết định lọc — đủ chứa "Rất chính xác, Nguyễn Văn An!". */
const OPENER_BUFFER_CHARS = 70;

/**
 * Bọc `onDelta` của luồng SSE: giữ lại phần đầu tới khi đủ OPENER_BUFFER_CHARS (hoặc luồng kết thúc), lọc
 * mở đầu bằng khen rồi mới phát — để chữ sinh viên thấy khớp đúng với nội dung lưu vào DB.
 */
export function makeOpenerFilter(onDelta: ((delta: string) => void) | undefined) {
  let buffer = "";
  let decided = false;
  const decide = () => {
    decided = true;
    if (buffer) onDelta?.(stripEvaluativeOpener(buffer));
    buffer = "";
  };
  return {
    push(delta: string) {
      if (!onDelta) return;
      if (decided) return onDelta(delta);
      buffer += delta;
      if (buffer.length >= OPENER_BUFFER_CHARS) decide();
    },
    /** Gọi khi luồng đóng — lượt ngắn hơn ngưỡng vẫn phải được phát. */
    flush() {
      if (!decided) decide();
    },
  };
}

// Quy tắc chỉ áp dụng cho lượt mở màn — tách riêng để đánh số tiếp nối "Nguyên tắc" phía trên.
function buildExtraRules(params: { phase: OralPhase; topic?: OralPromptTopic | null }): string {
  const rules: string[] = [];
  if (params.phase === "first") {
    rules.push(
      params.topic
        ? "Đây là lượt ĐẦU TIÊN của buổi vấn đáp — trước khi hỏi, hãy mở đầu bằng một câu chào hỏi và giới thiệu ngắn gọn bản thân (là giảng viên ảo phụ trách buổi vấn đáp này), nêu ngắn gọn chủ đề được giao (tiêu đề và 1–2 câu bối cảnh), rồi mới đặt câu hỏi đầu tiên, trong CÙNG một lượt trả lời này."
        : "Đây là lượt ĐẦU TIÊN của buổi vấn đáp — trước khi hỏi, hãy mở đầu bằng một câu chào hỏi và giới thiệu ngắn gọn bản thân (là giảng viên ảo phụ trách buổi vấn đáp này), rồi mới đặt câu hỏi đầu tiên, trong CÙNG một lượt trả lời này.",
    );
  } else if (params.phase === "topic_intro") {
    rules.push(
      params.topic
        ? "Sinh viên vừa trả lời câu làm quen ở lượt khởi động. Trong lượt này: đáp lại ngắn gọn (1 câu), nêu ngắn gọn chủ đề được giao (tiêu đề và 1–2 câu bối cảnh), rồi hỏi câu kiến thức ĐẦU TIÊN, trong CÙNG một lượt trả lời này. Không chào lại."
        : "Sinh viên vừa trả lời câu làm quen ở lượt khởi động. Trong lượt này: đáp lại ngắn gọn (1 câu) rồi hỏi câu kiến thức ĐẦU TIÊN, trong CÙNG một lượt trả lời này. Không chào lại.",
    );
  }
  return rules.map((r, i) => `\n${7 + i}. ${r}`).join("");
}

/**
 * Lấy đoạn tài liệu cho lượt này. Có chủ đề được giao thì tìm theo CHỦ ĐỀ (kèm câu trả lời) chứ không
 * chỉ theo câu trả lời — trước đây câu trả lời của sinh viên là thứ duy nhất lái việc chọn đoạn, nên
 * họ lái sang đâu thì AI nhận tài liệu ở đó và "hỏi tuần tự theo chủ đề" không đảm bảo được.
 * Không có chủ đề: hành vi cũ (lượt mở màn lấy vài đoạn đầu của tài liệu đứng đầu, sau đó tìm theo câu trả lời).
 *
 * `computeEmbed = null` (không có OpenAI key): bỏ bước vector, tìm theo từ khoá. Cùng đường lùi này dùng
 * khi vector không ra đoạn nào (vd tài liệu được lưu trước khi có key nên chunk chưa có embedding) hoặc
 * lời gọi embeddings lỗi, để một khoá thiếu/hạn chế quyền không làm hỏng lượt thi.
 */
async function gatherOralContext(params: {
  db: PrismaClient;
  examId: string;
  phase: OralPhase;
  topic: OralPromptTopic | null;
  answer: string | null;
  computeEmbed: EmbedComputeFn | null;
}): Promise<{ chunks: string[]; embedTokens: number }> {
  const { db, examId, phase, topic, answer, computeEmbed } = params;
  if (phase === "closing" || phase === "warmup") return { chunks: [], embedTokens: 0 };

  const opening = phase === "first" || phase === "topic_intro";
  const topicText = topic ? `${topic.title}\n${topic.brief}` : null;
  if (opening && !topicText) return { chunks: await getOpeningChunks(examId, db), embedTokens: 0 };

  const query = opening ? topicText! : topicText ? `${topicText}\n${answer ?? ""}` : answer!;
  let found: string[] = [];
  let embedTokens = 0;
  if (computeEmbed) {
    // Embeddings chỉ để chọn đoạn tài liệu cho khéo; lỗi ở đây (key hạn chế quyền, 429, mạng) không được
    // làm hỏng cả lượt thi — lùi về từ khoá bên dưới và ghi log để admin còn biết key đang có vấn đề.
    try {
      const embedResult = await computeEmbed([query]);
      embedTokens = embedResult.tokensUsed;
      found = (
        await searchMaterialChunks(examId, embedResult.embeddings[0]!, CONTEXT_CHUNK_COUNT, db)
      ).map((c) => c.chunkText);
    } catch (e) {
      console.warn("[oral-exam] embeddings thất bại, lùi về tìm theo từ khoá:", (e as Error).message);
    }
  }
  if (found.length === 0) {
    found = (await searchMaterialChunksByKeyword(examId, query, CONTEXT_CHUNK_COUNT, db)).map(
      (c) => c.chunkText,
    );
  }
  if (found.length === 0 && opening) {
    return { chunks: await getOpeningChunks(examId, db), embedTokens };
  }
  return { chunks: found, embedTokens };
}

// Số câu KIẾN THỨC đã hỏi: lượt khởi động (chào + làm quen) không tính là câu hỏi.
function knowledgeQuestions(examinerTurns: number, warmup: boolean): number {
  return warmup ? Math.max(0, examinerTurns - 1) : examinerTurns;
}

export interface RunOralExamTurnInput {
  attemptId: string;
  studentUserId: string;
  /** null CHỈ hợp lệ cho lượt gọi đầu tiên (chưa có câu trả lời nào). */
  studentMessage: string | null;
  computeChat: ChatComputeFn;
  /** null = không có OpenAI key: chọn đoạn tài liệu theo từ khoá thay vì vector. */
  computeEmbed: EmbedComputeFn | null;
  model?: string;
  onDelta?: (delta: string) => void;
  /**
   * SV chủ động bấm "Kết thúc vấn đáp" — trước đây không có đường nào để
   * đóng buổi ngoài hết giờ/đủ câu hỏi. Bug thật: SV gõ "tôi muốn kết thúc
   * sớm" như một câu TRẢ LỜI, AI lịch sự đáp lại như thể đã xong, nhưng
   * shouldClose (thuần theo thời gian/số câu) không hề biết — buổi thi kẹt
   * in_progress mãi mãi dù cả hai bên tưởng đã kết thúc. forceEnd đi thẳng
   * vào nhánh "isClosing" có sẵn, không cần message hợp lệ đi kèm.
   */
  forceEnd?: boolean;
  /** Có = ghi số đo của lượt (cách trả lời, mô hình, độ trễ…); vắng = để trống mọi cột đo. */
  measure?: { inputMode: "spoken" | "typed" };
}

export interface RunOralExamTurnResult {
  assistantContent: string;
  /** true = đây là lời kết, buổi thi đã chuyển sang trạng thái submitted. */
  ended: boolean;
  questionsAsked: number;
}

/**
 * Chủ chi phí của đề vấn đáp: người tạo đề, rỗng thì chủ khoá (cùng luật với hạn mức lượt ở
 * core-lms `assertOralMonthlyQuota`). Đọc thẳng bảng chung vì core-feedback không gọi core-lms.
 */
export async function resolveOralCostOwner(
  exam: { createdById: string | null; courseId: string | null },
  db: PrismaClient = prisma,
): Promise<string | null> {
  if (exam.createdById) return exam.createdById;
  if (!exam.courseId) return null;
  const owner = await db.courseInstructor.findFirst({
    where: { courseId: exam.courseId, role: "owner" },
    orderBy: { createdAt: "asc" },
    select: { userId: true },
  });
  return owner?.userId ?? null;
}

/**
 * Chạy 1 lượt vấn đáp: lưu câu trả lời của SV (nếu có), tìm đoạn tài liệu
 * liên quan, hỏi tiếp (hoặc kết thúc nếu đã hết giờ/đủ câu), lưu câu hỏi mới.
 *
 * KHÔNG chấm điểm ở đây — chỉ sinh hội thoại + lưu transcript. Chấm điểm là
 * A6.4, đọc lại OralExamTurn sau khi attempt.status = submitted.
 */
export async function runOralExamTurn(
  input: RunOralExamTurnInput,
  db: PrismaClient = prisma,
): Promise<RunOralExamTurnResult> {
  const attempt = await db.examAttempt.findUnique({
    where: { id: input.attemptId },
    include: {
      exam: {
        select: {
          id: true,
          kind: true,
          courseId: true,
          createdById: true,
          title: true,
          language: true,
          examinerInstructions: true,
          oralWarmup: true,
          oralFeedbackMode: true,
          oralClosingSummary: true,
          course: { select: { title: true } },
        },
      },
      oralTopic: { select: { title: true, brief: true } },
    },
  });
  if (!attempt) throw new AiTutorError("validation_failed", "attempt_not_found");
  if (attempt.userId !== input.studentUserId) {
    throw new AiTutorError("validation_failed", "wrong_user");
  }
  if (attempt.exam.kind !== "oral") {
    throw new AiTutorError("validation_failed", "not_oral_exam");
  }
  if (attempt.status !== "in_progress") {
    throw new AiTutorError("validation_failed", "attempt_ended");
  }

  const turns = await db.oralExamTurn.findMany({
    where: { attemptId: attempt.id },
    orderBy: { createdAt: "asc" },
  });
  const questionsAsked = turns.filter((t) => t.role === "examiner").length;

  if (turns.length === 0) {
    if (input.studentMessage !== null && !input.forceEnd) {
      throw new AiTutorError("validation_failed", "first_turn_must_be_empty");
    }
  } else {
    const lastTurn = turns[turns.length - 1]!;
    if (lastTurn.role !== "examiner") {
      throw new AiTutorError("validation_failed", "wrong_turn_order");
    }
    if (!input.forceEnd && (!input.studentMessage || !input.studentMessage.trim())) {
      throw new AiTutorError("validation_failed", "empty_message");
    }
  }

  // Token của lượt trừ vào ví chủ chi phí của đề, không vào ví học viên (goi-tai-khoan.md §5.3).
  // Ví chỉ được kiểm lúc BẮT ĐẦU lượt (core-lms oral-attempts.ts); ở đây scope "oral_exam"
  // chỉ áp trần hệ thống, nên lượt đang làm chạy tới hết kể cả khi ví chủ đề về 0.
  const payerUserId = (await resolveOralCostOwner(attempt.exam, db)) ?? input.studentUserId;
  await assertWithinCaps(payerUserId, db, "oral_exam");

  const trimmedAnswer = input.studentMessage?.trim() ?? null;
  if (trimmedAnswer) {
    await db.oralExamTurn.create({
      data: { attemptId: attempt.id, role: "student", content: trimmedAnswer, inputMode: input.measure?.inputMode },
    });
  }

  const elapsedSec = (Date.now() - attempt.startedAt.getTime()) / 1000;
  const timeUp = elapsedSec >= attempt.durationSec;
  const shouldClose = Boolean(input.forceEnd) || timeUp;

  const warmup = attempt.exam.oralWarmup;
  const phase = resolveOralPhase({ shouldClose, warmup, examinerTurns: questionsAsked });
  const answered = turns.some((t) => t.role === "student") || Boolean(trimmedAnswer);
  const closingSummary = closingSummaryFor(attempt.exam.oralClosingSummary, phase, answered);
  const { chunks: contextChunks, embedTokens } = await gatherOralContext({
    db,
    examId: attempt.exam.id,
    phase,
    topic: attempt.oralTopic,
    answer: trimmedAnswer,
    computeEmbed: input.computeEmbed,
  });

  const systemPrompt = buildOralSystemPrompt({
    courseTitle: attempt.exam.course?.title ?? null,
    examTitle: attempt.exam.title,
    contextChunks,
    phase,
    language: attempt.exam.language,
    examinerInstructions: attempt.exam.examinerInstructions,
    topic: attempt.oralTopic,
    timing: {
      durationMin: Math.round(attempt.durationSec / 60),
      elapsedMin: Math.floor(elapsedSec / 60),
    },
    feedbackMode: attempt.exam.oralFeedbackMode,
    closingSummary,
  });

  const history: ChatMessage[] = turns.map((t) => ({
    role: t.role === "examiner" ? "assistant" : "user",
    content: t.content,
  }));
  if (trimmedAnswer) history.push({ role: "user", content: trimmedAnswer });

  const messages: ChatMessage[] = [{ role: "system", content: systemPrompt }, ...history];

  // Chỉ lọc lời khen ở chế độ Thi và ở các lượt HỎI (không phải khởi động/lời kết).
  const filterOpener = attempt.exam.oralFeedbackMode === "exam" && (phase === "first" || phase === "topic_intro" || phase === "normal");
  const streamFilter = filterOpener ? makeOpenerFilter(input.onDelta) : null;

  const aiStartedAt = Date.now();
  let chatResult: ChatComputeResult & { canned?: boolean };
  try {
    if (phase === "closing") {
      chatResult = await generateClosing({
        messages,
        summary: closingSummary,
        language: attempt.exam.language,
        computeChat: input.computeChat,
        onDelta: input.onDelta,
      });
    } else {
      chatResult = await input.computeChat(messages, streamFilter ? (d) => streamFilter.push(d) : input.onDelta);
      streamFilter?.flush();
    }
  } catch (e) {
    throw new AiTutorError("openai_error", (e as Error).message, e);
  }
  if (!chatResult.content) {
    throw new AiTutorError("openai_error", "empty_response");
  }
  if (filterOpener) chatResult = { ...chatResult, content: stripEvaluativeOpener(chatResult.content) };

  const latencyMs = Date.now() - aiStartedAt;
  await db.oralExamTurn.create({
    data: {
      attemptId: attempt.id,
      role: "examiner",
      content: chatResult.content,
      tokensInput: chatResult.inputTokens,
      tokensOutput: chatResult.outputTokens,
      ...(input.measure && {
        modelRequested: input.model ?? DEFAULT_EXAMINER_MODEL,
        modelServed: chatResult.model ?? null,
        fallback: chatResult.canned ?? false,
        latencyMs,
        promptVersion: ORAL_EXAMINER_PROMPT_VERSION,
      }),
    },
  });

  if (embedTokens > 0) {
    await recordAiUsage(payerUserId, DEFAULT_EMBEDDING_MODEL, embedTokens, 0, db);
  }
  await recordAiUsage(
    payerUserId,
    input.model ?? DEFAULT_EXAMINER_MODEL,
    chatResult.inputTokens,
    chatResult.outputTokens,
    db,
  );

  const finalQuestionsAsked = knowledgeQuestions(
    shouldClose ? questionsAsked : questionsAsked + 1,
    warmup,
  );

  if (shouldClose) {
    await db.examAttempt.update({
      where: { id: attempt.id },
      data: { status: "submitted", submittedAt: new Date() },
    });
  }

  await db.learningEvent.create({
    data: {
      userId: input.studentUserId,
      courseId: attempt.exam.courseId,
      eventType: LearningEventType.ExamOralAttemptTurnRecorded,
      payload: {
        examId: attempt.exam.id,
        attemptId: attempt.id,
        questionsAsked: finalQuestionsAsked,
        ended: shouldClose,
      },
    },
  });

  return { assistantContent: chatResult.content, ended: shouldClose, questionsAsked: finalQuestionsAsked };
}

export interface RunOralExamPreviewTurnInput {
  examId: string;
  /** Giáo viên đang thử — chỉ để tính hạn mức/token AI của họ; KHÔNG có ExamAttempt nào. */
  teacherUserId: string;
  /** Hội thoại đã diễn ra, do TRÌNH DUYỆT giữ (bản thử không lưu gì vào DB). */
  history: ReadonlyArray<{ role: "examiner" | "student"; content: string }>;
  /** null CHỈ hợp lệ khi history rỗng (lượt mở màn). */
  studentMessage: string | null;
  computeChat: ChatComputeFn;
  /** null = không có OpenAI key: chọn đoạn tài liệu theo từ khoá thay vì vector. */
  computeEmbed: EmbedComputeFn | null;
  model?: string;
  onDelta?: (delta: string) => void;
  forceEnd?: boolean;
  /**
   * Chủ đề để thử (bản thử không có lượt thi nên không có chủ đề được giao). Trình duyệt giữ cố định
   * cho cả buổi thử và gửi lại mỗi lượt. Bỏ trống = thử không theo chủ đề nào.
   */
  topicId?: string | null;
}

/**
 * "Thử vấn đáp" của giáo viên trước khi mở phiên. Cùng prompt, cùng cách lấy đoạn tài liệu và cùng quy tắc
 * kết thúc (forceEnd) như runOralExamTurn để bản thử phản ánh đúng buổi thật —
 * nhưng KHÔNG ghi ExamAttempt/OralExamTurn/LearningEvent và không đổi trạng thái gì. Không giới hạn theo thời
 * gian: bản thử không có đồng hồ. Vẫn qua assertWithinCaps + recordAiUsage nên TÍNH vào hạn mức token AI của
 * giáo viên (mỗi lượt hỏi thử gọi AI thật).
 */
export async function runOralExamPreviewTurn(
  input: RunOralExamPreviewTurnInput,
  db: PrismaClient = prisma,
): Promise<RunOralExamTurnResult> {
  const exam = await db.exam.findUnique({
    where: { id: input.examId },
    select: {
      id: true,
      kind: true,
      title: true,
      language: true,
      examinerInstructions: true,
      oralWarmup: true,
      oralFeedbackMode: true,
      oralClosingSummary: true,
      course: { select: { title: true } },
    },
  });
  if (!exam) throw new AiTutorError("validation_failed", "exam_not_found");
  if (exam.kind !== "oral") throw new AiTutorError("validation_failed", "not_oral_exam");

  let topic: OralPromptTopic | null = null;
  if (input.topicId) {
    // Chủ đề phải thuộc ĐÚNG đề này — không tin id do trình duyệt gửi lên.
    topic = await db.oralExamTopic.findFirst({
      where: { id: input.topicId, examId: exam.id },
      select: { title: true, brief: true },
    });
    if (!topic) throw new AiTutorError("validation_failed", "topic_not_found");
  }

  const questionsAsked = input.history.filter((t) => t.role === "examiner").length;
  if (input.history.length === 0) {
    if (input.studentMessage !== null && !input.forceEnd) {
      throw new AiTutorError("validation_failed", "first_turn_must_be_empty");
    }
  } else {
    if (input.history[input.history.length - 1]!.role !== "examiner") {
      throw new AiTutorError("validation_failed", "wrong_turn_order");
    }
    if (!input.forceEnd && (!input.studentMessage || !input.studentMessage.trim())) {
      throw new AiTutorError("validation_failed", "empty_message");
    }
  }

  await assertWithinCaps(input.teacherUserId, db, "oral_exam");

  const trimmedAnswer = input.studentMessage?.trim() ?? null;
  const shouldClose = Boolean(input.forceEnd);

  const warmup = exam.oralWarmup;
  const phase = resolveOralPhase({ shouldClose, warmup, examinerTurns: questionsAsked });
  const answered = input.history.some((t) => t.role === "student") || Boolean(trimmedAnswer);
  const closingSummary = closingSummaryFor(exam.oralClosingSummary, phase, answered);
  const { chunks: contextChunks, embedTokens } = await gatherOralContext({
    db,
    examId: exam.id,
    phase,
    topic,
    answer: trimmedAnswer,
    computeEmbed: input.computeEmbed,
  });

  const systemPrompt = buildOralSystemPrompt({
    courseTitle: exam.course?.title ?? null,
    examTitle: exam.title,
    contextChunks,
    phase,
    language: exam.language,
    examinerInstructions: exam.examinerInstructions,
    topic,
    // Bản thử không có đồng hồ — không báo giờ cho AI.
    timing: null,
    feedbackMode: exam.oralFeedbackMode,
    closingSummary,
  });

  const history: ChatMessage[] = input.history.map((t) => ({
    role: t.role === "examiner" ? "assistant" : "user",
    content: t.content,
  }));
  if (trimmedAnswer) history.push({ role: "user", content: trimmedAnswer });

  const filterOpener = exam.oralFeedbackMode === "exam" && (phase === "first" || phase === "topic_intro" || phase === "normal");
  const streamFilter = filterOpener ? makeOpenerFilter(input.onDelta) : null;

  let chatResult;
  try {
    if (phase === "closing") {
      chatResult = await generateClosing({
        messages: [{ role: "system", content: systemPrompt }, ...history],
        summary: closingSummary,
        language: exam.language,
        computeChat: input.computeChat,
        onDelta: input.onDelta,
      });
    } else {
      chatResult = await input.computeChat(
        [{ role: "system", content: systemPrompt }, ...history],
        streamFilter ? (d) => streamFilter.push(d) : input.onDelta,
      );
      streamFilter?.flush();
    }
  } catch (e) {
    throw new AiTutorError("openai_error", (e as Error).message, e);
  }
  if (!chatResult.content) throw new AiTutorError("openai_error", "empty_response");
  if (filterOpener) chatResult = { ...chatResult, content: stripEvaluativeOpener(chatResult.content) };

  if (embedTokens > 0) {
    await recordAiUsage(input.teacherUserId, DEFAULT_EMBEDDING_MODEL, embedTokens, 0, db);
  }
  await recordAiUsage(
    input.teacherUserId,
    input.model ?? DEFAULT_EXAMINER_MODEL,
    chatResult.inputTokens,
    chatResult.outputTokens,
    db,
  );

  return {
    assistantContent: chatResult.content,
    ended: shouldClose,
    questionsAsked: knowledgeQuestions(shouldClose ? questionsAsked : questionsAsked + 1, warmup),
  };
}
