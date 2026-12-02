"use client";

import { useEffect, useRef, useState } from "react";
import { apiUrl } from "@/lib/apiUrl";
import SafeHtml from "@/components/SafeHtml";
import { Check, Flag, ChevronUp, ChevronDown } from "lucide-react";
import ConfidenceStars from "@/components/quiz/ConfidenceStars";
import { CoveredOptions, WorkOnPaperIntro } from "@/components/quiz/WorkOnPaper";
import { setQuizLeaveGuard } from "@/lib/quizLeaveGuard";
import {
  answerSignature,
  flagStorageKey,
  isOptionsCovered,
  leaveWarning,
  parseFlagged,
  preparedStorageKey,
  questionStatus,
  saveStatusText,
  showWorkOnPaperIntro,
  submitWarning,
  type QuestionStatus,
  type SaveState,
} from "@/lib/quizPlayerState";
import { formatTime } from "@/lib/datetime";
import { plainToRichHtml } from "@/lib/richText";
import { quizAudioUrlOf } from "@/lib/quizAudio";
import AudioLessonPlayer from "@/components/AudioLessonPlayer";
import OnceAudioPlayer from "@/components/quiz/OnceAudioPlayer";
import { audioPlaysOf, optionLetter, paperSectionOf, startsPart } from "@/lib/selfTestPaper";
import { isSelfTestTitle } from "@/lib/selfTest";
import { useT, useUiLang } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/dict";

import type { AnswerState, Option, QType, Question, Response } from "@/components/quiz/questionInputTypes";
import { DragDropFillInput, MatchingInput, OrderingInput } from "@/components/quiz/QuestionInputs";

interface Quiz {
  id: string;
  title: string;
  requireConfidence: boolean;
  timeLimitSec: number | null;
  questions: Question[];
}
interface AttemptData {
  attempt: { id: string; startedAt: string; status: string };
  quiz: Quiz;
  responses: Array<{ questionId: string; response: unknown; confidence: number | null }>;
}

const TYPE_LABEL_KEY: Record<QType, MessageKey> = {
  mcq: "practice.quiz.type.mcq",
  true_false: "practice.quiz.type.true_false",
  fill_in: "practice.quiz.type.fill_in",
  ordering: "practice.quiz.type.ordering",
  matching: "practice.quiz.type.matching",
  numerical: "practice.quiz.type.numerical",
  essay: "practice.quiz.type.essay",
  short_answer: "practice.quiz.type.short_answer",
  drag_drop_fill: "practice.quiz.type.drag_drop_fill",
};

