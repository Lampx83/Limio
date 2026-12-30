"use client";

import { Fragment } from "react";
import dynamic from "next/dynamic";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Download, ExternalLink, Globe } from "lucide-react";
import { parseVideoUrl, isNativeVideoUrl } from "@/lib/videoUrl";
import { isSyncableTranscriptUrl } from "@/lib/transcript";
import { captionTrackFor, type CaptionTrack } from "@/lib/captions";
import { formatBytes } from "@/lib/formatBytes";
import { useT } from "@/lib/i18n/client";
import { deckIdOfUrl } from "@/lib/narration/deckCover";
import DeckCover, { type DeckCoverInfo } from "./narration/DeckCover";
import SafeHtml from "./SafeHtml";
import LessonRichText from "./lesson/LessonRichText";
import HskVocabView from "./lesson/HskVocabView";
import HskSectionHead from "./lesson/HskSectionHead";
import HskVocabSwitch from "./lesson/HskVocabSwitch";
import { planHskSections, type HskKind } from "@/lib/hskLesson";
import { readGrammarData } from "@/lib/hskGrammar";
import AudioLessonPlayer from "./AudioLessonPlayer";
import VocabListView, { type VocabViewItem } from "./VocabListView";
import DialogueView, { type DialogueViewSpeaker, type DialogueViewTurn } from "./DialogueView";

const ScormPlayer = dynamic(() => import("./ScormPlayer"), { ssr: false });
const LtiLaunch = dynamic(() => import("./LtiLaunch"), { ssr: false });
const H5pPlayer = dynamic(() => import("./H5pPlayer"), { ssr: false });
const VideoWithCuepoints = dynamic(() => import("./VideoWithCuepoints"), {
  ssr: false,
});
// A2.7 — interactive transcript, YouTube only (see file docstring for why).
const YouTubeWithTranscript = dynamic(() => import("./YouTubeWithTranscript"), {
  ssr: false,
});
const PdfViewer = dynamic(() => import("./PdfViewer"), { ssr: false });

interface ContentItem {
  id: string;
  type: string;
  payload: unknown;
  orderIndex: number;
}

interface ScormPayload {
  packageId: string;
  title?: string;
  entryHref?: string;
}

interface LtiPayloadType {
  toolId: string;
  title?: string;
  resourceLinkId?: string;
}

interface H5pPayloadType {
  packageId: string;
  title?: string;
}

interface VideoPayload {
  url: string;
  posterUrl?: string;
  title?: string;
  caption?: string;
  transcriptUrl?: string;
  /** BCP-47 của phụ đề `.vtt` (mặc định "en"). */
  captionLang?: string;
  /** Nhãn trong menu CC (mặc định theo captionLang, vd "English"). */
  captionLabel?: string;
  durationSec?: number;
  cuepoints?: Array<{ atSec: number; quizId: string }>;
}
interface AudioPayload {
  url: string;
  title?: string;
  caption?: string;
  transcript?: string;
  showTranscript?: boolean;
  durationSec?: number;
}
interface MarkdownPayload {
  body: string;
}
interface RichTextPayload {
  html: string;
  /** Bảng màu + kiểu chữ (chỉ richtext) — đọc lại qua readLessonLook. */
  look?: unknown;
}
interface FilePayload {
  url: string;
  filename: string;
  sizeBytes?: number;
}
interface ExternalLinkPayload {
  url: string;
  title?: string;
}
interface EmbedPayload {
  url: string;
  height?: number;
}
interface PdfPayload {
  url: string;
  title?: string;
  totalPages?: number;
}
interface HtmlBlockPayload {
  url: string;
  title?: string;
  body?: string;
  heightPx?: number;
}

/** Khối cần dữ liệu riêng của người xem: trang bài dựng sẵn và truyền qua `blocks`; không có thì không hiện gì. */
const BLOCK_TYPES = new Set(["exam_practice", "exam_ref", "listening_lesson"]);

