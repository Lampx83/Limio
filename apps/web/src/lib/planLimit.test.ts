import { describe, expect, it } from "vitest";
import { gameshowFullText, PLAN_LIMIT_LEARNER_TEXT, activityCap, snapshotActivityLimit, ACTIVITY_HARD_CAP, describePlanLimit, examSessionCapHint } from "./planLimit";

const base = { allowed: false, planKey: "free" } as const;

describe("describePlanLimit", () => {
  it("vấn đáp nguồn cá nhân", () => {
    expect(
      describePlanLimit({ ...base, key: "ai_oral.monthly_attempts", limit: 2, used: 2, source: "individual" }),
    ).toBe("Thầy/cô đã dùng 2/2 lượt vấn đáp AI của gói tháng này. Thầy/cô có thể nâng cấp gói ở trang Gói tài khoản.");
  });
  it("dung lượng định dạng vi-VN", () => {
    expect(describePlanLimit({ ...base, key: "storage.mb", limit: 2048, used: 2048, source: "individual" })).toContain(
      "Thầy/cô đã dùng 2.048/2.048 MB dung lượng của gói.",
    );
  });
  it("nguồn tổ chức: liên hệ quản trị viên, không có Nâng cấp", () => {
    const s = describePlanLimit({
      ...base,
      key: "ai_oral.monthly_attempts",
      limit: 125,
      used: 125,
      source: "organization",
      organizationName: "Khoa A",
    });
    expect(s).toContain("Thầy/cô liên hệ quản trị viên của Khoa A để nâng hạn mức.");
    expect(s).not.toContain("Nâng cấp");
    expect(s).not.toContain("nâng cấp");
  });
  it("số giáo viên của tổ chức", () => {
    expect(
      describePlanLimit({ ...base, key: "org.max_instructors", limit: 30, used: 30, source: "organization" }),
    ).toBe("Tổ chức đã có 30/30 giáo viên theo gói. Liên hệ Limio để nâng gói của tổ chức.");
  });
});

describe("PLAN_LIMIT_LEARNER_TEXT", () => {
  it("đúng câu và không lộ tên gói", () => {
    expect(PLAN_LIMIT_LEARNER_TEXT.activity).toBe("Hoạt động đã nhận đủ số lượt gửi.");
    expect(PLAN_LIMIT_LEARNER_TEXT.gameshow).toBe("Phòng đã đầy (tối đa {n} người).");
    expect(PLAN_LIMIT_LEARNER_TEXT.oral).toBe(
      "Buổi vấn đáp tạm thời chưa nhận thêm lượt. Em hãy báo giảng viên.",
    );
    for (const t of Object.values(PLAN_LIMIT_LEARNER_TEXT)) expect(t).not.toMatch(/gói|Free|Pro|giá/i);
  });
});

describe("gameshowFullText", () => {
  it("thay {n} bằng sức chứa", () => {
    expect(gameshowFullText(40)).toBe("Phòng đã đầy (tối đa 40 người).");
  });
  it("phòng chụp 40: người thứ 41 bị từ chối", () => {
    expect(41 >= activityCap(40, 300)).toBe(true);
    expect(40 >= activityCap(40, 300)).toBe(true);
    expect(39 >= activityCap(40, 300)).toBe(false);
  });
});

describe("activityCap", () => {
  it("min(giá trị chụp, trần cứng)", () => {
    expect(activityCap(null, 500)).toBe(500);
    expect(activityCap(100, 500)).toBe(100);
    expect(activityCap(900, 500)).toBe(500);
  });
});

describe("snapshotActivityLimit", () => {
  it("tầng gói tắt (null) ⇒ không chụp, vẫn dùng trần cứng khi gửi", () => {
    expect(snapshotActivityLimit(null, ACTIVITY_HARD_CAP.poll)).toBeNull();
    expect(activityCap(snapshotActivityLimit(null, 500), 500)).toBe(500);
    expect(activityCap(snapshotActivityLimit(null, 2000), 2000)).toBe(2000);
  });
  it("kẹp theo trần cứng", () => {
    expect(snapshotActivityLimit(100, 500)).toBe(100);
    expect(snapshotActivityLimit(900, 500)).toBe(500);
    expect(snapshotActivityLimit(5000, ACTIVITY_HARD_CAP.board)).toBe(2000);
  });
});

describe("examSessionCapHint", () => {
  it("định dạng vi-VN, xưng thầy/cô", () => {
    expect(examSessionCapHint(50)).toBe("Gói của thầy/cô cho tối đa 50 thí sinh mỗi ca.");
    expect(examSessionCapHint(1000)).toBe("Gói của thầy/cô cho tối đa 1.000 thí sinh mỗi ca.");
  });
});

import { planLimitAction } from "./planLimit";

describe("planLimitAction", () => {
  const body = (source: string) => ({
    error: "plan_limit_reached",
    details: { allowed: false, planKey: "free", key: "storage.mb", limit: 100, used: 100, source },
  });
  it("nguồn cá nhân ⇒ có upgradeHref", () => {
    expect(planLimitAction(body("individual"))?.upgradeHref).toBe("/me/goi");
  });
  it("nguồn tổ chức ⇒ không có upgradeHref", () => {
    const r = planLimitAction(body("organization"));
    expect(r?.message).toContain("quản trị viên");
    expect(r?.upgradeHref).toBeUndefined();
  });
  it("body khác ⇒ null", () => {
    expect(planLimitAction({ error: "other" })).toBeNull();
    expect(planLimitAction(null)).toBeNull();
  });
});
