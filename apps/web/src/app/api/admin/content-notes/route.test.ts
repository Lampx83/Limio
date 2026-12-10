import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ auth: vi.fn(), isAdmin: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: m.auth }));
vi.mock("@feedbackme/core-lms", () => ({ isAdmin: m.isAdmin }));
vi.mock("@feedbackme/db", () => ({
  prisma: { siteSetting: { findMany: m.findMany, findUnique: m.findUnique, create: m.create, update: m.update } },
}));

const url = "http://x/api/admin/content-notes";
const send = (method: "POST" | "PATCH", body: unknown) =>
  new Request(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const route = () => import("./route");

describe("góp ý trên từng ảnh, phim học liệu", () => {
  beforeEach(() => {
    Object.values(m).forEach((f) => f.mockReset());
    m.auth.mockResolvedValue({ user: { id: "u1", name: "Thầy Lâm" } });
    m.isAdmin.mockResolvedValue(true);
  });

  it("không phải quản trị thì không xem, không ghi được", async () => {
    m.isAdmin.mockResolvedValue(false);
    const { GET, POST, PATCH } = await route();
    expect((await GET(new Request(`${url}?course=english-idioms`))).status).toBe(403);
    expect((await POST(send("POST", {}))).status).toBe(403);
    expect((await PATCH(send("PATCH", {}))).status).toBe(403);
    expect(m.create).not.toHaveBeenCalled();
  });

  it("ghi góp ý kèm người ghi và vật được góp ý", async () => {
    const { POST } = await route();
    const res = await POST(send("POST", { course: "english-idioms", item: "bai606a:frame-den", label: "make a fortune · ảnh cảnh 1", text: " Thừa một người ", src: "m/f-bai606a-den.jpg" }));
    expect(res.status).toBe(200);
    const { key, value } = m.create.mock.calls[0]![0].data;
    expect(key).toMatch(/^content-note:english-idioms:[0-9a-f-]{36}$/);
    expect(JSON.parse(value)).toMatchObject({ item: "bai606a:frame-den", text: "Thừa một người", author: "Thầy Lâm", src: "m/f-bai606a-den.jpg", done: false });
  });

  it("góp ý rỗng, quá dài hoặc thiếu vật được góp ý thì từ chối", async () => {
    const { POST } = await route();
    for (const body of [
      { course: "english-idioms", item: "x", text: "  " },
      { course: "english-idioms", item: "x", text: "a".repeat(2001) },
      { course: "english-idioms", item: "", text: "ổn" },
      { course: "../x", item: "x", text: "ổn" },
    ]) {
      expect((await POST(send("POST", body))).status).toBe(400);
    }
    expect(m.create).not.toHaveBeenCalled();
  });

  it("danh sách xếp mới trước, bỏ qua dòng hỏng", async () => {
    const note = (at: string) => JSON.stringify({ item: "x", text: at, createdAt: at, done: false });
    m.findMany.mockResolvedValue([
      { key: "content-note:english-idioms:a", value: note("2026-12-09") },
      { key: "content-note:english-idioms:b", value: "hỏng" },
      { key: "content-note:english-idioms:c", value: note("2026-12-10") },
    ]);
    const { GET } = await route();
    const { notes } = await (await GET(new Request(`${url}?course=english-idioms`))).json();
    expect(notes.map((n: { id: string }) => n.id)).toEqual(["c", "a"]);
    expect(m.findMany).toHaveBeenCalledWith({ where: { key: { startsWith: "content-note:english-idioms:" } } });
  });

  it("đánh dấu đã xử lý chứ không xoá", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    m.findUnique.mockResolvedValue({ key: `content-note:english-idioms:${id}`, value: JSON.stringify({ item: "x", text: "a", done: false }) });
    const { PATCH } = await route();
    expect((await PATCH(send("PATCH", { course: "english-idioms", id, done: true }))).status).toBe(200);
    expect(JSON.parse(m.update.mock.calls[0]![0].data.value)).toMatchObject({ text: "a", done: true, doneBy: "Thầy Lâm" });
  });
});
