import { describe, expect, it } from "vitest";
import type { PrismaClient } from "../generated/client";
import { PUBLIC_DEMO_EMAILS, lockPublicDemoAccounts } from "../publicDemoAccounts";

type U = { id: string; email: string; signInLockedAt: Date | null };

function fake(users: U[], owned: Partial<Record<string, Record<string, number>>> = {}) {
  const updates: { id: string; data: Record<string, unknown> }[] = [];
  const counter = (model: string, key: string) => ({
    count: async ({ where }: { where: Record<string, string> }) => owned[where[key]!]?.[model] ?? 0,
  });
  const db = {
    user: {
      findMany: async ({ where }: { where: { email: { in: string[] } } }) => users.filter((u) => where.email.in.includes(u.email)),
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        updates.push({ id: where.id, data });
      },
    },
    courseInstructor: counter("courseInstructor", "userId"),
    courseSection: counter("courseSection", "instructorId"),
    exam: counter("exam", "createdById"),
    examSession: counter("examSession", "createdById"),
    vanDapExam: counter("vanDapExam", "createdById"),
  };
  return { db: db as unknown as PrismaClient, updates };
}

const user = (email: string, signInLockedAt: Date | null = null): U => ({ id: email.split("@")[0]!, email, signInLockedAt });

describe("lockPublicDemoAccounts", () => {
  it("chỉ đặt mốc khoá, không đụng gì khác, và bỏ qua tài khoản ngoài danh sách", async () => {
    const { db, updates } = fake([...PUBLIC_DEMO_EMAILS.map((e) => user(e)), user("admin@feedbackme.dev"), user("that@neu.edu.vn")]);
    const r = await lockPublicDemoAccounts(db);
    expect(r.map((x) => x.outcome)).toEqual(["locked", "locked", "locked"]);
    expect(updates.map((u) => u.id)).toEqual(["alice", "bob", "charlie"]);
    for (const u of updates) expect(Object.keys(u.data)).toEqual(["signInLockedAt"]);
  });

  it.each(["courseInstructor", "courseSection", "exam", "examSession", "vanDapExam"])(
    "đang đứng tên %s thì để nguyên và báo ra",
    async (model) => {
      const { db, updates } = fake([user("alice@feedbackme.dev"), user("bob@feedbackme.dev")], { alice: { [model]: 2 } });
      const r = await lockPublicDemoAccounts(db);
      expect(r[0]).toMatchObject({ email: "alice@feedbackme.dev", outcome: "in_use" });
      expect(Object.values(r[0]!.owns!)).toEqual([2]);
      expect(updates.map((u) => u.id)).toEqual(["bob"]);
    },
  );

  it("chạy lại (mỗi lần deploy) không đổi mốc khoá cũ", async () => {
    const { db, updates } = fake([user("alice@feedbackme.dev", new Date("2026-12-29"))]);
    expect(await lockPublicDemoAccounts(db)).toEqual([{ email: "alice@feedbackme.dev", outcome: "already_locked" }]);
    expect(updates).toEqual([]);
  });
});
