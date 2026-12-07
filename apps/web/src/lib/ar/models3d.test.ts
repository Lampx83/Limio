import { describe, expect, it } from "vitest";
import { model3dById, models3dOf } from "./models3d";

describe("model3dById (link riêng /3d/<khoá>/<mã>)", () => {
  it("tìm đúng nhân vật theo mã", () => {
    expect(model3dById("english-idioms", "couch-potato")?.term).toBe("couch potato");
    expect(model3dById("english-idioms", "claire-boss")?.term).toBe("Claire");
  });
  it("mã lạ hoặc khoá lạ thì null (trang trả 404)", () => {
    expect(model3dById("english-idioms", "khong-co")).toBeNull();
    expect(model3dById("khoa-la", "couch-potato")).toBeNull();
  });
  it("mọi nhân vật của khoá có mã riêng, không trùng nhau", () => {
    const ids = models3dOf("english-idioms").map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