export default function QuizPlayer({
  attemptId,
  courseSlug,
}: {
  attemptId: string;
  courseSlug: string;
}) {
  const t = useT();
  const lang = useUiLang();
  const [data, setData] = useState<AttemptData | null>(null);
  const [answers, setAnswers] = useState<Record<string, AnswerState>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  // Điện thoại: bản đồ câu hỏi thu gọn thành một hàng "Câu i/n", bấm để mở (chọn câu xong tự đóng) — 16 câu xuống hai hàng thì che mất phương án.
  const [mapOpen, setMapOpen] = useState(false);
  // Nháp ra giấy (docs/tieu-chi/quiz-nhap-ra-giay.md): đã qua màn chuẩn bị chưa, và những câu học sinh đã bấm mở đáp án trong lần mở trang này.
  const [prepared, setPrepared] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const answerAreaRef = useRef<HTMLDivElement>(null);
  const focusAfterRevealRef = useRef(false);
  /**
   * B12 — thời gian thật của từng câu, cộng dồn theo mili-giây câu đó đang
   * hiện trên màn hình.
   *
   * Phải đo ở đây vì mọi đáp án chỉ được gửi lên một lượt lúc bấm nộp: nhìn từ
   * máy chủ thì cả bài trông như được trả lời cùng một khoảnh khắc. Và người
   * học đi tới đi lui giữa các câu, nên "lúc vào trừ lúc ra" một lần là không
   * đủ — phải cộng dồn từng quãng.
   */
  const latencyRef = useRef<Record<string, number>>({});
  const stepEnteredAtRef = useRef<number>(Date.now());
  const [now, setNow] = useState(() => Date.now());
  /** Câu người học tự đánh dấu "xem lại". Chỉ nằm ở trình duyệt, không gửi lên máy chủ. */
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  /** Các câu chọn dở mà chưa lưu được lên máy chủ (số thứ tự từ 1), để hộp "rời trang" và beforeunload biết có gì để mất. */
  const unsavedRef = useRef<number[]>([]);
  const submittedRef = useRef(false);
  /**
   * Luôn là đáp án MỚI NHẤT. Hàm lưu được gọi qua setTimeout/onBlur từ lần vẽ trước nên
   * nếu đọc thẳng `answers` sẽ thấy dữ liệu cũ — đó là lỗi khiến đáp án chỉ được lưu
   * lúc bấm Nộp bài (chọn xong không gửi gì lên máy chủ).
   */
  const answersRef = useRef<Record<string, AnswerState>>({});
  /** Chữ ký bản đã lưu thành công của từng câu; so với bản đang hiện để biết câu nào chưa lưu. */
  const savedSigRef = useRef<Record<string, string>>({});
  const [savedSig, setSavedSig] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<SaveState>({ kind: "idle" });
  /** Mỗi câu một hàng đợi: hai lần lưu cùng một câu không bao giờ chạy chồng nhau. */
  const saveQueueRef = useRef<Record<string, Promise<void>>>({});
  answersRef.current = answers;

  useEffect(() => {
    fetch(apiUrl(`/api/attempts/${attemptId}`))
      .then((res) => res.json())
      .then((d: AttemptData) => {
        setData(d);
        const init: Record<string, AnswerState> = {};
        for (const r of d.responses) {
          init[r.questionId] = {
            response: (r.response as Response) ?? null,
            confidence: r.confidence,
          };
        }
        setAnswers(init);
        const sigs: Record<string, string> = {};
        for (const r of d.responses) sigs[r.questionId] = answerSignature(r.response, r.confidence);
        savedSigRef.current = sigs;
        setSavedSig(sigs);
        try {
          setFlagged(
            parseFlagged(
              window.localStorage.getItem(flagStorageKey(attemptId)),
              new Set(d.quiz.questions.map((q) => q.id)),
            ),
          );
        } catch {
          // localStorage bị chặn (chế độ riêng tư): không nhớ được câu đánh dấu, vẫn làm bài bình thường.
        }
        try {
          setPrepared(window.localStorage.getItem(preparedStorageKey(attemptId)) === "1");
        } catch {
          // Không nhớ được thì tải lại trang sẽ gặp lại màn chuẩn bị, không ảnh hưởng bài làm.
        }
      });
  }, [attemptId]);

  // Vừa mở đáp án: đưa tiêu điểm tới phương án đầu tiên, vì nút vừa bấm đã biến mất.
  useEffect(() => {
    if (!focusAfterRevealRef.current) return;
    focusAfterRevealRef.current = false;
    answerAreaRef.current?.querySelector<HTMLElement>("input, button, textarea")?.focus();
  }, [revealed]);

  // Rời trang khi còn câu chưa lưu được: hỏi lại. Câu đã lưu thì không mất, vào lại là làm tiếp.
  useEffect(() => {
    setQuizLeaveGuard(() => (submittedRef.current ? null : leaveWarning(unsavedRef.current, lang)));
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (submittedRef.current || unsavedRef.current.length === 0) return;
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      setQuizLeaveGuard(null);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [lang]);

  // Timer tick — chỉ khi quiz có giới hạn thời gian.
  useEffect(() => {
    if (!data?.quiz.timeLimitSec) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [data?.quiz.timeLimitSec]);

  /*
   * Hết giờ thì tự nộp.
   *
   * Trước đây đồng hồ đếm về 00:00 rồi đứng đó, và người học vẫn trả lời tiếp
   * bình thường — nên "giới hạn thời gian" không giới hạn gì cả, chỉ là một
   * con số đỏ. Tệ hơn: mở bài rồi để đó vài tiếng, quay lại vẫn làm được, và
   * điểm vẫn tính.
   *
   * Không hỏi lại ở đây: hết giờ là hết giờ, hỏi thì cũng không ai bấm kịp.
   */
  const autoSubmittedRef = useRef(false);
  useEffect(() => {
    const limit = data?.quiz.timeLimitSec;
    if (!limit || !data) return;
    const startedAt = new Date(data.attempt.startedAt).getTime();
    const remaining = limit - Math.floor((now - startedAt) / 1000);
    if (remaining > 0) return;
    if (autoSubmittedRef.current) return;

    /*
      KHÔNG tự nộp một lượt chưa trả lời câu nào.
 
      Người vào xem thử đề rồi đóng tab cũng tạo ra một lượt làm. Lượt đó quá
      hạn từ lâu, nên lần sau họ mở quiz lên là đồng hồ đã bằng 0 và bản tự nộp
      chốt sổ ngay — ghi cho họ một điểm 0 cho bài họ chưa từng làm. Hôm nay
      chuyện đó xảy ra 16 lần trên lớp thật.
 
      Không trả lời câu nào thì đó là xem thử, không phải làm bài: bỏ lượt đó
      đi và mở một lượt mới, để họ vẫn làm được.
    */
    if (answeredCountNow() === 0) {
      autoSubmittedRef.current = true;
      void restartExpiredAttempt();
      return;
    }

    autoSubmittedRef.current = true;
    void onSubmit({ auto: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, data]);

  // B12 — không tính giờ khi người học rời tab. Cùng lý do như bộ đo thời gian
  // đọc bài: để tab đó rồi đi ăn cơm không phải là đang nghĩ về câu hỏi, và một
  // con số sai vẫn sẽ được đem đi so sánh độ khó giữa các câu.
  // Không có mảng phụ thuộc: phải gắn lại mỗi lượt vẽ để bắt đúng câu đang mở.
  // Thêm/gỡ một listener là rẻ; đọc nhầm câu thì số liệu sai.
  useEffect(() => {
    // `data` chưa về thì `quiz` bên dưới còn chưa khởi tạo — gọi flushLatency
    // lúc này sẽ ném lỗi tham chiếu.
    if (!data) return;
    function onVisibility() {
      if (document.visibilityState === "hidden") flushLatency();
      else stepEnteredAtRef.current = Date.now();
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  });

  if (!data) {
    return (
      <div className="card text-center text-sm text-faint">
        <span className="inline-block animate-pulse">{t("practice.quiz.loading")}</span>
      </div>
    );
  }
  const { quiz } = data;

  function setResponse(qId: string, response: Response) {
    setAnswers((a) => ({
      ...a,
      [qId]: { response, confidence: a[qId]?.confidence ?? null },
    }));
  }
  function setConfidence(qId: string, confidence: number) {
    setAnswers((a) => ({
      ...a,
      [qId]: { response: a[qId]?.response ?? null, confidence },
    }));
  }

  function isResponseEmpty(question: Question, response: Response | null): boolean {
    if (response === null || response === undefined) return true;
    switch (question.type) {
      case "fill_in":
      case "essay":
      case "short_answer":
        return typeof response !== "string" || response.trim() === "";
      case "numerical":
        return typeof response !== "number" || !Number.isFinite(response);
      case "matching":
        return !Array.isArray(response) || response.length === 0;
      case "drag_drop_fill": {
        // Considered "empty" until at least one blank has a token placed.
        const r = response as { tokens?: Record<string, string> } | unknown;
        const tokens =
          typeof r === "object" && r !== null && "tokens" in r
            ? (r as { tokens: Record<string, string> }).tokens
            : {};
        return Object.values(tokens).filter((v) => !!v).length === 0;
      }
      default:
        return !Array.isArray(response) || response.length === 0;
    }
  }

  /**
   * "Đã trả lời" phải khớp với điều kiện server thật sự chấp nhận — không chỉ
   * có response. Trước đây `requireConfidence` chỉ chặn `saveAnswer` gọi API
   * (im lặng), còn đếm/tô màu/nút Nộp vẫn coi câu đó là xong vì chỉ nhìn
   * `response`. Hậu quả: học viên chọn đáp án, không để ý sao độ tự tin, bấm
   * Nộp không bị cảnh báo — và câu đó chưa từng được lưu, tính như bỏ trống.
   */
  function isAnswerIncomplete(question: Question, answer: AnswerState | undefined): boolean {
    if (isResponseEmpty(question, answer?.response ?? null)) return true;
    if (quiz.requireConfidence && (answer?.confidence ?? null) === null) return true;
    return false;
  }

  function statusOf(question: Question): QuestionStatus {
    const a = answers[question.id];
    return questionStatus({
      hasResponse: !isResponseEmpty(question, a?.response ?? null),
      confidence: a?.confidence ?? null,
      requireConfidence: quiz.requireConfidence,
    });
  }

  function toggleFlag(qId: string) {
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(qId)) next.delete(qId);
      else next.add(qId);
      try {
        window.localStorage.setItem(flagStorageKey(attemptId), JSON.stringify([...next]));
      } catch {
        // Không lưu được thì thôi: câu vẫn được đánh dấu trong lần mở này.
      }
      return next;
    });
  }

  /**
   * Lưu đáp án một câu lên máy chủ. Xếp hàng theo từng câu để không bao giờ chạy chồng
   * nhau, và bỏ qua nếu bản đang hiện đã lưu rồi (trừ khi `force`: lúc nộp bài gửi lại để
   * chốt thời gian riêng của câu — máy chủ không tính đó là một lần sửa).
   */
  function saveAnswer(question: Question, opts?: { force?: boolean }): Promise<void> {
    const prev = saveQueueRef.current[question.id] ?? Promise.resolve();
    const next = prev.then(() => saveAnswerNow(question, opts));
    saveQueueRef.current[question.id] = next.catch(() => undefined);
    return next;
  }

  async function saveAnswerNow(question: Question, opts?: { force?: boolean }): Promise<void> {
    // Chờ một nhịp để lần vẽ lại sau thao tác của người học kịp cập nhật `answersRef`.
    await Promise.resolve();
    const a = answersRef.current[question.id];
    if (!a) return;
    if (isResponseEmpty(question, a.response)) return;
    if (quiz.requireConfidence && a.confidence === null) return;
    const sig = answerSignature(a.response, a.confidence);
    if (!opts?.force && savedSigRef.current[question.id] === sig) return;
    setSaveState({ kind: "saving" });
    try {
      const res = await fetch(apiUrl(`/api/attempts/${attemptId}/answers`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId: question.id,
          response: a.response,
          confidence: a.confidence ?? undefined,
          latencyMs: latencyRef.current[question.id],
        }),
      });
      if (!res.ok) throw new Error(`save_failed_${res.status}`);
      savedSigRef.current = { ...savedSigRef.current, [question.id]: sig };
      setSavedSig(savedSigRef.current);
      setSaveState({ kind: "saved", at: Date.now() });
    } catch (e) {
      setSaveState({ kind: "error" });
      throw e;
    }
  }

  /** Đếm ngay tại thời điểm gọi — `answeredCount` bên dưới nằm sau early return. */
  function answeredCountNow() {
    const qs = data?.quiz.questions ?? [];
    return qs.filter((q) => !isAnswerIncomplete(q, answers[q.id])).length;
  }

  /**
   * Lượt đã quá hạn mà chưa trả lời gì: bỏ nó, mở lượt mới, ở lại trang.
   *
   * Bỏ hẳn thay vì nộp, vì một lượt 0 điểm cho bài chưa từng làm là dữ liệu
   * sai — nó chui vào điểm số, vào thống kê, và vào cả phản hồi gửi cho người
   * học.
   */
  async function restartExpiredAttempt() {
    try {
      await fetch(apiUrl(`/api/attempts/${attemptId}/abandon`), { method: "POST" });
    } catch {
      // Bỏ được thì tốt; không bỏ được thì vẫn tải lại để lấy lượt mới.
    }
    window.location.reload();
  }

  async function onSubmit(opts?: { auto?: boolean }) {
    // Nộp bài là việc không lùi lại được. Hỏi lại và gọi đúng tên từng câu còn
    // thiếu, vì với một bài dài thì con số "còn 3 câu" không giúp tìm lại câu nào.
    if (!opts?.auto) {
      const empty: number[] = [];
      const needsConfidence: number[] = [];
      const flaggedNumbers: number[] = [];
      quiz.questions.forEach((q, i) => {
        const s = statusOf(q);
        if (s === "empty") empty.push(i + 1);
        else if (s === "needs-confidence") needsConfidence.push(i + 1);
        if (flagged.has(q.id)) flaggedNumbers.push(i + 1);
      });
      const msg = submitWarning({ empty, needsConfidence, flagged: flaggedNumbers }, lang);
      if (msg && !window.confirm(msg)) return;
    }

    // Chốt sổ câu đang mở trước khi gửi, nếu không thì đúng câu người học vừa
    // ngồi lâu nhất lại là câu duy nhất không được tính giờ.
    flushLatency();
    setSubmitting(true);
    setError(null);
    const failed: number[] = [];
    for (const [i, q] of quiz.questions.entries()) {
      try {
        await saveAnswer(q, { force: true });
      } catch {
        failed.push(i + 1);
      }
    }
    // Nộp tay mà có câu không lưu được (mất mạng) thì dừng: nộp tiếp là bỏ mất những câu đó.
    // Hết giờ tự nộp thì vẫn phải nộp, vì không còn cách nào khác.
    if (failed.length > 0 && !opts?.auto) {
      setError(t("practice.quiz.err.saveFailed", { nums: failed.join(", ") }));
      setSubmitting(false);
      return;
    }
    const res = await fetch(apiUrl(`/api/attempts/${attemptId}/submit`), { method: "POST" });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? "submit_failed");
      setSubmitting(false);
      return;
    }
    submittedRef.current = true;
    window.location.href = `/learn/${courseSlug}/attempts/${attemptId}/result`;
  }

  const answeredCount = quiz.questions.filter(
    (q) => !isAnswerIncomplete(q, answers[q.id]),
  ).length;

  // Câu đã chọn mà bản đang hiện chưa lưu được: thiếu số sao, mất mạng, hoặc vừa chọn xong chưa kịp gửi.
  const unsavedNumbers = quiz.questions
    .map((q, i) => ({ q, n: i + 1 }))
    .filter(({ q }) => {
      if (statusOf(q) === "empty") return false;
      return savedSig[q.id] !== answerSignature(answers[q.id]?.response, answers[q.id]?.confidence ?? null);
    })
    .map(({ n }) => n);
  unsavedRef.current = unsavedNumbers;

  // Timer: dùng attempt.startedAt + quiz.timeLimitSec để tính thời gian còn lại.
  // Không auto-submit (khác exam-take) — quiz LMS không cần proctoring.
  const startedAtMs = new Date(data.attempt.startedAt).getTime();
  const remainingSec = quiz.timeLimitSec
    ? Math.max(0, quiz.timeLimitSec - Math.floor((now - startedAtMs) / 1000))
    : null;
  const minutes = remainingSec !== null ? Math.floor(remainingSec / 60) : 0;
  const seconds = remainingSec !== null ? remainingSec % 60 : 0;
  const timerDanger = remainingSec !== null && remainingSec < 60;

  if (showWorkOnPaperIntro({ questions: quiz.questions, hasSavedAnswers: data.responses.length > 0, timeLimitSec: quiz.timeLimitSec, prepared })) {
    return (
      <WorkOnPaperIntro
        title={quiz.title}
        questionCount={quiz.questions.length}
        points={quiz.questions.reduce((sum, q) => sum + q.points, 0)}
        onReady={() => {
          try {
            window.localStorage.setItem(preparedStorageKey(attemptId), "1");
          } catch {
            /* bỏ qua */
          }
          stepEnteredAtRef.current = Date.now(); // thời gian làm câu 1 không tính lúc lấy giấy bút
          setPrepared(true);
        }}
      />
    );
  }

  const currentQ = quiz.questions[currentStepIndex];
  const isFirst = currentStepIndex === 0;
  const isLast = currentStepIndex === quiz.questions.length - 1;

  /*
   * Màu của nút "Nộp bài" nói lên MỘT điều: đã trả lời hết chưa.
   *
   * Trước đây nút nộp và nút "Câu sau" dùng chung kiểu nền đặc, đặt cạnh nhau,
   * nên màu không còn phân biệt được việc đi tiếp với việc kết thúc — và kết
   * thúc thì không lùi lại được. Giờ trong lúc còn câu bỏ trống, nút nộp là nút
   * viền: vẫn bấm được nếu thật sự muốn, nhưng không tranh chỗ với nút đi tiếp.
   */
  const allAnswered = answeredCount === quiz.questions.length;
  const submitClass = allAnswered ? "btn-primary" : "btn-secondary";

  /** Dồn quãng vừa rồi vào câu đang hiện, rồi đặt lại mốc. */
  function flushLatency() {
    const q = quiz.questions[currentStepIndex];
    if (!q) return;
    const now = Date.now();
    latencyRef.current[q.id] = (latencyRef.current[q.id] ?? 0) + (now - stepEnteredAtRef.current);
    stepEnteredAtRef.current = now;
  }

  function jumpTo(idx: number) {
    const next = Math.max(0, Math.min(quiz.questions.length - 1, idx));
    if (next === currentStepIndex) return;
    flushLatency();
    setCurrentStepIndex(next);
  }

  const mapCells: MapCell[] = quiz.questions.map((q, idx) => ({
    id: q.id,
    number: idx + 1,
    status: statusOf(q),
    isCurrent: idx === currentStepIndex,
    isFlagged: flagged.has(q.id),
  }));

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-6">
      {/* LEFT — question content */}
      <div className="min-w-0">
        {/* Title (mobile only — desktop puts it in right panel) */}
        <header className="mb-4 lg:hidden">
          <h1 className="text-xl font-semibold leading-tight">{quiz.title}</h1>
          <p className="mt-1 text-xs text-faint">
            {t("practice.quiz.answeredLabel")}{" "}
            <span className="font-semibold text-[rgb(var(--text))]">
              {answeredCount}/{quiz.questions.length}
            </span>
          </p>
        </header>

        {error && (
          <div className="mb-3 rounded border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
            {t("practice.quiz.errorPrefix")} {error}
          </div>
        )}

        {/* Current question */}
        {/* min-h chặn khung câu hỏi co lại còn vài dòng khi chuyển từ câu dài
            (4 phương án, prompt dài) sang câu ngắn (Đúng/Sai) — trước đây
            khung tự co giãn hết cỡ theo nội dung nên mỗi lần bấm "Câu sau"
            cả trang giật lên/xuống theo chiều cao khác nhau. Không chặn
            chiều CAO TỐI ĐA — câu thật sự dài vẫn hiện đủ, chỉ không bao giờ
            nhỏ hơn mức này. */}
        {currentQ && (
          <section className="card min-h-[26rem]">
            {/* Mini-test mô phỏng đề HSK: khung hướng dẫn ở câu đầu mỗi phần (听力 / 阅读 / 书写), chữ Hán kèm tiếng Việt. */}
            {startsPart(quiz.questions[currentStepIndex - 1]?.extra, currentQ.extra) && (() => {
              const sec = paperSectionOf(currentQ.extra)!;
              return (
                <div className="mb-4 rounded-xl border border-brand-200 bg-brand-soft px-4 py-3" data-testid="paper-part-intro">
                  <p className="text-sm font-bold text-brand-700">
                    {sec.label}
                    {sec.part ? ` · ${sec.part}` : ""}
                  </p>
                  {sec.intro && <p className="mt-1 text-sm">{sec.intro}</p>}
                </div>
              );
            })()}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand-700">
                  {currentStepIndex + 1}
                </span>
                {paperSectionOf(currentQ.extra) && (
                  <span className="chip whitespace-nowrap" data-testid="paper-section-chip">
                    {paperSectionOf(currentQ.extra)!.label.split(" · ")[0]}
                  </span>
                )}
                <span className="chip whitespace-nowrap">
                  {currentQ.type === "mcq" && currentQ.isSingleAnswer
                    ? t("practice.quiz.type.single")
                    : TYPE_LABEL_KEY[currentQ.type]
                      ? t(TYPE_LABEL_KEY[currentQ.type])
                      : currentQ.type}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => toggleFlag(currentQ.id)}
                  aria-pressed={flagged.has(currentQ.id)}
                  title={t("practice.quiz.flag.title")}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                    flagged.has(currentQ.id)
                      ? "border-amber-400 bg-amber-100 text-amber-900"
                      : "border-token text-muted hover:bg-[rgb(var(--surface-muted))]"
                  }`}
                >
                  <Flag size={14} aria-hidden />
                  {flagged.has(currentQ.id) ? t("practice.quiz.flag.on") : t("practice.quiz.flag.off")}
                </button>
                <span className="text-xs font-medium text-faint">
                  {t("practice.quiz.points", { n: currentQ.points })}
                </span>
              </div>
            </div>
            {/* Câu nghe (mini-test cuối bài): trình phát audio phía trên đề, không kèm lời thoại (lời thoại là đáp án). Nghe lại tự do. */}
            {quizAudioUrlOf(currentQ.extra) && (
              <div className="mt-4" data-testid="quiz-question-audio">
                {audioPlaysOf(currentQ.extra) === 1 ? (
                  <OnceAudioPlayer key={currentQ.id} url={quizAudioUrlOf(currentQ.extra)!} storageKey={`${attemptId}:${currentQ.id}`} />
                ) : (
                  <AudioLessonPlayer key={currentQ.id} url={quizAudioUrlOf(currentQ.extra)!} compact showTranscript={false} />
                )}
              </div>
            )}
            {/* drag_drop_fill renders the prompt itself with drop zones in
                place of [[N]] placeholders, so skip the standard SafeHtml. */}
            {currentQ.type !== "drag_drop_fill" && (
              <SafeHtml
                html={plainToRichHtml(currentQ.prompt)}
                className="prose prose-lg mt-4 max-w-none leading-relaxed dark:prose-invert"
              />
            )}
            <div ref={answerAreaRef} className="mt-6">
              {isOptionsCovered(currentQ, { hasResponse: statusOf(currentQ) !== "empty", revealed: revealed.has(currentQ.id) }) ? (
                <CoveredOptions
                  onReveal={() => {
                    focusAfterRevealRef.current = true;
                    setRevealed((prev) => new Set(prev).add(currentQ.id));
                  }}
                />
              ) : (
                <QuestionInput
                  letters={isSelfTestTitle(quiz.title)}
                  question={currentQ}
                  answer={answers[currentQ.id]}
                  onChange={(r) => setResponse(currentQ.id, r)}
                  onBlur={() => saveAnswer(currentQ)}
                />
              )}
            </div>
          </section>
        )}

        {/* Bottom step nav — độ tự tin nằm NGAY TRÊN hàng nút, không còn nằm
            trong card câu hỏi: card dài ngắn tuỳ câu (2-4 phương án, có ảnh
            hay không) làm cả khối tự tin bị đẩy lên xuống theo, học viên phải
            cuộn tìm; đưa vào khung điều hướng cố định này thì luôn thấy ngay
            cạnh nút Câu sau/Nộp bài, không phụ thuộc độ dài câu hỏi. */}
        <div className="mt-4 rounded-xl border border-token bg-[rgb(var(--surface))] px-4 py-3">
          {quiz.requireConfidence && currentQ && (
            <div className="mb-3 border-b border-token pb-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="text-sm font-semibold text-[rgb(var(--text))]">
                  {t("practice.quiz.confidence.label")}
                </span>
                <ConfidenceStars
                  value={answers[currentQ.id]?.confidence ?? null}
                  onChange={(n) => {
                    setConfidence(currentQ.id, n);
                    setTimeout(() => saveAnswer(currentQ), 0);
                  }}
                />
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                {t("practice.quiz.confidence.help")}
              </p>
              {statusOf(currentQ) === "needs-confidence" && (
                <p
                  role="alert"
                  className="mt-2 flex items-start gap-2 rounded-lg border-2 border-amber-400 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900"
                >
                  <span aria-hidden>⚠</span>
                  <span>
                    {t("practice.quiz.confidence.missing")}
                  </span>
                </p>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => jumpTo(currentStepIndex - 1)}
              disabled={isFirst}
              className="btn-secondary min-w-[7.5rem] text-base disabled:opacity-40"
            >
              {t("practice.quiz.nav.prev")}
            </button>
            <span className="text-base font-medium text-muted tabular-nums">
              {t("practice.quiz.nav.counter", { i: currentStepIndex + 1, n: quiz.questions.length })}
            </span>
            {isLast ? (
              <button
                type="button"
                onClick={() => onSubmit()}
                disabled={submitting}
                className={`${submitClass} min-w-[7.5rem] text-base`}
              >
                {submitting ? t("practice.quiz.submitting") : t("practice.quiz.submit")}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => jumpTo(currentStepIndex + 1)}
                className="btn-primary min-w-[7.5rem] text-base"
              >
                {t("practice.quiz.nav.next")}
              </button>
            )}
          </div>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted" aria-live="polite">
          <span className="font-medium text-[rgb(var(--text))]">
            {saveStatusText(saveState, unsavedNumbers.length, (ms) =>
              formatTime(ms, { hour: "2-digit", minute: "2-digit" }),
              lang,
            )}
          </span>{" "}
          {t("practice.quiz.notSubmitted")}
        </p>
      </div>

      {/* RIGHT — sticky info panel (desktop only) */}
      <aside className="hidden lg:block">
        <div className="sticky top-6 space-y-4 rounded-2xl border border-token bg-[rgb(var(--surface))] p-4 shadow-sm">
          <div>
            <h1 className="text-base font-semibold leading-snug">
              {quiz.title}
            </h1>
            <p className="mt-1 text-xs text-faint">
              {t("practice.quiz.side.count", { n: quiz.questions.length })}{" "}
              <span className="font-semibold text-[rgb(var(--text))]">
                {t("practice.quiz.side.answered", { n: answeredCount })}
              </span>
            </p>
          </div>

          {remainingSec !== null && (
            <div className="rounded-xl border border-token bg-[rgb(var(--surface-muted))] p-3 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-faint">
                {t("practice.quiz.timeLeft")}
              </p>
              <p
                className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                  timerDanger ? "text-danger-600" : "text-[rgb(var(--text))]"
                }`}
              >
                {String(minutes).padStart(2, "0")}:
                {String(seconds).padStart(2, "0")}
              </p>
            </div>
          )}

          <div>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-faint">
              {t("practice.quiz.map.title")}
            </p>
            <QuestionMap
              cells={mapCells}
              onJump={jumpTo}
              size="lg"
            />
            <MapLegend showConfidence={quiz.requireConfidence} />
          </div>

          <div className="border-t border-token pt-4">
            <p className="mb-2 text-xs leading-relaxed text-muted">
              {allAnswered
                ? t("practice.quiz.side.allDone")
                : t("practice.quiz.side.remaining", { n: quiz.questions.length - answeredCount })}{" "}
              {t("practice.quiz.side.noEdit")}
            </p>
            <button
              type="button"
              onClick={() => onSubmit()}
              disabled={submitting}
              className={`${submitClass} w-full`}
            >
              {submitting ? t("practice.quiz.submitting") : t("practice.quiz.submit")}
            </button>
          </div>
        </div>
      </aside>

      {/* MOBILE — sticky bottom strip: một hàng (đồng hồ · Câu i/n · Nộp bài); bản đồ câu hỏi chỉ mở khi bấm "Câu i/n". */}
      <div className="sticky bottom-0 left-0 right-0 z-30 -mx-4 mt-4 border-t border-token bg-[rgb(var(--surface))/0.95] px-4 py-3 backdrop-blur lg:hidden">
        {mapOpen && (
          <div className="mb-3" id="quiz-mobile-map" data-testid="quiz-mobile-map">
            <QuestionMap
              cells={mapCells}
              onJump={(i) => {
                setMapOpen(false);
                jumpTo(i);
              }}
              size="sm"
            />
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          {remainingSec !== null && (
            <span
              className={`rounded px-2 py-1 font-mono text-sm tabular-nums ${
                timerDanger
                  ? "bg-danger-100 text-danger-700"
                  : "bg-[rgb(var(--surface-muted))] text-[rgb(var(--text))]"
              }`}
            >
              {String(minutes).padStart(2, "0")}:
              {String(seconds).padStart(2, "0")}
            </span>
          )}
          <button
            type="button"
            onClick={() => setMapOpen((v) => !v)}
            aria-expanded={mapOpen}
            aria-controls="quiz-mobile-map"
            title={t("practice.quiz.map.title")}
            data-testid="quiz-mobile-map-toggle"
            className="inline-flex items-center gap-1 rounded-full border border-token px-3 py-1.5 text-sm font-semibold"
          >
            {t("practice.quiz.nav.counter", { i: currentStepIndex + 1, n: quiz.questions.length })}
            {mapOpen ? <ChevronDown size={16} aria-hidden /> : <ChevronUp size={16} aria-hidden />}
          </button>
          <button
            type="button"
            onClick={() => onSubmit()}
            disabled={submitting}
            className={`${submitClass} btn-sm`}
          >
            {submitting ? t("practice.quiz.submitting") : t("practice.quiz.submit")}
          </button>
        </div>
      </div>
    </div>
  );
}