export default function LessonContent({
  items,
  courseId,
  lessonId,
  interactive = true,
  deckCover,
  blocks,
  numberTranscripts = false,
  hsk = false,
  hskLang = "vi",
  hskStartNo = 0,
  hskAuthored = false,
  readAloud = false,
  english = false,
}: {
  items: ContentItem[];
  /** Học viên của khoá tiếng Anh: thẻ từ có nút «Nói thử» câu ví dụ. */
  readAloud?: boolean;
  /** Bài của khoá tiếng Anh: mục thành ngữ có hình chuyển động nhẹ và câu ví dụ «đọc theo». */
  english?: boolean;
  /**
   * Cả bài là bài tác giả soạn (tính trên TOÀN BÀI, không chỉ trên `items`). Phần đuôi sau khối luyện cuối được dựng riêng nên có thể không còn khối nào mang
   * nhãn mục tiêu/tổng kết; thiếu cờ này thì đuôi bị coi là bài sách và ký hiệu pinyin {{汉字^pīnyīn}} hiện thô.
   */
  hskAuthored?: boolean;
  /** Ngôn ngữ của khoá cho tiêu đề mục và nhãn của giao diện HSK ("vi" mặc định). */
  hskLang?: "vi" | "en";
  /** Giao diện bài HSK (xem lib/hskLesson.ts): mục đánh số, khối không khung, thẻ từ mới có flashcard. */
  hsk?: boolean;
  /** Số mục đã dùng trước khối này (phần đặt sau "Luyện tập" đánh số tiếp). */
  hskStartNo?: number;
  courseId?: string;
  lessonId?: string;
  /**
   * Khối cần dữ liệu riêng của người xem ("Bài luyện" exam_practice và "Đề thi" exam_ref) do trang bài dựng sẵn rồi truyền
   * vào theo id khối. Khối loại này không có phần tử tương ứng thì không hiện gì (trang in, xem thử, người chưa ghi danh).
   */
  blocks?: Record<string, React.ReactNode>;
  /** LANG 3c — đánh số ①②… các đoạn lời thoại của khối Audio (chỉ khung bài học Language). */
  numberTranscripts?: boolean;
  /** Bài có màn hình bìa: khung slide này hiện thành bìa thay vì khung nhúng thường. */
  deckCover?: DeckCoverInfo | null;
  /**
   * False for logged-out visitors on a public course. Content types whose player
   * needs an authenticated session (SCORM, H5P, LTI) render a sign-in prompt
   * instead of failing with a 401, and cuepoint gating is dropped — there is no
   * learner to gate. Everything readable still renders.
   */
  interactive?: boolean;
}) {
  const plan = hsk ? planHskSections(items, hskStartNo, hskAuthored) : null;
  return (
    // Khung bài học Language (kiểu sách): các khối liền nhau hơn (câu yêu cầu và phiếu của nó là một cụm), không cách nhau cả một khoảng trắng.
    <div className={numberTranscripts ? "space-y-4" : "space-y-6"}>
      {items.map((item, idx) =>
        BLOCK_TYPES.has(item.type) && !blocks?.[item.id] ? null : (
        <Fragment key={item.id}>
        {plan?.headAt.get(idx) && <HskSectionHead no={plan.headAt.get(idx)!.no} section={plan.headAt.get(idx)!.section} lang={hskLang} />}
        {/* data-item-id: mốc neo ổn định giữa cửa sổ điều khiển và màn chiếu.
            Không đánh theo thứ tự được — cửa sổ điều khiển có thêm các khối ghi
            chú giảng viên xen giữa, nên khối thứ 3 ở hai bên là hai thứ khác nhau. */}
        <div data-item-id={item.id} className={plan?.segs.has(idx) ? "hsk-aitem" : undefined}>
          {BLOCK_TYPES.has(item.type) ? (
            blocks?.[item.id]
          ) : plan?.segs.has(idx) ? (
            // Bài HSK tác giả soạn: mỗi khối chữ tách theo tiêu đề mục (lib/hskAuthored.ts) để mục có số 01, 02… chung một dãy với phần còn lại của bài.
            plan.segs.get(idx)!.map((seg, si) => (
              <Fragment key={si}>
                {seg.head && <HskSectionHead no={seg.head.no} section={seg.head.section} lang={hskLang} />}
                {seg.sub && (
                  <p className="hsk-sub" data-t={seg.sub.tag}>
                    {seg.sub.tag && <span className="hsk-sub-tag">{seg.sub.tag}</span>}
                    {seg.sub.text}
                  </p>
                )}
                {seg.html.trim() &&
                  (() => {
                    const body = (
                      <div className={seg.card ? `hsk-card hsk-card-${seg.card}` : undefined}>
                        <ContentBlock
                          type={item.type}
                          payload={{ ...(item.payload as object), html: seg.html }}
                          itemId={item.id}
                          courseId={courseId}
                          lessonId={lessonId}
                          interactive={interactive}
                          deckCover={deckCover}
                          numberTranscripts={numberTranscripts}
                          hskKind={plan.kinds[idx]}
                          hskLang={hskLang}
                          readAloud={readAloud}
                          english={english}
                        />
                      </div>
                    );
                    return body;
                  })()}
              </Fragment>
            ))
          ) : (
            <ContentBlock
              type={item.type}
              payload={item.payload}
              itemId={item.id}
              courseId={courseId}
              lessonId={lessonId}
              interactive={interactive}
              deckCover={deckCover}
              numberTranscripts={numberTranscripts}
              hskKind={plan?.kinds[idx]}
              hskLang={hskLang}
              readAloud={readAloud}
              english={english}
            />
          )}
        </div>
        </Fragment>
        ),
      )}
    </div>
  );
}

