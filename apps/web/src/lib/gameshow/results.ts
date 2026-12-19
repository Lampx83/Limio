/**
 * Kết quả một phiên Gameshow đã chơi, đọc từ DB (không đọc Redis: bảng điểm sống chỉ giữ 24 giờ).
 * `buildGameResults` là hàm thuần; trang kết quả và tệp Excel dùng chung nên số liệu luôn khớp nhau.
 */
import { prisma } from "@feedbackme/db";
import { computeTeamStandings, type TeamMeta } from "./teams";

export interface ResultsInput {
  title: string;
  code: string;
  status: string;
  startedAt: Date;
  currentQuestionIndex: number;
  teamModeEnabled: boolean;
  teams: TeamMeta[];
  questions: Array<{ orderIndex: number; prompt: string; options: Array<{ id: string; label: string; isCorrect: boolean }> }>;
  participants: Array<{ id: string; displayName: string; avatarKey: string; teamId: string | null; totalScore: number }>;
  answers: Array<{ participantId: string; questionIndex: number; chosenOptionId: string | null; isCorrect: boolean; responseTimeMs: number }>;
}

/** Câu trả lời của một người cho một câu; `letter` trống khi không tra được phương án. */
export interface ResultMark {
  letter: string;
  isCorrect: boolean;
}

export interface PlayerResult {
  id: string;
  rank: number;
  displayName: string;
  avatarKey: string;
  teamName: string | null;
  totalScore: number;
  correctCount: number;
  answeredCount: number;
  avgResponseMs: number | null;
  /** Thẳng hàng với `questions`; null = không trả lời. */
  marks: Array<ResultMark | null>;
}

export interface QuestionResult {
  number: number;
  prompt: string;
  options: Array<{ letter: string; label: string; isCorrect: boolean; count: number }>;
  answeredCount: number;
  skippedCount: number;
  correctCount: number;
  /** Trên số người có trả lời; null khi chưa ai trả lời. */
  correctRate: number | null;
  avgResponseMs: number | null;
}

export interface GameResults {
  title: string;
  code: string;
  ended: boolean;
  startedAt: Date;
  teamModeEnabled: boolean;
  /** Tổng số câu của phiên, kể cả câu chưa chiếu tới khi kết thúc sớm. */
  totalQuestions: number;
  players: PlayerResult[];
  teams: Array<{ rank: number; name: string; colorKey: string; avgScore: number; memberCount: number }>;
  questions: QuestionResult[];
  correctRate: number | null;
  avgResponseMs: number | null;
}

export const optionLetter = (i: number) => String.fromCharCode(65 + i);

const average = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Số câu đã chiếu: kết thúc sớm thì các câu sau câu hiện tại chưa ai thấy. */
export const playedQuestionCount = (currentQuestionIndex: number, total: number) => Math.min(currentQuestionIndex + 1, total);

/** Hạng kiểu thi đấu: bằng điểm thì cùng hạng (1, 2, 2, 4). `scores` đã xếp giảm dần. */
function competitionRanks(scores: number[]): number[] {
  return scores.map((s) => scores.indexOf(s) + 1);
}

