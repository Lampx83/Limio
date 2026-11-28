import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import {
  DEFAULT_MONTHLY_TOKENS_LEARNER,
  MONTHLY_TOKENS_LEARNER_KEY,
  resolveMonthlyAllowance,
  setPlanTokenAllowanceResolver,
} from "../aiTutor/tokenWallet";

async function makeUser(slug: string) {
  return prisma.user.create({
    data: { email: `pta-${slug}@e.com`, passwordHash: "x", displayName: slug },
  });
}

describe("resolveMonthlyAllowance theo gói", () => {
  afterEach(async () => {
    setPlanTokenAllowanceResolver(null);
    await prisma.siteSetting.deleteMany({ where: { key: MONTHLY_TOKENS_LEARNER_KEY } });
  });

  it("resolver trả số ⇒ dùng số đó", async () => {
    const u = await makeUser("num");
    setPlanTokenAllowanceResolver(async () => 300000);
    expect(await resolveMonthlyAllowance(u.id)).toBe(300000);
  });

  it("resolver trả null ⇒ SiteSetting", async () => {
    const u = await makeUser("null");
    await prisma.siteSetting.upsert({
      where: { key: MONTHLY_TOKENS_LEARNER_KEY },
      create: { key: MONTHLY_TOKENS_LEARNER_KEY, value: "4321" },
      update: { value: "4321" },
    });
    setPlanTokenAllowanceResolver(async () => null);
    expect(await resolveMonthlyAllowance(u.id)).toBe(4321);
  });

  it("resolver ném ⇒ SiteSetting", async () => {
    const u = await makeUser("throw");
    setPlanTokenAllowanceResolver(async () => {
      throw new Error("boom");
    });
    expect(await resolveMonthlyAllowance(u.id)).toBe(DEFAULT_MONTHLY_TOKENS_LEARNER);
  });

  it("gỡ resolver bằng null", async () => {
    const u = await makeUser("unset");
    setPlanTokenAllowanceResolver(async () => 300000);
    setPlanTokenAllowanceResolver(null);
    expect(await resolveMonthlyAllowance(u.id)).toBe(DEFAULT_MONTHLY_TOKENS_LEARNER);
  });
});
