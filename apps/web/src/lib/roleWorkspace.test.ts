import { describe, expect, it } from "vitest";
import { isTeachingOnly, resolveActiveRole, savedRole, switchableRoles } from "./roleWorkspace";

describe("switchableRoles — giảng viên trung tâm vào không gian giảng viên (H10)", () => {
  it("center_teacher không có chế độ riêng: được tính là không gian 'instructor'", () => {
    expect(switchableRoles(["learner", "center_teacher"])).toEqual(["learner", "instructor"]);
  });

  it("đã là giảng viên thường thì không bị lặp", () => {
    expect(switchableRoles(["learner", "instructor", "center_teacher"])).toEqual(["learner", "instructor"]);
  });

  it("vai năng lực cộng thêm (researcher) vẫn bị bỏ; vai khác giữ nguyên thứ tự", () => {
    expect(switchableRoles(["learner", "admin", "researcher"])).toEqual(["learner", "admin"]);
  });

  it("không có center_teacher thì không đổi gì", () => {
    expect(switchableRoles(["learner", "instructor"])).toEqual(["learner", "instructor"]);
    expect(switchableRoles([])).toEqual([]);
  });
});

describe("isTeachingOnly — chỉ dạy, không soạn (H10)", () => {
  it("chỉ có center_teacher (kèm học viên) → chỉ dạy", () => {
    expect(isTeachingOnly(["learner", "center_teacher"])).toBe(true);
    expect(isTeachingOnly(["center_teacher"])).toBe(true);
  });

  it("có thêm giảng viên thường hoặc quản trị → không phải chỉ dạy", () => {
    expect(isTeachingOnly(["learner", "instructor", "center_teacher"])).toBe(false);
    expect(isTeachingOnly(["admin", "center_teacher"])).toBe(false);
  });

  it("không có center_teacher → không phải chỉ dạy", () => {
    expect(isTeachingOnly(["learner", "instructor"])).toBe(false);
    expect(isTeachingOnly([])).toBe(false);
  });
});

describe("resolveActiveRole — vai người dùng đã chọn phải được nhớ", () => {
  const roles = ["learner", "instructor"];

  it("cookie hợp lệ thắng", () => {
    expect(resolveActiveRole(roles, "learner", "instructor")).toBe("learner");
  });

  it("không có cookie (máy mới, hết 30 ngày) thì dùng vai đã lưu trong tài khoản, không rơi về Instructor", () => {
    expect(resolveActiveRole(roles, undefined, "learner")).toBe("learner");
  });

  it("cookie không thuộc tài khoản thì bỏ qua, dùng vai đã lưu", () => {
    expect(resolveActiveRole(roles, "admin", "learner")).toBe("learner");
  });

  it("vai đã lưu nay không còn được cấp thì rơi về thứ tự mặc định", () => {
    expect(resolveActiveRole(["learner", "instructor"], undefined, "admin")).toBe("instructor");
  });

  it("chưa chọn gì thì giữ thứ tự cũ admin > instructor > mentor > learner", () => {
    expect(resolveActiveRole(["learner", "instructor", "admin"], undefined, null)).toBe("admin");
    expect(resolveActiveRole(roles, undefined, null)).toBe("instructor");
    expect(resolveActiveRole([], undefined, null)).toBe("learner");
  });
});

describe("savedRole — chỉ trả vai người dùng thật sự đã chọn", () => {
  it("cookie, rồi tài khoản, rồi null", () => {
    expect(savedRole(["learner", "instructor"], "learner", "instructor")).toBe("learner");
    expect(savedRole(["learner", "instructor"], undefined, "learner")).toBe("learner");
    expect(savedRole(["learner", "instructor"], undefined, null)).toBeNull();
    expect(savedRole(["learner", "instructor"], "admin", "mentor")).toBeNull();
  });
});
