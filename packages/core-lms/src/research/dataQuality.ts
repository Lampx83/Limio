import { Prisma, prisma, type PrismaClient } from "@feedbackme/db";
import { isExamEventSql, isStaffSql, trafficSql, type Traffic } from "./traffic";

/** Số ngày theo dõi mỗi người trong phễu; người đăng ký chưa đủ chừng này ngày chưa được tính. */
const FUNNEL_FOLLOW_DAYS = 7;
const FUNNEL_COHORT_DAYS = 30;
/** Loại sự kiện trung bình từ mức này mỗi ngày mà 24 giờ qua bằng 0 thì đáng báo. */
const SILENT_MIN_DAILY = 5;
const DAY_MS = 86_400_000;

export interface FunnelCounts {
  signedUp: number;
  enrolled: number;
  firstActivity: number;
  returnedLaterDay: number;
}

export interface DataQualityReport {
  generatedAt: string;
  windowHours: 24;
  learningEvents: {
    total: number;
    exam: number;
    withoutUser: number;
    byTraffic: Record<Traffic, number>;
    byType: { type: string; count: number; latestAt: string }[];
    latestAt: string | null;
    duplicates: number;
    silentTypes: { type: string; previousDailyAverage: number }[];
  };
  aiCalls: {
    total: number;
    missingUser: number;
    missingModelRequested: number;
    okWithoutModelServed: number;
    errors: number;
    aborted: number;
    fallbacks: number;
    latestAt: string | null;
    byFeature: { feature: string; kind: string; count: number; errors: number; medianLatencyMs: number }[];
    byError: { errorCode: string; count: number }[];
  };
  oralTurns: {
    examiner: number;
    examinerWithoutModel: number;
    examinerFallback: number;
    student: number;
    studentWithoutInputMode: number;
    spoken: number;
    typed: number;
  };
  oralGrading: { graded: number; aiScoreViewed: number; bySource: Record<string, number> };
  funnel: {
    cohortFrom: string;
    cohortTo: string;
    followDays: number;
    all: FunnelCounts;
    examOnly: FunnelCounts;
    others: FunnelCounts;
  };
  /** Trình kích hoạt trên các bảng đo. Postgres không có chỉ mục tự xoá; thứ duy nhất tự xoá được là trình kích hoạt. */
  triggersOnMeasureTables: string[];
}

// Cột Prisma là `timestamp(3)` không múi giờ, lưu UTC.
const ts = (d: Date) => Prisma.sql`${d.toISOString()}::timestamp`;
const iso = (d: Date | null) => d?.toISOString() ?? null;

