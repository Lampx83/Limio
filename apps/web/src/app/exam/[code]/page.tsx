import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { prisma } from "@feedbackme/db";
import { LOBBY_LEAD_MIN, effectiveAccessMode, filterSurveyContent, lobbyPhase, resolveLobbyTarget, sessionOpenState } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import NetworkBlocked from "@/components/exam/NetworkBlocked";
import EntryShell, { EntryGreeting } from "@/components/exam/EntryShell";
import { checkExamNetwork } from "@/lib/exam-network";
import { Clock, Lock, AlertCircle, XCircle } from "lucide-react";
import ClaimForm from "./ClaimForm";
import AccountClaim from "./AccountClaim";
import ExamLobby from "./ExamLobby";
import SebBrowserPrompt from "@/components/exam/SebBrowserPrompt";
import { detectSeb, requiresSeb } from "@/lib/seb";
import { formatVN } from "@/lib/datetime";

export const dynamic = "force-dynamic";

interface ResolvedOk {
  state: "ok";
  mode: "open" | "assigned";
  examTitle: string;
  candidateName: string | null;
  proctoringLevel: "none" | "basic" | "strict";
  // PR2.12 — Khi code resolve qua ExamSession.openCode, courseId được truyền
  // xuống ClaimForm để preview cohort. Null khi resolve qua Exam.openCode legacy.
  courseId: string | null;
}
interface ResolvedNotYet {
  state: "not_yet";
  examTitle: string;
  opensAt: Date;
}
/** Trong khoảng mở lobby trước giờ thi: đợi trong phòng chờ, chưa vào thi được. */
interface ResolvedLobby {
  state: "lobby";
  examTitle: string;
  opensAt: Date;
  mode: "open" | "assigned";
}
interface ResolvedClosed {
  state: "closed";
  examTitle: string;
  closesAt: Date | null;
}
interface ResolvedNotReady {
  state: "not_ready";
  reason:
    | "not_published"
    | "disabled"
    | "wrong_mode"
    | "oral_login_required"
    | "no_session";
  examTitle: string;
}
type Resolved =
  | ResolvedOk
  | ResolvedNotYet
  | ResolvedLobby
  | ResolvedClosed
  | ResolvedNotReady;

/**
 * A5.8 — Public claim landing. URL pattern:
 *   /exam/ABCD12     — open mode (6-char code, candidate types name + student code; phone/email optional)
 *   /exam/X65DMJZD   — assigned mode (8-char personal code, only confirm)
 *
 * Resolves the code to one of several states (ok / not yet started / closed /
 * not ready / not found) so the student gets a friendly message instead of a
 * bare 404 for legitimate codes that just aren't active yet.
 */
