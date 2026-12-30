import { prisma, type Prisma, type PrismaClient } from "@feedbackme/db";

/**
 * Luật của đề khi nó đang là đề kiểm tra đầu vào. Tách khỏi `service.ts` để tầng đề thi (`exam/*`) gọi được mà không tạo vòng import.
 */
type Db = PrismaClient | Prisma.TransactionClient;

export async function isPlacementExam(examId: string, db: Db = prisma): Promise<boolean> {
  return (await db.coursePlacement.findUnique({ where: { examId }, select: { id: true } })) !== null;
}

/**
 * Bắt đầu lượt mới sau khi đã nộp: đề đầu vào chỉ khi người dạy cho làm lại và chưa dùng lượt đó. Đề khác trả `null` (theo luật của chính nó).
 */
export async function placementRetakeAllowed(userId: string, examId: string, db: Db = prisma): Promise<boolean | null> {
  const placement = await db.coursePlacement.findUnique({ where: { examId }, select: { retakes: { where: { userId }, select: { grantedAt: true } } } });
  if (!placement) return null;
  const grant = placement.retakes[0];
  if (!grant) return false;
  return (await db.examAttempt.findFirst({ where: { examId, userId, startedAt: { gte: grant.grantedAt } }, select: { id: true } })) === null;
}