/** Sức khoẻ dữ liệu trong 24 giờ trước `now`. CHỈ số gộp: không mã người dùng, không email, không nội dung. Chỉ đọc. */
export async function buildDataQualityReport(now = new Date(), db: PrismaClient = prisma): Promise<DataQualityReport> {
  const since = new Date(now.getTime() - DAY_MS);
  const inWindow = (col: Prisma.Sql) => Prisma.sql`${col} > ${ts(since)} AND ${col} <= ${ts(now)}`;
  const ev = Prisma.sql`e."occurredAt"`;

  // Chạy lần lượt: đây là việc nền ban đêm, không chiếm nhiều kết nối của web.
  const types = await db.$queryRaw<{ type: string; n: number; latest: Date }[]>`
    SELECT e."eventType" AS type, count(*)::int AS n, max(e."occurredAt") AS latest
    FROM "LearningEvent" e WHERE ${inWindow(ev)} GROUP BY 1 ORDER BY 2 DESC, 1`;
  const [sums] = await db.$queryRaw<{ exam: number; without_user: number }[]>`
    SELECT count(*) FILTER (WHERE ${isExamEventSql(Prisma.sql`e."eventType"`)})::int AS exam,
           count(*) FILTER (WHERE e."userId" IS NULL)::int AS without_user
    FROM "LearningEvent" e WHERE ${inWindow(ev)}`;
  const traffic = await db.$queryRaw<{ traffic: Traffic; n: number }[]>`
    WITH per AS (
      SELECT e."userId", e."candidateId", count(*)::int AS n FROM "LearningEvent" e WHERE ${inWindow(ev)} GROUP BY 1, 2
    )
    SELECT ${trafficSql(
      Prisma.sql`coalesce(u."email", c."metadata"->>'email', '')`,
      Prisma.sql`(u."id" IS NOT NULL AND ${isStaffSql(Prisma.sql`u."id"`)})`,
    )} AS traffic, sum(per.n)::int AS n
    FROM per LEFT JOIN "User" u ON u."id" = per."userId" LEFT JOIN "ExamCandidate" c ON c."id" = per."candidateId"
    GROUP BY 1`;
  const [dup] = await db.$queryRaw<{ n: number }[]>`
    SELECT coalesce(sum(k - 1), 0)::int AS n FROM (
      SELECT count(*) AS k FROM "LearningEvent" e WHERE ${inWindow(ev)}
      GROUP BY e."userId", e."candidateId", e."eventType", e."occurredAt", e."payload" HAVING count(*) > 1
    ) d`;
  const before = await db.$queryRaw<{ type: string; n: number }[]>`
    SELECT e."eventType" AS type, count(*)::int AS n FROM "LearningEvent" e
    WHERE e."occurredAt" > ${ts(new Date(since.getTime() - 7 * DAY_MS))} AND e."occurredAt" <= ${ts(since)} GROUP BY 1`;

  const ai = await db.$queryRaw<{ feature: string; kind: string; n: number; errors: number; p50: number }[]>`
    SELECT a."feature", a."kind", count(*)::int AS n, count(*) FILTER (WHERE a."status" = 'error')::int AS errors,
           percentile_disc(0.5) WITHIN GROUP (ORDER BY a."latencyMs")::int AS p50
    FROM "AiCallLog" a WHERE ${inWindow(Prisma.sql`a."occurredAt"`)} GROUP BY 1, 2 ORDER BY 3 DESC, 1, 2`;
  const [aiSum] = await db.$queryRaw<
    { total: number; no_user: number; no_req: number; no_served: number; errors: number; aborted: number; fallbacks: number; latest: Date | null }[]
  >`
    SELECT count(*)::int AS total,
           count(*) FILTER (WHERE a."userId" IS NULL)::int AS no_user,
           count(*) FILTER (WHERE a."kind" IN ('chat', 'embedding') AND a."modelRequested" IS NULL)::int AS no_req,
           count(*) FILTER (WHERE a."kind" IN ('chat', 'embedding') AND a."status" = 'ok' AND a."modelServed" IS NULL)::int AS no_served,
           count(*) FILTER (WHERE a."status" = 'error')::int AS errors,
           count(*) FILTER (WHERE a."status" = 'aborted')::int AS aborted,
           count(*) FILTER (WHERE a."fallback")::int AS fallbacks,
           max(a."occurredAt") AS latest
    FROM "AiCallLog" a WHERE ${inWindow(Prisma.sql`a."occurredAt"`)}`;
  const aiErrors = await db.$queryRaw<{ code: string; n: number }[]>`
    SELECT coalesce(a."errorCode", 'unknown') AS code, count(*)::int AS n FROM "AiCallLog" a
    WHERE ${inWindow(Prisma.sql`a."occurredAt"`)} AND a."status" = 'error' GROUP BY 1 ORDER BY 2 DESC, 1`;

  const [oral] = await db.$queryRaw<
    { examiner: number; no_model: number; fallback: number; student: number; no_mode: number; spoken: number; typed: number }[]
  >`
    SELECT count(*) FILTER (WHERE t."role" = 'examiner')::int AS examiner,
           count(*) FILTER (WHERE t."role" = 'examiner' AND t."modelRequested" IS NULL)::int AS no_model,
           count(*) FILTER (WHERE t."fallback")::int AS fallback,
           count(*) FILTER (WHERE t."role" = 'student')::int AS student,
           count(*) FILTER (WHERE t."role" = 'student' AND t."inputMode" IS NULL)::int AS no_mode,
           count(*) FILTER (WHERE t."inputMode" = 'spoken')::int AS spoken,
           count(*) FILTER (WHERE t."inputMode" = 'typed')::int AS typed
    FROM "OralExamTurn" t WHERE ${inWindow(Prisma.sql`t."createdAt"`)}`;
  const sources = await db.$queryRaw<{ source: string; n: number }[]>`
    SELECT coalesce(e."payload"->>'scoreSource', 'unknown') AS source, count(*)::int AS n FROM "LearningEvent" e
    WHERE e."eventType" = 'exam.oral_evaluation.graded' AND ${inWindow(ev)} GROUP BY 1`;

  const triggers = await db.$queryRaw<{ name: string }[]>`
    SELECT c.relname || '.' || t.tgname AS name FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
    WHERE NOT t.tgisinternal AND c.relname IN ('LearningEvent', 'AiCallLog', 'OralExamTurn', 'OralExamEvaluation') ORDER BY 1`;

  const count = (type: string) => types.find((t) => t.type === type)?.n ?? 0;
  return {
    generatedAt: now.toISOString(),
    windowHours: 24,
    learningEvents: {
      total: types.reduce((s, t) => s + t.n, 0),
      exam: sums!.exam,
      withoutUser: sums!.without_user,
      byTraffic: { real: 0, test: 0, staff: 0, load: 0, ...Object.fromEntries(traffic.map((t) => [t.traffic, t.n])) },
      byType: types.map((t) => ({ type: t.type, count: t.n, latestAt: t.latest.toISOString() })),
      latestAt: iso(types.reduce<Date | null>((m, t) => (!m || t.latest > m ? t.latest : m), null)),
      duplicates: dup!.n,
      silentTypes: before
        .filter((b) => b.n / 7 >= SILENT_MIN_DAILY && count(b.type) === 0)
        .map((b) => ({ type: b.type, previousDailyAverage: Math.round(b.n / 7) })),
    },
    aiCalls: {
      total: aiSum!.total,
      missingUser: aiSum!.no_user,
      missingModelRequested: aiSum!.no_req,
      okWithoutModelServed: aiSum!.no_served,
      errors: aiSum!.errors,
      aborted: aiSum!.aborted,
      fallbacks: aiSum!.fallbacks,
      latestAt: iso(aiSum!.latest),
      byFeature: ai.map((a) => ({ feature: a.feature, kind: a.kind, count: a.n, errors: a.errors, medianLatencyMs: a.p50 })),
      byError: aiErrors.map((e) => ({ errorCode: e.code, count: e.n })),
    },
    oralTurns: {
      examiner: oral!.examiner,
      examinerWithoutModel: oral!.no_model,
      examinerFallback: oral!.fallback,
      student: oral!.student,
      studentWithoutInputMode: oral!.no_mode,
      spoken: oral!.spoken,
      typed: oral!.typed,
    },
    oralGrading: {
      graded: count("exam.oral_evaluation.graded"),
      aiScoreViewed: count("exam.oral_evaluation.ai_score_viewed"),
      bySource: Object.fromEntries(sources.map((s) => [s.source, s.n])),
    },
    funnel: await buildFunnel(now, db),
    triggersOnMeasureTables: triggers.map((t) => t.name),
  };
}

