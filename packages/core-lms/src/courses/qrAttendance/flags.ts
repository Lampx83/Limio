/**
 * Nhãn "nên kiểm tra" của một buổi. Chỉ để giảng viên gọi kiểm tra: không lượt nào bị tự phạt vì có nhãn.
 */
import type { DbClient } from "../../auth/tokens";

export type QrFlag = "shared_device_attempt" | "other_persons_device" | "new_device";

const ORDER: QrFlag[] = ["shared_device_attempt", "other_persons_device", "new_device"];

export async function computeQrFlags(meetingId: string, db: DbClient): Promise<Map<string, QrFlag[]>> {
  const [attempts, blocks] = await Promise.all([
    db.qrAttendanceAttempt.findMany({ where: { session: { meetingId } }, select: { userId: true, deviceHash: true, startedAt: true } }),
    db.qrAttendanceDeviceBlock.findMany({ where: { session: { meetingId } }, select: { userId: true, ownerUserId: true } }),
  ]);
  // Lịch sử là các lượt ĐẠT của những người và những máy xuất hiện ở buổi này, ở bất kỳ buổi nào trước đó.
  const history =
    attempts.length === 0
      ? []
      : await db.qrAttendanceAttempt.findMany({
          where: { passed: true, OR: [{ userId: { in: attempts.map((a) => a.userId) } }, { deviceHash: { in: attempts.map((a) => a.deviceHash) } }] },
          select: { userId: true, deviceHash: true, startedAt: true },
        });

  const found = new Map<string, Set<QrFlag>>();
  const add = (userId: string, flag: QrFlag) => found.set(userId, (found.get(userId) ?? new Set<QrFlag>()).add(flag));
  for (const b of blocks) {
    add(b.userId, "shared_device_attempt");
    add(b.ownerUserId, "shared_device_attempt");
  }
  for (const a of attempts) {
    const before = history.filter((h) => h.startedAt < a.startedAt);
    if (before.some((h) => h.deviceHash === a.deviceHash && h.userId !== a.userId)) add(a.userId, "other_persons_device");
    const mine = before.filter((h) => h.userId === a.userId);
    if (mine.length > 0 && !mine.some((h) => h.deviceHash === a.deviceHash)) add(a.userId, "new_device");
  }
  return new Map([...found].map(([userId, flags]) => [userId, ORDER.filter((f) => flags.has(f))]));
}
