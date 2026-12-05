/**
 * Nhập một khoá học từ file JSON học liệu, đi qua đúng đường mà UI giảng viên
 * đi — createCourse → createModule → createLesson → createContentItem →
 * createQuiz → createQuestion.
 *
 * KHÔNG dùng INSERT tay. Đi đường này thì mỗi bài học tự có skill tag (B1.5),
 * câu hỏi kế thừa tag của bài, và payload nội dung được zod kiểm trước khi
 * chạm DB. Ghi tay bỏ qua cả ba, mà hỏng thì hỏng im lặng.
 *
 * Khoá tạo ra ở trạng thái `draft` — publish là việc của người duyệt nội dung.
 *
 *   pnpm import:course -- --file ./hoc-lieu.json --owner gv@example.com --dry-run
 *   pnpm import:course -- --file ./hoc-lieu.json --owner gv@example.com
 *   pnpm import:course -- --file ./bai-23.json --owner gv@example.com --into <courseId>
 *
 * `--into` nối thêm module vào một khoá đã có thay vì tạo khoá mới — giáo trình
 * gửi tới theo từng bài, không thể bắt dựng lại cả khoá mỗi lần. Module mới xếp
 * sau module cuối cùng đang có; phần `course` trong file bị bỏ qua.
 *
 * `--dry-run` kiểm tra TOÀN BỘ manifest (kể cả từng câu hỏi, qua chính
 * CreateQuestionInput mà API dùng) rồi in cây nội dung, không ghi gì. Chạy nó
 * trước khi chạm production: một câu hỏi sai ở bài cuối mà phát hiện lúc đang
 * ghi thì để lại một khoá dở dang.
 *
 * ── Chạy vào PRODUCTION ─────────────────────────────────────────────────────
 *
 * Postgres của prod không publish cổng nào ra host, và `pg_hba.conf` chỉ cho
 * `trust` với loopback bên trong container — mọi kết nối khác phải có mật khẩu.
 * Nên mở đường hầm SSH tới thẳng IP container rồi chạy script từ máy mình:
 *
 *   # 1. Lấy IP container (đổi mỗi lần postgres restart)
 *   ssh -p 8901 codelab@101.96.66.224 \
 *     "docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' feedbackme-postgres-1"
 *
 *   # 2. Mở hầm, để cửa sổ này chạy
 *   ssh -p 8901 -N -L 55432:<IP-container>:5432 codelab@101.96.66.224
 *
 *   # 3. Cửa sổ khác: điền mật khẩu vào packages/db/.env.prod-import
 *   #    (mẫu ở .env.prod-import.example, lấy POSTGRES_PASSWORD từ
 *   #     /etc/feedbackme/.env.prod trên server), rồi:
 *   pnpm import:course:prod -- --file bai-22.json --owner joynguyen7@gmail.com --dry-run
 *   pnpm import:course:prod -- --file bai-22.json --owner joynguyen7@gmail.com
 *
 * Prod đang thiếu migration B9 (FeedbackTemplate chưa có cột level/elaboration).
 * Script đã tránh chỗ đó — xem `upsertFeedbackTemplate` ở dưới.
 */

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { prisma } from "@feedbackme/db";
import { createCourse } from "../src/courses/courses";
import { setCourseProtectedMedia } from "../src/courses/protectedMedia";
import { createModule } from "../src/courses/modules";
import { createLesson } from "../src/courses/lessons";
import { createContentItem } from "../src/courses/contents";
import { createAssignment } from "../src/courses/assignments";
import { createQuiz } from "../src/quizzes/quizzes";
import { CreateQuestionInput, createQuestion } from "../src/quizzes/questions";
import { lessonSkillCode } from "../src/courses/autoTags";
import { getOwnedPracticeExamId } from "../src/courses/practiceBlock";
import { createPassage } from "../src/exam/passages";
import { createExamQuestion } from "../src/exam/questions";
import { createAudioAsset, createImageAsset } from "../src/exam/assets";
import { attachDialogueAudio, prepareDialogueAudio, type DialogueAudioContext } from "./dialogue-audio";
import { attachVocabAudio, attachVocabExamples, attachVocabTrack, createNeuVocabSynth, lessonAudioStore, type VocabAudioContext } from "./vocab-audio";
import { validateContentPayload } from "../src/courses/contentSchemas";
import { setVideoTranscript } from "../src/exam/passageAssets";
import {
  type ExamQuestionSpecT,
  PracticeSpec,
  assetProblems,
  bodyAssetRefs,
  buildPassageDoc,
  expandExamQuestion,
  practiceProblems,
  practiceQuestionCount,
  replaceBodyAssetRefs,
  withPassageLook,
  storePublicFile,
} from "./practice-spec";
import {
  LECTURE_INTRO_ANCHOR,
  LECTURE_OUTRO_ANCHOR,
  LectureScript,
  PodcastScript,
  saveNarrationScript,
} from "../src/narration";
import { LANGUAGE_SKILLS, LESSON_FONT_KEYS, LESSON_LAYOUT_KEYS, LESSON_PALETTE_KEYS } from "@feedbackme/shared-types";

// ── Định dạng file học liệu ───────────────────────────────────────────────────
// Giữ cho người soạn bài đọc và sửa được: `pairs`, `sequence`, `answers` là
// cách viết cho người, script tự bung ra thành `options` + `extra` mà
// CreateQuestionInput đòi.

const VocabItem = z.object({
  hanzi: z.string().min(1),
  pinyin: z.string().default(""),
  meaning: z.string().min(1),
  note: z.string().optional(),
});

const QuestionSpec = z.object({
  /**
   * Khoá định danh ổn định của câu hỏi, ghi vào `extra.manifestKey`.
   *
   * Không có nó thì thứ duy nhất để nhận ra "vẫn là câu hỏi ấy" là chính đề
   * bài — nên sửa một chữ trong đề là script sửa-một-bài coi như câu mới và
   * đẻ ra bản thứ hai. Đặt khoá cho câu nào dự tính còn sửa.
   */
  key: z.string().min(1).max(80).optional(),
  /** Câu cần tính toán: che đáp án cho tới khi học sinh bấm đã giải xong (docs/tieu-chi/quiz-nhap-ra-giay.md). */
  workOnPaper: z.boolean().optional(),
  type: z.enum([
    "mcq",
    "true_false",
    "fill_in",
    "short_answer",
    "ordering",
    "matching",
    "essay",
    "drag_drop_fill",
  ]),
  prompt: z.string().min(1),
  explanation: z.string().optional(),
  points: z.number().int().min(1).max(100).optional(),
  /** mcq / true_false — `misconception` là mã lỗi tư duy gắn vào phương án SAI */
  options: z
    .array(
      z.object({
        label: z.string().min(1),
        isCorrect: z.boolean(),
        misconception: z.string().min(1).optional(),
      }),
    )
    .optional(),
  /** fill_in / short_answer — mọi cách viết được chấp nhận */
  answers: z.array(z.string().min(1)).optional(),
  /** ordering — thứ tự đúng, viết đúng thứ tự */
  sequence: z.array(z.string().min(1)).optional(),
  /** ordering — các thứ tự đúng khác được chấp nhận (mỗi thứ tự là một mảng nhãn) */
  altSequences: z.array(z.array(z.string().min(1))).optional(),
  /** matching — từng cặp trái/phải */
  pairs: z.array(z.object({ left: z.string().min(1), right: z.string().min(1) })).optional(),
  /**
   * drag_drop_fill — các thẻ chữ để kéo vào ô trống. Đề bài đánh dấu ô bằng `[[1]]`, `[[2]]`…;
   * thẻ có `blank` là đáp án của ô đó, thẻ không có `blank` là thẻ gây nhiễu.
   */
  tokens: z.array(z.object({ label: z.string().min(1), blank: z.number().int().min(1).optional() })).optional(),
});

const DialogueTurn = z.object({
  speaker: z.string().min(1),
  zh: z.string().min(1),
  pinyin: z.string().optional(),
  vi: z.string().optional(),
});

const DialogueSpec = z.object({
  heading: z.string().optional(),
  /** Dòng dẫn cảnh, in nghiêng phía trên hội thoại. */
  scene: z.string().optional(),
  turns: z.array(DialogueTurn).min(1),
});

/**
 * Tài nguyên hội thoại của LMS (loại `dialogue`): mỗi lượt có chữ gốc, phiên âm (`reading`) và bản dịch (`translation`) để học viên bật/tắt
 * riêng, cùng audio từng lượt. Khác `DialogueSpec` ở trên (chỉ vẽ HTML cố định trong thân bài). Đặt giữa thân bài bằng mốc `:::dialogue n`.
 */
const DialogueItemTurn = z.object({
  speaker: z.string().min(1).max(40),
  text: z.string().min(1).max(1_000),
  reading: z.string().max(1_000).optional(),
  translation: z.string().max(1_000).optional(),
  /** Audio của lượt: đường dẫn tương đối trong thư mục assets (vd do `make-dialogue-audio.ts` sinh). */
  audio: z.string().min(1).max(300).optional(),
});

/** Người nói và avatar khuôn mặt: `avatar` là tệp tương đối trong thư mục assets, importer tải lên kho ảnh bài học rồi ghi URL vào `speakers[].avatarUrl`. */
const DialogueItemSpeaker = z.object({
  name: z.string().min(1).max(40),
  avatar: z.string().min(1).max(300).optional(),
});

const DialogueItemSpec = z.object({
  title: z.string().max(200).optional(),
  caption: z.string().max(600).optional(),
  readingLabel: z.string().max(40).optional(),
  speakers: z.array(DialogueItemSpeaker).max(20).optional(),
  turns: z.array(DialogueItemTurn).min(1).max(100),
});
type DialogueItemSpecT = z.infer<typeof DialogueItemSpec>;

/**
 * Khối audio của LMS (loại `audio`): một trình phát đặt giữa thân bài (vd nghe và đọc theo các từ mới), không có câu hỏi. Bài luyện chỉ có audio
 * không hiện trên trang vì không có câu hỏi nào, nên dùng khối này. Tệp nằm trong thư mục assets; đặt bằng mốc `:::audio n`.
 */
const AudioItemSpec = z.object({
  audio: z.string().min(1).max(300),
  title: z.string().max(200).optional(),
  caption: z.string().max(600).optional(),
});
type AudioItemSpecT = z.infer<typeof AudioItemSpec>;

export function audioPayload(a: AudioItemSpecT, url: string): { url: string } & Record<string, unknown> {
  return { url, ...(a.title ? { title: a.title } : {}), ...(a.caption ? { caption: a.caption } : {}) };
}

/**
 * Payload của mục `dialogue` (chưa có audio). `avatarUrls` = tệp avatar → URL đã tải lên; người nói chưa có URL (kiểm khô, chưa tải) vẫn
 * được ghi theo tên để hiện vòng tròn chữ cái đầu.
 */
export function dialoguePayload(d: DialogueItemSpecT, avatarUrls?: ReadonlyMap<string, string>): { turns: Array<{ speaker: string; text: string; reading?: string; translation?: string; audioUrl?: string }> } & Record<string, unknown> {
  return {
    ...(d.title ? { title: d.title } : {}),
    ...(d.caption ? { caption: d.caption } : {}),
    readingLabel: d.readingLabel ?? "Pinyin",
    ...(d.speakers?.length
      ? {
          speakers: d.speakers.map((sp) => {
            const url = sp.avatar ? avatarUrls?.get(sp.avatar) : undefined;
            return { name: sp.name, ...(url ? { avatarUrl: url } : {}) };
          }),
        }
      : {}),
    turns: d.turns.map((t) => ({
      speaker: t.speaker,
      text: t.text,
      ...(t.reading ? { reading: t.reading } : {}),
      ...(t.translation ? { translation: t.translation } : {}),
    })),
  };
}

/**
 * Bảng hai cột chữ Hán → nghĩa (mẫu câu, cách đọc…). Phải là dữ liệu có cấu
 * trúc chứ không viết vào `body`: bảng markdown chỉ render được ở cỡ chữ nền
 * 14px, chữ Hán bé tí bên cạnh hội thoại 28px.
 */
const PatternsSpec = z.object({
  heading: z.string().optional(),
  note: z.string().optional(),
  rows: z.array(z.object({ zh: z.string().min(1), vi: z.string().min(1) })).min(1),
});

/** Đường dẫn cùng-origin (không phải `//host` hay `/\\host`) hoặc https. */
export function isSafeEmbedUrl(v: string): boolean {
  return /^\/(?![/\\])/.test(v) || /^https:\/\//i.test(v);
}

/**
 * Bài tập (Assignment) của bài học. `responseFormat: "audio"` cho bài nói (nút ghi âm + "Nhận góp ý bài nói"), `"text"` cho bài viết
 * (nút "Nhận góp ý bài viết"); hai góp ý AI chỉ bật ở khoá `languageMode`. Mặc định không tính vào điểm khoá (`countsTowardGrade: false`).
 */
export const AssignmentSpec = z.object({
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(20_000),
  responseFormat: z.enum(["text", "audio"]).default("text"),
  maxScore: z.number().int().positive().max(1000).optional(),
  rubricText: z.string().max(5_000).optional(),
  countsTowardGrade: z.boolean().default(false),
});

