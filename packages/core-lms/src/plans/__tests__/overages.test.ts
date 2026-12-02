import { describe, it, expect } from "vitest";
import { prisma } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import { emitEvent } from "../../learning/events";
import { listTrialOverages } from "../admin";
import { makeUser } from "./planFixtures";

let seq = 0;

function payload(used: number, enforced: boolean, metric = "storage.mb") {
  return { metric, limit: 100, used, planKey: "trial", source: "individual", enforced };
}

async function emit(userId: string, p: ReturnType<typeof payload>) {
  seq += 1;
  await emitEvent(userId, LearningEventType.PlanLimitReached, p, {
    eventKey: `ovg-test:${userId}:${p.metric}:${seq}:${Date.now()}`,
  });
}

describe("listTrialOverages", () => {
  it("gộp theo (người, khoá), lấy used lớn nhất", async () => {
    const u = await makeUser("ovg");
    await emit(u, payload(120, false));
    await emit(u, payload(150, false));
    const rows = (await listTrialOverages()).filter((r) => r.userId === u);
    expect(rows).toHaveLength(1);
    expect(rows[0]!).toMatchObject({ key: "storage.mb", used: 150, referenceLimit: 100 });
    expect(rows[0]!.email).toContain("@");
    expect(rows[0]!.lastAt).toBeInstanceOf(Date);
  });

  it("bỏ sự kiện enforced: true", async () => {
    const u = await makeUser("ovg");
    await emit(u, payload(120, true));
    expect((await listTrialOverages()).filter((r) => r.userId === u)).toHaveLength(0);
  });

  it("bỏ sự kiện cũ hơn sinceDays", async () => {
    const u = await makeUser("ovg");
    seq += 1;
    await prisma.learningEvent.create({
      data: {
        userId: u,
        eventType: LearningEventType.PlanLimitReached,
        payload: payload(120, false),
        eventKey: `ovg-old:${u}:${seq}`,
        occurredAt: new Date(Date.now() - 40 * 86400_000),
      },
    });
    expect((await listTrialOverages()).filter((r) => r.userId === u)).toHaveLength(0);
    expect((await listTrialOverages({ sinceDays: 60 })).filter((r) => r.userId === u)).toHaveLength(1);
  });
});