interface MapCell {
  id: string;
  number: number;
  status: QuestionStatus;
  isCurrent: boolean;
  isFlagged: boolean;
}

/**
 * Bản đồ câu hỏi. Mỗi ô nói MỘT việc bằng hình dạng chứ không chỉ bằng màu:
 *  - dấu ✓ = đã xong; viền cam = đã chọn đáp án nhưng thiếu số sao (chưa được ghi nhận);
 *  - cờ vàng = người học đánh dấu xem lại; viền đậm = câu đang mở.
 * Câu đang mở không còn tô xanh đặc, vì màu xanh bị hiểu là "đã làm xong" dù chưa chọn gì.
 */
function QuestionMap({
  cells,
  onJump,
  size,
}: {
  cells: MapCell[];
  onJump: (index: number) => void;
  size: "lg" | "sm";
}) {
  const t = useT();
  const box = size === "lg" ? "h-9" : "h-8 w-8";
  const grid = size === "lg" ? "grid grid-cols-6 gap-1.5" : "flex flex-wrap gap-1.5";
  return (
    <div className={grid}>
      {cells.map((c, idx) => {
        const fill =
          c.status === "done"
            ? "bg-brand-soft text-brand-700 hover:bg-brand-100"
            : c.status === "needs-confidence"
              ? "border-2 border-amber-400 bg-amber-50 text-amber-900"
              : "bg-[rgb(var(--surface-muted))] text-muted hover:bg-base-100";
        const ring = c.isCurrent ? "ring-2 ring-offset-1 ring-[rgb(var(--text))]" : "";
        const label =
          t("practice.quiz.map.q", { n: c.number }) +
          (c.status === "done"
            ? t("practice.quiz.map.done")
            : c.status === "needs-confidence"
              ? t("practice.quiz.map.needs")
              : t("practice.quiz.map.todo")) +
          (c.isFlagged ? t("practice.quiz.map.flag") : "") +
          (c.isCurrent ? t("practice.quiz.map.current") : "");
        return (
          <button
            key={c.id}
            type="button"
            onClick={() => onJump(idx)}
            aria-label={label}
            aria-current={c.isCurrent ? "step" : undefined}
            className={`relative flex ${box} items-center justify-center rounded-md text-xs font-semibold tabular-nums transition-colors ${fill} ${ring}`}
          >
            {c.number}
            {c.status === "done" && (
              <Check size={10} aria-hidden className="absolute right-0.5 top-0.5 text-brand-700" strokeWidth={3} />
            )}
            {c.isFlagged && (
              <Flag size={10} aria-hidden className="absolute left-0.5 top-0.5 fill-amber-400 text-amber-600" />
            )}
          </button>
        );
      })}
    </div>
  );
}

