import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique, findMany, upsert, auditCreate } = vi.hoisted(() => ({ findUnique: vi.fn(), findMany: vi.fn(), upsert: vi.fn(), auditCreate: vi.fn() }));
vi.mock("@feedbackme/db", () => ({ prisma: { siteSetting: { findUnique, findMany, upsert }, auditLog: { create: auditCreate } } }));

import { getActiveCourse, getActiveCourses, getTicked, setActiveCourse, setActiveCourses, setCourseRunning, setTicked } from "./activeCourse";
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

  const stored = (rows: Record<string, string>) => findUnique.mockImplementation(async ({ where }: { where: { key: string } }) => (where.key in rows ? { value: rows[where.key] } : null));

  it("máy hỏi thì nhận mọi giáo trình đang chạy, kèm món đã tích của từng giáo trình", async () => {
    stored({ "content-workers:active-courses": JSON.stringify(["hsk", "english-idioms"]) });
    findMany.mockImplementation(async ({ where }: { where: { key: { startsWith: string } } }) =>
      where.key.startsWith.includes(":hsk:") ? [{ key: "content-workers:tick:hsk:pictures", value: "1" }] : [],
    );
    const res = await GET();
    const body = await res.json();
    expect(body.courses).toEqual(["hsk", "english-idioms"]);
    expect(body.itemsByCourse.hsk).toEqual(["pictures"]);
    expect(body.itemsByCourse["english-idioms"]).toContain("film");
    expect(body.course).toBe("hsk");
    expect(body.items).toEqual(["pictures"]);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("máy cũ chỉ biết một khoá: khoá cũ vẫn đọc được khi chưa có danh sách", async () => {
    stored({ "content-workers:active-course": "hsk" });
    expect(await getActiveCourses()).toEqual(["hsk"]);
  });

  it("danh sách rỗng là tất cả đang nghỉ, không quay về mặc định", async () => {
    stored({ "content-workers:active-courses": "[]", "content-workers:active-course": "" });
    expect(await getActiveCourses()).toEqual([]);
    expect(await getActiveCourse()).toBe("");
    expect((await (await GET()).json()).courses).toEqual([]);
  });

  it("danh sách hỏng thì dùng khoá đơn, không sập", async () => {
    stored({ "content-workers:active-courses": "{không phải json", "content-workers:active-course": "hsk" });
    expect(await getActiveCourses()).toEqual(["hsk"]);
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

  it("lưu danh sách và ô tích; khoá đơn luôn bằng khoá đầu danh sách cho máy cũ", async () => {
    await setActiveCourses(["hsk", "english-idioms"], ["hsk", "english-idioms"]);
    await setTicked("hsk", "song", true);
    expect(upsert).toHaveBeenNthCalledWith(1, expect.objectContaining({ where: { key: "content-workers:active-courses" }, update: { value: '["hsk","english-idioms"]' } }));
    expect(upsert).toHaveBeenNthCalledWith(2, expect.objectContaining({ where: { key: "content-workers:active-course" }, update: { value: "hsk" } }));
    expect(upsert).toHaveBeenNthCalledWith(3, expect.objectContaining({ where: { key: "content-workers:tick:hsk:song" }, update: { value: "1" } }));
  });

  it("setActiveCourse đặt đúng một khoá", async () => {
    await setActiveCourse("hsk", ["hsk", "english-idioms"]);
    expect(upsert).toHaveBeenNthCalledWith(1, expect.objectContaining({ update: { value: '["hsk"]' } }));
  });

  it("không lưu mã lạ", async () => {
    await expect(setActiveCourse("toan", ["hsk"])).rejects.toThrow("toan");
    await expect(setActiveCourses(["hsk", "toan"], ["hsk"])).rejects.toThrow("toan");
    expect(upsert).not.toHaveBeenCalled();
  });

  it("«Chạy» thêm một khoá mà không đụng khoá đang chạy, và ghi nhật ký ai bấm", async () => {
    stored({ "content-workers:active-courses": '["english-idioms"]' });
    const after = await setCourseRunning("u1", "hsk", true, ["hsk", "english-idioms"]);
    expect(after).toEqual(["english-idioms", "hsk"]);
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { key: "content-workers:active-courses" }, update: { value: '["english-idioms","hsk"]' } }));
    expect(auditCreate).toHaveBeenCalledWith({
      data: { action: "course.machines.started", actorUserId: "u1", payload: { course: "hsk", before: ["english-idioms"], after: ["english-idioms", "hsk"] } },
    });
  });

  it("«Tạm nghỉ» chỉ bỏ khoá đó; khoá đứng đầu mới thành khoá đơn cho máy cũ", async () => {
    stored({ "content-workers:active-courses": '["english-idioms","hsk"]' });
    const after = await setCourseRunning("u1", "english-idioms", false, ["hsk", "english-idioms"]);
    expect(after).toEqual(["hsk"]);
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { key: "content-workers:active-course" }, update: { value: "hsk" } }));
    expect(auditCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "course.machines.stopped" }) }));
  });

  it("bấm đúng trạng thái đang có thì không ghi gì", async () => {
    stored({ "content-workers:active-courses": '["hsk"]' });
    expect(await setCourseRunning("u1", "hsk", true, ["hsk"])).toEqual(["hsk"]);
    expect(await setCourseRunning("u1", "english-idioms", false, ["hsk", "english-idioms"])).toEqual(["hsk"]);
    expect(upsert).not.toHaveBeenCalled();
    expect(auditCreate).not.toHaveBeenCalled();
  });

  it("tắt khoá cuối cùng thì danh sách rỗng, khoá đơn rỗng", async () => {
    stored({ "content-workers:active-courses": '["hsk"]' });
    expect(await setCourseRunning("u1", "hsk", false, ["hsk"])).toEqual([]);
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { key: "content-workers:active-course" }, update: { value: "" } }));
  });

  it("«Chạy» mã lạ thì không đổi và không ghi nhật ký", async () => {
    stored({ "content-workers:active-courses": '["hsk"]' });
    await expect(setCourseRunning("u1", "toan", true, ["hsk"])).rejects.toThrow("toan");
    expect(upsert).not.toHaveBeenCalled();
    expect(auditCreate).not.toHaveBeenCalled();
  });
});