export function buildGameResults(input: ResultsInput): GameResults {
  const allQuestions = [...input.questions].sort((a, b) => a.orderIndex - b.orderIndex);
  const played = allQuestions.slice(0, playedQuestionCount(input.currentQuestionIndex, allQuestions.length));
  const answers = input.answers.filter((a) => a.questionIndex < played.length);
  const teamName = new Map(input.teams.map((t) => [t.id, t.name]));

  const answerOf = new Map(answers.map((a) => [`${a.participantId}:${a.questionIndex}`, a]));
  const sorted = [...input.participants].sort(
    (a, b) => b.totalScore - a.totalScore || a.displayName.localeCompare(b.displayName, "vi"),
  );
  const ranks = competitionRanks(sorted.map((p) => p.totalScore));

  const players = sorted.map((p, i): PlayerResult => {
    const own = played.map((_, q) => answerOf.get(`${p.id}:${q}`) ?? null);
    const given = own.filter((a) => a !== null);
    return {
      id: p.id,
      rank: ranks[i]!,
      displayName: p.displayName,
      avatarKey: p.avatarKey,
      teamName: (p.teamId && teamName.get(p.teamId)) || null,
      totalScore: p.totalScore,
      correctCount: given.filter((a) => a.isCorrect).length,
      answeredCount: given.length,
      avgResponseMs: average(given.map((a) => a.responseTimeMs)),
      marks: own.map((a, q) => {
        if (!a) return null;
        const at = played[q]!.options.findIndex((o) => o.id === a.chosenOptionId);
        return { letter: at >= 0 ? optionLetter(at) : "", isCorrect: a.isCorrect };
      }),
    };
  });

  const questions = played.map((q, i): QuestionResult => {
    const given = answers.filter((a) => a.questionIndex === i);
    const correctCount = given.filter((a) => a.isCorrect).length;
    return {
      number: i + 1,
      prompt: q.prompt,
      options: q.options.map((o, k) => ({
        letter: optionLetter(k),
        label: o.label,
        isCorrect: o.isCorrect,
        count: given.filter((a) => a.chosenOptionId === o.id).length,
      })),
      answeredCount: given.length,
      skippedCount: input.participants.length - given.length,
      correctCount,
      correctRate: given.length ? correctCount / given.length : null,
      avgResponseMs: average(given.map((a) => a.responseTimeMs)),
    };
  });

  const standings = input.teamModeEnabled
    ? computeTeamStandings(
        input.participants.map((p) => ({ ...p, participantId: p.id })),
        input.teams,
      )
    : [];
  const teamRanks = competitionRanks(standings.map((t) => t.avgScore));

  return {
    title: input.title,
    code: input.code,
    ended: input.status === "ended",
    startedAt: input.startedAt,
    teamModeEnabled: input.teamModeEnabled,
    totalQuestions: allQuestions.length,
    players,
    teams: standings.map((t, i) => ({
      rank: teamRanks[i]!,
      name: t.name,
      colorKey: t.colorKey,
      avgScore: t.avgScore,
      memberCount: t.memberCount,
    })),
    questions,
    correctRate: answers.length ? answers.filter((a) => a.isCorrect).length / answers.length : null,
    avgResponseMs: average(answers.map((a) => a.responseTimeMs)),
  };
}

/** null khi không có phiên hoặc phiên chưa bắt đầu. KHÔNG tự kiểm quyền: nơi gọi phải so `hostId`. */
export async function loadGameResults(sessionId: string): Promise<{ hostId: string; results: GameResults } | null> {
  const s = await prisma.gameSession.findUnique({
    where: { id: sessionId },
    select: {
      hostId: true,
      title: true,
      code: true,
      status: true,
      startedAt: true,
      currentQuestionIndex: true,
      teamModeEnabled: true,
      teams: { select: { id: true, name: true, colorKey: true } },
      questions: {
        orderBy: { orderIndex: "asc" },
        select: {
          orderIndex: true,
          prompt: true,
          options: { orderBy: { orderIndex: "asc" }, select: { id: true, label: true, isCorrect: true } },
        },
      },
      participants: { select: { id: true, displayName: true, avatarKey: true, teamId: true, totalScore: true } },
      answers: {
        select: { participantId: true, questionIndex: true, chosenOptionId: true, isCorrect: true, responseTimeMs: true },
      },
    },
  });
  if (!s?.startedAt) return null;
  return { hostId: s.hostId, results: buildGameResults({ ...s, startedAt: s.startedAt }) };
}

// ── Cách viết số, dùng chung cho trang và Excel ─────────────────────────────

export const formatRate = (rate: number | null) => (rate === null ? "–" : `${Math.round(rate * 100)}%`);

export const formatSeconds = (ms: number | null) =>
  ms === null ? "–" : `${(ms / 1000).toFixed(1).replace(".", ",")} giây`;
