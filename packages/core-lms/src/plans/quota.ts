/**
 * Hạn mức theo gói (docs/tieu-chi/goi-tai-khoan.md §5.3, mốc 2).
 *
 * Hai loại hạn mức:
 * - **Theo quy mô** (`SnapshotMetric`: phản hồi mỗi hoạt động, người mỗi phòng
 *   Gameshow, thí sinh mỗi ca thi): `getPlanLimit` trả trần để nơi tạo chụp vào
 *   hoạt động; không đếm gì ở đây.
 * - **Theo lượng dùng** (`UsageMetric`): `checkUsageQuota` đếm số đã dùng từ
 *   bảng thật (không có bộ đếm riêng) và so với hạn mức. Vấn đáp và dung lượng
 *   là **quỹ chung**: nguồn cá nhân so số của riêng người đó với gói cá nhân,
 *   nguồn tổ chức so tổng mọi thành viên (`User.organizationId`) với gói tổ
 *   chức; được phép khi một trong hai còn chỗ, ưu tiên cá nhân.
 *
 * Tầng gói tắt (`PLANS_ENABLED` trống) hoặc người không phải người giảng dạy
 * ⇒ không giới hạn theo gói, không đếm, không phát sự kiện. Tháng tính theo
 * giờ Việt Nam (UTC+7, không có giờ mùa hè).
 *
 * `checkUsageQuota` chỉ đọc (để hiện thông báo); `assertUsageQuota` là lời kiểm
 * lúc thao tác và là nơi duy nhất ghi sự kiện `plan.limit.reached` (tối đa một
 * lần mỗi người, mỗi khoá, mỗi ngày giờ VN): `enforced = true` khi bị từ chối; `enforced = false` khi người dùng
 * thử được phép nhưng đã vượt mức của gói tham chiếu (để admin chào gói). Ghi
 * sự kiện lỗi thì nuốt và log, không làm hỏng lời gọi.
 */
import { prisma, type PrismaClient } from "@feedbackme/db";
import {
  LearningEventType,
  RoleName,
  TECH_CEILINGS,
  type PlanLimitReachedPayload,
} from "@feedbackme/shared-types";
import { resolveFeature } from "../auth/permissions";
import { emitEvent } from "../learning/events";
import { vnDayKey } from "../courses/classScheduleCalc";
import { plansEnabled } from "./config";
import { activeFor, asEntitlements, getPlanSubjectKind, type ActiveSubscription } from "./subscriptions";

export type UsageMetric = "ai_oral.monthly_attempts" | "storage.mb" | "org.max_instructors";
export type SnapshotMetric =
  | "activity.max_responses"
  | "gameshow.max_participants"
  | "exam.session.max_candidates";
export type QuotaSource = "individual" | "organization";

export interface QuotaResult {
  allowed: boolean;
  /** null = không giới hạn theo gói. */
  limit: number | null;
  /** Đơn vị của khoá: lượt, MB (làm tròn lên), người. Số của nguồn trả về. */
  used: number;
  source: QuotaSource | null;
  planKey: string | null;
  organizationName?: string;
}

export type PlanLimitDetails = QuotaResult & { key: string };

export class PlanLimitError extends Error {
  public readonly code = "plan_limit_reached" as const;
  constructor(public readonly details: PlanLimitDetails) {
    super("plan_limit_reached");
    this.name = "PlanLimitError";
  }
}

export interface QuotaSubject {
  userId?: string;
  organizationId?: string;
}

export interface QuotaOptions {
  /** Lượng sắp dùng thêm (mặc định 1). Chỉ để hiển thị thì truyền 0. */
  increment?: number;
  now?: Date;
  db?: PrismaClient;
}

const VN_OFFSET_MS = 7 * 3600_000;
const BYTES_PER_MB = 1048576n;

/** Tệp do học viên tải lên: không làm giảng viên bị chặn dung lượng. */
const LEARNER_FILE_KINDS = ["submission", "practice_answer", "proctor_snapshot", "avatar"];

/** Vai trò được tính vào số giảng viên của tổ chức. */
const ORG_INSTRUCTOR_ROLES: string[] = [RoleName.Instructor, RoleName.CenterTeacher];