export const LessonSpec = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(2_000).optional(),
  vocab: z.array(VocabItem).optional(),
  dialogue: DialogueSpec.optional(),
  /** Tài nguyên hội thoại của LMS (có phiên âm, bản dịch bật/tắt và audio từng lượt); đặt giữa thân bài bằng `:::dialogue n`. */
  dialogues: z.array(DialogueItemSpec).max(8).optional(),
  /** Khối audio của LMS (trình phát, không câu hỏi); đặt giữa thân bài bằng `:::audio n`. */
  audios: z.array(AudioItemSpec).max(12).optional(),
  patterns: PatternsSpec.optional(),
  body: z.string().optional(),
  /**
   * Mục tiêu bài học, viết bằng động từ hành vi ("phân biệt được", "xếp được")
   * chứ không phải "hiểu về" — mục tiêu nào không quan sát được thì cũng không
   * kiểm tra được, và người học không biết lấy gì làm mốc đã đạt hay chưa.
   */
  objectives: z.array(z.string().min(1).max(500)).max(10).optional(),
  /**
   * Câu dẫn đứng trên danh sách mục tiêu. Mặc định xưng "bạn" (khoá cho sinh
   * viên); khoá nói với giảng viên đặt "Học xong bài này, thầy/cô có thể:".
   */
  objectivesLead: z.string().min(1).max(200).optional(),
  /**
   * Bỏ dải "n phút · n phần · n câu" đầu bài. Khoá ngoại ngữ theo sách: thanh bài bên trái đã có số phút,
   * còn "1 section" không nói gì với người học, nên dải chỉ làm trang thêm một khối trống.
   */
  hideMeta: z.boolean().optional(),
  /**
   * Tổng kết cuối bài — vài ý người học nên mang theo. Chèn NGAY TRƯỚC mục
   * luyện tập chứ không phải sau cùng: đọc xong nội dung là tới tổng kết, rồi
   * mới tới bài tập; đặt sau phần nguồn tham khảo thì không ai còn đọc.
   */
  summary: z.array(z.string().min(1).max(500)).max(8).optional(),
  /**
   * Mục lục đầu bài. Bỏ trống = tự quyết: bài có từ 4 tiêu đề `##` trở lên thì
   * có mục lục, ngắn hơn thì không (mục lục 2 dòng chỉ tổ chiếm chỗ).
   */
  toc: z.boolean().optional(),
  /**
   * Cắt thân bài thành mỗi mục cấp 2 một khối nội dung riêng, thay vì một khối
   * dài. Dùng khi bài cần chèn ghi chú giảng viên xen giữa các mục — ghi chú là
   * khối riêng, nên chỉ chèn được vào KHE giữa hai khối.
   *
   * Cắt sau khi đã render nguyên bài, không phải render từng mục: mục lục và số
   * thứ tự tiêu đề được đánh một lần cho cả bài, cắt trước thì mỗi mục lại tự
   * đánh số từ 1.
   */
  splitSections: z.boolean().optional(),
  /**
   * Khối nhúng tương tác (khối `embed`) — đồ thị kéo được, mô phỏng. Chèn NGAY SAU mục
   * có tiêu đề `afterSection` (cần `splitSections`, vì chỉ có khe giữa hai khối mới
   * chèn được); bỏ trống thì đặt sau mọi khối chữ. `url` là đường dẫn cùng-origin
   * (`/widgets/...`) hoặc https — http bị chặn mixed content, `//host` trỏ sang host khác.
   */
  embeds: z
    .array(
      z.object({
        url: z.string().refine(isSafeEmbedUrl, { message: "url phải là đường dẫn /… cùng origin hoặc https://…" }),
        height: z.number().int().positive().max(1600).optional(),
        afterSection: z.string().min(1).max(200).optional(),
        /**
         * Đặt khối nhúng lên đầu bài, trước mọi khối chữ. Trang bài ẩn phần đứng trước khung slide có màn hình bìa
         * (`withoutDeckIntro`), nên bài vừa có khung slide vừa có phần đọc lại thì khung phải đứng đầu.
         */
        atStart: z.boolean().optional(),
      }),
    )
    .max(6)
    .optional(),
  /**
   * Thời lượng học dự kiến, tính bằng phút — con số hiện trên đầu bài và ghi
   * vào `Lesson.durationSec`.
   *
   * Bỏ trống thì ước lượng theo số từ (200 từ/phút). Ước lượng ấy chỉ đúng cho
   * bài thuần chữ: bài có bảng, hình, hoạt động luyện tập thì thời gian thật
   * dài hơn nhiều, và người học lấy con số đó để xếp lịch nên đừng để nó nói
   * dối.
   */
  durationMin: z.number().int().min(1).max(600).optional(),
  /** Kỹ năng chính của bài (nghe/nói/đọc/viết): hồ sơ kỹ năng và thẻ "Tiến độ theo kỹ năng" của khoá ngoại ngữ đếm bài theo trường này. */
  languageSkill: z.enum(LANGUAGE_SKILLS).optional(),
  /**
   * Bảng màu + phông chữ của bài (giống nút "Giao diện" khi giảng viên sửa khối văn bản). Áp cho mọi khối
   * văn bản của bài, để cả bài một giọng.
   */
  look: z
    .object({ palette: z.enum(LESSON_PALETTE_KEYS), font: z.enum(LESSON_FONT_KEYS).optional() })
    .optional(),
  /**
   * Thân bài theo BỐ CỤC — mỗi mục một khối `<section class="lesson-section" data-layout>`, cùng bộ bố cục
   * với "Bài học từ tài liệu": `text`, `cards` (thẻ xếp lưới), `compare` (hai cột đối chiếu), `steps` (các
   * bước nối nhau), `faq` (hỏi đáp gập mở), `stats` (con số nổi bật), `image`. Mỗi `part` là một thẻ / cột /
   * bước / câu hỏi: `title` thành tiêu đề nhỏ, `md` viết markdown như `body`. `intro` là đoạn dẫn trên lưới.
   * Đứng SAU `body` nếu có cả hai.
   */
  sections: z
    .array(
      z.object({
        layout: z.enum(LESSON_LAYOUT_KEYS),
        title: z.string().min(1).max(200),
        intro: z.string().optional(),
        /** Chỉ cho `steps`: ở trang học viên các bước hiện dần theo nút "Bước tiếp" (lời giải mẫu môn Toán). */
        reveal: z.boolean().optional(),
        parts: z.array(z.object({ title: z.string().max(200).optional(), md: z.string().default("") })).min(1),
        /** Markdown đứng sau lưới (ghi nhớ, ví dụ, mẹo…), cùng khối với mục. */
        outro: z.string().optional(),
      }),
    )
    .optional(),
  /**
   * Thẻ ghi nhớ — tạo một khối danh sách từ (`vocab_list`) để học viên lật thẻ ôn ngắt quãng ở trang
   * "Thẻ ghi nhớ" của khoá. Đứng ngay trước tổng kết.
   */
  flashcards: z
    .object({
      title: z.string().max(200).optional(),
      items: z
        .array(
          z.object({
            term: z.string().min(1).max(200),
            /** Phiên âm (pinyin) của từ; tách riêng để thẻ lật hiện phiên âm một mình. */
            reading: z.string().max(200).optional(),
            meaning: z.string().min(1).max(1_000),
            example: z.string().max(1_000).optional(),
            /** Phiên âm và bản dịch của câu ví dụ. */
            exampleReading: z.string().max(1_000).optional(),
            exampleMeaning: z.string().max(1_000).optional(),
            note: z.string().max(1_000).optional(),
          }),
        )
        .min(1),
    })
    .optional(),
  /**
   * Lời giảng cho nút "Nghe giảng": mỗi đoạn có `anchor` là `mo-dau`, `tong-ket` hoặc đúng tiêu đề một mục của bài để
   * trang tô sáng và tự cuộn theo. Chỉ lưu CHỮ (trạng thái "chưa có giọng"); tạo giọng là việc của quản trị sau đó.
   */
  lecture: LectureScript.optional(),
  /** Kịch bản podcast hai người dẫn, lưu cùng cách với `lecture`. */
  podcast: PodcastScript.optional(),
  /**
   * Khối "Bài luyện" (đoạn văn/bài nghe + câu hỏi tự chấm, đáp án và giải thích hiện sau khi kiểm tra). Xếp sau các khối
   * văn bản và thẻ ghi nhớ. Tệp audio/ảnh của đoạn nằm trong thư mục `--assets` (mặc định `assets/` cạnh manifest).
   */
  practices: z.array(PracticeSpec).max(8).optional(),
  /** Bài tập nộp bài (nói ghi âm / viết). Học viên nộp ở tab "Bài tập" của bài. */
  assignments: z.array(AssignmentSpec).max(6).optional(),
  quiz: z
    .object({
      title: z.string().min(1).max(200),
      passThresholdPct: z.number().int().min(0).max(100).optional(),
      /**
       * Bắt học viên tự chấm độ tự tin cho TỪNG câu. Mặc định của DB là bật;
       * để đây cho thấy rõ chứ không để nó lặng lẽ bật sau lưng người soạn —
       * bật thì mỗi câu tốn thêm một thao tác, mà tắt thì mất dữ liệu
       * tự tin × đúng/sai (biết mà sai khác hẳn đoán mò mà đúng).
       */
      requireConfidence: z.boolean().optional(),
      /**
       * Giới hạn thời gian làm bài, tính bằng giây. Đồng hồ đếm từ lúc học
       * viên bấm bắt đầu (`attempt.startedAt`), không phải từ lúc mở trang.
       * Bỏ trống = không giới hạn.
       */
      timeLimitSec: z.number().int().min(30).max(86_400).optional(),
      /** Số lượt làm tối đa. Bỏ trống = làm lại bao nhiêu lần cũng được. */
      maxAttempts: z.number().int().min(1).max(100).optional(),
      questions: z.array(QuestionSpec).min(1),
    })
    .optional(),
});

export const Manifest = z.object({
  course: z.object({
    title: z.string().min(1).max(200),
    slug: z
      .string()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/)
      .optional(),
    description: z.string().min(1).max(20_000),
    language: z.string().min(2).max(10).optional(),
    level: z.enum(["beginner", "intermediate", "advanced"]).optional(),
    category: z.string().max(80).optional(),
    personalizationEnabled: z.boolean().optional(),
    /** Khoá ngoại ngữ: bật khung bài học 3 cột và các tính năng Language (cần personalizationEnabled). */
    languageMode: z.boolean().optional(),
    /** Học liệu có bản quyền: bật cờ `protectedMedia` sau khi nhập (file chỉ mở cho người có quyền vào khoá). */
    protectedMedia: z.boolean().optional(),
    /** Phong cách sách giáo trình: màu nhấn "r,g,b" (xem `setBookStyle`). */
    bookStyle: z.object({ accent: z.string().regex(/^\d{1,3},\d{1,3},\d{1,3}$/) }).optional(),
  }),
  /**
   * Lỗi tư duy điển hình của bài. Gắn vào phương án sai để Feedback Engine
   * nói được HỌC VIÊN SAI Ở ĐÂU, thay vì một câu chung chung.
   */
  misconceptions: z
    .array(
      z.object({
        code: z.string().min(1).max(120),
        name: z.string().min(1).max(200),
        description: z.string().min(1),
      }),
    )
    .optional(),
  /** Lời phản hồi hiển thị khi học viên dính lỗi tương ứng. Không có `misconception` = template chung. */
  feedbackTemplates: z
    .array(
      z.object({
        misconception: z.string().min(1).optional(),
        body: z.string().min(1),
        priority: z.number().int().min(0).max(1000).optional(),
      }),
    )
    .optional(),
  modules: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        description: z.string().max(2_000).optional(),
        lessons: z.array(LessonSpec).min(1),
      }),
    )
    .min(1),
});

export type QuestionSpec = z.infer<typeof QuestionSpec>;
type VocabItem = z.infer<typeof VocabItem>;
type DialogueSpec = z.infer<typeof DialogueSpec>;
type PatternsSpec = z.infer<typeof PatternsSpec>;

// ── Bung câu hỏi sang dạng API ────────────────────────────────────────────────

/**
 * `ordering` và `matching` để isCorrect=false trên MỌI option — giống hệt
 * AddQuestionForm. Chấm điểm hai loại này đọc orderIndex / extra.pairKey chứ
 * không đọc isCorrect; đặt true sẽ khiến UI giảng viên gắn nhãn "đáp án đúng"
 * lên từng mảnh rời của câu hỏi.
 */
export function expandQuestion(
  q: QuestionSpec,
  orderIndex: number,
  mcIds?: Map<string, string>,
): Record<string, unknown> {
  const base = {
    type: q.type,
    prompt: q.prompt,
    explanation: q.explanation,
    points: q.points,
    orderIndex,
    ...(q.key || q.workOnPaper || q.altSequences?.length
      ? {
          extra: {
            ...(q.key ? { manifestKey: q.key } : {}),
            ...(q.workOnPaper ? { workOnPaper: true } : {}),
            ...(q.altSequences?.length ? { altSequences: q.altSequences } : {}),
          },
        }
      : {}),
  };

  switch (q.type) {
    case "essay":
      return base;

    case "fill_in":
    case "short_answer":
      return {
        ...base,
        options: (q.answers ?? []).map((label) => ({ label, isCorrect: true })),
      };

    case "ordering":
      return {
        ...base,
        options: (q.sequence ?? []).map((label) => ({ label, isCorrect: false })),
      };

    case "drag_drop_fill":
      return {
        ...base,
        options: (q.tokens ?? []).map((t) => ({
          label: t.label,
          isCorrect: false,
          ...(t.blank ? { extra: { blankIndex: t.blank } } : {}),
        })),
      };

    case "matching": {
      // Trang làm bài hiện cột phải theo đúng thứ tự tạo, không đảo — để y như `pairs` thì cột phải xếp
      // thẳng hàng với cột trái và lộ đáp án. Xoay cột phải lệch một nấc: chấm theo `pairKey` nên không đổi
      // kết quả, mà không cặp nào còn nằm ngang hàng nhau.
      const pairs = q.pairs ?? [];
      const lefts = pairs.map((p, i) => ({ label: p.left, isCorrect: false, extra: { side: "left", pairKey: `p${i + 1}` } }));
      const rights = pairs.map((p, i) => ({ label: p.right, isCorrect: false, extra: { side: "right", pairKey: `p${i + 1}` } }));
      return { ...base, options: [...lefts, ...rights.slice(1), ...rights.slice(0, 1)] };
    }

    default:
      return {
        ...base,
        options: (q.options ?? []).map((o) => ({
          label: o.label,
          isCorrect: o.isCorrect,
          ...(o.misconception ? { misconceptionId: mcIds?.get(o.misconception) } : {}),
        })),
      };
  }
}

/**
 * Cỡ chữ cho phần tiếng Trung. `prose-sm` của LessonContent đặt nền 14px —
 * quá nhỏ để nhìn rõ nét chữ Hán, nên chữ Hán được phóng gấp đôi.
 *
 * Đặt bằng thuộc tính `style` nội tuyến chứ không bằng class Tailwind: nội
 * dung này nằm trong DB, Tailwind chỉ sinh CSS từ mã nguồn nên class lạ sẽ
 * không có style nào cả. `style` thì DOMPurify giữ lại (SafeHtml ADD_ATTR).
 */
const ZH_SIZE = "1.75rem"; // gấp đôi nền 0.875rem của prose-sm
const ZH_SIZE_TABLE = "1.6rem";
const SUB_SIZE = "1.05rem";
/**
 * Cỡ chữ cho văn xuôi (`body`) — tách khỏi SUB_SIZE của pinyin/bản dịch.
 *
 * `prose-sm` của LessonContent đặt nền 14px: đủ cho một dòng dịch nằm dưới
 * câu chữ Hán, quá nhỏ để đọc liền vài trăm chữ. Mọi khối cùng cấp — đoạn
 * văn, danh sách, ô bảng, trích dẫn — dùng CHUNG một cỡ để trang không nhấp
 * nhô; chỉ tiêu đề và chú thích hình lệch ra khỏi thang này.
 */
let TEXT = "1.25rem";
/**
 * Phong cách sách giáo trình (`course.bookStyle`): bài viết theo giao diện trang sách — dải tên kỹ năng, số và chữ cái bài tập màu nhấn của sách, hộp
 * TIP kẻ hai đầu, chữ và dãn dòng cùng cỡ với phiếu bài tập. Một màu nhấn duy nhất (r,g,b) thay cho bảng màu nhiều mục của các khoá khác.
 */
let BOOK: { acc: string } | null = null;
export function setBookStyle(acc: string | null): void {
  BOOK = acc ? { acc } : null;
  TEXT = acc ? "1.0625rem" : "1.25rem";
}
const CAPTION = "1rem";
/**
 * Màu nhận diện cho từng mục cấp 2, lặp lại theo thứ tự.
 *
 * Chỉ giữ phần "r,g,b" để chỗ dùng tự chọn độ trong: nền thì nhạt (0.10–0.16),
 * chữ và vạch thì đậm. Cách này đọc được trên CẢ nền sáng lẫn nền tối — điều
 * mà một mã màu cố định không làm được, vì học liệu nằm trong DB còn giao diện
 * thì đổi theo chủ đề sáng/tối của người dùng.
 *
 * Không dùng đỏ: trong giao diện màu đỏ đã mang nghĩa lỗi.
 */
const SECTION_HUES = [
  "59,130,246", // lam
  "139,92,246", // tím
  "13,148,136", // ngọc
  "217,150,40", // hổ phách
  "219,90,140", // hồng sen
] as const;

/**
 * Bản đậm hơn của cùng dải màu, dùng cho CHỮ tiêu đề.
 *
 * Màu ở `SECTION_HUES` chỉ an toàn khi làm nền nhạt hoặc vạch kẻ. Đem nguyên
 * chúng ra làm màu chữ thì hỏng tương phản: hổ phách gốc chỉ đạt 2.52:1 trên
 * nền trắng, dưới cả ngưỡng 3:1 của chữ lớn. Năm giá trị dưới đây đã được đo
 * để đạt ≥4:1 trên CẢ nền trắng lẫn nền tối #111827 — khoá học này dạy WCAG
 * thì trang của nó không được vi phạm.
 */
const SECTION_TEXT_HUES = [
  "40,118,245", // lam    — 4.20 trên trắng · 4.22 trên tối
  "138,91,246", // tím    — 4.28 · 4.15
  "12,141,129", // ngọc   — 4.08 · 4.34
  "165,113,29", // hổ phách — 4.22 · 4.21
  "214,67,124", // hồng   — 4.24 · 4.18
] as const;

/** Xám trung tính — đọc được trên cả nền sáng lẫn nền tối. */
const MUTED = "rgba(127,127,127,0.95)";
const RULE = "rgba(127,127,127,0.32)";

/**
 * Neo cho tiêu đề: bỏ dấu tiếng Việt rồi rút về [a-z0-9-].
 *
 * Không dùng thẳng tiêu đề có dấu làm `id`: nó vẫn chạy trên trình duyệt hiện
 * đại nhưng link chép ra ngoài bị mã hoá phần trăm thành một chuỗi không đọc
 * được, và vài công cụ vẫn vấp. Tiền tố "muc-" để không đụng id nào của ứng
 * dụng.
 */
