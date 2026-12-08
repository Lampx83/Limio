import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import { recordDubTake } from "../dub";
import { LearningError } from "../lessons";
import { enrollInCourse } from "../enroll";
import { createCourse, publishCourse } from "../../courses/courses";
import { registerUser } from "../../auth/register";

/** Lồng tiếng phim nhà Rosie: mỗi lượt xong một event, chỉ số đo, chỉ người đã ghi danh. */

const BASE = "http://localhost:3000";

async function setup(slug: string) {
  const owner = await registerUser({ email: `do-${slug}@e.com`, password: "password1234", displayName: "O" }, BASE);
  const learner = await registerUser({ email: `dl-${slug}@e.com`, password: "password1234", displayName: "L" }, BASE);
  const outsider = await registerUser({ email: `dx-${slug}@e.com`, password: "password1234", displayName: "X" }, BASE);
  const c = await createCourse(owner.userId, { title: slug, description: "x", slug: `dub-${slug}` });
  await publishCourse(owner.userId, c.courseId);
  await enrollInCourse(learner.userId, c.courseId);
  return { learnerId: learner.userId, outsiderId: outsider.userId, courseId: c.courseId };
}

const events = (userId: string) =>
  prisma.learningEvent.findMany({ where: { userId, eventType: LearningEventType.DubTakeCompleted } });

describe("recordDubTake", () => {
  it("ghi một event mỗi lượt, payload chỉ số đo, gắn courseId", async () => {
    const s = await setup("ok");
    await recordDubTake(s.learnerId, s.courseId, { film: "couch-potato", lines: 4, speakingSec: 15.04, take: 1 });
    await recordDubTake(s.learnerId, s.courseId, { film: "couch-potato", lines: 4, speakingSec: 15.04, take: 2 });
    const ev = await events(s.learnerId);
    expect(ev).toHaveLength(2);
    expect(ev[0]!.courseId).toBe(s.courseId);
    const takes = ev.map((e) => (e.payload as { take: number }).take).sort();
    expect(takes).toEqual([1, 2]);
    expect(ev[0]!.payload).toMatchObject({ film: "couch-potato", lines: 4, speakingSec: 15 });
    expect(Object.keys(ev[0]!.payload as object).sort()).toEqual(["film", "lines", "speakingSec", "take"]);
  });

  it("từ chối người chưa ghi danh", async () => {
    const s = await setup("out");
    await expect(
      recordDubTake(s.outsiderId, s.courseId, { film: "couch-potato", lines: 4, speakingSec: 10, take: 1 }),
    ).rejects.toMatchObject({ code: "not_enrolled" });
    expect(await events(s.outsiderId)).toHaveLength(0);
  });

  it("từ chối dữ liệu sai hình dạng", async () => {
    const s = await setup("bad");
    for (const bad of [
      { film: "../etc", lines: 4, speakingSec: 10, take: 1 },
      { film: "couch-potato", lines: 0, speakingSec: 10, take: 1 },
      { film: "couch-potato", lines: 4, speakingSec: -1, take: 1 },
      { film: "couch-potato", lines: 4, speakingSec: 10 },
    ]) {
      await expect(recordDubTake(s.learnerId, s.courseId, bad)).rejects.toBeInstanceOf(LearningError);
    }
    expect(await events(s.learnerId)).toHaveLength(0);
  });
});