const UNLIMITED: QuotaResult = { allowed: true, limit: null, used: 0, source: null, planKey: null };

/** Tháng giờ VN chứa `now`, dạng nửa mở [start, end). */
export function vnMonthRange(now: Date): { start: Date; end: Date } {
  const vn = new Date(now.getTime() + VN_OFFSET_MS);
  const y = vn.getUTCFullYear();
  const m = vn.getUTCMonth();
  return {
    start: new Date(Date.UTC(y, m, 1) - VN_OFFSET_MS),
    end: new Date(Date.UTC(y, m + 1, 1) - VN_OFFSET_MS),
  };
}

/** Ngày giờ VN dạng "YYYY-MM-DD" (dùng chung với lịch lớp). */
export { vnDayKey };

function ceilingOf(key: string): number {
  return TECH_CEILINGS[key] ?? Number.MAX_SAFE_INTEGER;
}

/**
 * Trần theo gói của một hạn mức theo quy mô, để chụp vào hoạt động lúc tạo.
 * `null` khi tầng gói tắt hoặc người này không phải người giảng dạy (nơi gọi
 * giữ trần cứng cũ). Cấp riêng (`UserFeatureOverride`) thắng gói.
 */
export async function getPlanLimit(
  userId: string,
  key: SnapshotMetric,
  db: PrismaClient = prisma,
): Promise<number | null> {
  if (!plansEnabled()) return null;
  if ((await getPlanSubjectKind(userId, db)) !== "teaching") return null;
  const value = await resolveFeature(userId, key, db);
  const ceiling = ceilingOf(key);
  return typeof value === "number" ? Math.min(value, ceiling) : ceiling;
}

/**
 * Số thí sinh tối đa của ca để ghi vào dòng ca (chụp theo gói lúc tạo).
 * - Tạo mới (`current` bỏ trống): không có trần gói ⇒ `input ?? null`;
 *   có trần ⇒ `min(input ?? trần, trần)`.
 * - Sửa (`current` được truyền, kể cả null): chỉ áp khi `input` được gửi; trần
 *   là `max(trần gói, current)` để ca đã chụp số lớn không bị giảm khi sửa
 *   trường khác hay khi gói bị hạ; không gửi `input` ⇒ giữ `current`.
 */
export function clampSessionCap(
  input: number | null | undefined,
  planLimit: number | null,
  current?: number | null,
): number | null {
  const editing = current !== undefined;
  if (editing && input === undefined) return current ?? null;
  if (planLimit == null) return input ?? null;
  const ceiling = editing ? Math.max(planLimit, current ?? 0) : planLimit;
  return Math.min(input ?? ceiling, ceiling);
}

// ---------------------------------------------------------------------------
// Đếm số đã dùng (luôn từ bảng thật)
// ---------------------------------------------------------------------------

type Owner = { userId: string } | { organizationId: string };

async function countOralAttempts(owner: Owner, now: Date, db: PrismaClient): Promise<number> {
  const { start, end } = vnMonthRange(now);
  // Chủ chi phí = người tạo đề; đề không có người tạo thì tính cho chủ khoá.
  const ownerOr =
    "userId" in owner
      ? [
          { createdById: owner.userId },
          {
            createdById: null,
            course: { instructors: { some: { role: "owner", userId: owner.userId } } },
          },
        ]
      : [
          { createdBy: { organizationId: owner.organizationId } },
          {
            createdById: null,
            course: {
              instructors: { some: { role: "owner", user: { organizationId: owner.organizationId } } },
            },
          },
        ];
  return db.examAttempt.count({
    where: {
      startedAt: { gte: start, lt: end },
      exam: { kind: "oral", OR: ownerOr },
    },
  });
}

