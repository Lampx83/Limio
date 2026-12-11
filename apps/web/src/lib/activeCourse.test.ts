import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique, findMany, upsert, auditCreate } = vi.hoisted(() => ({ findUnique: vi.fn(), findMany: vi.fn(), upsert: vi.fn(), auditCreate: vi.fn() }));
vi.mock("@feedbackme/db", () => ({ prisma: { siteSetting: { findUnique, findMany, upsert }, auditLog: { create: auditCreate } } }));

import { getActiveCourse, getTicked, setActiveCourse, setTicked, switchActiveCourse } from "./activeCourse";
import { GET } from "@/app/api/ops/dang-lam/route";

describe("giáo trình máy đang làm", () => {
  beforeEach(() => {
    findUnique.mockReset();
    findMany.mockReset().mockResolvedValue([]);
    upsert.mockReset();
    auditCreate.mockReset();
  });

  it("chưa chọn lần nào thì là English Idioms", async () => {
    findUnique.mockResolvedValue(null);
    expect(await getActiveCourse()).toBe("english-idioms");
  });

  it("máy hỏi thì nhận giáo trình admin chọn và các món đã tích", async () => {
    findUnique.mockResolvedValue({ value: "hsk" });
    findMany.mockResolvedValue([{ key: "content-workers:tick:hsk:pictures", value: "1" }]);
    const res = await GET();
    expect(await res.json()).toEqual({ course: "hsk", items: ["pictures"] });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("giáo trình chưa ai tích thì không có món nào, trừ danh sách tích sẵn của English Idioms", async () => {
    expect(await getTicked("hsk")).toEqual([]);
    expect(await getTicked("english-idioms")).toContain("film");
    expect(await getTicked("english-idioms")).not.toContain("ar");
    for (const item of ["introvideo", "poster", "social", "flyer"]) expect(await getTicked("english-idioms")).not.toContain(item);
  });

  it("bỏ tích thắng danh sách tích sẵn", async () => {
    findMany.mockResolvedValue([{ key: "content-workers:tick:english-idioms:film", value: "0" }]);
    expect(await getTicked("english-idioms")).not.toContain("film");
  });

  it("lưu giáo trình và ô tích", async () => {
    await setActiveCourse("hsk", ["hsk", "english-idioms"]);
    await setTicked("hsk", "song", true);
    expect(upsert).toHaveBeenNthCalledWith(1, expect.objectContaining({ update: { value: "hsk" } }));
    expect(upsert).toHaveBeenNthCalledWith(2, expect.objectContaining({ where: { key: "content-workers:tick:hsk:song" }, update: { value: "1" } }));
  });

  it("không lưu mã lạ", async () => {
    await expect(setActiveCourse("toan", ["hsk"])).rejects.toThrow("toan");
    expect(upsert).not.toHaveBeenCalled();
  });

  it("«Chạy» đổi giáo trình và ghi nhật ký ai đổi từ đâu sang đâu", async () => {
    findUnique.mockResolvedValue({ value: "english-idioms" });
    await switchActiveCourse("u1", "hsk", ["hsk", "english-idioms"]);
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { value: "hsk" } }));
    expect(auditCreate).toHaveBeenCalledWith({ data: { action: "course.machines.switched", actorUserId: "u1", payload: { from: "english-idioms", to: "hsk" } } });
  });

  it("«Chạy» giáo trình đang làm rồi thì không ghi nhật ký thừa", async () => {
    findUnique.mockResolvedValue({ value: "hsk" });
    await switchActiveCourse("u1", "hsk", ["hsk"]);
    expect(auditCreate).not.toHaveBeenCalled();
  });

  it("«Chạy» mã lạ thì không đổi và không ghi nhật ký", async () => {
    findUnique.mockResolvedValue({ value: "hsk" });
    await expect(switchActiveCourse("u1", "toan", ["hsk"])).rejects.toThrow("toan");
    expect(upsert).not.toHaveBeenCalled();
    expect(auditCreate).not.toHaveBeenCalled();
  });
});
