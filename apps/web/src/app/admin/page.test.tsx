import { describe, expect, it, vi } from "vitest";

const redirect = vi.fn();
vi.mock("next/navigation", () => ({ redirect }));

describe("/admin", () => {
  it("chuyển thẳng tới bảng điều khiển", async () => {
    const { default: AdminIndexPage } = await import("./page");
    AdminIndexPage();
    expect(redirect).toHaveBeenCalledWith("/admin/dashboard");
  });
});