async function resolveCode(code: string): Promise<Resolved | null> {
  const now = new Date();

  if (code.length === 6) {
    // PR2.12 — Try ExamSession.openCode (per-session) first.
    const session = await prisma.examSession.findFirst({
      where: { openCode: code, accessMode: "open_code" },
      select: {
        opensAt: true,
        closesAt: true,
        timingMode: true,
        status: true,
        exam: {
          select: {
            courseId: true,
            title: true,
            status: true,
            proctoringLevel: true,
            kind: true,
          },
        },
      },
    });
    if (session) {
      const exam = session.exam;
      if (exam.status !== "published")
        return { state: "not_ready", reason: "not_published", examTitle: exam.title };
      // A6.3 — Vấn đáp AI chỉ vào qua trang khoá học (đăng nhập), không qua
      // mã dự thi — xem guard tương ứng trong claimByOpenCode.
      if (exam.kind === "oral")
        return { state: "not_ready", reason: "oral_login_required", examTitle: exam.title };
      // Cùng quy tắc với claimByOpenCode — nếu lệch nhau thì sinh ra cảnh
      // "landing báo mở nhưng vào lại báo đóng".
      const state = sessionOpenState(session, now);
      if (state === "not_yet") {
        // Cùng quy tắc với resolveLobbyTarget: trong khoảng lobby thì vào phòng chờ.
        if (lobbyPhase(session, now) === "lobby")
          return { state: "lobby", examTitle: exam.title, opensAt: session.opensAt, mode: "open" };
        return { state: "not_yet", examTitle: exam.title, opensAt: session.opensAt };
      }
      if (state === "closed")
        return { state: "closed", examTitle: exam.title, closesAt: session.closesAt };
      return {
        state: "ok",
        mode: "open",
        examTitle: exam.title,
        candidateName: null,
        proctoringLevel: exam.proctoringLevel,
        courseId: exam.courseId,
      };
    }
    // Fallback to Exam.openCode (legacy).
    const exam = await prisma.exam.findUnique({
      where: { openCode: code },
      select: {
        courseId: true,
        title: true,
        accessMode: true,
        status: true,
        openAt: true,
        closeAt: true,
        proctoringLevel: true,
        kind: true,
      },
    });
    if (!exam) return null;
    if (exam.status !== "published")
      return { state: "not_ready", reason: "not_published", examTitle: exam.title };
    if (exam.kind === "oral")
      return { state: "not_ready", reason: "oral_login_required", examTitle: exam.title };
    if (exam.accessMode !== "open_code")
      return { state: "not_ready", reason: "wrong_mode", examTitle: exam.title };
    // Mã cũ gắn thẳng vào Exam, không qua ca nào: claimByOpenCode luôn từ chối
    // (`no_session`) vì ca thi là tầng duy nhất quyết định giờ mở/đóng. Landing
    // phải nói đúng điều đó, thay vì báo "ok" theo khung giờ cũ của đề rồi để
    // thí sinh điền form xong mới bị từ chối.
    return { state: "not_ready", reason: "no_session", examTitle: exam.title };
  }

  if (code.length === 8) {
    const candidate = await prisma.examCandidate.findFirst({
      where: { accessCode: code },
      select: {
        displayName: true,
        disabledAt: true,
        session: {
          select: { opensAt: true, closesAt: true, timingMode: true, status: true, accessMode: true },
        },
        exam: {
          select: {
            title: true,
            accessMode: true,
            status: true,
            openAt: true,
            closeAt: true,
            proctoringLevel: true,
            kind: true,
          },
        },
      },
    });
    if (!candidate) return null;
    if (candidate.disabledAt)
      return {
        state: "not_ready",
        reason: "disabled",
        examTitle: candidate.exam.title,
      };
    if (candidate.exam.kind === "oral")
      return {
        state: "not_ready",
        reason: "oral_login_required",
        examTitle: candidate.exam.title,
      };
    if (candidate.exam.status !== "published")
      return {
        state: "not_ready",
        reason: "not_published",
        examTitle: candidate.exam.title,
      };
    if (effectiveAccessMode(candidate.session, candidate.exam) !== "assigned_code")
      return {
        state: "not_ready",
        reason: "wrong_mode",
        examTitle: candidate.exam.title,
      };
    // Cùng quy tắc với claimByAssignedCode: ca thi quyết định (hẹn giờ so cửa sổ,
    // thủ công so status), và thí sinh chưa xếp ca thì chưa vào được. Bản cũ tự
    // so giờ và rơi về khung giờ của đề, nên ca thủ công vừa được mở vẫn bị báo
    // "đã kết thúc".
    if (!candidate.session)
      return { state: "not_ready", reason: "no_session", examTitle: candidate.exam.title };
    const st = sessionOpenState(candidate.session, now);
    if (st === "not_yet") {
      if (lobbyPhase(candidate.session, now) === "lobby")
        return {
          state: "lobby",
          examTitle: candidate.exam.title,
          opensAt: candidate.session.opensAt,
          mode: "assigned",
        };
      return {
        state: "not_yet",
        examTitle: candidate.exam.title,
        opensAt: candidate.session.opensAt,
      };
    }
    if (st === "closed")
      return {
        state: "closed",
        examTitle: candidate.exam.title,
        closesAt: candidate.session.closesAt,
      };
    return {
      state: "ok",
      mode: "assigned",
      examTitle: candidate.exam.title,
      candidateName: candidate.displayName,
      proctoringLevel: candidate.exam.proctoringLevel,
      courseId: null,
    };
  }

  return null; // wrong length entirely
}

