import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import {
  resolveMonthlyAllowance,
  setPlanTokenAllowanceResolver,
} from "../aiTutor/tokenWallet";

// Không ghi/xoá SiteSetting dùng chung: các file test khác chạy song song đọc cùng khoá.
async function makeUser(slug: string) {
  return prisma.user.create({
    data: { email: `pta-${slug}@e.com`, passwordHash: "x", displayName: slug },
  });
}

async function baseline(userId: string) {
  setPlanTokenAllowanceResolver(null);
  return resolveMonthlyAllowance(userId);
}

describe("resolveMonthlyAllowance theo gói", () => {
  afterEach(() => {
    setPlanTokenAllowanceResolver(null);
  });

  it("resolver trả số ⇒ dùng số đó", async () => {
    const u = await makeUser("num");
    setPlanTokenAllowanceResolver(async () => 300000);
    expect(await resolveMonthlyAllowance(u.id)).toBe(300000);
  });

  it("resolver trả null ⇒ như khi không có resolver", async () => {
    const u = await makeUser("null");
    const base = await baseline(u.id);
    setPlanTokenAllowanceResolver(async () => null);
    expect(await resolveMonthlyAllowance(u.id)).toBe(base);
  });

  it("resolver ném ⇒ như khi không có resolver", async () => {
    const u = await makeUser("throw");
    const base = await baseline(u.id);
    setPlanTokenAllowanceResolver(async () => {
      throw new Error("boom");
    });
    expect(await resolveMonthlyAllowance(u.id)).toBe(base);
  });

  it("gỡ resolver bằng null", async () => {
    const u = await makeUser("unset");
    const base = await baseline(u.id);
    setPlanTokenAllowanceResolver(async () => base + 12345);
    setPlanTokenAllowanceResolver(null);
    expect(await resolveMonthlyAllowance(u.id)).toBe(base);
  });
});
