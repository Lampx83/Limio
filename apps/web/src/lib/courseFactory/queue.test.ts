import { describe, expect, it } from "vitest";
import { pickJob, planJobs, retryDelayMs, waitingOn, type QueueJob } from "./queue";

const now = new Date("2026-12-11T10:00:00Z");
let seq = 0;
const job = (item: string, target: string, over: Partial<QueueJob> = {}): QueueJob => ({
  id: `${item}:${target}`,
  item,
  target,
  status: "queued",
  notBefore: new Date(now.getTime() - 1000),
  createdAt: new Date(now.getTime() - 100_000 + seq++),
  ...over,
});

describe("planJobs", () => {
  it("món làm theo bài: mỗi bài một việc; món của cả khoá: đúng một việc", () => {
    expect(planJobs(["pictures", "landing"], ["l1", "l2"], "all")).toEqual([
      { item: "pictures", target: "l1" },
      { item: "pictures", target: "l2" },
      { item: "landing", target: "course" },
    ]);
  });

  it("làm thử: chỉ Bài 1, thêm món của cả khoá mà bài cần tới", () => {
    expect(planJobs(["film", "portraits", "landing"], ["l1", "l2"], "sample")).toEqual([
      { item: "film", target: "l1" },
      { item: "portraits", target: "course" },
    ]);
  });

  it("món máy không sinh được (không có trong bảng) thì bỏ qua", () => {
    expect(planJobs(["khong-co"], ["l1"], "all")).toEqual([]);
  });
});

describe("pickJob", () => {
  it("chỉ giao món được phép", () => {
    const jobs = [job("web", "l1"), job("song", "l1")];
    expect(pickJob([job("web", "l2"), job("exercises", "l3")], new Set(["exercises"]), now)?.item).toBe("exercises");
    expect(pickJob(jobs, new Set(), now)).toBeNull();
  });

  it("chưa xong bài đọc thì chưa giao tranh của bài đó, bài khác không bị chặn", () => {
    const jobs = [job("pictures", "l1"), job("web", "l1"), job("pictures", "l2")];
    expect(pickJob(jobs, new Set(["pictures"]), now)?.target).toBe("l2");
    expect(waitingOn(jobs[0]!, jobs)).toEqual(["web"]);
  });

  it("phim chờ chân dung nhân vật của cả khoá", () => {
    const jobs = [job("film", "l1"), job("portraits", "course")];
    expect(pickJob(jobs, new Set(["film"]), now)).toBeNull();
    expect(pickJob([jobs[0]!, { ...jobs[1]!, status: "done" }], new Set(["film"]), now)?.item).toBe("film");
  });

  it("việc vừa lỗi phải chờ tới giờ, việc đang làm không giao lại", () => {
    const later = job("web", "l1", { notBefore: new Date(now.getTime() + 60_000) });
    const busy = job("web", "l2", { status: "running" });
    expect(pickJob([later, busy], new Set(["web"]), now)).toBeNull();
  });
});

describe("retryDelayMs", () => {
  it("chờ lâu dần nhưng không quá một giờ, không bao giờ bỏ cuộc", () => {
    expect(retryDelayMs(1)).toBe(5 * 60_000);
    expect(retryDelayMs(3)).toBe(15 * 60_000);
    expect(retryDelayMs(1000)).toBe(60 * 60_000);
  });
});