export default async function ExamClaimPage(
  props: {
    params: Promise<{ code: string }>;
  }
) {
  const params = await props.params;
  const code = params.code.trim().toUpperCase();
  const r = await resolveCode(code);
  if (!r) return <NotFoundCode code={code} />;

  // Mã chung (6 ký tự) phải đăng nhập: lobby cần biết học viên là ai. Mã cá nhân
  // (8 ký tự) KHÔNG cần: chính mã đã xác định thí sinh. Ca đã đóng / chưa sẵn sàng
  // không cần đăng nhập để xem thông báo.
  const isAssigned = code.length === 8;
  const session = await auth();
  const userId = session?.user?.id ?? null;
  if (
    !isAssigned &&
    !userId &&
    (r.state === "ok" || r.state === "lobby" || r.state === "not_yet")
  )
    redirect(`/signin?callbackUrl=${encodeURIComponent(`/exam/${code}`)}`);

  const target =
    r.state === "ok" || r.state === "lobby" || r.state === "not_yet"
      ? await resolveLobbyTarget(code)
      : null;

  // Thông tin hiển thị ở phòng chờ / màn sẵn sàng vào thi.
  const meta = target
    ? await prisma.examSession.findUnique({
        where: { id: target.sessionId },
        select: {
          title: true,
          timingMode: true,
          durationOverrideMin: true,
          exam: {
            select: {
              title: true,
              durationMin: true,
              proctoringLevel: true,
              _count: { select: { questions: true } },
              course: { select: { title: true } },
            },
          },
        },
      })
    : null;

  // Tên hiển thị trong lời chào: tài khoản đang đăng nhập (mã chung) hoặc thí sinh
  // sở hữu mã (mã cá nhân).
  const greetName = isAssigned
    ? (target?.candidateName ?? "")
    : (session?.user?.name ?? session?.user?.email ?? "");

  // Học viên nhận ra ca của mình trước: tên ca làm tiêu đề, tên đề + tên khoá ở
  // dòng nhỏ. Ca chưa đặt tên thì tiêu đề là tên đề, dòng nhỏ chỉ còn tên khoá.
  const sessionName = meta?.title?.trim() || null;
  const examName = meta?.exam.title ?? r.examTitle;
  const headline = sessionName ?? examName;
  const subtitleParts = sessionName
    ? [examName, meta?.exam.course?.title]
    : [meta?.exam.course?.title];
  // Phiếu Khảo sát: chỉ đếm câu của các phần thuộc lần đo của ca (docs/tieu-chi/de-thi-khao-sat.md AC4).
  let surveyQuestionCount: number | null = null;
  if (target?.isSurvey) {
    const s = await prisma.examSession.findUnique({
      where: { id: target.sessionId },
      select: {
        surveyPhase: true,
        exam: { select: { passages: { select: { id: true, surveyPhase: true } }, questions: { select: { passageId: true } } } },
      },
    });
    if (s) surveyQuestionCount = filterSurveyContent(s.exam.passages, s.exam.questions, s.surveyPhase).questions.length;
  }
  const entryMeta = {
    headline,
    subtitle: subtitleParts.filter(Boolean).join(" · ") || null,
    durationMin: meta?.durationOverrideMin ?? meta?.exam.durationMin ?? 0,
    questionCount: surveyQuestionCount ?? meta?.exam._count.questions ?? 0,
    manual: meta?.timingMode === "manual",
    strict: meta ? requiresSeb(meta.exam.proctoringLevel) : false,
  };

  // Giới hạn mạng của trường (nếu có): chặn ngay từ trang vào ca, trước phòng chờ.
  if (target) {
    const net = await checkExamNetwork(target.examId, await headers());
    if (!net.allowed)
      return (
        <NetworkBlocked
          displayName={greetName}
          examTitle={entryMeta.headline}
          subtitle={entryMeta.subtitle}
        />
      );
  }

  if (r.state === "not_yet")
    return <NotYet examTitle={r.examTitle} opensAt={r.opensAt} />;
  if (r.state === "lobby")
    return (
      <ExamLobby
        code={code}
        mode={isAssigned ? "assigned" : "open"}
        examTitle={entryMeta.headline}
        subtitle={entryMeta.subtitle}
        opensAt={r.opensAt.toISOString()}
        manual={entryMeta.manual}
        leadMin={LOBBY_LEAD_MIN}
        displayName={greetName}
        strict={entryMeta.strict}
      />
    );
  if (r.state === "closed")
    return <Closed examTitle={r.examTitle} closesAt={r.closesAt} />;
  if (r.state === "not_ready")
    return <NotReady examTitle={r.examTitle} reason={r.reason} />;

  // r.state === "ok"
  // A7.8 — Strict proctoring requires Safe Exam Browser.
  if (requiresSeb(r.proctoringLevel)) {
    const { isSeb } = detectSeb(await headers());
    if (!isSeb) {
      const h = await headers();
      const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
      const proto = h.get("x-forwarded-proto") ?? "http";
      return (
        <SebBrowserPrompt
          examTitle={r.examTitle}
          targetUrl={`${proto}://${host}/exam/${code}`}
        />
      );
    }
  }

  // Ca mã chung: đã đăng nhập thì vào thẳng bằng tài khoản, không hỏi tên/MSSV.
  if (r.mode === "open") {
    // Đã có bài đang làm trong ca này: nút sẽ tiếp tục chứ không bắt đầu lại.
    const last =
      target && userId
        ? await prisma.examAttempt.findFirst({
            where: { sessionId: target.sessionId, candidate: { userId } },
            orderBy: { startedAt: "desc" },
            select: { status: true },
          })
        : null;
    const resuming = last?.status === "in_progress";
    const submitted = !!last && last.status !== "in_progress";
    return (
      <AccountClaim
        code={code}
        examTitle={entryMeta.headline}
        subtitle={entryMeta.subtitle}
        displayName={session?.user?.name ?? session?.user?.email ?? ""}
        durationMin={entryMeta.durationMin}
        questionCount={entryMeta.questionCount}
        resuming={resuming}
        submitted={submitted}
        survey={target?.isSurvey ?? false}
      />
    );
  }

  // Mã cá nhân: không cần tài khoản, chỉ xác nhận danh tính. Cùng khung với các
  // màn khác để luồng vào thi liền mạch.
  return (
    <EntryShell step={3} firstStepLabel="Nhập mã">
      <EntryGreeting name={r.candidateName ?? greetName} />
      <div className="mt-4 text-center">
        <h1 className="text-h2 text-[rgb(var(--text))]">{entryMeta.headline}</h1>
        {entryMeta.subtitle && <p className="mt-1 text-sm text-muted">{entryMeta.subtitle}</p>}
        <p className="mt-3 text-sm text-muted">Xác nhận danh tính để bắt đầu thi</p>
      </div>
      <ClaimForm
        code={code}
        mode={r.mode}
        candidateName={r.candidateName}
        courseId={r.courseId}
      />
    </EntryShell>
  );
}

