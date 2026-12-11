import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique, upsert } = vi.hoisted(() => ({ findUnique: vi.fn(), upsert: vi.fn() }));
vi.mock("@feedbackme/db", () => ({ prisma: { siteSetting: { findUnique, upsert } } }));

import { getActiveCourse, setActiveCourse } from "./activeCourse";
import { GET } from "@/app/api/ops/dang-lam/route";

describe("giáo trình máy đang làm", () => {
  beforeEach(() => {
    findUnique.mockReset();
    upsert.mockReset();
  });

  it("chưa chọn lần nào thì là English Idioms", async () => {
    findUnique.mockResolvedValue(null);
    expect(await getActiveCourse()).toBe("english-idioms");
  });

  it("máy hỏi thì nhận đúng giáo trình admin đã chọn", async () => {
    findUnique.mockResolvedValue({ value: "hsk" });
    const res = await GET();
    expect(await res.json()).toEqual({ course: "hsk" });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("lưu giáo trình có trong danh sách", async () => {
    await setActiveCourse("hsk", ["hsk", "english-idioms"]);
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { value: "hsk" } }));
  });

  it("không lưu mã lạ", async () => {
    await expect(setActiveCourse("toan", ["hsk"])).rejects.toThrow("toan");
    expect(upsert).not.toHaveBeenCalled();
  });
});
