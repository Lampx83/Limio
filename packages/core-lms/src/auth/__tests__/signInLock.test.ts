import { afterEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@feedbackme/db";
import { registerUser } from "../register";
import { loginCredentials } from "../login";
import { ResetError, requestPasswordReset, resetPassword } from "../reset";
import { loginOrLinkSso } from "../sso";
import { isSignInLocked } from "../signInLock";
import { issueToken } from "../tokens";

const BASE = "http://localhost:3000";
const PASSWORD = "password1234";

async function account(tag: string) {
  const email = `lock-${tag}-${Date.now()}-${Math.random()}@e.com`;
  const { userId } = await registerUser({ email, password: PASSWORD, displayName: tag }, BASE);
  return { userId, email };
}
const lock = (id: string) => prisma.user.update({ where: { id }, data: { signInLockedAt: new Date() } });

afterEach(() => vi.restoreAllMocks());

describe("khoá đăng nhập (User.signInLockedAt)", () => {
  it("đúng mật khẩu vẫn không vào được; mở khoá thì vào lại bằng mật khẩu cũ, dữ liệu còn nguyên", async () => {
    const a = await account("pw");
    expect(await loginCredentials({ email: a.email, password: PASSWORD })).toMatchObject({ id: a.userId });
    await lock(a.userId);
    expect(await isSignInLocked(a.userId)).toBe(true);
    expect(await loginCredentials({ email: a.email, password: PASSWORD })).toBeNull();
    await prisma.user.update({ where: { id: a.userId }, data: { signInLockedAt: null } });
    expect(await loginCredentials({ email: a.email, password: PASSWORD })).toMatchObject({ id: a.userId });
  });

  it("không lách được bằng đặt lại mật khẩu: không phát mã mới, mã cũ cũng hỏng", async () => {
    const a = await account("reset");
    const { raw } = await issueToken(a.userId, "password_reset");
    await lock(a.userId);
    await expect(resetPassword({ token: raw, newPassword: "moi-hoan-toan-1" })).rejects.toBeInstanceOf(ResetError);
    const before = await prisma.verificationToken.count({ where: { userId: a.userId } });
    await requestPasswordReset({ email: a.email }, BASE);
    expect(await prisma.verificationToken.count({ where: { userId: a.userId } })).toBe(before);
  });

  it("không lách được bằng SSO, dù đã liên kết từ trước hay chưa", async () => {
    const a = await account("sso");
    const sso = { provider: "google" as const, providerUserId: `g-${a.userId}`, email: a.email, name: "x", emailVerifiedByProvider: true };
    await lock(a.userId);
    expect(await loginOrLinkSso(sso)).toBeNull();
    expect(await prisma.authProvider.count({ where: { userId: a.userId, provider: "google" } })).toBe(0);
    await prisma.user.update({ where: { id: a.userId }, data: { signInLockedAt: null } });
    expect(await loginOrLinkSso(sso)).toMatchObject({ id: a.userId });
    await lock(a.userId);
    expect(await loginOrLinkSso(sso)).toBeNull();
  });
});