/**
 * Đăng ký → ghi danh → hoạt động học đầu tiên → quay lại vào ngày sau, đo trong 7 ngày đầu của từng người để các đợt so
 * được với nhau. Chỉ người thật (bỏ tài khoản thử, thử tải, nhân sự). "Ngày" là ngày theo giờ Việt Nam.
 * `examOnly` = có sự kiện thi mà không có hoạt động học (`lesson.*`, `quiz.*`, `exam.practice.*`) nào trong 7 ngày đó.
 */
async function buildFunnel(now: Date, db: PrismaClient): Promise<DataQualityReport["funnel"]> {
  const to = new Date(now.getTime() - FUNNEL_FOLLOW_DAYS * DAY_MS);
  const from = new Date(to.getTime() - FUNNEL_COHORT_DAYS * DAY_MS);
  const vnDay = (col: Prisma.Sql) => Prisma.sql`(${col} + interval '7 hours')::date`;
  const rows = await db.$queryRaw<{ exam_only: boolean; signed_up: number; enrolled: number; active: number; returned: number }[]>`
    WITH cohort AS (
      SELECT u."id", u."createdAt" AS t0 FROM "User" u
      WHERE u."createdAt" > ${ts(from)} AND u."createdAt" <= ${ts(to)}
        AND ${trafficSql(Prisma.sql`u."email"`, isStaffSql(Prisma.sql`u."id"`))} = 'real'
    ), act AS (
      SELECT c."id",
             count(DISTINCT ${vnDay(ev())}) FILTER (WHERE NOT ${isExamEventSql(ty())}) AS study_days,
             bool_or(${isExamEventSql(ty())}) AS exam
      FROM cohort c JOIN "LearningEvent" e ON e."userId" = c."id"
        AND e."occurredAt" >= c.t0 AND e."occurredAt" < c.t0 + make_interval(days => ${FUNNEL_FOLLOW_DAYS}::int)
      WHERE e."eventType" LIKE ANY (ARRAY['lesson.%', 'quiz.%', 'exam.%'])
      GROUP BY 1
    ), person AS (
      SELECT c."id", coalesce(a.study_days, 0) AS study_days, coalesce(a.exam, false) AND coalesce(a.study_days, 0) = 0 AS exam_only,
             EXISTS (SELECT 1 FROM "Enrollment" en WHERE en."userId" = c."id"
                     AND en."enrolledAt" < c.t0 + make_interval(days => ${FUNNEL_FOLLOW_DAYS}::int)) AS enrolled
      FROM cohort c LEFT JOIN act a ON a."id" = c."id"
    )
    SELECT exam_only, count(*)::int AS signed_up, count(*) FILTER (WHERE enrolled)::int AS enrolled,
           count(*) FILTER (WHERE study_days >= 1)::int AS active, count(*) FILTER (WHERE study_days >= 2)::int AS returned
    FROM person GROUP BY 1`;
  const pick = (keep: (examOnly: boolean) => boolean): FunnelCounts =>
    rows
      .filter((r) => keep(r.exam_only))
      .reduce(
        (s, r) => ({
          signedUp: s.signedUp + r.signed_up,
          enrolled: s.enrolled + r.enrolled,
          firstActivity: s.firstActivity + r.active,
          returnedLaterDay: s.returnedLaterDay + r.returned,
        }),
        { signedUp: 0, enrolled: 0, firstActivity: 0, returnedLaterDay: 0 },
      );
  return {
    cohortFrom: from.toISOString(),
    cohortTo: to.toISOString(),
    followDays: FUNNEL_FOLLOW_DAYS,
    all: pick(() => true),
    examOnly: pick((x) => x),
    others: pick((x) => !x),
  };
}

const ev = () => Prisma.sql`e."occurredAt"`;
const ty = () => Prisma.sql`e."eventType"`;
