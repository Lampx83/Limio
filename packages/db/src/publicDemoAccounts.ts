import type { PrismaClient } from "./generated/client";

/**
 * Tài khoản mẫu có mật khẩu ghi sẵn trong mã nguồn (repo công khai). Chỉ dành cho máy phát triển; ở production không
 * được tạo và nếu đã có từ trước thì bị khoá đăng nhập.
 */
export const PUBLIC_DEMO_EMAILS = ["alice@feedbackme.dev", "bob@feedbackme.dev", "charlie@feedbackme.dev"] as const;

export interface LockResult {
  email: string;
  outcome: "locked" | "already_locked" | "in_use";
  /** Những gì tài khoản đang đứng tên, khi `in_use`. */
  owns?: Record<string, number>;
}

/**
 * Khoá đăng nhập (không xoá tài khoản hay dữ liệu). Tài khoản đang đứng tên khoá học, lớp, đề thi hay ca thi thì để
 * nguyên và báo ra: khoá sẽ làm dở việc của người đang dùng, phải có người quyết định.
 */
export async function lockPublicDemoAccounts(db: PrismaClient): Promise<LockResult[]> {
  const users = await db.user.findMany({
    where: { email: { in: [...PUBLIC_DEMO_EMAILS] } },
    select: { id: true, email: true, signInLockedAt: true },
    orderBy: { email: "asc" },
  });
  const out: LockResult[] = [];
  for (const u of users) {
    if (u.signInLockedAt) {
      out.push({ email: u.email, outcome: "already_locked" });
      continue;
    }
    const counts = {
      courses: await db.courseInstructor.count({ where: { userId: u.id } }),
      classes: await db.courseSection.count({ where: { instructorId: u.id } }),
      exams: await db.exam.count({ where: { createdById: u.id } }),
      examSessions: await db.examSession.count({ where: { createdById: u.id } }),
      oralExams: await db.vanDapExam.count({ where: { createdById: u.id } }),
    };
    const owns = Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0));
    if (Object.keys(owns).length > 0) {
      out.push({ email: u.email, outcome: "in_use", owns });
      continue;
    }
    await db.user.update({ where: { id: u.id }, data: { signInLockedAt: new Date() } });
    out.push({ email: u.email, outcome: "locked" });
  }
  return out;
}
