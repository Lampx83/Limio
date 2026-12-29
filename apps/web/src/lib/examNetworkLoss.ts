export type NetworkLoss = { offlineSec: number; lostAt: string };

/**
 * Báo sự cố mất mạng trong phòng thi. Lúc trình duyệt bắn sự kiện `offline` thì không gửi được gì, nên chỉ ghi nhớ
 * giờ mất; có mạng lại mới gửi. Gửi hỏng thì giữ để lần có mạng sau gửi tiếp.
 */
export function createNetworkLossReporter(send: (loss: NetworkLoss) => Promise<boolean>, now: () => number = Date.now) {
  let lostAt: number | null = null;
  let queue: NetworkLoss[] = [];
  return {
    lost() {
      lostAt ??= now();
    },
    async restored() {
      if (lostAt !== null) {
        queue.push({ offlineSec: Math.round((now() - lostAt) / 1000), lostAt: new Date(lostAt).toISOString() });
        lostAt = null;
      }
      const batch = queue;
      queue = [];
      for (const loss of batch) if (!(await send(loss))) queue.push(loss);
    },
  };
}