function MapLegend({ showConfidence }: { showConfidence: boolean }) {
  const t = useT();
  return (
    <ul className="mt-3 space-y-1 text-[11px] text-muted">
      <li className="flex items-center gap-2">
        <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-brand-soft text-brand-700">
          <Check size={10} aria-hidden strokeWidth={3} />
        </span>
        {t("practice.quiz.legend.done")}
      </li>
      {showConfidence && (
        <li className="flex items-center gap-2">
          <span className="inline-block h-4 w-4 rounded border-2 border-amber-400 bg-amber-50" />
          {t("practice.quiz.legend.needs")}
        </li>
      )}
      <li className="flex items-center gap-2">
        <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-[rgb(var(--surface-muted))]">
          <Flag size={10} aria-hidden className="fill-amber-400 text-amber-600" />
        </span>
        {t("practice.quiz.legend.flag")}
      </li>
      <li className="flex items-center gap-2">
        <span className="inline-block h-4 w-4 rounded bg-[rgb(var(--surface-muted))] ring-2 ring-[rgb(var(--text))]" />
        {t("practice.quiz.legend.current")}
      </li>
    </ul>
  );
}

export function QuestionInput({
  question,
  answer,
  onChange,
  onBlur,
  letters = false,
}: {
  /** Phương án đánh A B C D (mini-test mô phỏng đề HSK). */
  letters?: boolean;
  question: Question;
  answer: AnswerState | undefined;
  onChange: (r: Response) => void;
  onBlur: () => void;
}) {
  const t = useT();
  switch (question.type) {
    case "fill_in":
    case "short_answer":
      return (
        <input
          type="text"
          value={typeof answer?.response === "string" ? answer.response : ""}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          className="input"
          placeholder={t("practice.quiz.ph.text")}
        />
      );

    case "essay":
      return (
        <textarea
          value={typeof answer?.response === "string" ? answer.response : ""}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          rows={6}
          className="textarea"
          placeholder={t("practice.quiz.ph.essay")}
        />
      );

    case "numerical":
      return (
        <input
          type="number"
          step="any"
          value={typeof answer?.response === "number" ? answer.response : ""}
          onChange={(e) => {
            const n = Number(e.target.value);
            onChange(Number.isFinite(n) ? n : 0);
          }}
          onBlur={onBlur}
          className="input w-48"
          placeholder={t("practice.quiz.ph.number")}
        />
      );

    case "ordering":
      return <OrderingInput question={question} answer={answer} onChange={onChange} onBlur={onBlur} />;

    case "matching":
      return <MatchingInput question={question} answer={answer} onChange={onChange} onBlur={onBlur} />;

    case "drag_drop_fill":
      return <DragDropFillInput question={question} answer={answer} onChange={onChange} onBlur={onBlur} />;

    case "mcq":
    case "true_false":
    default: {
      const selected = Array.isArray(answer?.response)
        ? (answer!.response as string[])
        : [];
      // true_false luôn 1 đáp án; mcq với đúng 1 option đúng (server tính,
      // không lộ đáp án nào) cũng vậy — chọn cái mới tự bỏ cái cũ, thay vì
      // để học viên tick nhầm thêm phương án sai vào một câu vốn chỉ có 1
      // đáp án đúng.
      const isSingleChoice = question.type === "true_false" || question.isSingleAnswer === true;
      function toggle(optId: string) {
        if (isSingleChoice) {
          onChange([optId]);
        } else {
          const next = selected.includes(optId)
            ? selected.filter((x) => x !== optId)
            : [...selected, optId];
          onChange(next);
        }
        setTimeout(onBlur, 0);
      }
      const isRadio = isSingleChoice;
      // True/False và mcq-1-đáp-án luôn 1 cột (radio đọc dọc tự nhiên hơn).
      // MCQ nhiều đáp án ≥ tablet hiển thị 2 cột để tận dụng không gian
      // ngang trên laptop, tránh cảm giác "mobile single-column".
      const listClass = isRadio
        ? "space-y-2"
        : "grid grid-cols-1 gap-2 sm:grid-cols-2";
      return (
        <ul className={listClass}>
          {question.options.map((opt, optIdx) => {
            const isSelected = selected.includes(opt.id);
            return (
              <li key={opt.id}>
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-all ${
                    isSelected
                      ? "border-brand-500 bg-brand-soft shadow-sm"
                      : "border-token bg-[rgb(var(--surface))] hover:border-brand-200 hover:bg-[rgb(var(--surface-muted))]"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center ${
                      isRadio ? "rounded-full" : "rounded-md"
                    } border-2 transition-colors ${
                      isSelected
                        ? "border-brand-600 bg-brand-600 text-white"
                        : "border-token bg-[rgb(var(--surface))]"
                    }`}
                  >
                    {isSelected && (
                      <span className="text-xs leading-none">{isRadio ? "•" : "✓"}</span>
                    )}
                  </span>
                  <input
                    type={isRadio ? "radio" : "checkbox"}
                    name={`q-${question.id}`}
                    checked={isSelected}
                    onChange={() => toggle(opt.id)}
                    className="sr-only"
                  />
                  {letters && <span className="shrink-0 text-sm font-bold text-brand-700" aria-hidden>{optionLetter(optIdx)}.</span>}
                  <SafeHtml
                    html={plainToRichHtml(opt.label)}
                    className="prose prose-sm max-w-none text-sm dark:prose-invert"
                  />
                </label>
              </li>
            );
          })}
        </ul>
      );
    }
  }
}
