import { Prisma } from "@feedbackme/db";

/**
 * Phân loại nguồn dữ liệu cho phân tích (docs/du-lieu-nghien-cuu.md). Suy ra lúc đọc, không lưu cột nào: đổi luật thì
 * áp được cho cả dữ liệu cũ, và không phải sửa bảng `LearningEvent` (chỉ được ghi thêm).
 */
export type Traffic = "real" | "test" | "staff" | "load";

/** Đuôi email của tài khoản KHÔNG phải người dùng thật: seed, demo, tên miền dành riêng (RFC 2606, 6761), tài khoản đã xoá. */
const TEST_EMAIL_SUFFIXES = [
  "@feedbackme.dev", // seed-*.ts, bộ test
  "@demo-english.limio.vn", // seed-demo-english-center.ts
  "@example.com",
  "@example.org",
  "@example.net",
  ".test",
  ".invalid", // gồm cả @deleted.invalid của tài khoản đã xoá
  ".local",
  ".localhost",
];
export const EXCLUDED_EMAIL_PATTERNS = TEST_EMAIL_SUFFIXES.map((s) => `%${s}`);

/** Quy ước: tài khoản và thí sinh tạo để thử tải phải có email bắt đầu bằng `loadtest`. */
const LOAD_EMAIL_PREFIX = "loadtest";

export function classifyTraffic(p: { email: string; staff: boolean }): Traffic {
  const email = p.email.toLowerCase();
  if (TEST_EMAIL_SUFFIXES.some((s) => email.endsWith(s))) return "test";
  if (email.startsWith(LOAD_EMAIL_PREFIX)) return "load";
  return p.staff ? "staff" : "real";
}

/** Cùng luật với `classifyTraffic`, cho một biểu thức email và một biểu thức "là nhân sự" trong SQL. */
export function trafficSql(email: Prisma.Sql, staff: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`CASE
    WHEN lower(${email}) LIKE ANY (${EXCLUDED_EMAIL_PATTERNS}::text[]) THEN 'test'
    WHEN lower(${email}) LIKE ${`${LOAD_EMAIL_PREFIX}%`} THEN 'load'
    WHEN ${staff} THEN 'staff'
    ELSE 'real' END`;
}

/** Nhân sự = có bất kỳ vai nào ngoài `learner`, hoặc đang dạy một khoá. */
export function isStaffSql(userId: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`(EXISTS (SELECT 1 FROM "UserRole" ur JOIN "Role" r ON r."id" = ur."roleId" WHERE ur."userId" = ${userId} AND r."name" <> 'learner')
    OR EXISTS (SELECT 1 FROM "CourseInstructor" ci WHERE ci."userId" = ${userId}))`;
}

/** Sự kiện của kỳ thi, đề thi, vấn đáp; bài luyện tập (`exam.practice.*`) là học, không phải thi. */
export function isExamEventType(type: string): boolean {
  return type.startsWith("exam.") && !type.startsWith("exam.practice.");
}

export const isExamEventSql = (type: Prisma.Sql): Prisma.Sql =>
  Prisma.sql`(${type} LIKE 'exam.%' AND ${type} NOT LIKE 'exam.practice.%')`;