function slugify(raw: string): string {
  const base = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `muc-${base || "phan"}`;
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function vocabTable(items: VocabItem[]): string {
  const hasNote = items.some((v) => v.note);
  const th = `padding:.45rem .6rem;text-align:left;font-size:.9rem;font-weight:600;color:${MUTED};border-bottom:1px solid ${RULE}`;
  const td = `padding:.45rem .6rem;border-bottom:1px solid ${RULE};vertical-align:middle`;
  const rows = items
    .map(
      (v) =>
        `<tr>` +
        `<td style="${td};font-size:${ZH_SIZE_TABLE};line-height:1.5;white-space:nowrap">${esc(v.hanzi)}</td>` +
        `<td style="${td};font-size:${SUB_SIZE};font-style:italic;color:${MUTED};white-space:nowrap">${esc(v.pinyin)}</td>` +
        `<td style="${td};font-size:${SUB_SIZE}">${esc(v.meaning)}</td>` +
        (hasNote
          ? `<td style="${td};font-size:.95rem;color:${MUTED}">${esc(v.note ?? "")}</td>`
          : "") +
        `</tr>`,
    )
    .join("");
  return (
    `<h2 style="font-size:1.35rem;margin:0 0 .75rem">Từ vựng</h2>` +
    `<div style="overflow-x:auto">` +
    `<table style="width:100%;border-collapse:collapse;margin:0">` +
    `<thead><tr>` +
    `<th style="${th}">Chữ Hán</th><th style="${th}">Pinyin</th><th style="${th}">Nghĩa</th>` +
    (hasNote ? `<th style="${th}">Ghi chú</th>` : "") +
    `</tr></thead><tbody>${rows}</tbody></table></div>`
  );
}

/**
 * Phóng to mọi cụm chữ Hán nằm lẫn trong câu tiếng Việt.
 *
 * Đây là điều markdown không làm được: cỡ chữ đặt cho cả khối, mà một dòng
 * kiểu "试试 → 试了试" có cả hai hệ chữ. Chữ Hán nét dày hơn chữ Latin nhiều
 * nên ở 14px là không đọc được nét.
 *
 * Dải ký tự gồm cả dấu câu toàn phần （）、。？ để chúng to theo chữ, không bị
 * tụt lại một mình ở cỡ nhỏ.
 */
const CJK_RUN = /[　-〿㐀-䶿一-鿿＀-￯]+/g;

function zoomCjk(html: string): string {
  return html.replace(CJK_RUN, (m) => `<span style="font-size:1.3em">${m}</span>`);
}

/**
 * Công thức trong dòng: `$x^2-5x+6=0$`. Theo luật của pandoc để "$" tiền tệ không bị bắt nhầm: ngay sau "$" mở và
 * ngay trước "$" đóng không được có khoảng trắng, và sau "$" đóng không được là chữ số ("giá $5 và $10" không phải
 * công thức). Chỉ lưu nguồn LaTeX; trang học viên dựng bằng KaTeX (apps/web/src/lib/mathRender.ts).
 */
const MATH_INLINE = /\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?!\d)/g;

function mathSpan(latex: string): string {
  return `<span class="math-inline" data-latex="${esc(latex)}">${esc(latex)}</span>`;
}

/** Định dạng trong dòng: **đậm**, *nghiêng*, `mã`, `$công thức$`. Escape TRƯỚC, rồi mới gắn thẻ. */
function inline(raw: string): string {
  // Công thức cất ra trước: LaTeX đầy "_", "*", "^" mà các luật in đậm / nghiêng bên dưới sẽ phá nát.
  const maths: string[] = [];
  const stashed = raw.replace(MATH_INLINE, (_m, latex: string) => {
    maths.push(latex);
    return `\uE000${maths.length - 1}\uE001`;
  });
  const html = esc(stashed)
    // Ảnh trong dòng (vd. chân dung nhân vật trong ô bảng): `![mô tả](/api/lesson-media/images/<tệp>)`; ảnh đứng riêng một dòng vẫn do nhánh `![…]` ở markdownToHtml xử lý.
    .replace(
      /!\[([^\]]*)\]\((\/api\/lesson-media\/images\/[\w.-]+)\)/g,
      `<img src="$2" alt="$1" loading="lazy" width="64" height="64" style="width:4rem;height:4rem;border-radius:9999px;object-fit:cover">`,
    )
    .replace(
      // Dạng "unrolled loop": tuyến tính, không có định lượng lồng nhau. Vẫn
      // nhận URL có một cấp ngoặc (trang File của Wikimedia), nhưng không thể
      // bùng nổ quay lui khi chuỗi không khớp.
      /\[([^\]]+)\]\((https?:\/\/[^()\s]*(?:\([^()\s]*\)[^()\s]*)*)\)/g,
      `<a href="$2" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">$1</a>`,
    )
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
    .replace(
      /`([^`]+)`/g,
      `<code style="background:rgba(127,127,127,.14);padding:.1em .35em;border-radius:.25em">$1</code>`,
    );
  // Chạy sau cùng: thẻ do các bước trên sinh ra không chứa ký tự CJK nên
  // không có nguy cơ chèn span vào giữa tên thẻ.
  return zoomCjk(html).replace(/\uE000(\d+)\uE001/g, (_m, i: string) => mathSpan(maths[Number(i)]!));
}

/**
 * Markdown → HTML cho phần `body`, để mọi bài dùng chung một thang cỡ chữ với
 * hội thoại và bảng mẫu câu.
 *
 * Hỗ trợ đúng những gì giáo trình này dùng: tiêu đề `##`/`###`, đoạn văn, gạch
 * đầu dòng `-`, danh sách đánh số, trích dẫn `>`, đường kẻ `---`, bảng GFM, và
 * định dạng trong dòng. Dòng nào không khớp thì coi như đoạn văn — hỏng thì
 * hỏng lộ ra chứ không mất chữ.
 */
