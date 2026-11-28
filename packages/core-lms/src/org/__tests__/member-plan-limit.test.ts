import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prisma } from "@feedbackme/db";
import { RoleName } from "@feedbackme/shared-types";
import { PlanLimitError } from "../../plans/quota";
import { addOrgMember, assignUserOrganization } from "../members";
import { importOrgMembers } from "../member-import";
import { setOrgMemberCenterTeacher } from "../centerTeacher";
import { grantRole } from "../../auth/roles";
import { makeOrg, makeTeacher, makeUser, seedFlagsAndPlans } from "../../plans/__tests__/planFixtures";

const HOUR = 3600_000;
const BASE = "http://localhost:3000";

async function subscribeOrg(organizationId: string, planKey = "org_khoa") {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { key: planKey } });
  await prisma.subscription.create({
    data: {
      planId: plan.id,
      organizationId,
      source: "admin",
      startsAt: new Date(Date.now() - HOUR),
      endsAt: new Date("2099-01-01T00:00:00.000Z"),
    },
  });
}

async function emailOf(userId: string) {
  return (await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } })).email;
}

/** Tổ chức có gói giới hạn 1 giảng viên, đã có 1 giảng viên; trả thêm OrgAdmin. */
async function fullOrg(kind: "school" | "center" = "school") {
  const org = await makeOrg("khoa");
  if (kind === "center") await prisma.organization.update({ where: { id: org.id }, data: { kind: "center" } });
  await prisma.plan.update({ where: { key: "org_khoa" }, data: { entitlements: { "org.max_instructors": 1 } } });
  await subscribeOrg(org.id);
  const orgAdmin = await makeUser("oa");
  await prisma.organizationAdmin.create({ data: { organizationId: org.id, userId: orgAdmin } });
  const inside = await makeTeacher("inside");
  await prisma.user.update({ where: { id: inside }, data: { organizationId: org.id } });
  return { org, orgAdmin, inside };
}

const oldEnv = process.env.PLANS_ENABLED;
beforeEach(async () => {
  process.env.PLANS_ENABLED = "1";
  await prisma.organization.deleteMany();
  await seedFlagsAndPlans();
});
afterEach(() => {
  if (oldEnv === undefined) delete process.env.PLANS_ENABLED;
  else process.env.PLANS_ENABLED = oldEnv;
});

describe("hạn mức số giáo viên của tổ chức", () => {
  it("addOrgMember: giảng viên ngoài bị từ chối khi tổ chức đủ; học viên vẫn được", async () => {
    const { org, orgAdmin } = await fullOrg();
    const outsider = await makeTeacher("out");
    await expect(
      addOrgMember(orgAdmin, org.id, { email: await emailOf(outsider), baseUrl: BASE }),
    ).rejects.toBeInstanceOf(PlanLimitError);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: outsider } })).organizationId).toBeNull();
    const ev = await prisma.learningEvent.findMany({ where: { userId: orgAdmin, eventType: "plan.limit.reached" } });
    expect(ev).toHaveLength(1);

    const learner = await makeUser("hv");
    await addOrgMember(orgAdmin, org.id, { email: await emailOf(learner), baseUrl: BASE });
    const created = await addOrgMember(orgAdmin, org.id, { email: `moi-${Date.now()}@e.com`, baseUrl: BASE });
    expect(created.created).toBe(true);
  });

  it("tổ chức không gói hoặc tắt tầng gói ⇒ được", async () => {
    const free = await makeOrg("tudo");
    const oa = await makeUser("oa");
    await prisma.organizationAdmin.create({ data: { organizationId: free.id, userId: oa } });
    const t1 = await makeTeacher("t1");
    await addOrgMember(oa, free.id, { email: await emailOf(t1), baseUrl: BASE });

    const { org, orgAdmin } = await fullOrg();
    process.env.PLANS_ENABLED = "";
    const t2 = await makeTeacher("t2");
    await addOrgMember(orgAdmin, org.id, { email: await emailOf(t2), baseUrl: BASE });
  });

  it("nhập hàng loạt: còn 1 chỗ ⇒ dòng 1 attached, dòng 2 failed plan_limit_reached", async () => {
    const org = await makeOrg("khoa");
    await prisma.plan.update({ where: { key: "org_khoa" }, data: { entitlements: { "org.max_instructors": 1 } } });
    await subscribeOrg(org.id);
    const oa = await makeUser("oa");
    await prisma.organizationAdmin.create({ data: { organizationId: org.id, userId: oa } });
    const a = await makeTeacher("a");
    const b = await makeTeacher("b");
    const res = await importOrgMembers(
      oa,
      org.id,
      [
        { line: 1, email: await emailOf(a), displayName: "a" },
        { line: 2, email: await emailOf(b), displayName: "b" },
      ],
      { baseUrl: BASE },
    );
    expect(res.results.map((r) => [r.line, r.outcome, r.reason])).toEqual([
      [1, "attached", undefined],
      [2, "failed", "plan_limit_reached"],
    ]);
  });

  it("assignUserOrganization (admin nền tảng) bị chặn như nhau", async () => {
    const { org } = await fullOrg();
    const admin = await makeUser("pa");
    await grantRole(admin, { targetUserId: admin, roleName: RoleName.Admin });
    const outsider = await makeTeacher("out");
    await expect(assignUserOrganization(admin, outsider, org.id)).rejects.toBeInstanceOf(PlanLimitError);
    const learner = await makeUser("hv");
    await assignUserOrganization(admin, learner, org.id);
  });

  it("setOrgMemberCenterTeacher: bật cho học viên bị chặn; người đã là giảng viên thì không đếm thêm", async () => {
    const { org, orgAdmin, inside } = await fullOrg("center");
    const learner = await makeUser("hv");
    await prisma.user.update({ where: { id: learner }, data: { organizationId: org.id } });
    await expect(setOrgMemberCenterTeacher(orgAdmin, org.id, learner, true)).rejects.toBeInstanceOf(PlanLimitError);
    await setOrgMemberCenterTeacher(orgAdmin, org.id, inside, true);
  });

  it("grantRole: cấp vai giảng dạy cho người thuộc tổ chức đủ chỗ bị chặn; vai thứ hai thì không", async () => {
    const { org, inside } = await fullOrg();
    const learner = await makeUser("hv");
    await prisma.user.update({ where: { id: learner }, data: { organizationId: org.id } });
    await expect(
      grantRole(inside, { targetUserId: learner, roleName: RoleName.Instructor }),
    ).rejects.toBeInstanceOf(PlanLimitError);
    // người đã là giảng viên được cấp thêm vai kia
    await grantRole(inside, { targetUserId: inside, roleName: RoleName.CenterTeacher });
    // người không thuộc tổ chức nào không bị kiểm
    const solo = await makeUser("solo");
    await grantRole(inside, { targetUserId: solo, roleName: RoleName.Instructor });
  });
});