async function sumStorageMb(owner: Owner, db: PrismaClient): Promise<number> {
  let bytes: bigint;
  if ("userId" in owner) {
    const agg = await db.storedFile.aggregate({
      where: { billedUserId: owner.userId, deletedAt: null, kind: { notIn: LEARNER_FILE_KINDS } },
      _sum: { sizeBytes: true },
    });
    bytes = agg._sum.sizeBytes ?? 0n;
  } else {
    // StoredFile không có quan hệ Prisma tới User (cố ý, xem schema) nên nối
    // bằng SQL thay vì nạp danh sách thành viên vào một mệnh đề IN.
    const rows = await db.$queryRaw<Array<{ bytes: bigint }>>`
      SELECT COALESCE(SUM(f."sizeBytes"), 0)::bigint AS "bytes"
      FROM "StoredFile" f
      JOIN "User" u ON u.id = f."billedUserId"
      WHERE u."organizationId" = ${owner.organizationId}
        AND f."deletedAt" IS NULL
        AND f.kind <> ALL(${LEARNER_FILE_KINDS}::text[])`;
    bytes = BigInt(rows[0]?.bytes ?? 0);
  }
  // Làm tròn lên MB.
  return Number((bytes + BYTES_PER_MB - 1n) / BYTES_PER_MB);
}

async function countOrgInstructors(organizationId: string, db: PrismaClient): Promise<number> {
  return db.user.count({
    where: {
      organizationId,
      userRoles: { some: { role: { name: { in: ORG_INSTRUCTOR_ROLES } } } },
    },
  });
}

async function countUsed(key: UsageMetric, owner: Owner, now: Date, db: PrismaClient): Promise<number> {
  switch (key) {
    case "ai_oral.monthly_attempts":
      return countOralAttempts(owner, now, db);
    case "storage.mb":
      return sumStorageMb(owner, db);
    case "org.max_instructors":
      return "organizationId" in owner ? countOrgInstructors(owner.organizationId, db) : 0;
  }
}

// ---------------------------------------------------------------------------
// Hạn mức của từng nguồn
// ---------------------------------------------------------------------------

type SourceLimit = {
  source: QuotaSource;
  limit: number | null;
  planKey: string;
  /** Gói dùng thử cho ra hạn mức này (để so với gói tham chiếu). */
  referencePlanKey: string | null;
  organizationName?: string;
};

/** Thuê bao cho số lớn nhất của khoá; hoà thì `sortOrder` cao hơn. */
function bestSubscription(subs: ActiveSubscription[], key: string): { sub: ActiveSubscription; value: number } | null {
  let best: { sub: ActiveSubscription; value: number } | null = null;
  for (const sub of subs) {
    const v = sub.entitlements[key];
    if (typeof v !== "number") continue;
    if (!best || v > best.value || (v === best.value && sub.sortOrder > best.sub.sortOrder)) {
      best = { sub, value: v };
    }
  }
  return best;
}

async function individualLimit(
  userId: string,
  key: UsageMetric,
  subs: ActiveSubscription[],
  now: Date,
  db: PrismaClient,
): Promise<SourceLimit> {
  const ceiling = ceilingOf(key);
  const best = bestSubscription(subs, key);
  let planKey = best?.sub.planKey ?? "free";
  let limit: number | null = best ? best.value : null;
  if (!best) {
    // Không có thuê bao cá nhân cho khoá này ⇒ giá trị trong gói free.
    const free = await db.plan.findUnique({ where: { key: "free" }, select: { entitlements: true } });
    const v = free ? asEntitlements(free.entitlements)[key] : undefined;
    limit = typeof v === "number" ? v : null;
    planKey = "free";
  }

  // Cấp riêng còn hạn thắng gói (planKey vẫn là gói cá nhân đang áp dụng).
  const override = await db.userFeatureOverride.findUnique({
    where: { userId_featureKey: { userId, featureKey: key } },
    select: { value: true, expiresAt: true },
  });
  if (override && (override.expiresAt === null || override.expiresAt > now) && typeof override.value === "number") {
    return { source: "individual", limit: Math.min(override.value, ceiling), planKey, referencePlanKey: null };
  }

  return {
    source: "individual",
    limit: limit === null ? null : Math.min(limit, ceiling),
    planKey,
    referencePlanKey: best?.sub.referencePlanKey ?? null,
  };
}