export function markdownToHtml(
  md: string,
  opts: { toc?: boolean; beforeLastSection?: string; hue?: string; textHue?: string } = {},
): string {
  const lines = md.split("\n");
  const out: string[] = [];
  // Tiêu đề cấp 2 gom lại để dựng mục lục; đếm trùng để hai mục cùng tên
  // không nhận cùng một neo.
  const headings: Array<{ id: string; text: string; at: number }> = [];
  const used = new Map<string, number>();
  const h2Total = lines.filter((l) => /^## \S/.test(l.trim())).length;
  // Màu của mục đang đọc dở — bảng, trích dẫn trong mục lấy theo màu này.
  // Khối gấp gọn render lồng nên phải nhận màu của mục cha, nếu không nội dung
  // bên trong nó đột ngột đổi sang màu của mục 1.
  let hue: string = BOOK ? BOOK.acc : (opts.hue ?? SECTION_HUES[0]!);
  let textHue: string = BOOK ? BOOK.acc : (opts.textHue ?? SECTION_TEXT_HUES[0]!);
  // Mục lục đánh số 1. 2. 3. thì tiêu đề trong bài cũng phải mang số ấy —
  // không có số thì người đọc phải dò lại bằng tên, đúng việc mà mục lục sinh
  // ra để khỏi phải làm.
  const wantToc = !BOOK && (opts.toc ?? h2Total >= 4) && h2Total >= 2;
  let h2Index = 0;
  const p = `margin:.7rem 0;font-size:${TEXT};line-height:1.8`;
  const td = `padding:.55rem .6rem;border-bottom:1px solid ${RULE};font-size:${TEXT};line-height:1.7;vertical-align:top`;
  const th = () =>
    `padding:.55rem .6rem;text-align:left;font-size:${CAPTION};font-weight:600;` +
    `background:rgba(${hue},.10);border-bottom:2px solid rgba(${hue},.35)`;
  let i = 0;

  const flushList = (ordered: boolean, items: string[]) => {
    const tag = ordered ? "ol" : "ul";
    out.push(
      `<${tag} style="margin:.7rem 0;padding-left:1.4rem;font-size:${TEXT};line-height:1.8">` +
        items.map((it) => `<li style="margin:.2rem 0">${inline(it)}</li>`).join("") +
        `</${tag}>`,
    );
  };

  while (i < lines.length) {
    const line = lines[i]!;
    const t = line.trim();

    if (t === "") { i++; continue; }

    // Công thức riêng một dòng / nhiều dòng giữa hai dấu `$$`.
    if (t.startsWith("$$")) {
      let body: string;
      if (t.length > 4 && t.endsWith("$$")) {
        body = t.slice(2, -2);
        i++;
      } else {
        const buf: string[] = [];
        const first = t.slice(2).trim();
        if (first) buf.push(first);
        i++;
        while (i < lines.length && !lines[i]!.trim().endsWith("$$")) {
          buf.push(lines[i]!);
          i++;
        }
        if (i < lines.length) {
          const last = lines[i]!.trim().slice(0, -2).trim();
          if (last) buf.push(last);
          i++;
        }
        body = buf.join("\n");
      }
      out.push(`<div class="math-block" data-latex="${esc(body.trim())}">${esc(body.trim())}</div>`);
      continue;
    }

    // Hình minh hoạ trên một dòng riêng: ![mô tả](url "chú thích").
    // Chú thích đi qua inline() nên viết được [tên nguồn](link) trong đó —
    // học liệu dùng lại hình của người khác thì dòng ghi nguồn phải nằm ngay
    // dưới hình, không dồn xuống cuối bài nơi không ai đọc.
    const img =
      /^!\[([^\]]*)\]\(([^()\s]*(?:\([^()\s]*\)[^()\s]*)*)(?:\s+"([^"]*)")?\)$/.exec(t);
    if (img) {
      out.push(
        `<figure style="margin:1.2rem 0">` +
          `<img src="${esc(img[2]!)}" alt="${esc(img[1] ?? "")}" loading="lazy" ` +
          // max-height cũng đặt thẳng vào thẻ: bản in và mọi nơi render lại HTML này
          // ngoài trang bài học đều không có lớp CSS của app để dựa vào.
          `style="max-width:100%;max-height:70vh;width:auto;height:auto;border:1px solid ${RULE};` +
          `border-radius:.5rem;display:block;margin-inline:auto">` +
          (img[3]
            ? `<figcaption style="font-size:${CAPTION};color:${MUTED};line-height:1.6;margin:.45rem 0 0">${inline(img[3])}</figcaption>`
            : "") +
          `</figure>`,
      );
      i++;
      continue;
    }

    // Khối HTML thô ```html … ``` — dùng cho sơ đồ tự vẽ bằng div + style
    // (thang khoảng cách, ô màu, lưới cột). SafeHtml bật USE_PROFILES.html
    // nên <svg> bị lọc sạch, còn div/table cùng thuộc tính style thì giữ
    // nguyên; vẽ bằng HTML là cách duy nhất có sơ đồ mà không phụ thuộc vào
    // một tệp ảnh đặt ở đâu đó bên ngoài.
    if (t.startsWith("```html")) {
      i++;
      const raw: string[] = [];
      while (i < lines.length && !lines[i]!.trim().startsWith("```")) {
        raw.push(lines[i]!);
        i++;
      }
      i++; // bỏ dòng đóng
      out.push(raw.join("\n"));
      continue;
    }

    // Dấu hiệu «trang sách»:  :::sach  (một dòng, không đóng). Chỉ chèn một phần tử ẩn `.hsk-front`; giao diện bài HSK (hskFront.css) thấy dấu này thì
    // dựng cả trang theo kiểu sách: đầu bài như bìa, mục như đầu chương, chữ có chân, bảng kẻ ngang. Đặt NGAY SAU tiêu đề mục đầu tiên (không đặt trước mọi
    // tiêu đề, vì phần đứng trước tiêu đề đầu sẽ thành một khối riêng, trống).
    if (/^:::sach\s*$/.test(t)) {
      out.push('<div class="hsk-front" aria-hidden="true"></div>');
      i++;
      continue;
    }

    // Dấu hiệu «màu giấy»:  :::mausach  (một dòng, không đóng). Như `:::sach` nhưng CHỈ đổi bảng màu của bài (nền giấy kem, mực ấm, xanh rêu, đỏ con dấu), giữ nguyên bố cục
    // của giao diện HSK; dùng cho các bài thường muốn cùng tông sách với phần mở đầu. Cũng đặt ngay sau tiêu đề mục đầu tiên.
    if (/^:::mausach\s*$/.test(t)) {
      out.push('<div class="hsk-paper" aria-hidden="true"></div>');
      i++;
      continue;
    }

    // Thẻ nhân vật:  :::nhanvat  rồi mỗi dòng `![mô tả](ảnh) | Tên | Chữ Hán | Vai trò`  rồi `:::`.
    // Thay cho bảng giới thiệu nhân vật: chân dung lớn trong thẻ riêng (lưới 3 cột, 1 cột trên điện thoại); kiểu dáng do CSS của giao diện bài (`.char-cards`).
    if (/^:::nhanvat\s*$/.test(t)) {
      i++;
      const cards: string[] = [];
      while (i < lines.length && lines[i]!.trim() !== ":::") {
        const row = lines[i]!.trim();
        i++;
        if (!row) continue;
        const [img, name = "", han = "", role = ""] = row.split(/\s*\|\s*/);
        const m = /^!\[([^\]]*)\]\(((?:\/api\/lesson-media\/images\/)[\w.-]+)\)$/.exec((img ?? "").trim());
        cards.push(
          `<article class="char-card">${m ? `<img class="char-photo" src="${esc(m[2]!)}" alt="${esc(m[1]!)}" loading="lazy">` : ""}<p class="char-name">${inline(name)}</p>${han ? `<p class="char-han">${inline(han)}</p>` : ""}${role ? `<p class="char-role">${inline(role)}</p>` : ""}</article>`,
        );
      }
      i++; // bỏ dòng đóng
      out.push(`<div class="char-cards">${cards.join("")}</div>`);
      continue;
    }

    // Khối gấp gọn:  :::mau Tiêu đề hiện trên nút  …nội dung…  :::
    //
    // Dùng cho mẫu nộp và bài làm mẫu ở phần luyện tập. Chúng phải NẰM SẴN
    // trong bài (người học cần tới lúc làm bài, không phải lúc đọc), nhưng
    // hiện ra ngay thì hỏng việc: thấy bài mẫu trước khi tự nghĩ là mất phần
    // tự nghĩ. Gấp lại thì người học tự chọn thời điểm mở.
    //
    // Dùng <details> của trình duyệt chứ không phải JavaScript: nó mở được
    // bằng bàn phím, in ra vẫn còn chữ, và SafeHtml giữ nguyên thẻ này.
    if (t.startsWith(":::")) {
      // `:::mau <tiêu đề>` — từ khoá loại đứng ngay sau ba dấu hai chấm, không
      // đoán theo chữ đầu: tiêu đề tiếng Việt cũng có thể bắt đầu bằng chữ
      // thường, đoán mò thì có ngày nuốt mất một từ của tiêu đề.
      // `:::practice n` — chỗ đặt Bài luyện số n (1, 2, …) GIỮA thân bài, đúng thứ tự của sách. Không có dấu này thì mọi bài luyện nằm sau
      // toàn bộ phần chữ. Dấu này chỉ là mốc để cắt khối lúc nhập (xem `placePractices`), không bao giờ được lưu vào bài.
      const slot = /^:::practice\s+(\d+)\s*$/.exec(t);
      if (slot) {
        out.push(`<div data-practice-slot="${slot[1]}"></div>`);
        i++;
        continue;
      }
      // `:::folio 9` — số trang của sách ở đầu khối bài (một dòng nhỏ, mờ, căn phải): học viên có sách đối chiếu được, người không có sách vẫn đọc bình thường.
      // `:::player /api/lesson-media/audio/<tệp>` (viết `:::player asset:<tệp>` trong học liệu; importer tải lên rồi đổi thành đường dẫn thật) —
      // trình phát audio nằm ngay trong khối chữ, vd đầu khung từ mới.
      const player = /^:::player\s+(\/api\/lesson-media\/audio\/[A-Za-z0-9._-]+)\s*$/.exec(t);
      if (player) {
        out.push(`<audio controls preload="metadata" src="${esc(player[1]!)}" style="display:block;width:100%;margin:.2rem 0 .9rem"></audio>`);
        i++;
        continue;
      }
      // `:::dialogue n` — chỗ đặt tài nguyên hội thoại số n (1, 2, …) giữa thân bài; cùng cơ chế với `:::practice n`.
      const dslot = /^:::dialogue\s+(\d+)\s*$/.exec(t);
      if (dslot) {
        out.push(`<div data-dialogue-slot="${dslot[1]}"></div>`);
        i++;
        continue;
      }
      // `:::vocab` — chỗ đặt bộ thẻ từ mới (`flashcards`) giữa thân bài (vd. ngay sau hội thoại, trước ngữ pháp). Không có mốc này thì thẻ nằm cuối bài như cũ.
      if (/^:::vocab\s*$/.test(t)) {
        out.push(`<div data-vocab-slot="1"></div>`);
        i++;
        continue;
      }
      // `:::audio n` — chỗ đặt khối audio số n giữa thân bài.
      const aslot = /^:::audio\s+(\d+)\s*$/.exec(t);
      if (aslot) {
        out.push(`<div data-audio-slot="${aslot[1]}"></div>`);
        i++;
        continue;
      }
      const folio = BOOK ? /^:::folio\s+(\d+)\s*$/.exec(t) : null;
      if (folio) {
        out.push(`<p style="margin:0 0 .6rem;text-align:right;font-size:.8125rem;letter-spacing:.04em;color:${MUTED}">Student\u2019s Book \u00b7 page ${folio[1]}</p>`);
        i++;
        continue;
      }
      const ref = BOOK ? /^:::ref\b\s*(.*)$/.exec(t) : null;
      if (ref) {
        // Dòng chỉ dẫn của sách: "page 104 LANGUAGEBANK" -> tam giác màu nhấn, số trang nhạt, tên ngân hàng đậm (một dòng, không đóng :::).
        const m2 = /^(page\s+\d+)\s+(.*)$/i.exec(ref[1]!.trim());
        out.push(
          `<p style="margin:.9rem 0;font-size:.95rem">` +
            `<span style="color:rgb(${BOOK!.acc});margin-right:.4rem">\u25b7</span>` +
            (m2
              ? `<span style="color:${MUTED}">${esc(m2[1]!)}</span> <strong style="color:rgb(${BOOK!.acc});letter-spacing:.02em;margin-left:.3rem">${esc(m2[2]!)}</strong>`
              : esc(ref[1]!)) +
            `</p>`,
        );
        i++;
        continue;
      }
      const bar = BOOK ? /^:::lessonbar\b\s*(.*)$/.exec(t) : null;
      if (bar) {
        // Dải đầu bài của sách: số bài + tên bài chữ hoa, bên phải các dòng G/P/V (ngữ pháp, phát âm, từ vựng) có vòng chữ cái.
        const [num, ...nameParts] = bar[1]!.split("|").map((x) => x.trim());
        const items: string[] = [];
        i++;
        while (i < lines.length && lines[i]!.trim() !== ":::") {
          const m3 = /^([A-Z])\s+(.*)$/.exec(lines[i]!.trim());
          if (m3) {
            items.push(
              `<li style="display:flex;align-items:center;gap:.5rem;margin:.1rem 0"><span style="flex:none;width:1.3rem;height:1.3rem;border-radius:50%;` +
                `background:#fff;color:rgb(${BOOK!.acc});font-size:.8rem;font-weight:700;display:inline-flex;align-items:center;justify-content:center">${esc(m3[1]!)}</span>` +
                `<span>${inline(m3[2]!)}</span></li>`,
            );
          }
          i++;
        }
        i++;
        out.push(
          `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:.5rem 1.4rem;margin:0 0 1.2rem;padding:.8rem 1.1rem;color:#fff;` +
            `background:linear-gradient(90deg,rgb(120,0,52),rgb(${BOOK!.acc}));border-radius:.35rem">` +
            `<span style="font-size:1.6rem;font-weight:700;line-height:1">${esc(num ?? "")}</span>` +
            `<span style="font-size:1.6rem;letter-spacing:.02em;text-transform:uppercase;flex:1 1 11rem;line-height:1.15">${esc(nameParts.join(" | "))}</span>` +
            (items.length ? `<ul style="list-style:none;margin:0;padding:0;font-size:.95rem;flex:1 1 15rem">${items.join("")}</ul>` : "") +
            `</div>`,
        );
        continue;
      }
      const box = BOOK ? /^:::(box|rules)\b\s*(.*)$/.exec(t) : null;
      if (box) {
        // Hộp của sách: `:::box [TIÊU ĐỀ]` (khung viền màu nhấn, vd. hộp từ, KEY PHRASES) và `:::rules` (hộp RULES có nhãn dọc ở mép trái).
        const inner: string[] = [];
        i++;
        while (i < lines.length && lines[i]!.trim() !== ":::") {
          inner.push(lines[i]!);
          i++;
        }
        i++;
        const content = markdownToHtml(inner.join("\n"), { toc: false });
        const acc = BOOK!.acc;
        if (box[1] === "rules") {
          out.push(
            `<div style="display:flex;gap:.8rem;margin:1.2rem 0;border:1.5px solid rgba(${acc},.7);background:rgba(${acc},.04)">` +
              `<div style="flex:none;writing-mode:vertical-rl;transform:rotate(180deg);padding:.6rem .35rem;font-weight:700;letter-spacing:.12em;` +
              `font-size:.85rem;color:rgb(${acc});border-left:1.5px solid rgba(${acc},.7)">RULES</div>` +
              `<div style="flex:1;min-width:0;padding:.2rem .9rem .2rem 0">${content}</div></div>`,
          );
        } else {
          const title = box[2]!.trim();
          out.push(
            `<div style="margin:1.1rem 0;border:1.5px solid rgba(${acc},.7);padding:.5rem .9rem">` +
              (title ? `<div style="font-weight:700;letter-spacing:.08em;font-size:.9rem;color:rgb(${acc});margin:0 0 .25rem">${esc(title)}</div>` : "") +
              `${content}</div>`,
          );
        }
        continue;
      }
      const tip = BOOK ? /^:::tip\b\s*(.*)$/.exec(t) : null;
      if (tip) {
        // Hộp "speakout TIP": kẻ màu nhấn hai đầu, tiêu đề đậm, chữ thường ở giữa.
        const inner: string[] = [];
        i++;
        while (i < lines.length && lines[i]!.trim() !== ":::") {
          inner.push(lines[i]!.trim());
          i++;
        }
        i++;
        out.push(
          `<aside style="margin:1.4rem 0;border-top:2px solid rgb(${BOOK!.acc});border-bottom:2px solid rgb(${BOOK!.acc});padding:.6rem .2rem">` +
            `<div style="font-weight:700;font-size:1.15rem;margin:0 0 .3rem"><span style="color:rgb(${BOOK!.acc})">speakout</span> ${esc(tip[1] || "TIP")}</div>` +
            `<div style="font-size:${TEXT};line-height:1.6">${inline(inner.filter(Boolean).join(" "))}</div></aside>`,
        );
        continue;
      }
      const open = /^:::(mau)\b\s*(.*)$/.exec(t);
      const title = (open ? open[2]! : t.slice(3)).trim() || T().moreTitle;
      i++;
      const inner: string[] = [];
      while (i < lines.length && lines[i]!.trim() !== ":::") {
        inner.push(lines[i]!);
        i++;
      }
      i++; // bỏ dòng đóng
      const body = markdownToHtml(inner.join("\n"), { toc: false, hue, textHue });
      out.push(
        `<details style="margin:1rem 0;border:1px solid rgba(${hue},.45);border-radius:.6rem;` +
          `background:rgba(${hue},.05);overflow:hidden">` +
          // Giữ tam giác mặc định của trình duyệt: nó tự xoay khi mở, còn mũi
          // tên tự vẽ thì đứng im và chỉ sai hướng một nửa số lần.
          `<summary style="cursor:pointer;padding:.7rem 1rem;font-size:${TEXT};font-weight:600;` +
          `color:rgb(${textHue})">${inline(title)}</summary>` +
          `<div style="padding:0 1rem 1rem">${body}</div>` +
          `</details>`,
      );
      continue;
    }

    if (t === "---") { out.push(`<hr style="border:0;border-top:1px solid ${RULE};margin:1.1rem 0">`); i++; continue; }

    const h = /^(#{2,4})\s+(.*)$/.exec(t);
    if (h) {
      const level = h[1]!.length;
      const size = level === 2 ? "1.7rem" : level === 3 ? "1.42rem" : "1.25rem";
      const text = h[2]!;
      let id = slugify(text);
      const seen = used.get(id) ?? 0;
      used.set(id, seen + 1);
      if (seen > 0) id = `${id}-${seen + 1}`;
      if (level === 2) headings.push({ id, text, at: out.length });
      if (level === 2 && !BOOK) {
        hue = SECTION_HUES[h2Index % SECTION_HUES.length]!;
        textHue = SECTION_TEXT_HUES[h2Index % SECTION_TEXT_HUES.length]!;
      }
      const num = level === 2 && wantToc ? ++h2Index : null;
      // scroll-margin-top: chừa chỗ cho thanh tiêu đề dính trên cùng, nếu
      // không thì nhảy tới neo sẽ để tiêu đề nằm khuất dưới thanh đó.
      if (level === 2 && BOOK) {
        // Dải tên kỹ năng như đầu mục của sách: "GRAMMAR · PRESENT TENSES" -> dải màu chuyển nhạt dần có tên kỹ năng chữ trắng, dòng phụ in hoa dưới dải.
        const parts = text.split(" · ");
        const name = parts[0]!;
        const sub = parts.length > 1 ? parts.slice(1).join(" · ") : "";
        const plus = /\bplus$/i.test(name) ? name.replace(/\s*plus$/i, "") : null;
        out.push(
          `<h2 id="${id}" style="font-size:1rem;margin:2rem 0 .8rem;scroll-margin-top:5rem">` +
            `<span style="display:block;padding:.2rem 1rem;background:linear-gradient(90deg,rgb(${BOOK.acc}),rgba(${BOOK.acc},.1));` +
            `color:#fff;font-size:1.3rem;font-weight:600;letter-spacing:.03em;text-transform:uppercase">` +
            `${plus !== null ? `${esc(plus)} <i style="opacity:.85">plus</i>` : inline(name)}</span>` +
            (sub
              ? `<span style="display:block;margin:.4rem 0 0 .25rem;font-size:1.05rem;font-weight:700;letter-spacing:.02em;text-transform:uppercase">${inline(sub)}</span>`
              : "") +
            `</h2>`,
        );
      } else if (level === 2) {
        const badge = num
          ? `<span style="display:inline-flex;align-items:center;justify-content:center;` +
            `min-width:2rem;height:2rem;border-radius:.5rem;background:rgba(${hue},.16);` +
            `color:rgb(${textHue});font-size:1.1rem;font-weight:700;flex:none">${num}</span>`
          : "";
        out.push(
          `<h2 id="${id}" style="font-size:${size};margin:2.4rem 0 .9rem;scroll-margin-top:5rem;` +
            `display:flex;align-items:center;gap:.65rem;padding-bottom:.45rem;` +
            `border-bottom:2px solid rgba(${hue},.38);color:rgb(${textHue})">` +
            `${badge}<span>${inline(text)}</span></h2>`,
        );
      } else {
        // Cấp 3 nhận cùng màu với mục cha, đánh dấu bằng một vạch dọc ngắn —
        // đủ để mắt biết nó thuộc về mục nào khi lướt, không cần thêm khung.
        // "Nhóm 3–4 người (20 phút)" → tên ở tiêu đề, thời lượng thành thẻ
        // nhỏ bên cạnh: phần luyện tập nhìn ra ngay là mất bao lâu.
        const timed = /^(.*?)\s*\(([^)]*(?:phút|giờ)[^)]*)\)\s*$/.exec(text);
        const name = timed ? timed[1]! : text;
        const chip = timed
          ? `<span style="display:inline-block;margin-left:.55rem;padding:.1rem .55rem;border-radius:999px;` +
            `background:rgba(${hue},.14);color:rgb(${hue});font-size:${CAPTION};font-weight:600;` +
            `vertical-align:middle">${esc(timed[2]!)}</span>`
          : "";
        out.push(
          `<h${level} id="${id}" style="font-size:${size};margin:1.5rem 0 .4rem;scroll-margin-top:5rem;` +
            `border-left:3px solid rgba(${hue},.55);padding-left:.6rem;color:rgb(${textHue})">` +
            `${inline(name)}${chip}</h${level}>`,
        );
      }
      i++;
      continue;
    }

    if (t.startsWith("> ")) {
      const quote: string[] = [];
      // Dòng ">" trơn (không dấu cách) là dòng trống TRONG khối trích dẫn, không phải điểm kết thúc: trước đây nó cắt khối làm đôi
      // và lòi một ký tự ">" ra giao diện (hộp "Cấu trúc" có hai dòng cách nhau bằng ">").
      while (i < lines.length && (lines[i]!.trim() === ">" || lines[i]!.trim().startsWith("> "))) {
        const l = lines[i]!.trim();
        quote.push(l === ">" ? "" : l.slice(2));
        i++;
      }
      // Các dòng liền nhau gộp thành một đoạn (như trước); dòng trống tách đoạn, ghép lại bằng <br>.
      const paragraphs = (lines: string[]) => {
        const out2: string[] = [];
        let cur: string[] = [];
        for (const x of lines) {
          if (x.trim() === "") { if (cur.length) out2.push(cur.join(" ")); cur = []; } else cur.push(x);
        }
        if (cur.length) out2.push(cur.join(" "));
        return out2;
      };
      const tag = /^\[!([a-z-]+)\]\s*(.*)$/.exec(quote[0] ?? "");
      if (tag && CALLOUTS[tag[1]!]) {
        const body = paragraphs([tag[2] ?? "", ...quote.slice(1)]);
        out.push(calloutBox(tag[1]!, body.map((x) => inline(x)).join("<br>")));
        continue;
      }
      out.push(
        `<blockquote style="margin:1rem 0;padding:.6rem .9rem;border-left:4px solid rgba(${hue},.5);` +
          `background:rgba(${hue},.06);border-radius:0 .35rem .35rem 0;font-size:${TEXT};line-height:1.8">` +
          `${paragraphs(quote).map((x) => inline(x)).join("<br>")}</blockquote>`,
      );
      continue;
    }

    if (t.startsWith("| ")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.trim().startsWith("|")) {
        const cells = lines[i]!.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells);
        i++;
      }
      const [head, ...body] = rows;
      out.push(
        `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;margin:.7rem 0">` +
          `<thead><tr>${(head ?? []).map((c) => `<th style="${th()}">${inline(c)}</th>`).join("")}</tr></thead>` +
          `<tbody>${body.map((r) => `<tr>${r.map((c) => `<td style="${td}">${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody>` +
          `</table></div>`,
      );
      continue;
    }

    if (/^[-*]\s+/.test(t)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i]!.trim())) {
        items.push(lines[i]!.trim().replace(/^[-*]\s+/, ""));
        i++;
      }
      flushList(false, items);
      continue;
    }

    if (/^\d+\.\s+/.test(t)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i]!.trim())) {
        items.push(lines[i]!.trim().replace(/^\d+\.\s+/, ""));
        i++;
      }
      flushList(true, items);
      continue;
    }

    // Nhãn bài tập của sách: "**3 C** lời dặn", "**B** lời dặn", "**5** lời dặn" -> số lớn và chữ cái màu nhấn, lời dặn chữ thường.
    const label = BOOK ? /^\*\*(?:(\d+)\s+)?([A-E])\*\*\s+(.*)$|^\*\*(\d+)\*\*\s+(.*)$/.exec(t) : null;
    if (label) {
      const num = label[1] ?? label[4];
      const letter = label[2];
      const rest = label[3] ?? label[5] ?? "";
      out.push(
        `<p style="margin:1.1rem 0 .35rem;font-size:${TEXT};line-height:1.6;${num ? "" : "padding-left:1.4rem"}">` +
          (num ? `<span style="color:rgb(${BOOK!.acc});font-size:1.6em;font-weight:700;line-height:1;margin-right:.3rem">${esc(num)}</span>` : "") +
          (letter ? `<span style="color:rgb(${BOOK!.acc});font-weight:700;margin-right:.45rem">${esc(letter)}</span>` : "") +
          `${inline(rest)}</p>`,
      );
      i++;
      continue;
    }

    const para: string[] = [];
    while (i < lines.length && lines[i]!.trim() !== "" && !/^(#{2,4}\s|[-*]\s|\d+\.\s|\||>\s|---$|!\[|```)/.test(lines[i]!.trim())) {
      para.push(lines[i]!.trim());
      i++;
    }
    // Dòng bắt đầu bằng `![`, `|`, ``` … mà nhánh riêng của nó không nhận (ví dụ ảnh có dấu
    // `"` trong chú thích) sẽ bị vòng `while` trên bỏ qua, `i` đứng yên và vòng ngoài đẩy `<p>`
    // rỗng vô hạn — từng ăn hết RAM rồi tràn ra đĩa. Luôn ăn ít nhất một dòng.
    if (para.length === 0) {
      para.push(lines[i]!.trim());
      i++;
    }
    out.push(`<p style="${p}">${inline(para.join(" "))}</p>`);
  }

  // Tổng kết chèn ngay trước mục luyện tập; bài nào không theo quy ước đó thì
  // đặt cuối. Chèn trước khi dựng mục lục để chỉ số `at` còn đúng.
  if (opts.beforeLastSection) {
    const last = [...headings].reverse().find((h) => T().practiceHeading.some((w) => h.text.startsWith(w)));
    if (last) out.splice(last.at, 0, opts.beforeLastSection);
    else out.push(opts.beforeLastSection);
  }

  // Mục lục dựng sau cùng vì phải biết hết tiêu đề mới xếp được, rồi chèn lên
  // đầu. `toc` để trống thì tự quyết theo số mục.
  if (wantToc) {
    const items = headings
      .map((h, idx) => {
        const c = SECTION_HUES[idx % SECTION_HUES.length]!;
        const ct = SECTION_TEXT_HUES[idx % SECTION_TEXT_HUES.length]!;
        return (
          `<li style="margin:.35rem 0;break-inside:avoid;display:flex;align-items:center;gap:.55rem">` +
          `<span style="display:inline-flex;align-items:center;justify-content:center;min-width:1.6rem;` +
          `height:1.6rem;border-radius:.4rem;background:rgba(${c},.16);color:rgb(${ct});` +
          `font-size:.95rem;font-weight:700;flex:none">${idx + 1}</span>` +
          `<a href="#${h.id}" style="text-decoration:none">${inline(h.text)}</a></li>`
        );
      })
      .join("");
    out.unshift(
      `<nav aria-label="${T().tocNav}" style="border:1px solid ${RULE};border-radius:.6rem;` +
        `padding:.9rem 1.1rem;margin:0 0 1.4rem">` +
        `<div style="font-size:${CAPTION};font-weight:600;color:${MUTED};letter-spacing:.04em;` +
        `text-transform:uppercase;margin:0 0 .5rem">${T().tocTitle}</div>` +
        `<ol style="margin:0;padding:0;list-style:none;font-size:${TEXT};line-height:1.6;` +
        `column-width:19rem;column-gap:2rem">${items}</ol>` +
        `</nav>`,
    );
  }

  const html = out.join("");
  return BOOK ? html.replace(/line-height:1\.[78]\b/g, "line-height:1.6") : html;
}

