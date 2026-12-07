import { describe, expect, it } from "vitest";
import { model3dById, models3dOf, withSpin } from "./models3d";
import type { ArCard } from "./cards";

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

describe("withSpin (soi tranh ra nhân vật xoay)", () => {
  const cards: (ArCard | null)[] = [{ itemId: "1", term: "Couch Potato", meaning: "m" }, { itemId: "2", term: "lend a hand", meaning: "m" }, null];
  it("gắn nhân vật vào thẻ cùng tên (không phân biệt hoa thường), thẻ khác giữ nguyên", () => {
    const out = withSpin(cards, models3dOf("english-idioms"), "/b");
    expect(out[0]?.spin).toEqual({ base: "/b/ar/english-idioms/3d/potato", frames: 48, ext: "webp" });
    expect(out[1]).toBe(cards[1]);
    expect(out[2]).toBeNull();
    expect(cards[0]?.spin).toBeUndefined();
  });
});