/**
 * Ghi chú giảng viên, gấp lại được.
 *
 * Mở sẵn vì đang dạy tới mục nào thì cần đọc ghi chú của mục đó ngay — bắt bấm
 * thêm một cái trước khi đọc là thừa. Nhưng ghi chú dài (chạy giờ cả buổi) đẩy
 * nội dung bài xuống rất xa, nên phải gấp lại được khi đã thuộc.
 *
 * Tiêu đề trên nút gấp lấy từ dòng đầu của chính ghi chú, để lúc thu gọn vẫn
 * biết đó là ghi chú của phần nào.
 */
function TeacherNote({ html }: { html: string }) {
  const label = html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 64);
  return (
    <details
      open
      data-teacher-note
      className="rounded-xl border-l-4 border-accent-400 bg-accent-50 dark:bg-[rgb(var(--surface-muted))]"
    >
      <summary className="cursor-pointer px-4 py-3 text-xs font-bold uppercase tracking-wider text-accent-700 dark:text-accent-300">
        Ghi chú giảng viên · học viên không thấy
        <span className="ml-2 font-medium normal-case tracking-normal opacity-80">
          {label}
        </span>
      </summary>
      <SafeHtml
        html={html}
        className="prose prose-sm max-w-none px-4 pb-4 dark:prose-invert"
      />
    </details>
  );
}

/** Placeholder for players that cannot work without a session. */
function SignInRequired({ label }: { label: string }) {
  const t = useT();
  return (
    <div className="rounded-2xl border border-token bg-[rgb(var(--surface-muted))] p-6 text-center">
      <p className="text-sm font-semibold">{label}</p>
      <p className="mt-1 text-xs text-muted">
        {t("learn.content.signInNeeded")}
      </p>
      <a
        href="/signin"
        className="mt-3 inline-block rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
      >
        {t("learn.content.signInToUse")}
      </a>
    </div>
  );
}

