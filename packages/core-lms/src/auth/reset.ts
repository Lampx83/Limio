import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@feedbackme/db";
import {
  consumeToken,
  findValidToken,
  invalidateOutstandingTokens,
  issueToken,
  type DbClient,
} from "./tokens";
import { buildResetUrl } from "./email";
import { isSignInLocked } from "./signInLock";
import { sendTemplatedEmail } from "../email/templates";

export const ResetRequestInput = z.object({
  email: z.string().trim().toLowerCase().email(),
});

export const ResetInput = z.object({
  token: z.string().min(8),
  newPassword: z.string().min(8).max(128),
});

const BCRYPT_COST = 12;

/**
 * Always returns silently — never reveals whether the email exists.
 * If the email matches a user, mints a reset token and "sends" it.
 */
export async function requestPasswordReset(
  rawInput: unknown,
  baseUrl: string,
  db: DbClient = prisma,
): Promise<void> {
  const parsed = ResetRequestInput.safeParse(rawInput);
  if (!parsed.success) return;

  const user = await db.user.findUnique({
    where: { email: parsed.data.email },
    select: { id: true, email: true, displayName: true, organizationId: true, signInLockedAt: true },
  });
  if (!user || user.signInLockedAt) return;

  const issued = await issueToken(user.id, "password_reset", db);
  const url = buildResetUrl(baseUrl, issued.raw);
  await sendTemplatedEmail({
    key: "auth.password_reset",
    to: user.email,
    organizationId: user.organizationId,
    variables: { displayName: user.displayName, resetUrl: url },
  });
}

export class ResetError extends Error {
  constructor(public readonly code: "invalid_or_expired_token" | "validation_failed") {
    super(code);
  }
}

export async function resetPassword(
  rawInput: unknown,
  db: DbClient = prisma,
): Promise<{ userId: string; email: string }> {
  const parsed = ResetInput.safeParse(rawInput);
  if (!parsed.success) throw new ResetError("validation_failed");

  const token = await findValidToken(parsed.data.token, "password_reset", db);
  if (!token || (await isSignInLocked(token.userId, db))) throw new ResetError("invalid_or_expired_token");

  const won = await consumeToken(token.id, db);
  if (!won) throw new ResetError("invalid_or_expired_token");

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, BCRYPT_COST);
  const user = await db.user.update({
    where: { id: token.userId },
    data: { passwordHash },
    select: { id: true, email: true },
  });
  // Học viên được GV add thủ công (hoặc user SSO-only) chưa từng có
  // AuthProvider("password") — không tạo row này thì loginCredentials()
  // vẫn từ chối đăng nhập dù passwordHash đã đúng. Upsert theo unique key
  // (provider, providerUserId) để idempotent với user đã có sẵn provider này.
  await db.authProvider.upsert({
    where: { provider_providerUserId: { provider: "password", providerUserId: user.email } },
    create: { userId: user.id, provider: "password", providerUserId: user.email },
    update: {},
  });
  // Burn any other outstanding reset tokens for this user.
  await invalidateOutstandingTokens(token.userId, "password_reset", db);
  return { userId: user.id, email: user.email };
}