// ----------------------------------------------------------------------------
// State screens (server components, no JS needed — auto-refresh via meta tag).
// ----------------------------------------------------------------------------

function NotYet({ examTitle, opensAt }: { examTitle: string; opensAt: Date }) {
  const diffMs = opensAt.getTime() - Date.now();
  // Auto-refresh page so the form appears once the window opens, but cap the
  // interval so we don't hammer the server when the wait is hours long.
  const refreshSec = Math.max(15, Math.min(120, Math.floor(diffMs / 1000)));
  return (
    <>
      <meta httpEquiv="refresh" content={`${refreshSec}`} />
      <main className="mx-auto flex min-h-[80vh] max-w-md flex-col items-center justify-center px-6 py-10 text-center">
        <Clock className="mx-auto h-16 w-16 text-slate-300" />
        <h1 className="mt-4 text-2xl font-bold text-slate-900">
          Ca thi chưa bắt đầu
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Bài thi <strong>{examTitle}</strong> sẽ mở lúc:
        </p>
        <p className="mt-1 text-lg font-semibold text-slate-900">
          {formatFull(opensAt)}
        </p>
        <p className="mt-4 text-xs text-slate-400">
          Trang sẽ tự cập nhật. Bạn không cần làm gì cả — đợi đến giờ là form
          vào thi sẽ tự hiện.
        </p>
        <BackToLanding />
      </main>
    </>
  );
}

