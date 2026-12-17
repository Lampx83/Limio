import { describe, expect, it } from "vitest";
import { landingPathForRoles } from "./landing";

describe("landingPathForRoles", () => {
  it("không có vai đã chọn thì giữ cách cũ: Instructor trước, rồi Admin, rồi học viên", () => {
    expect(landingPathForRoles(["learner", "instructor"])).toBe("/instructor/dashboard");
    expect(landingPathForRoles(["admin"])).toBe("/admin/dashboard");
    expect(landingPathForRoles(["learner"])).toBe("/me/dashboard");
  });

  it("đã chọn Learner thì đăng nhập vào trang học viên, dù tài khoản cũng là Instructor", () => {
    expect(landingPathForRoles(["learner", "instructor"], "learner")).toBe("/me/dashboard");
  });

  it("vai đã chọn không còn thuộc tài khoản thì bỏ qua", () => {
    expect(landingPathForRoles(["learner", "instructor"], "admin")).toBe("/instructor/dashboard");
  });
});
