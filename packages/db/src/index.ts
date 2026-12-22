import { PrismaClient } from "./generated/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Prisma bỏ giao dịch sau 5 giây. Trang web giữ mức đó để không chiếm kết nối; máy sản xuất ghi ngầm, không ai ngồi chờ, nên
 * docker-compose.prod.yml đặt PRISMA_TX_TIMEOUT_MS dài hơn: lúc deploy, ổ đĩa của máy chủ bận và một lần ghi có thể quá 5 giây.
 */
export function transactionOptions(): { timeout: number; maxWait: number } | undefined {
  const timeout = Number(process.env.PRISMA_TX_TIMEOUT_MS);
  return timeout > 0 ? { timeout, maxWait: 10_000 } : undefined;
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    transactionOptions: transactionOptions(),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export * from "./generated/client";
