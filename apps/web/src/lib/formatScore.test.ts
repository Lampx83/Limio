import { describe, expect, it } from "vitest";
import { formatScore } from "./formatScore";

describe("formatScore", () => {
  it("bỏ đuôi số lẻ của phép cộng dấu phẩy động", () => {
    expect(formatScore(6.800000000000001)).toBe("6.8");
    expect(formatScore(9.399999999999999)).toBe("9.4");
    expect(formatScore(5.8999999999999995)).toBe("5.9");
  });
  it("giữ số nguyên và rút còn hai chữ số thập phân", () => {
    expect(formatScore(10)).toBe("10");
    expect(formatScore(0)).toBe("0");
    expect(formatScore(0.375)).toBe("0.38");
    expect(formatScore(3.3333333333)).toBe("3.33");
  });
});