/**
 * Khối "Học xong bài này, bạn có thể…" đặt trên cùng, trước mục lục: người học
 * cần biết bài này để làm gì trước khi quyết định đọc tiếp.
 */
function objectivesBox(items: string[], lead: string = T().objectivesLead): string {
  const lis = items
    .map((it) => `<li style="margin:.3rem 0">${inline(it)}</li>`)
    .join("");
  return (
    `<section aria-label="${T().objectivesAria}" style="border-left:4px solid rgba(59,130,246,.55);` +
    `background:rgba(59,130,246,.06);border-radius:.35rem;padding:.9rem 1.1rem;margin:0 0 1.3rem">` +
    `<div style="font-size:${CAPTION};font-weight:600;color:${MUTED};letter-spacing:.04em;` +
    `text-transform:uppercase;margin:0 0 .35rem">${T().objectivesTitle}</div>` +
    `<p style="margin:0 0 .5rem;font-size:${TEXT};line-height:1.7">${inline(lead)}</p>` +
    `<ul style="margin:0;padding-left:1.3rem;font-size:${TEXT};line-height:1.7">${lis}</ul>` +
    `</section>`
  );
}

/**
 * Hộp chú giải có nhãn. Viết trong `body` bằng cú pháp:
 *
 *   > [!ghi-nho] **Quy tắc nhớ nhanh**
 *   > UX quyết định chuyện gì xảy ra…
 *
 * Năm loại: điều phải nhớ, ví dụ, bẫy thường gặp, mẹo làm, lưu ý. Mọi nhãn đều có biểu tượng đứng trước.
 * Màu ở đây mang NGHĨA nên cố định theo loại, không đổi theo màu của mục —
 * người học nhìn màu là biết đang đọc loại thông tin nào.
 */
const CALLOUTS: Record<string, { label: string; hue: string }> = {
  "ghi-nho": { label: "📌 Ghi nhớ", hue: "59,130,246" },
  "vi-du": { label: "💬 Ví dụ", hue: "13,148,136" },
  "canh-bao": { label: "🚧 Bẫy thường gặp", hue: "217,150,40" },
  "meo": { label: "💡 Mẹo thực hành", hue: "139,92,246" },
  "luu-y": { label: "⚠️ Lưu ý", hue: "220,90,60" },
};

/**
 * Nhãn do importer tự chèn vào HTML bài (mục lục, mục tiêu, tổng kết, nhãn callout, dải thông tin…).
 * Chọn theo `course.language` của file học liệu: khoá tiếng Anh mà vẫn hiện "Tổng kết" / "Ghi nhớ" thì
 * người học thấy ngay đó là bản dịch cẩu thả. Ngôn ngữ nào chưa có bảng thì dùng tiếng Việt như trước.
 * Chỉ đổi nhãn của importer — chữ do người soạn viết thì để nguyên.
 */
const LABELS = {
  vi: {
    callouts: { "ghi-nho": "Ghi nhớ", "vi-du": "Ví dụ", "canh-bao": "Bẫy thường gặp", meo: "Mẹo thực hành" } as Record<string, string>,
    tocNav: "Mục lục bài học",
    tocTitle: "Trong bài này",
    objectivesAria: "Mục tiêu bài học",
    objectivesTitle: "Mục tiêu bài học",
    objectivesLead: "Học xong bài này, bạn có thể:",
    summaryAria: "Tổng kết bài học",
    summaryTitle: "Tổng kết",
    moreTitle: "Xem thêm",
    practiceHeading: ["Luyện tập"],
    minutes: (n: number) => `${n} phút`,
    readMinutes: (n: number) => `~${n} phút đọc`,
    parts: (n: number) => `${n} phần`,
    questions: (n: number) => `${n} câu ôn tập`,
    flashcards: "Thẻ ghi nhớ",
  },
  en: {
    callouts: { "ghi-nho": "Key idea", "vi-du": "Example", "canh-bao": "Common pitfall", meo: "Tip" } as Record<string, string>,
    tocNav: "Lesson contents",
    tocTitle: "In this lesson",
    objectivesAria: "Learning objectives",
    objectivesTitle: "Learning objectives",
    objectivesLead: "By the end of this lesson you can:",
    summaryAria: "Lesson summary",
    summaryTitle: "Summary",
    moreTitle: "Read more",
    practiceHeading: ["Luyện tập", "Practice"],
    minutes: (n: number) => `${n} min`,
    readMinutes: (n: number) => `~${n} min read`,
    parts: (n: number) => `${n} ${n === 1 ? "section" : "sections"}`,
    questions: (n: number) => `${n} practice ${n === 1 ? "question" : "questions"}`,
    flashcards: "Flashcards",
  },
};
let activeLang: keyof typeof LABELS = "vi";
/** Đặt ngôn ngữ nhãn cho lần nhập này (gọi một lần sau khi đọc file học liệu). */
export function setImportLanguage(language: string | undefined): void {
  const code = (language ?? "vi").toLowerCase().split("-")[0]!;
  activeLang = code in LABELS ? (code as keyof typeof LABELS) : "vi";
}
const T = () => LABELS[activeLang];

function calloutBox(kind: string, inner: string): string {
  const c = CALLOUTS[kind]!;
  return (
    `<aside style="border-left:4px solid rgba(${c.hue},.6);background:rgba(${c.hue},.07);` +
    `border-radius:0 .45rem .45rem 0;padding:.8rem 1rem;margin:1.1rem 0">` +
    `<div style="font-size:${CAPTION};font-weight:700;letter-spacing:.04em;text-transform:uppercase;` +
    `color:rgb(${c.hue});margin:0 0 .3rem">${T().callouts[kind] ?? c.label}</div>` +
    `<div style="font-size:${TEXT};line-height:1.8">${inner}</div></aside>`
  );
}

/**
 * Dải thông tin đầu bài: đọc mất bao lâu, có mấy phần, mấy câu ôn tập.
 * Người học biết trước mình đang bước vào cái gì thì mới cân được thời gian —
 * đây là thứ rẻ nhất mà một trang bài giảng có thể cho họ.
 */
function metaBar(chips: string[]): string {
  const items = chips
    .map(
      (t) =>
        `<span style="display:inline-block;padding:.2rem .6rem;border-radius:999px;` +
        `border:1px solid ${RULE};font-size:${CAPTION};color:${MUTED}">${esc(t)}</span>`,
    )
    .join("");
  return `<div style="display:flex;flex-wrap:wrap;gap:.45rem;margin:0 0 1rem">${items}</div>`;
}

/** Khối "Tổng kết" — cùng thang với khối mục tiêu, khác màu để phân biệt. */
function summaryBox(items: string[]): string {
  const lis = items.map((it) => `<li style="margin:.3rem 0">${inline(it)}</li>`).join("");
  return (
    `<section aria-label="${T().summaryAria}" style="border-left:4px solid rgba(34,139,110,.55);` +
    `background:rgba(34,139,110,.06);border-radius:.35rem;padding:.9rem 1.1rem;margin:1.6rem 0 1.3rem">` +
    `<div style="font-size:${CAPTION};font-weight:600;color:${MUTED};letter-spacing:.04em;` +
    `text-transform:uppercase;margin:0 0 .35rem">${T().summaryTitle}</div>` +
    `<ul style="margin:0;padding-left:1.3rem;font-size:${TEXT};line-height:1.7">${lis}</ul>` +
    `</section>`
  );
}

/** Bảng mẫu câu / cách đọc — cột chữ Hán cùng cỡ với bảng từ vựng. */
export function patternTable(p: PatternsSpec): string {
  const th = `padding:.45rem .6rem;text-align:left;font-size:.9rem;font-weight:600;color:${MUTED};border-bottom:1px solid ${RULE}`;
  const td = `padding:.55rem .6rem;border-bottom:1px solid ${RULE};vertical-align:middle`;
  const rows = p.rows
    .map(
      (r) =>
        `<tr>` +
        `<td style="${td};font-size:${ZH_SIZE_TABLE};line-height:1.55">${esc(r.zh)}</td>` +
        `<td style="${td};font-size:${SUB_SIZE}">${esc(r.vi)}</td>` +
        `</tr>`,
    )
    .join("");
  return (
    (p.heading ? `<h2 style="font-size:1.35rem;margin:0 0 .5rem">${esc(p.heading)}</h2>` : "") +
    (p.note ? `<p style="color:${MUTED};margin:0 0 .75rem">${esc(p.note)}</p>` : "") +
    `<div style="overflow-x:auto">` +
    `<table style="width:100%;border-collapse:collapse;margin:0">` +
    `<thead><tr><th style="${th}">Mẫu</th><th style="${th}">Nghĩa</th></tr></thead>` +
    `<tbody>${rows}</tbody></table></div>`
  );
}

/**
 * Hội thoại: mỗi lượt lời là một khối có vạch dọc bên trái, tên vai nhỏ ở
 * trên, câu tiếng Trung cỡ lớn, rồi pinyin và bản dịch. Đọc theo chiều dọc
 * chứ không phải một dải chữ chạy liền như khi viết bằng markdown.
 */
export function renderDialogue(d: DialogueSpec): string {
  const turns = d.turns
    .map(
      (t) =>
        `<div style="border-left:3px solid ${RULE};padding:.1rem 0 .1rem .9rem;margin:0 0 1.15rem">` +
        `<div style="font-size:.9rem;font-weight:600;color:${MUTED};margin:0 0 .2rem">${esc(t.speaker)}</div>` +
        `<p style="font-size:${ZH_SIZE};line-height:1.65;margin:0">${esc(t.zh)}</p>` +
        (t.pinyin
          ? `<p style="font-size:${SUB_SIZE};font-style:italic;color:${MUTED};margin:.2rem 0 0">${esc(t.pinyin)}</p>`
          : "") +
        (t.vi
          ? `<p style="font-size:${SUB_SIZE};margin:.15rem 0 0">${esc(t.vi)}</p>`
          : "") +
        `</div>`,
    )
    .join("");
  return (
    (d.heading ? `<h2 style="font-size:1.35rem;margin:0 0 .5rem">${esc(d.heading)}</h2>` : "") +
    (d.scene
      ? `<p style="font-style:italic;color:${MUTED};margin:0 0 1rem">${esc(d.scene)}</p>`
      : "") +
    turns
  );
}

/**
 * Ghi FeedbackTemplate bằng SQL thô chứ không qua Prisma.
 *
 * Nhánh này có migration B9 thêm cột `level` / `elaboration` vào
 * FeedbackTemplate, nhưng production CHƯA áp migration đó (prod đang đứng ở
 * 20260827033000). `prisma.feedbackTemplate.create()` đọc lại mọi cột trong
 * schema sau khi ghi, nên trên prod sẽ vỡ với "column level does not exist".
 * Câu SQL dưới đây chỉ đụng các cột có ở CẢ HAI nơi.
 *
 * Xoá hàm này, quay lại dùng Prisma, sau khi B9 lên prod.
 */
export async function upsertFeedbackTemplate(
  misconceptionId: string | null,
  body: string,
  priority: number,
): Promise<void> {
  const existing = misconceptionId
    ? await prisma.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "FeedbackTemplate"
        WHERE scope = 'per_misconception'::"FeedbackTemplateScope"
          AND "misconceptionId" = ${misconceptionId} LIMIT 1`
    : await prisma.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "FeedbackTemplate"
        WHERE scope = 'generic'::"FeedbackTemplateScope" LIMIT 1`;

  if (existing.length > 0) {
    await prisma.$executeRaw`
      UPDATE "FeedbackTemplate" SET body = ${body}, priority = ${priority}
      WHERE id = ${existing[0]!.id}`;
    return;
  }

  const scope = misconceptionId ? "per_misconception" : "generic";
  await prisma.$executeRaw`
    INSERT INTO "FeedbackTemplate" (id, scope, "misconceptionId", "skillId", body, priority, "createdAt")
    VALUES (gen_random_uuid()::text, ${scope}::"FeedbackTemplateScope", ${misconceptionId}, NULL, ${body}, ${priority}, NOW())`;
}

/**
 * Các khối nội dung của một bài, theo đúng thứ tự mà importer tạo ra.
 * `update-lesson.ts` dựng lại đúng danh sách này rồi so với những gì đang có
 * trong DB — nên hai đường không thể lệch nhau về cách render.
 */
export const MAX_TOC_ITEMS = 5;