async function organizationLimit(
  organizationId: string,
  key: UsageMetric,
  subs: ActiveSubscription[],
  db: PrismaClient,
): Promise<SourceLimit | null> {
  const best = bestSubscription(subs, key);
  if (!best) return null;
  const org = await db.organization.findUnique({ where: { id: organizationId }, select: { name: true } });
  return {
    source: "organization",
    limit: Math.min(best.value, ceilingOf(key)),
    planKey: best.sub.planKey,
    referencePlanKey: best.sub.referencePlanKey,
    ...(org ? { organizationName: org.name } : {}),
  };
}

function toResult(src: SourceLimit, used: number, allowed: boolean): QuotaResult {
  return {
    allowed,
    limit: src.limit,
    used,
    source: src.source,
    planKey: src.planKey,
    ...(src.organizationName !== undefined ? { organizationName: src.organizationName } : {}),
  };
}

const fits = (limit: number | null, used: number, increment: number) =>
  limit === null || used + increment <= limit;

// ---------------------------------------------------------------------------
// Đánh giá (chỉ đọc)
// ---------------------------------------------------------------------------

type Evaluation = {
  result: QuotaResult;
  /** Nguồn quyết định kết quả; null khi không giới hạn theo gói. */
  chosen: { src: SourceLimit; used: number } | null;
  /** Chủ thể sự kiện (giảng viên chủ chi phí hoặc người thao tác). */
  actorUserId: string | undefined;
  increment: number;
  now: Date;
  db: PrismaClient;
};

function decide(
  sources: { src: SourceLimit; used: number }[],
  increment: number,
): { result: QuotaResult; chosen: { src: SourceLimit; used: number } } {
  // Ưu tiên cá nhân: `sources` đã xếp cá nhân trước.
  const ok = sources.find((s) => fits(s.src.limit, s.used, increment));
  if (ok) return { result: toResult(ok.src, ok.used, true), chosen: ok };
  // Không nguồn nào cho phép: trả nguồn có hạn mức lớn hơn (hoà thì cá nhân).
  const shown = sources.reduce((a, b) => ((b.src.limit ?? 0) > (a.src.limit ?? 0) ? b : a));
  return { result: toResult(shown.src, shown.used, false), chosen: shown };
}

async function evaluate(subject: QuotaSubject, key: UsageMetric, opts: QuotaOptions): Promise<Evaluation> {
  const increment = opts.increment ?? 1;
  const now = opts.now ?? new Date();
  const db = opts.db ?? prisma;
  const unlimited = (): Evaluation => ({
    result: { ...UNLIMITED },
    chosen: null,
    actorUserId: subject.userId,
    increment,
    now,
    db,
  });
  if (!plansEnabled()) return unlimited();

  let sources: { src: SourceLimit; used: number }[];
  if (key === "org.max_instructors") {
    const organizationId = subject.organizationId;
    if (!organizationId) return unlimited();
    const subs = (await activeFor(null, organizationId, now, db)).filter((s) => s.scope === "organization");
    const org = await organizationLimit(organizationId, key, subs, db);
    if (!org) return unlimited();
    sources = [{ src: org, used: await countUsed(key, { organizationId }, now, db) }];
  } else {
    const userId = subject.userId;
    if (!userId) return unlimited();
    if ((await getPlanSubjectKind(userId, db)) !== "teaching") return unlimited();
    const user = await db.user.findUnique({ where: { id: userId }, select: { organizationId: true } });
    if (!user) return unlimited();

    const subs = await activeFor(userId, user.organizationId, now, db);
    const individualSubs = subs.filter((s) => s.scope === "individual");
    const orgSubs = subs.filter((s) => s.scope === "organization");

    const individual = await individualLimit(userId, key, individualSubs, now, db);
    const individualUsed = await countUsed(key, { userId }, now, db);
    sources = [{ src: individual, used: individualUsed }];
    // Cá nhân được ưu tiên: còn chỗ thì quyết định luôn, khỏi đếm cả tổ chức
    // (đếm tổ chức là truy vấn nặng nhất của mỗi lần kiểm).
    const individualFits = fits(individual.limit, individualUsed, increment);
    if (!individualFits && user.organizationId) {
      const org = await organizationLimit(user.organizationId, key, orgSubs, db);
      if (org) {
        sources.push({ src: org, used: await countUsed(key, { organizationId: user.organizationId }, now, db) });
      }
    }
  }
  const { result, chosen } = decide(sources, increment);
  return { result, chosen, actorUserId: subject.userId, increment, now, db };
}