function Closed({
  examTitle,
  closesAt,
}: {
  examTitle: string;
  /** Null khi ca chạy chế độ thủ công — giám thị đóng bằng tay, không có mốc giờ. */
  closesAt: Date | null;
}) {
  return (
    <main className="mx-auto flex min-h-[80vh] max-w-md flex-col items-center justify-center px-6 py-10 text-center">
      <Lock className="mx-auto h-16 w-16 text-slate-400" />
      <h1 className="mt-4 text-2xl font-bold text-slate-900">
        Ca thi đã kết thúc
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        Bài thi <strong>{examTitle}</strong>{" "}
        {closesAt ? <>đã đóng lúc {formatFull(closesAt)}.</> : <>đã được giám thị đóng.</>}
      </p>
      <p className="mt-4 text-xs text-slate-400">
        Nếu bạn nghĩ đây là nhầm lẫn, vui lòng liên hệ giám thị.
      </p>
      <BackToLanding />
    </main>
  );
}

function NotReady({
  examTitle,
  reason,
}: {
  examTitle: string;
  reason:
    | "not_published"
    | "disabled"
    | "wrong_mode"
    | "oral_login_required"
    | "no_session";
}) {
  const msg =
    reason === "disabled"
      ? "Mã thi của bạn đã bị giám thị khoá."
      : reason === "wrong_mode"
        ? "Mã không khớp với chế độ đề thi hiện tại."
        : reason === "oral_login_required"
          ? "Đây là đề vấn đáp AI — đăng nhập và vào thi từ trang khoá học của bạn, không dùng mã này."
          : reason === "no_session"
            ? "Mã này chưa gắn với ca thi nào. Liên hệ giám thị hoặc giảng viên để được cấp lại link."
            : "Đề thi chưa được publish, vui lòng chờ giảng viên xác nhận.";
  return (
    <main className="mx-auto flex min-h-[80vh] max-w-md flex-col items-center justify-center px-6 py-10 text-center">
      <AlertCircle className="mx-auto h-16 w-16 text-amber-400" />
      <h1 className="mt-4 text-2xl font-bold text-slate-900">
        Chưa thể vào thi
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        Bài thi <strong>{examTitle}</strong>: {msg}
      </p>
      <p className="mt-4 text-xs text-slate-400">
        Liên hệ giám thị nếu vấn đề kéo dài.
      </p>
      <BackToLanding />
    </main>
  );
}

function NotFoundCode({ code }: { code: string }) {
  return (
    <main className="mx-auto flex min-h-[80vh] max-w-md flex-col items-center justify-center px-6 py-10 text-center">
      <XCircle className="mx-auto h-16 w-16 text-red-400" />
      <h1 className="mt-4 text-2xl font-bold text-slate-900">
        Mã thi không đúng
      </h1>
      <p className="mt-3 text-sm text-slate-600">Mã bạn vừa nhập:</p>
      <div className="mt-1 rounded-lg border-2 border-red-300 bg-red-50 px-4 py-2 font-mono text-2xl font-bold tracking-widest text-red-700">
        {code || "(trống)"}
      </div>
      <p className="mt-4 text-sm text-slate-600">
        Vui lòng kiểm tra lại mã từ phiếu rồi thử lại.
      </p>
      <BackToLanding />
    </main>
  );
}

function BackToLanding() {
  return (
    <Link
      href="/thi"
      className="mt-6 inline-block rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
    >
      ← Quay lại nhập mã khác
    </Link>
  );
}

function formatFull(d: Date): string {
  return formatVN(d, {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