function ContentBlock({
  type,
  payload,
  itemId,
  courseId,
  lessonId,
  interactive,
  deckCover,
  numberTranscripts,
  hskKind,
  hskLang,
  readAloud,
  english,
}: {
  type: string;
  readAloud?: boolean;
  english?: boolean;
  hskLang?: "vi" | "en";
  payload: unknown;
  itemId: string;
  courseId?: string;
  lessonId?: string;
  interactive: boolean;
  deckCover?: DeckCoverInfo | null;
  numberTranscripts?: boolean;
  /** Loại khối trong bài HSK (có giao diện HSK); undefined = giao diện thường. */
  hskKind?: HskKind;
}) {
  const t = useT();
  switch (type) {
    case "video": {
      const p = payload as VideoPayload;
      // Cuepoints only fire on native <video> (uploaded files / direct
      // .mp4/.webm). Provider-iframe URLs (YouTube/Vimeo/...) pass back
      // through the standard VideoEmbed since we can't intercept their
      // playback without each provider's JS API.
      const isNativeVideo = isNativeVideoUrl(p.url);
      // Logged out, cuepoints are dropped rather than mounted: the gating player
      // fetches the quiz behind auth, and on failure it waves the learner through
      // anyway — so leaving it in would be gating theatre. There is no progress to
      // protect for an anonymous viewer regardless.
      const hasCuepoints = interactive && (p.cuepoints?.length ?? 0) > 0;
      // A2.7 — interactive transcript only for YouTube + a .vtt/.srt file.
      // Everything else (native video, other providers, plain transcript
      // link, no transcript) keeps the exact behavior below unchanged.
      const parsedForTranscript = !isNativeVideo ? parseVideoUrl(p.url) : null;
      const showInteractiveTranscript =
        parsedForTranscript?.kind === "youtube" && isSyncableTranscriptUrl(p.transcriptUrl);
      // Video tải lên + transcript `.vtt` cùng-origin → phụ đề `<track>` bật/tắt bằng nút CC (mặc định tắt).
      const caption = captionTrackFor(p);
      return (
        <div>
          {isNativeVideo && hasCuepoints && lessonId ? (
            <VideoWithCuepoints
              caption={caption}
              poster={p.posterUrl}
              url={p.url}
              cuepoints={p.cuepoints!}
              contentItemId={itemId}
              lessonId={lessonId}
            />
          ) : showInteractiveTranscript ? (
            <YouTubeWithTranscript url={p.url} transcriptUrl={p.transcriptUrl!} />
          ) : (
            <>
              <VideoEmbed url={p.url} caption={caption} poster={p.posterUrl} />
              {hasCuepoints && !isNativeVideo && (
                <p className="mt-1 text-[11px] text-accent-700">
                  Lesson này có {p.cuepoints!.length} cuepoint quiz, nhưng player của
                  provider này không chặn được — học viên sẽ không bị bắt trả lời. Đổi
                  sang upload file để bật cuepoint.
                </p>
              )}
            </>
          )}
          {(p.title || p.caption) && (
            <figcaption className="mt-2 border-l-2 border-token pl-3">
              {p.title && (
                <div className="text-body font-semibold leading-snug">{p.title}</div>
              )}
              {p.caption && (
                <p className="text-meta mt-0.5 leading-relaxed text-muted">{p.caption}</p>
              )}
            </figcaption>
          )}
          {p.transcriptUrl && !showInteractiveTranscript && !caption && (
            <a href={p.transcriptUrl} className="link mt-2 inline-block text-sm">
              Xem transcript
            </a>
          )}
        </div>
      );
    }
    case "audio": {
      const p = payload as AudioPayload;
      return (
        <AudioLessonPlayer
          url={p.url}
          title={p.title}
          caption={p.caption}
          transcript={p.transcript}
          showTranscript={p.showTranscript}
          numberParagraphs={numberTranscripts}
        />
      );
    }
    case "vocab_list": {
      const p = (payload ?? {}) as {
        title?: string;
        readingLabel?: string;
        audioUrl?: string;
        items?: VocabViewItem[];
      };
      const items = Array.isArray(p.items) ? p.items : [];
      if (items.length === 0) return null;
      // Giao diện bài HSK: tab Từ vựng mở sẵn ở thẻ lật (pinyin, nghĩa, ví dụ), kiểu của mục Từ mới bài HSK.
      if (hskKind) return <HskVocabView title={p.title} items={items} lang={hskLang} trackUrl={typeof p.audioUrl === "string" ? p.audioUrl : undefined} />;
      return <VocabListView title={p.title} readingLabel={p.readingLabel} items={items} readAloudId={readAloud ? itemId : undefined} ownSentenceCourseId={readAloud ? courseId : undefined} />;
    }
    case "dialogue": {
      const p = (payload ?? {}) as {
        title?: string;
        caption?: string;
        readingLabel?: string;
        audioUrl?: string;
        turns?: DialogueViewTurn[];
        speakers?: DialogueViewSpeaker[];
      };
      const turns = Array.isArray(p.turns) ? p.turns : [];
      if (turns.length === 0) return null;
      return (
        <DialogueView
          title={p.title}
          caption={p.caption}
          readingLabel={p.readingLabel}
          audioUrl={p.audioUrl}
          turns={turns}
          speakers={Array.isArray(p.speakers) ? p.speakers : undefined}
          hsk={hskKind === "dialogue"}
          hskLang={hskLang}
        />
      );
    }
    case "markdown": {
      const p = payload as MarkdownPayload;
      return (
        <div className="prose prose-sm max-w-none rounded-xl border border-token bg-[rgb(var(--surface))] p-4 dark:prose-invert">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            // Render external links safely in a new tab.
            components={{
              a: ({ href, children, ...rest }) => (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  {...rest}
                >
                  {children}
                </a>
              ),
            }}
          >
            {p.body}
          </ReactMarkdown>
        </div>
      );
    }
    case "richtext": {
      const p = payload as RichTextPayload;
      if (hskKind && !p.look) {
        const node = <LessonRichText html={p.html} hskKind={hskKind} hskGrammar={hskKind === "grammar" ? readGrammarData((p as { hskGrammar?: unknown }).hskGrammar) : undefined} />;
        return hskKind === "vocab" ? <HskVocabSwitch html={p.html} lang={hskLang}>{node}</HskVocabSwitch> : node;
      }
      return <LessonRichText html={p.html} look={p.look} lively={english} />;
    }
    /**
     * Ghi chú giảng viên. Chỉ tới được đây khi trang đã xác nhận người xem có
     * quyền sửa khoá — component này không tự kiểm tra quyền, và không được
     * phép là nơi duy nhất kiểm tra.
     *
     * Trông phải KHÁC hẳn nội dung bài: đang dạy thì mắt chỉ liếc, nhầm ghi chú
     * thành nội dung rồi đọc to lên trước lớp là hỏng.
     */
    case "teacher_note": {
      const p = payload as RichTextPayload;
      return <TeacherNote html={p.html} />;
    }
    case "external_link": {
      const p = payload as ExternalLinkPayload;
      return (
        <a
          href={p.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-xl border border-token bg-[rgb(var(--surface))] px-4 py-2.5 text-sm font-medium transition-all hover:border-brand-200 hover:bg-brand-soft hover:text-brand-700"
        >
          {p.title ?? p.url}
        </a>
      );
    }
    case "file": {
      const p = payload as FilePayload;
      return (
        <a
          href={p.url}
          // File tự upload có tên ngẫu nhiên trên server — `download` đặt lại
          // tên gốc khi lưu (chỉ có tác dụng với URL cùng origin).
          download={p.filename}
          className="inline-flex items-center gap-2 rounded-xl border border-token bg-[rgb(var(--surface))] px-4 py-2.5 text-sm font-medium transition-all hover:border-brand-200 hover:bg-brand-soft hover:text-brand-700"
        >
          <Download className="h-4 w-4 shrink-0" aria-hidden />
          <span className="break-all">{p.filename}</span>
          {typeof p.sizeBytes === "number" && (
            <span className="shrink-0 text-xs font-normal text-muted">
              · {formatBytes(p.sizeBytes)}
            </span>
          )}
        </a>
      );
    }
    case "embed": {
      const p = payload as EmbedPayload;
      if (deckCover && deckIdOfUrl(p.url) === deckCover.deckId) return <DeckCover url={p.url} info={deckCover} />;
      return (
        <iframe
          src={p.url}
          height={p.height ?? 480}
          className="w-full rounded-xl border border-token shadow-card"
          allowFullScreen
        />
      );
    }
    case "scorm": {
      const p = payload as ScormPayload;
      if (!interactive) return <SignInRequired label={p.title ?? t("learn.content.scorm")} />;
      return (
        <div>
          {p.title && (
            <p className="mb-2 inline-flex items-center gap-2 text-sm font-medium text-muted">
              <span></span>
              {p.title}
            </p>
          )}
          <ScormPlayer
            packageId={p.packageId}
            entryHref={p.entryHref}
            courseId={courseId}
            lessonId={lessonId}
          />
        </div>
      );
    }
    case "lti": {
      const p = payload as LtiPayloadType;
      if (!interactive) return <SignInRequired label={p.title ?? t("learn.content.lti")} />;
      return (
        <LtiLaunch
          toolId={p.toolId}
          resourceLinkId={p.resourceLinkId ?? itemId}
          title={p.title}
          courseId={courseId}
          lessonId={lessonId}
        />
      );
    }
    case "h5p": {
      const p = payload as H5pPayloadType;
      if (!interactive) return <SignInRequired label={p.title ?? t("learn.content.h5p")} />;
      return (
        <H5pPlayer
          packageId={p.packageId}
          title={p.title}
          courseId={courseId}
          lessonId={lessonId}
        />
      );
    }
    case "pdf": {
      const p = payload as PdfPayload;
      return <PdfViewer
          url={p.url}
          title={p.title}
          contentItemId={interactive ? itemId : undefined}
          lessonId={interactive ? lessonId : undefined}
        />;
    }
    case "html_block": {
      const p = payload as HtmlBlockPayload;
      // Mở tab riêng thay vì nhúng iframe: cột nội dung bài học (~700-900px)
      // luôn hẹp hơn nhiều so với khổ file HTML giảng viên tự thiết kế
      // (thường canh cho màn desktop, có khi max-width tới 1500px) — nhúng
      // trong khung hẹp thì co lại đúng như vậy, không phải bug CSS sửa được.
      // Mở trực tiếp bằng navigation top-level thì trình duyệt render đúng
      // kích thước gốc như mở file .html trên máy.
      return (
        <div className="flex items-start gap-3 rounded-2xl border border-token bg-[rgb(var(--surface))] p-4 shadow-card transition-shadow hover:shadow-card-hover sm:p-5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-600">
            <Globe className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1 pt-1">
            {/*
             * target="_blank" mở URL này y hệt link thường — không đọc được
             * cookie/session của Limio vì route serve /api/lesson-media/html/[file]
             * tự gắn Content-Security-Policy: sandbox (không allow-same-origin)
             * lên chính response, áp dụng cho cả điều hướng top-level lẫn iframe.
             */}
            <a
              href={p.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group/link inline-flex items-center gap-1.5 text-base font-semibold text-[rgb(var(--text))] hover:text-brand-700"
            >
              <span className="underline decoration-transparent decoration-2 underline-offset-4 transition-colors group-hover/link:decoration-brand-400">
                {p.title || t("learn.content.openHtml")}
              </span>
              <ExternalLink className="h-4 w-4 shrink-0 text-faint transition-colors group-hover/link:text-brand-600" aria-hidden />
            </a>
            {p.body && (
              <SafeHtml
                html={p.body}
                className="prose prose-sm mt-0.5 max-w-none leading-snug text-muted [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 dark:prose-invert"
              />
            )}
          </div>
        </div>
      );
    }
    default:
      return (
        <p className="rounded-lg border border-dashed border-token px-3 py-2 text-sm text-faint">
          Unknown content type: {type}
        </p>
      );
  }
}

/**
 * True when the URL will be played by the native <video> element rather
 * than a provider iframe. Cuepoints can only intercept native playback.
 *
 * Mirrors the fallthrough rules in VideoEmbed: same-origin paths,
 * unrecognized URLs, and recognized direct-file URLs all fall through
 * to <video src=...>; recognized providers (YouTube/Vimeo/...) render
 * an <iframe> instead.
 */
// isNativeVideoUrl moved to @/lib/videoUrl (server-safe). Re-exported here
// so existing imports don't break.
export { isNativeVideoUrl };

function VideoEmbed({ url, caption, poster }: { url: string; caption?: CaptionTrack | null; poster?: string }) {
  const v = parseVideoUrl(url);

  // Recognized provider — render iframe embed.
  if (v && v.kind !== "file") {
    const allow =
      v.kind === "youtube"
        ? "accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        : v.kind === "vimeo"
          ? "autoplay; fullscreen; picture-in-picture"
          : "fullscreen";
    return (
      <iframe
        src={v.embedUrl}
        title={`${v.providerName} video`}
        loading="lazy"
        allow={allow}
        allowFullScreen
        className="aspect-video w-full overflow-hidden rounded-xl border border-token bg-black shadow-card"
      />
    );
  }

  // Recognized direct file or fallback for unknown URL — try native <video>.
  return (
    <video
      src={url}
      poster={poster}
      controls
      className="aspect-video w-full rounded-xl bg-black shadow-card"
      preload="metadata"
    >
      {caption && (
        <track kind="subtitles" src={caption.src} srcLang={caption.srcLang} label={caption.label} />
      )}
    </video>
  );
}