// ---------------------------------------------------------------------------
// Sự kiện (chỉ ở assertUsageQuota)
// ---------------------------------------------------------------------------

async function recordLimitReached(
  actorUserId: string | undefined,
  key: UsageMetric,
  payload: PlanLimitReachedPayload,
  now: Date,
  db: PrismaClient,
): Promise<void> {
  if (!actorUserId) return;
  try {
    await emitEvent(
      actorUserId,
      LearningEventType.PlanLimitReached,
      payload as unknown as Record<string, unknown>,
      { eventKey: `plan.limit.reached:${actorUserId}:${key}:${vnDayKey(now)}` },
      db,
    );
  } catch (e) {
    console.error("[plans/quota] không ghi được plan.limit.reached", e);
  }
}

/** Người dùng thử được phép nhưng đã vượt mức của gói tham chiếu ⇒ ghi lại. */
async function recordTrialOverReference(key: UsageMetric, ev: Evaluation): Promise<void> {
  const chosen = ev.chosen;
  if (!ev.actorUserId || !chosen?.src.referencePlanKey) return;
  try {
    const ref = await ev.db.plan.findUnique({
      where: { key: chosen.src.referencePlanKey },
      select: { entitlements: true },
    });
    const refLimit = ref ? asEntitlements(ref.entitlements)[key] : undefined;
    if (typeof refLimit !== "number" || chosen.used + ev.increment <= refLimit) return;
    await recordLimitReached(
      ev.actorUserId,
      key,
      {
        metric: key,
        limit: refLimit,
        used: chosen.used,
        planKey: chosen.src.planKey,
        source: chosen.src.source,
        enforced: false,
      },
      ev.now,
      ev.db,
    );
  } catch (e) {
    console.error("[plans/quota] không so được với gói tham chiếu", e);
  }
}

/**
 * Kiểm một hạn mức theo lượng dùng — **chỉ đọc**, không ghi sự kiện. Dùng để
 * hiện thông báo trên trang giảng viên; lúc thực sự thao tác thì gọi
 * `assertUsageQuota`.
 * - `ai_oral.monthly_attempts`, `storage.mb`: chủ thể là `userId` (giảng viên
 *   chủ chi phí); hai nguồn cá nhân và tổ chức.
 * - `org.max_instructors`: chủ thể là `organizationId`, chỉ nguồn tổ chức;
 *   `userId` (nếu có) là người thao tác, dùng làm chủ thể sự kiện ở
 *   `assertUsageQuota`.
 */
export async function checkUsageQuota(
  subject: QuotaSubject,
  key: UsageMetric,
  opts: QuotaOptions = {},
): Promise<QuotaResult> {
  return (await evaluate(subject, key, opts)).result;
}

/**
 * Kiểm đúng lúc thao tác (mở phiên vấn đáp, học viên bắt đầu lượt, tải tệp,
 * thêm giảng viên vào tổ chức). Không được phép ⇒ ghi `plan.limit.reached`
 * (`enforced = true`) rồi ném `PlanLimitError`; được phép từ gói dùng thử mà
 * vượt mức gói tham chiếu ⇒ ghi `enforced = false`.
 */
export async function assertUsageQuota(
  subject: QuotaSubject,
  key: UsageMetric,
  opts: QuotaOptions = {},
): Promise<QuotaResult> {
  const ev = await evaluate(subject, key, opts);
  const { result, chosen } = ev;
  if (!result.allowed) {
    if (chosen) {
      await recordLimitReached(
        ev.actorUserId,
        key,
        {
          metric: key,
          limit: chosen.src.limit ?? 0,
          used: chosen.used,
          planKey: chosen.src.planKey,
          source: chosen.src.source,
          enforced: true,
        },
        ev.now,
        ev.db,
      );
    }
    throw new PlanLimitError({ ...result, key });
  }
  await recordTrialOverReference(key, ev);
  return result;
}