/** Số tiêu đề cấp 2 trong thân bài — cũng chính là số dòng của mục lục. */
export function countSections(body: string | undefined): number {
  return (body ?? "").split("\n").filter((l) => /^## \S/.test(l.trim())).length;
}

/**
 * Thứ tự các khối của một bài học.
 *
 * Mục tiêu LUÔN đứng đầu, tổng kết LUÔN đứng cuối — kể cả khi bài có bảng từ
 * vựng, hội thoại hay bảng mẫu câu chen giữa. Người học phải biết mình sắp
 * học gì trước khi đọc bất cứ thứ gì khác, và câu chốt lại phải là thứ cuối
 * cùng họ nhìn thấy. Trước đây hai khối này bị gói chung vào khối thân bài
 * nên rơi xuống giữa trang ở những bài mở đầu bằng bảng từ vựng.
 */
/** Chữ thuần của một tiêu đề markdown (bỏ ** * `), để so với `anchor` của lời giảng. */
function plainHeading(raw: string): string {
  return raw.replace(/[*_`]/g, "").trim();
}

/**
 * Các `anchor` của lời giảng không trỏ tới mục nào của bài. Phải bắt ở bước kiểm tra, vì anchor lệch thì lúc nghe không
 * tô sáng được mục nào mà cũng không có lỗi gì hiện ra.
 */
export function lectureAnchorProblems(l: z.infer<typeof LessonSpec>): string[] {
  if (!l.lecture) return [];
  const known = new Set<string>([LECTURE_INTRO_ANCHOR, LECTURE_OUTRO_ANCHOR]);
  for (const sec of l.sections ?? []) known.add(plainHeading(sec.title));
  for (const m of (l.body ?? "").matchAll(/^##\s+(.+?)\s*$/gm)) known.add(plainHeading(m[1]!));
  // "Tiêu đề mục #n": đoạn giảng riêng cho bước n của lời giải hiện từng bước (`reveal`). Bước không có thật thì lúc
  // nghe không hiện bước nào và cũng không báo lỗi, nên phải bắt ở đây.
  const stepsOf = new Map<string, number>();
  for (const sec of l.sections ?? []) if (sec.reveal && sec.layout === "steps") stepsOf.set(plainHeading(sec.title), sec.parts.length);
  // Bài trình chiếu bằng khung slide (`/decks/<id>`): anchor `s<slide>b<bước>` trỏ vào slide trong khung, không phải mục của trang.
  const hasDeck = (l.embeds ?? []).some((e) => e.url.startsWith("/decks/"));
  return l.lecture
    .filter((seg) => {
      if (known.has(seg.anchor)) return false;
      if (hasDeck && /^s\d{1,3}b\d{1,2}$/.test(seg.anchor)) return false;
      const m = /^(.*?)\s*#(\d{1,2})$/.exec(seg.anchor.trim());
      const total = m ? stepsOf.get(m[1]!) : undefined;
      return !(m && total !== undefined && Number(m[2]) >= 1 && Number(m[2]) <= total);
    })
    .map((seg) => `anchor "${seg.anchor}" không trùng mục nào của bài`);
}

export function renderLessonBlocks(l: z.infer<typeof LessonSpec>): string[] {
  const blocks: string[] = [];

  // Thời lượng do người soạn ấn định thì tin theo; không thì ~200 từ/phút cho
  // văn xuôi tiếng Việt, làm tròn lên phút gần nhất.
  const words = (l.body ?? "").split(/\s+/).filter(Boolean).length;
  const chips: string[] = [];
  if (l.durationMin) chips.push(T().minutes(l.durationMin));
  else if (words > 0) chips.push(T().readMinutes(Math.max(1, Math.round(words / 200))));
  const sectionCount = countSections(l.body) + (l.sections?.length ?? 0);
  if (sectionCount > 0) chips.push(T().parts(sectionCount));
  if (l.quiz?.questions.length) chips.push(T().questions(l.quiz.questions.length));

  const head =
    (chips.length > 1 && !l.hideMeta ? metaBar(chips) : "") +
    (l.objectives?.length ? objectivesBox(l.objectives, l.objectivesLead) : "");
  if (head) blocks.push(head);

  if (l.vocab?.length) blocks.push(vocabTable(l.vocab));
  if (l.dialogue) blocks.push(renderDialogue(l.dialogue));
  if (l.patterns) blocks.push(patternTable(l.patterns));
  if (l.body) {
    const html = markdownToHtml(l.body, { toc: l.toc });
    if (l.splitSections) {
      // Cắt ngay trước mỗi <h2>. Phần trước tiêu đề đầu tiên (mục lục trong
      // bài, đoạn dẫn) GỘP vào mục 1 chứ không đứng riêng: để riêng thì trên
      // màn rộng — nơi mục lục trong bài bị ẩn vì đã có mục lục nổi bên trái —
      // nó thành một khung rỗng cao 34px.
      const parts = html.split(/(?=<h2 )/).filter((x) => x.trim() !== "");
      if (parts.length > 1 && !parts[0]!.startsWith("<h2 ")) {
        parts[1] = parts[0]! + parts[1]!;
        parts.shift();
      }
      blocks.push(...parts);
    } else {
      blocks.push(html);
    }
  }

  // Mọi mục bố cục chung MỘT khối: bảng màu "vibrant" đổi màu theo thứ tự `.lesson-section` trong khối, tách
  // mỗi mục một khối thì mục nào cũng là mục đầu tiên và cùng một màu.
  if (l.sections?.length) blocks.push(l.sections.map(renderSection).join(""));

  if (l.summary?.length) blocks.push(summaryBox(l.summary));
  return blocks;
}

type SectionSpec = NonNullable<z.infer<typeof LessonSpec>["sections"]>[number];

/**
 * Một mục theo bố cục. Đánh dấu giống hệt `lessonRender.ts` của "Bài học từ tài liệu" để dùng chung CSS
 * `lessonLook.css` (lưới thẻ, hai cột, các bước có số, hỏi đáp gập mở — trang học viên tự đổi `faq` thành
 * `<details>`). Markdown trong từng phần đi qua đúng `markdownToHtml` của `body`, nên hộp ghi nhớ / ví dụ /
 * bảng vẫn dùng được bên trong thẻ.
 */
export function renderSection(sec: SectionSpec): string {
  const reveal = sec.reveal && sec.layout === "steps" && sec.parts.length >= 2 ? ` data-reveal="1"` : "";
  let out = `<section class="lesson-section" data-layout="${sec.layout}"${reveal}><h2>${inline(sec.title)}</h2>`;
  if (sec.intro) out += markdownToHtml(sec.intro, { toc: false });
  for (const part of sec.parts) {
    const head = part.title ? `<h3>${inline(part.title)}</h3>` : "";
    const body = part.md.trim() ? markdownToHtml(part.md, { toc: false }) : "";
    out += `<div class="lesson-part">${head}${body || (head ? "" : "<p></p>")}</div>`;
  }
  if (sec.outro) out += markdownToHtml(sec.outro, { toc: false });
  return out + "</section>";
}

/**
 * Mọi khối nội dung của bài theo đúng thứ tự tạo: các khối văn bản (gắn `look` nếu bài có), rồi thẻ ghi nhớ
 * chen ngay trước khối tổng kết.
 */
type ContentItem =
  | { type: "richtext"; payload: Record<string, unknown> }
  | { type: "vocab_list"; payload: Record<string, unknown> }
  | { type: "embed"; payload: Record<string, unknown> };

/** Chữ thuần của tiêu đề `<h2>` đầu khối, để so với `embeds[].afterSection`. */
function blockHeading(html: string): string | null {
  const m = /<h2[^>]*>(.*?)<\/h2>/s.exec(html);
  return m ? m[1]!.replace(/<[^>]+>/g, "").trim() : null;
}

/** Tên mục trong `embeds[].afterSection` không trùng khối nào → lỗi, để khỏi lặng lẽ đặt sai chỗ. */
export function embedProblems(l: z.infer<typeof LessonSpec>): string[] {
  const out: string[] = [];
  const headings = new Set(renderLessonBlocks(l).map(blockHeading).filter((h): h is string => !!h));
  for (const e of l.embeds ?? []) {
    if (e.atStart && e.afterSection) out.push(`embed "${e.url}": chỉ chọn một trong atStart và afterSection`);
    if (!e.afterSection) continue;
    if (!l.splitSections) out.push(`embed "${e.url}": afterSection cần splitSections: true`);
    else if (!headings.has(e.afterSection)) out.push(`embed "${e.url}": afterSection "${e.afterSection}" không trùng mục nào`);
  }
  return out;
}

/**
 * Mọi khối nội dung của bài theo đúng thứ tự tạo: các khối văn bản (gắn `look` nếu bài có), khối nhúng ngay sau
 * mục chỉ định (hoặc sau cùng), rồi thẻ ghi nhớ chen ngay trước khối tổng kết.
 */
export function lessonContentItems(l: z.infer<typeof LessonSpec>): ContentItem[] {
  const blocks = renderLessonBlocks(l);
  const items: ContentItem[] = [];
  const embedFor = (e: NonNullable<typeof l.embeds>[number]): ContentItem => ({
    type: "embed",
    payload: { url: e.url, ...(e.height ? { height: e.height } : {}) },
  });
  const leading = (l.embeds ?? []).filter((e) => e.atStart);
  const trailing = (l.embeds ?? []).filter((e) => !e.afterSection && !e.atStart);
  for (const html of blocks) {
    items.push({
      type: "richtext",
      payload: l.look ? { html, look: { palette: l.look.palette, font: l.look.font ?? "modern" } } : { html },
    });
    const h = blockHeading(html);
    for (const e of l.embeds ?? []) if (h && e.afterSection === h) items.push(embedFor(e));
  }
  // Khối nhúng không chỉ mục: đặt trước tổng kết (nếu có) như thẻ ghi nhớ, để tổng kết vẫn là khối cuối.
  const tail = trailing.map(embedFor);
  items.splice(l.summary?.length ? items.length - 1 : items.length, 0, ...tail);
  if (l.flashcards) {
    const cards: ContentItem = {
      type: "vocab_list",
      payload: {
        title: l.flashcards.title ?? T().flashcards,
        items: l.flashcards.items.map((c) => ({
          term: c.term,
          ...(c.reading ? { reading: c.reading } : {}),
          meaning: c.meaning,
          ...(c.example ? { example: c.example } : {}),
          ...(c.exampleReading ? { exampleReading: c.exampleReading } : {}),
          ...(c.exampleMeaning ? { exampleMeaning: c.exampleMeaning } : {}),
          ...(c.note ? { note: c.note } : {}),
        })),
      },
    };
    // Tổng kết (nếu có) luôn là khối cuối của renderLessonBlocks.
    items.splice(l.summary?.length ? items.length - 1 : items.length, 0, cards);
  }
  items.unshift(...leading.map(embedFor));
  return items;
}

const PRACTICE_SLOT = /<div data-(practice|dialogue|audio|vocab)-slot="(\d+)"><\/div>/g;

/** Số thứ tự (1-based) các Bài luyện được thân bài đánh dấu bằng `:::practice n`, theo thứ tự xuất hiện. */
export function practiceSlotsOf(body: string | undefined): number[] {
  return [...(body ?? "").matchAll(/^:::practice\s+(\d+)\s*$/gm)].map((m) => Number(m[1]));
}

export type PlacedBlock = { item: ContentItem } | { practice: number } | { dialogue: number } | { audio: number };

/** Số thứ tự (1-based) các khối audio được thân bài đánh dấu bằng `:::audio n`. */
export function audioSlotsOf(body: string | undefined): number[] {
  return [...(body ?? "").matchAll(/^:::audio\s+(\d+)\s*$/gm)].map((m) => Number(m[1]));
}

/** Số thứ tự (1-based) các tài nguyên hội thoại được thân bài đánh dấu bằng `:::dialogue n`. */
export function dialogueSlotsOf(body: string | undefined): number[] {
  return [...(body ?? "").matchAll(/^:::dialogue\s+(\d+)\s*$/gm)].map((m) => Number(m[1]));
}

/**
 * Xếp khối nội dung và Bài luyện theo đúng thứ tự cuối cùng. Khối chữ có mốc `:::practice n` được CẮT tại mốc: Bài luyện n (0-based n-1)
 * nằm giữa phần chữ trước và sau mốc. Bài luyện không có mốc (hoặc bài không dùng mốc nào) giữ nếp cũ: nằm sau mọi khối chữ, theo thứ tự khai báo.
 */
export function placePractices(items: ContentItem[], practiceCount: number, dialogueCount = 0, audioCount = 0): PlacedBlock[] {
  const out: PlacedBlock[] = [];
  const placedP = new Set<number>();
  const placedD = new Set<number>();
  const placedA = new Set<number>();
  // Thân bài có mốc `:::vocab` ⇒ bộ thẻ từ mới được rút khỏi chỗ mặc định (cuối bài) và đặt đúng tại mốc.
  const hasVocabSlot = items.some((it) => it.type === "richtext" && typeof it.payload.html === "string" && /data-vocab-slot/.test(it.payload.html));
  const vocabItem = hasVocabSlot ? items.find((it) => it.type === "vocab_list") : undefined;
  let vocabPlaced = false;
  for (const it of items) {
    if (vocabItem && it === vocabItem) continue;
    const html = typeof it.payload.html === "string" ? it.payload.html : null;
    if (it.type !== "richtext" || html === null || !/data-(practice|dialogue|audio|vocab)-slot/.test(html)) {
      out.push({ item: it });
      continue;
    }
    const parts = html.split(PRACTICE_SLOT); // [chữ, loại, số, chữ, loại, số, chữ…]
    for (let k = 0; k < parts.length; k += 3) {
      if (parts[k]!.trim() !== "") out.push({ item: { ...it, payload: { ...it.payload, html: parts[k]! } } });
      if (k + 2 >= parts.length) break;
      const kind = parts[k + 1];
      const idx = Number(parts[k + 2]) - 1;
      if (kind === "vocab") {
        if (vocabItem && !vocabPlaced) {
          vocabPlaced = true;
          out.push({ item: vocabItem });
        }
      } else if (kind === "practice") {
        if (idx >= 0 && idx < practiceCount && !placedP.has(idx)) {
          placedP.add(idx);
          out.push({ practice: idx });
        }
      } else if (kind === "audio") {
        if (idx >= 0 && idx < audioCount && !placedA.has(idx)) {
          placedA.add(idx);
          out.push({ audio: idx });
        }
      } else if (idx >= 0 && idx < dialogueCount && !placedD.has(idx)) {
        placedD.add(idx);
        out.push({ dialogue: idx });
      }
    }
  }
  if (vocabItem && !vocabPlaced) out.push({ item: vocabItem });
  for (let i = 0; i < audioCount; i++) if (!placedA.has(i)) out.push({ audio: i });
  for (let i = 0; i < dialogueCount; i++) if (!placedD.has(i)) out.push({ dialogue: i });
  for (let i = 0; i < practiceCount; i++) if (!placedP.has(i)) out.push({ practice: i });
  return out;
}

// ── Chạy ──────────────────────────────────────────────────────────────────────

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/**
 * `pnpm import:course` chạy với thư mục hiện hành là packages/core-lms chứ
 * không phải gốc repo, nên đường dẫn kiểu `docs/hoc-lieu/bai-22.json` gõ từ
 * gốc repo sẽ không tìm thấy. Thử lần lượt: đúng như gõ → so với gốc repo.
 */
export function resolveManifest(p: string): string {
  if (existsSync(p)) return p;
  const fromRepoRoot = resolve(import.meta.dirname, "../../..", p);
  if (existsSync(fromRepoRoot)) return fromRepoRoot;
  return p; // để readFileSync ném lỗi với đường dẫn người dùng đã gõ
}

/** Thân bài/mục có `asset:<tệp>` → tải ảnh lên kho bài học và đổi thành `/api/lesson-media/images/<tên>`. */
async function withBodyAssets(l: z.infer<typeof LessonSpec>, assetsDir: string, actor: string): Promise<z.infer<typeof LessonSpec>> {
  const files = new Set<string>([
    ...bodyAssetRefs(l.body),
    ...(l.sections ?? []).flatMap((s) => [s.intro, s.outro, ...s.parts.map((x) => x.md)].flatMap(bodyAssetRefs)),
  ]);
  if (files.size === 0) return l;
  const urls = new Map<string, string>();
  for (const f of files) {
    // Ảnh vào kho ảnh bài học, audio (nhúng bằng `:::player asset:<tệp>`) vào kho audio bài học.
    const isAudio = /\.(mp3|m4a)$/i.test(f);
    const stored = await storePublicFile(isAudio ? "lesson-media/audio" : "lesson-media/images", resolve(assetsDir, f), actor);
    urls.set(f, `/api/lesson-media/${isAudio ? "audio" : "images"}/${stored.filename}`);
  }
  const rep = (t: string | undefined) => (t === undefined ? t : replaceBodyAssetRefs(t, urls));
  return {
    ...l,
    body: rep(l.body),
    sections: l.sections?.map((s) => ({ ...s, intro: rep(s.intro), outro: rep(s.outro), parts: s.parts.map((x) => ({ ...x, md: rep(x.md) ?? "" })) })),
  };
}

/** Tạo một Bài tập nộp bài của bài học (đi qua createAssignment như UI). */
export async function importAssignment(actor: string, lessonId: string, a: z.infer<typeof AssignmentSpec>) {
  return createAssignment(actor, lessonId, {
    title: a.title,
    description: a.description,
    responseFormat: a.responseFormat,
    maxScore: a.maxScore,
    ...(a.rubricText ? { rubricText: a.rubricText } : {}),
    countsTowardGrade: a.countsTowardGrade,
  });
}

/** Video đã lưu trong lần nhập này (đường dẫn nguồn → tên file), để một clip dùng nhiều chỗ không bị lưu lặp. */
const videoFilesStored = new Map<string, string>();

/** Tạo một khối Bài luyện: khối + đề ẩn, rồi từng đoạn (kèm ảnh/audio/transcript) và câu hỏi. */
export async function importPractice(actor: string, lessonId: string, pr: z.infer<typeof PracticeSpec>, orderIndex: number, assetsDir: string) {
  const { contentItemId } = await createContentItem(actor, lessonId, { type: "exam_practice", orderIndex, payload: pr.title ? { title: pr.title } : {} });
  const examId = await getOwnedPracticeExamId(contentItemId);
  if (!examId) throw new Error("Khối Bài luyện không có đề ẩn");
  const section = await prisma.examSection.findFirst({ where: { examId }, orderBy: { orderIndex: "asc" }, select: { id: true } });
  if (!section) throw new Error("Đề ẩn của Bài luyện không có phần");

  for (const ps of pr.passages) {
    // Tải ảnh/audio lên trước để biết đường dẫn, rồi dựng tài liệu đoạn văn.
    const srcOf = new Map<string, string>();
    for (const b of ps.blocks) {
      if ("image" in b) {
        const st = await storePublicFile("exam-assets", resolve(assetsDir, b.image), examId);
        await createImageAsset(actor, examId, { s3Key: st.filename, mimeType: st.mime, sizeBytes: st.size, altText: b.alt });
        srcOf.set(`image:${b.image}`, `/api/exam-assets/${st.filename}`);
      } else if ("audio" in b) {
        const st = await storePublicFile("exam-assets", resolve(assetsDir, b.audio), examId);
        await createAudioAsset(actor, examId, {
          s3Key: st.filename,
          mimeType: st.mime,
          sizeBytes: st.size,
          altText: b.alt,
          ...(b.transcript?.trim() ? { transcript: b.transcript.trim() } : {}),
        });
        srcOf.set(`audio:${b.audio}`, `/api/exam-assets/${st.filename}`);
      } else if ("video" in b) {
        // Video nằm ở kho video bài học (phát có Range); transcript (nếu có) ở một dòng ExamAsset của đề.
        // Cùng một clip dùng ở nhiều phiếu thì chỉ lưu một bản (file video lớn).
        const abs = resolve(assetsDir, b.video);
        let filename = videoFilesStored.get(abs);
        if (!filename) {
          filename = (await storePublicFile("lesson-media/videos", abs, examId)).filename;
          videoFilesStored.set(abs, filename);
        }
        const src = `/api/lesson-media/videos/${filename}`;
        srcOf.set(`video:${b.video}`, src);
        if (b.transcript?.trim()) await setVideoTranscript(actor, examId, src, b.transcript.trim(), b.alt);
      }
    }
    const doc = withPassageLook(buildPassageDoc(ps.blocks, {
      image: (f) => ({ src: srcOf.get(`image:${f}`)! }),
      audio: (f) => ({ src: srcOf.get(`audio:${f}`)! }),
      video: (f) => ({ src: srcOf.get(`video:${f}`)! }),
    }), ps.look);
    const { passageId } = await createPassage(actor, examId, { title: ps.title, contentJson: doc });
    for (const q of ps.questions) {
      await createExamQuestion(actor, examId, { ...expandExamQuestion(q, await storeSampleAudio(actor, examId, q, assetsDir), await storeTurnAudio(actor, examId, q, assetsDir), await storeModelAudio(actor, examId, q, assetsDir)), passageId, sectionId: section.id });
    }
  }
  for (const q of pr.questions) {
    await createExamQuestion(actor, examId, { ...expandExamQuestion(q, await storeSampleAudio(actor, examId, q, assetsDir), await storeTurnAudio(actor, examId, q, assetsDir)), sectionId: section.id });
  }
}

/** Câu essay có `sampleAudio`: ghi tệp vào kho `exam-assets` + `ExamAsset` audio; trả đường dẫn để lưu vào `explanationAudio`. */
async function storeSampleAudio(actor: string, examId: string, q: ExamQuestionSpecT, assetsDir: string): Promise<string | undefined> {
  if (!q.sampleAudio) return undefined;
  const st = await storePublicFile("exam-assets", resolve(assetsDir, q.sampleAudio), examId);
  await createAudioAsset(actor, examId, { s3Key: st.filename, mimeType: st.mime, sizeBytes: st.size, altText: "Sample answer audio" });
  return `/api/exam-assets/${st.filename}`;
}

/** Hội thoại đóng vai: ghi audio từng lượt (nếu có) vào kho đề; trả đường dẫn theo đúng thứ tự lượt (lượt không có audio là undefined). */
async function storeTurnAudio(actor: string, examId: string, q: ExamQuestionSpecT, assetsDir: string): Promise<Array<string | undefined>> {
  const out: Array<string | undefined> = [];
  for (const [i, t] of (q.roleplay?.turns ?? []).entries()) {
    if (!t.audio) {
      out.push(undefined);
      continue;
    }
    const st = await storePublicFile("exam-assets", resolve(assetsDir, t.audio), examId);
    await createAudioAsset(actor, examId, { s3Key: st.filename, mimeType: st.mime, sizeBytes: st.size, altText: `Role-play turn ${i + 1} audio` });
    out.push(`/api/exam-assets/${st.filename}`);
  }
  return out;
}

/** "Thử nói tự do": audio đoạn nói mẫu (`freechat.scaffold.model.audio`) vào kho đề; trả đường dẫn để đặt vào cấu hình câu. */
async function storeModelAudio(actor: string, examId: string, q: ExamQuestionSpecT, assetsDir: string): Promise<string | undefined> {
  const file = q.freechat?.scaffold?.model?.audio;
  if (!file) return undefined;
  const st = await storePublicFile("exam-assets", resolve(assetsDir, file), examId);
  await createAudioAsset(actor, examId, { s3Key: st.filename, mimeType: st.mime, sizeBytes: st.size, altText: "Example answer audio" });
  return `/api/exam-assets/${st.filename}`;
}

/**
 * Chỉ khoá `languageMode` có ngôn ngữ khác tiếng Việt và có thẻ ghi nhớ mới sinh giọng (`--no-vocab-audio` để tắt).
 * Trả null khi không cần hoặc không làm được; lý do in ra để người nhập biết vì sao không có nút nghe.
 */
async function prepareVocabAudio(manifest: z.infer<typeof Manifest>, actor: string): Promise<VocabAudioContext | null> {
  const language = (manifest.course.language ?? "vi").toLowerCase().split("-")[0]!;
  if (!manifest.course.languageMode || language === "vi" || process.argv.includes("--no-vocab-audio")) return null;
  if (!manifest.modules.some((m) => m.lessons.some((l) => l.flashcards))) return null;
  try {
    const synth = await createNeuVocabSynth();
    if (!synth) {
      console.warn("⚠ Chưa cấu hình NEU TTS (Quản trị › Tích hợp, hoặc NEUTTS_BASE_URL/NEUTTS_API_KEY): từ vựng chưa có audio.");
      return null;
    }
    if (!synth.voiceFor(language)) {
      console.warn(`⚠ NEU TTS không có giọng "${language}": từ vựng chưa có audio.`);
      return null;
    }
    return { synth, language, store: lessonAudioStore(actor), warn: (m) => console.warn(`⚠ ${m}`) };
  } catch (e) {
    console.warn(`⚠ Không gọi được NEU TTS (${(e as Error).message}): từ vựng chưa có audio.`);
    return null;
  }
}

/** Trạng thái dùng chung khi dựng nội dung nhiều bài (bộ nhớ đệm audio, số liệu, cấu hình giọng). */
export interface PopulateCtx {
  dialogueCtx: DialogueAudioContext | null;
  /** (giọng|chữ) → audioUrl đã sinh trong lần chạy. */
  dialogueCache: Map<string, string>;
  /** Tệp audio trong assets → đường dẫn đã tải lên (mỗi tệp một lần). */
  dialogueFileCache: Map<string, string>;
  dialogueTotals: { attached: number; failed: number; uploaded: number; reused?: number };
  /** Làm mới bài: audio cũ của lượt hội thoại ("người nói|chữ" → audioUrl); lượt không đổi chữ thì giữ audio cũ, khỏi sinh lại. */
  reuseTurnAudio?: Map<string, string>;
  /** Giọng đọc từ vựng (thẻ ghi nhớ) của khoá ngoại ngữ; không có thì từ vựng không có nút nghe. */
  vocabCtx?: VocabAudioContext | null;
  vocabCache?: Map<string, string>;
  vocabTotals?: { attached: number; failed: number };
}

/**
 * Dựng toàn bộ nội dung một bài (khối chữ, khối audio, hội thoại, Bài luyện, bài tập nộp) theo manifest. Dùng chung cho nhập mới
 * (`import-course.ts`) và làm mới từng bài (`refresh-course.ts`). Không đụng quiz / lời giảng (caller lo).
 */
export async function populateLessonContent(
  actor: string,
  lessonId: string,
  l: z.infer<typeof LessonSpec>,
  assetsDir: string,
  ctx: PopulateCtx,
): Promise<void> {
  const { dialogueCtx, dialogueCache, dialogueFileCache, dialogueTotals } = ctx;
  // Ảnh trong thân bài viết `asset:<tệp>`: tải lên rồi đổi thành đường dẫn thật.
  const rl = await withBodyAssets(l, assetsDir, actor);
  // Soạn bằng markdown nhưng lưu thành richtext: markdown render ở cỡ chữ
  // nền 14px cho cả khối, không tách được chữ Hán ra để phóng to.
  const items = lessonContentItems(rl);
  if (ctx.vocabCtx) {
    ctx.vocabCtx.pairPcm ??= new Map(); // PCM nam+nữ của từng từ: dùng lại để ghép audio tổng hợp mà không gọi cổng lần nữa
    for (const it of items) {
      if (it.type !== "vocab_list" || !Array.isArray(it.payload.items)) continue;
      const r = await attachVocabAudio(it.payload.items as Array<Record<string, unknown>>, ctx.vocabCtx, ctx.vocabCache ?? new Map());
      await attachVocabExamples(it.payload.items as Array<Record<string, unknown>>, ctx.vocabCtx, ctx.vocabCache ?? new Map());
      await attachVocabTrack(it.payload as { items?: Array<Record<string, unknown>>; audioUrl?: unknown }, ctx.vocabCtx);
      if (ctx.vocabTotals) {
        ctx.vocabTotals.attached += r.attached;
        ctx.vocabTotals.failed += r.failed;
      }
    }
  }
  const placedBlocks = placePractices(items, l.practices?.length ?? 0, l.dialogues?.length ?? 0, l.audios?.length ?? 0);
  for (const [ci, b] of placedBlocks.entries()) {
    if ("item" in b) await createContentItem(actor, lessonId, { ...b.item, orderIndex: ci });
    else if ("audio" in b) {
      const a = l.audios![b.audio]!;
      let url = dialogueFileCache.get(a.audio);
      if (!url) {
        const stored = await storePublicFile("lesson-media/audio", resolve(assetsDir, a.audio), actor);
        url = `/api/lesson-media/audio/${stored.filename}`;
        dialogueFileCache.set(a.audio, url);
      }
      await createContentItem(actor, lessonId, { type: "audio", orderIndex: ci, payload: audioPayload(a, url) });
    } else if ("dialogue" in b) {
      const dlg = l.dialogues![b.dialogue]!;
      // Avatar người nói: tải lên kho ảnh bài học, mỗi tệp một lần.
      const avatarUrls = new Map<string, string>();
      for (const sp of dlg.speakers ?? []) {
        if (!sp.avatar) continue;
        let url = dialogueFileCache.get(sp.avatar);
        if (!url) {
          const stored = await storePublicFile("lesson-media/images", resolve(assetsDir, sp.avatar), actor);
          url = `/api/lesson-media/images/${stored.filename}`;
          dialogueFileCache.set(sp.avatar, url);
        }
        avatarUrls.set(sp.avatar, url);
      }
      const payload = dialoguePayload(dlg, avatarUrls);
      // Audio đã có sẵn (tệp trong assets): tải lên kho bài học, mỗi tệp một lần.
      for (const [ti, t] of dlg.turns.entries()) {
        if (!t.audio) continue;
        let url = dialogueFileCache.get(t.audio);
        if (!url) {
          const stored = await storePublicFile("lesson-media/audio", resolve(assetsDir, t.audio), actor);
          url = `/api/lesson-media/audio/${stored.filename}`;
          dialogueFileCache.set(t.audio, url);
        }
        payload.turns[ti]!.audioUrl = url;
        dialogueTotals.uploaded += 1;
      }
      // Làm mới bài: lượt giữ nguyên người nói + chữ thì giữ audio cũ (không sinh lại).
      if (ctx.reuseTurnAudio) {
        for (const t of payload.turns) {
          const old = ctx.reuseTurnAudio.get(`${t.speaker}|${t.text}`);
          if (old && !t.audioUrl) {
            t.audioUrl = old;
            dialogueTotals.reused = (dialogueTotals.reused ?? 0) + 1;
          }
        }
      }
      if (dialogueCtx) {
        const r = await attachDialogueAudio(payload.turns, dialogueCtx, dialogueCache);
        dialogueTotals.attached += r.attached;
        dialogueTotals.failed += r.failed;
      }
      await createContentItem(actor, lessonId, { type: "dialogue", orderIndex: ci, payload });
    } else await importPractice(actor, lessonId, l.practices![b.practice]!, ci, assetsDir);
  }
  for (const a of l.assignments ?? []) await importAssignment(actor, lessonId, a);
}

async function main() {
  const file = arg("file");
  const ownerEmail = arg("owner");
  const dryRun = process.argv.includes("--dry-run");
  const replace = process.argv.includes("--replace");
  const into = arg("into");
  let replaceCourseId: string | null = null;
  let carriedInstructors: Array<{ userId: string; role: string }> = [];

  if (!file || !ownerEmail) {
    console.error(
      "Thiếu tham số.\n" +
        "  --file <đường-dẫn.json>   file học liệu\n" +
        "  --owner <email>           tài khoản giảng viên sở hữu khoá\n" +
        "  --into <courseId>         nối module vào khoá đã có (thay vì tạo mới)\n" +
        "  --replace                 xoá khoá cùng slug rồi nhập lại (chỉ khi draft + 0 học viên)\n" +
        "  --no-dialogue-audio       không sinh giọng NEU TTS từng lượt cho tài nguyên hội thoại\n" +
        "  --no-vocab-audio          không sinh giọng NEU TTS cho từ vựng (khoá ngoại ngữ)\n" +
        "  --dry-run                 chỉ kiểm tra, không ghi",
    );
    process.exitCode = 1;
    return;
  }

  const parsed = Manifest.safeParse(JSON.parse(readFileSync(resolveManifest(file), "utf8")));
  if (!parsed.success) {
    console.error("File học liệu sai định dạng:");
    console.error(JSON.stringify(parsed.error.flatten(), null, 2));
    process.exitCode = 1;
    return;
  }
  const manifest = parsed.data;
  setImportLanguage(manifest.course.language);
  setBookStyle(manifest.course.bookStyle?.accent ?? null);
  // Thư mục tệp audio/ảnh (ngoài Git): --assets, mặc định `assets/` cạnh file manifest.
  const assetsDir = resolve(arg("assets") ?? resolve(dirname(resolveManifest(file)), "assets"));

  // Kiểm mọi câu hỏi TRƯỚC khi ghi dòng nào. Một câu sai ở bài cuối mà chỉ vỡ
  // lúc đang ghi thì để lại khoá dở dang trên production.
  const problems: string[] = [];
  const declaredMc = new Set((manifest.misconceptions ?? []).map((m) => m.code));
  for (const t of manifest.feedbackTemplates ?? []) {
    if (t.misconception && !declaredMc.has(t.misconception)) {
      problems.push(
        `feedbackTemplates: mã lỗi "${t.misconception}" chưa khai báo ở mục misconceptions`,
      );
    }
  }
  const warnings: string[] = [];
  let questionCount = 0;
  for (const [mi, m] of manifest.modules.entries()) {
    for (const [li, l] of m.lessons.entries()) {
      if (!l.body && !l.vocab?.length && !l.dialogue && !l.dialogues?.length && !l.audios?.length && !l.patterns && !l.quiz && !l.embeds?.length && !l.practices?.length && !l.assignments?.length && !l.sections?.length) {
        problems.push(`module ${mi + 1} / bài ${li + 1} "${l.title}": rỗng — không có nội dung lẫn quiz`);
      }
      for (const msg of lectureAnchorProblems(l)) {
        problems.push(`module ${mi + 1} / bài ${li + 1} "${l.title}": lời giảng: ${msg}`);
      }
      {
        const slots = practiceSlotsOf(l.body);
        const n = l.practices?.length ?? 0;
        for (const k of slots) if (k < 1 || k > n) problems.push(`module ${mi + 1} / bài ${li + 1} "${l.title}": ":::practice ${k}" nhưng bài chỉ có ${n} bài luyện`);
        if (new Set(slots).size !== slots.length) problems.push(`module ${mi + 1} / bài ${li + 1} "${l.title}": có ":::practice n" bị lặp (mỗi bài luyện chỉ đặt một chỗ)`);
      }
      {
        const dslots = dialogueSlotsOf(l.body);
        const dn = l.dialogues?.length ?? 0;
        for (const k of dslots) if (k < 1 || k > dn) problems.push(`module ${mi + 1} / bài ${li + 1} "${l.title}": ":::dialogue ${k}" nhưng bài chỉ có ${dn} hội thoại`);
        if (new Set(dslots).size !== dslots.length) problems.push(`module ${mi + 1} / bài ${li + 1} "${l.title}": có ":::dialogue n" bị lặp`);
        for (const [di, d] of (l.dialogues ?? []).entries()) {
          try {
            validateContentPayload("dialogue", dialoguePayload(d));
          } catch (e) {
            problems.push(`module ${mi + 1} / bài ${li + 1} "${l.title}" / hội thoại ${di + 1}: ${(e as Error).message.slice(0, 200)}`);
          }
          for (const t of d.turns) {
            if (t.audio && !existsSync(resolve(assetsDir, t.audio))) {
              problems.push(`module ${mi + 1} / bài ${li + 1} "${l.title}" / hội thoại ${di + 1}: không thấy audio "${t.audio}" trong ${assetsDir}`);
            }
          }
          for (const sp of d.speakers ?? []) {
            if (sp.avatar && !existsSync(resolve(assetsDir, sp.avatar))) {
              problems.push(`module ${mi + 1} / bài ${li + 1} "${l.title}" / hội thoại ${di + 1}: không thấy avatar "${sp.avatar}" của "${sp.name}" trong ${assetsDir}`);
            }
          }
        }
      }
      {
        const aslots = audioSlotsOf(l.body);
        const an = l.audios?.length ?? 0;
        for (const k of aslots) if (k < 1 || k > an) problems.push(`module ${mi + 1} / bài ${li + 1} "${l.title}": ":::audio ${k}" nhưng bài chỉ có ${an} khối audio`);
        if (new Set(aslots).size !== aslots.length) problems.push(`module ${mi + 1} / bài ${li + 1} "${l.title}": có ":::audio n" bị lặp`);
        for (const a of l.audios ?? []) {
          if (!existsSync(resolve(assetsDir, a.audio))) problems.push(`module ${mi + 1} / bài ${li + 1} "${l.title}": không thấy audio "${a.audio}" trong ${assetsDir}`);
        }
      }
      for (const [pi, pr] of (l.practices ?? []).entries()) {
        const where = `module ${mi + 1} / bài ${li + 1} "${l.title}" / Bài luyện ${pi + 1}`;
        for (const msg of practiceProblems(pr, where)) problems.push(msg);
        for (const msg of assetProblems(pr, assetsDir, where)) problems.push(msg);
        questionCount += practiceQuestionCount(pr);
      }
      for (const f of [...bodyAssetRefs(l.body), ...(l.sections ?? []).flatMap((s) => [s.intro, s.outro, ...s.parts.map((x) => x.md)].flatMap(bodyAssetRefs))]) {
        if (!existsSync(resolve(assetsDir, f))) problems.push(`module ${mi + 1} / bài ${li + 1} "${l.title}": không thấy ảnh "${f}" trong ${assetsDir}`);
      }
      for (const msg of embedProblems(l)) {
        problems.push(`module ${mi + 1} / bài ${li + 1} "${l.title}": ${msg}`);
      }
      const sections = countSections(l.body);
      if (sections > MAX_TOC_ITEMS) {
        warnings.push(
          `module ${mi + 1} / bài ${li + 1} "${l.title}": ${sections} mục cấp 2 — mục lục quá dài, gộp lại còn ${MAX_TOC_ITEMS}`,
        );
      }
      for (const [qi, q] of (l.quiz?.questions ?? []).entries()) {
        questionCount += 1;
        for (const o of q.options ?? []) {
          if (!o.misconception) continue;
          if (!declaredMc.has(o.misconception)) {
            problems.push(
              `module ${mi + 1} / bài ${li + 1} / câu ${qi + 1}: mã lỗi "${o.misconception}" chưa khai báo`,
            );
          }
          // Lỗi tư duy mô tả vì sao học viên chọn SAI. Gắn vào đáp án đúng thì
          // Feedback Engine không bao giờ đọc tới, mà cũng sai về mặt ý nghĩa.
          if (o.isCorrect) {
            problems.push(
              `module ${mi + 1} / bài ${li + 1} / câu ${qi + 1}: gắn lỗi tư duy vào phương án ĐÚNG ("${o.label}")`,
            );
          }
        }
        const check = CreateQuestionInput.safeParse(expandQuestion(q, qi));
        if (!check.success) {
          const msg = check.error.issues.map((i) => i.message).join("; ");
          problems.push(`module ${mi + 1} / bài ${li + 1} / câu ${qi + 1} (${q.type}): ${msg}`);
        }
      }
    }
  }

  const owner = await prisma.user.findUnique({
    where: { email: ownerEmail },
    select: { id: true, displayName: true },
  });
  if (!owner) problems.push(`Không có tài khoản nào với email ${ownerEmail}`);

  let target: { id: string; slug: string; title: string; nextModuleIndex: number } | null = null;
  if (into) {
    const existing = await prisma.course.findUnique({
      where: { id: into },
      select: { id: true, slug: true, title: true },
    });
    if (!existing) {
      problems.push(`Không có khoá nào với id ${into}`);
    } else {
      const max = await prisma.module.aggregate({
        where: { courseId: existing.id },
        _max: { orderIndex: true },
      });
      target = { ...existing, nextModuleIndex: (max._max.orderIndex ?? -1) + 1 };
    }
  } else if (manifest.course.slug) {
    const taken = await prisma.course.findUnique({
      where: { slug: manifest.course.slug },
      select: {
        id: true,
        title: true,
        status: true,
        _count: { select: { enrollments: true } },
      },
    });
    if (taken && replace) {
      // Chỉ cho xoá khoá còn nháp và chưa có ai ghi danh. Khoá đang chạy thật
      // thì mọi thứ treo vào nó — tiến độ, điểm, XP — không xoá bằng một cờ
      // dòng lệnh được.
      if (taken.status !== "draft") {
        problems.push(`--replace: khoá "${taken.title}" đang ở trạng thái ${taken.status}, không phải draft`);
      }
      if (taken._count.enrollments > 0) {
        problems.push(`--replace: khoá "${taken.title}" đã có ${taken._count.enrollments} học viên ghi danh`);
      }
      if (problems.length === 0) replaceCourseId = taken.id;
    } else if (taken) {
      problems.push(
        `slug "${manifest.course.slug}" đã thuộc về khoá "${taken.title}" (${taken.id}) — dùng --into ${taken.id} để nối thêm, hoặc --replace để nhập đè`,
      );
    }
  }

  const lessonCount = manifest.modules.reduce((s, m) => s + m.lessons.length, 0);
  console.log(
    `${target ? `${target.title} (nối thêm vào khoá đã có)` : manifest.course.title}\n` +
      `  ${manifest.modules.length} module · ${lessonCount} bài học · ${questionCount} câu hỏi\n` +
      `  ${(manifest.misconceptions ?? []).length} lỗi tư duy · ${(manifest.feedbackTemplates ?? []).length} mẫu phản hồi\n` +
      `  chủ sở hữu: ${ownerEmail}${owner ? ` (${owner.displayName})` : ""}\n`,
  );
  for (const m of manifest.modules) {
    console.log(`  ▸ ${m.title}`);
    for (const l of m.lessons) {
      const bits = [
        l.vocab?.length ? `${l.vocab.length} từ` : null,
        l.dialogue ? `hội thoại ${l.dialogue.turns.length} lượt` : null,
        l.patterns ? `bảng mẫu ${l.patterns.rows.length} dòng` : null,
        l.body ? "nội dung" : null,
        l.embeds?.length ? `${l.embeds.length} khối nhúng` : null,
        l.assignments?.length ? `${l.assignments.length} bài tập (${l.assignments.map((a) => a.responseFormat).join(", ")})` : null,
        l.practices?.length ? `${l.practices.length} bài luyện (${l.practices.reduce((n, x) => n + practiceQuestionCount(x), 0)} câu)` : null,
        l.quiz ? `quiz ${l.quiz.questions.length} câu` : null,
      ].filter(Boolean);
      console.log(`      · ${l.title} — ${bits.join(", ") || "trống"}`);
    }
  }

  if (warnings.length > 0) {
    console.warn(`\n${warnings.length} cảnh báo (không chặn nhập):`);
    for (const w of warnings) console.warn(`  ! ${w}`);
  }

  if (problems.length > 0) {
    console.error(`\n${problems.length} vấn đề phải sửa trước khi nhập:`);
    for (const p of problems) console.error(`  ✗ ${p}`);
    process.exitCode = 1;
    return;
  }

  if (dryRun) {
    console.log("\n[dry-run] Manifest hợp lệ. Không ghi gì.");
    return;
  }

  // ── Ghi ─────────────────────────────────────────────────────────────────────
  const actor = owner!.id;

  if (replaceCourseId) {
    // Giữ lại danh sách giảng viên: xoá khoá là xoá luôn CourseInstructor, mà
    // đồng giảng viên thường do người khác thêm qua UI — nhập lại học liệu
    // không có lý gì tước quyền của họ.
    carriedInstructors = await prisma.courseInstructor.findMany({
      where: { courseId: replaceCourseId, userId: { not: actor } },
      select: { userId: true, role: true },
    });

    // Xoá chủ đề tự sinh trước: Course xoá theo kiểu cascade sẽ cuốn Lesson đi
    // mà không đi qua deleteLesson, để lại Skill `lesson.*` mồ côi trong DB.
    const lessons = await prisma.lesson.findMany({
      where: { module: { courseId: replaceCourseId } },
      select: { id: true },
    });
    const codes = lessons.map((l) => lessonSkillCode(l.id));
    const removed = await prisma.skill.deleteMany({ where: { code: { in: codes } } });
    await prisma.course.delete({ where: { id: replaceCourseId } });
    console.log(
      `\n✔ Đã xoá khoá cũ (${lessons.length} bài, ${removed.count} chủ đề tự sinh` +
        (carriedInstructors.length > 0
          ? `, giữ lại ${carriedInstructors.length} giảng viên để gắn lại)`
          : ")"),
    );
  }

  // Lỗi tư duy + mẫu phản hồi dùng chung cho cả giáo trình chứ không thuộc
  // riêng khoá nào — upsert theo `code` để chạy lại không đẻ bản sao.
  const mcIds = new Map<string, string>();
  for (const m of manifest.misconceptions ?? []) {
    const row = await prisma.misconception.upsert({
      where: { code: m.code },
      update: { name: m.name, description: m.description },
      create: { code: m.code, name: m.name, description: m.description },
      select: { id: true },
    });
    mcIds.set(m.code, row.id);
  }
  if (mcIds.size > 0) console.log(`\n✔ ${mcIds.size} lỗi tư duy`);

  for (const t of manifest.feedbackTemplates ?? []) {
    await upsertFeedbackTemplate(
      t.misconception ? mcIds.get(t.misconception)! : null,
      t.body,
      t.priority ?? 100,
    );
  }
  if ((manifest.feedbackTemplates ?? []).length > 0) {
    console.log(`✔ ${(manifest.feedbackTemplates ?? []).length} mẫu phản hồi`);
  }

  const course = target
    ? { courseId: target.id, slug: target.slug }
    : await createCourse(actor, manifest.course);
  // Màu nhấn của bộ sách cũng lưu vào khoá để khối luyện tập của trang học viên dùng cùng màu với thân bài.
  if (manifest.course.bookStyle) await prisma.course.update({ where: { id: course.courseId }, data: { themeColor: manifest.course.bookStyle.accent } });
  const moduleOffset = target?.nextModuleIndex ?? 0;

  // Giọng đọc từng lượt cho tài nguyên hội thoại (NEU TTS, một lần cho cả lần nhập). Thiếu cấu hình / giọng / cổng lỗi chỉ cảnh báo.
  // `--no-dialogue-audio` để tắt.
  const dialogueLang = (manifest.course.language ?? "vi").toLowerCase().split("-")[0]!;
  const dialogueCtx: DialogueAudioContext | null =
    manifest.course.languageMode && dialogueLang !== "vi" && !process.argv.includes("--no-dialogue-audio") && manifest.modules.some((m) => m.lessons.some((l) => l.dialogues?.length))
      ? await prepareDialogueAudio(dialogueLang, actor)
      : null;
  const dialogueCache = new Map<string, string>();
  const dialogueTotals: PopulateCtx["dialogueTotals"] = { attached: 0, failed: 0, uploaded: 0 };
  const dialogueFileCache = new Map<string, string>();
  // Giọng đọc cho từ vựng (khoá ngoại ngữ): NEU TTS, một lần cho cả lần nhập. Thiếu cấu hình / giọng / cổng lỗi chỉ cảnh báo.
  const vocabCtx = await prepareVocabAudio(manifest, actor);
  const vocabCache = new Map<string, string>();
  const vocabTotals = { attached: 0, failed: 0 };
  const populateCtx: PopulateCtx = { dialogueCtx, dialogueCache, dialogueFileCache, dialogueTotals, vocabCtx, vocabCache, vocabTotals };

  if (carriedInstructors.length > 0) {
    await prisma.courseInstructor.createMany({
      data: carriedInstructors.map((ci) => ({
        courseId: course.courseId,
        userId: ci.userId,
        role: ci.role,
      })),
      skipDuplicates: true,
    });
    console.log(`✔ Gắn lại ${carriedInstructors.length} giảng viên của khoá cũ`);
  }
  console.log(
    target
      ? `\n✔ Nối vào khoá: ${course.slug} — ${course.courseId} (module bắt đầu từ ${moduleOffset})`
      : `\n✔ Khoá (draft): ${course.slug} — ${course.courseId}`,
  );

  for (const [mi, m] of manifest.modules.entries()) {
    const { moduleId } = await createModule(actor, course.courseId, {
      title: m.title,
      description: m.description,
      orderIndex: moduleOffset + mi,
    });

    for (const [li, l] of m.lessons.entries()) {
      const { lessonId } = await createLesson(actor, moduleId, {
        title: l.title,
        description: l.description,
        orderIndex: li,
        // Thời lượng thật để trang Bắt đầu và trang khoá ghi "Khoảng N phút".
        ...(l.durationMin ? { durationSec: l.durationMin * 60 } : {}),
        ...(l.languageSkill ? { languageSkill: l.languageSkill } : {}),
      });

      await populateLessonContent(actor, lessonId, l, assetsDir, populateCtx);

      if (l.quiz) {
        const { quizId } = await createQuiz(
          actor,
          { courseId: course.courseId, lessonId },
          {
            title: l.quiz.title,
            passThresholdPct: l.quiz.passThresholdPct,
            requireConfidence: l.quiz.requireConfidence,
            timeLimitSec: l.quiz.timeLimitSec,
            maxAttempts: l.quiz.maxAttempts,
          },
        );
        for (const [qi, q] of l.quiz.questions.entries()) {
          await createQuestion(actor, quizId, expandQuestion(q, qi, mcIds));
        }
      }

      // Lời giảng / podcast: lưu chữ; giọng tạo sau ở trang quản lý khoá.
      if (l.lecture) await saveNarrationScript(lessonId, "lecture", l.lecture);
      if (l.podcast) await saveNarrationScript(lessonId, "podcast", l.podcast);

      console.log(`  ✔ ${m.title} / ${l.title}`);
    }
  }

  if (dialogueTotals.uploaded) console.log(`\n✔ Audio hội thoại từ tệp: ${dialogueTotals.uploaded} lượt`);
  if (dialogueCtx) {
    console.log(`\n✔ Giọng hội thoại (NEU TTS): ${dialogueTotals.attached} lượt có audio` + (dialogueTotals.failed ? `, ${dialogueTotals.failed} lượt lỗi (không có nút nghe)` : ""));
  }

  if (vocabCtx) {
    console.log(`\n✔ Giọng từ vựng (NEU TTS): ${vocabTotals.attached} từ có audio` + (vocabTotals.failed ? `, ${vocabTotals.failed} từ lỗi (không có nút nghe)` : ""));
  }

  // Cờ bản quyền bật SAU khi nội dung đã có đủ: bật xong thì quét cả khoá (kể cả video/audio trong Bài luyện).
  if (manifest.course.protectedMedia) {
    const r = await setCourseProtectedMedia(actor, course.courseId, true);
    console.log(`✔ Học liệu có bản quyền: đã bảo vệ ${r.files} file học liệu bài học (audio kho đề được bảo vệ theo đề).`);
  }

  console.log(
    `\nXong. Khoá đang ở trạng thái NHÁP — xem lại rồi tự bấm Publish:\n` +
      `  /instructor/courses/${course.courseId}?tab=content`,
  );
}

// Chỉ chạy khi được gọi thẳng từ dòng lệnh: file này còn được
// `update-lesson.ts` import để dùng lại bộ render.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
