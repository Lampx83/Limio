import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

type Bridge = { dim: number; mark: number; mix: number };
const source = ["templates.js", "rosie.js"].map((f) => readFileSync(join(__dirname, f), "utf8")).join("\n");
const bridge = runInNewContext(`${source}\n;bridge`) as (t: number, at: number) => Bridge;

describe("phim nhà Rosie: nhịp chuyển giữa ba cảnh sau", () => {
  const at = 20;

  it("hình dịu xuống, tan sang cảnh mới dưới tên thành ngữ, rồi sáng lại trước khi nhân vật nói", () => {
    expect({ ...bridge(at - 0.6, at) }).toEqual({ dim: 0, mark: 0, mix: 0 });
    const mid = bridge(at + 0.4, at);
    expect(mid.dim, "dịu, không tắt đen").toBeGreaterThan(0.5);
    expect(mid.dim).toBeLessThan(0.7);
    expect(mid.mark).toBeGreaterThan(0.9);
    expect(mid.mix).toBeGreaterThan(0.3);
    expect(mid.mix).toBeLessThan(0.7);
    expect({ ...bridge(at + 1.5, at) }).toEqual({ dim: 0, mark: 0, mix: 1 });
  });

  it("êm: không khung nào nhảy gắt so với khung liền trước (24 hình/giây)", () => {
    for (let t = at - 1; t < at + 2; t += 1 / 24) {
      const a = bridge(t, at), b = bridge(t + 1 / 24, at);
      expect(Math.abs(b.dim - a.dim)).toBeLessThan(0.16);
      expect(Math.abs(b.mix - a.mix)).toBeLessThan(0.17);
      expect(Math.abs(b.mark - a.mark)).toBeLessThan(0.3);
    }
  });
});
