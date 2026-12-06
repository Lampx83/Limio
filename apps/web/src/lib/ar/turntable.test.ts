import { describe, expect, it } from "vitest";
import { frameAfterDrag, frameUrls, stepFrame } from "./turntable";

describe("bộ xem 360°", () => {
  it("đặt địa chỉ khung hình đánh số hai chữ số", () => {
    expect(frameUrls("/ar/x", 3)).toEqual(["/ar/x/00.webp", "/ar/x/01.webp", "/ar/x/02.webp"]);
    expect(frameUrls("/ar/x", 1, "png")).toEqual(["/ar/x/00.png"]);
  });

  it("kéo đủ một vòng thì về đúng khung cũ; nửa vòng thì sang khung đối diện", () => {
    expect(frameAfterDrag(5, 300, 48, 300)).toBe(5);
    expect(frameAfterDrag(0, 150, 48, 300)).toBe(24);
    expect(frameAfterDrag(10, 0, 48, 300)).toBe(10);
  });

  it("kéo sang phải thì lùi số khung, sang trái thì tiến, và luôn vòng trong khoảng", () => {
    expect(frameAfterDrag(10, 6.25, 48, 300)).toBe(9);
    expect(frameAfterDrag(10, -6.25, 48, 300)).toBe(11);
    expect(frameAfterDrag(0, 6.25, 48, 300)).toBe(47);
    expect(frameAfterDrag(47, -6.25, 48, 300)).toBe(0);
    expect(frameAfterDrag(3, -9999, 48, 300)).toBeGreaterThanOrEqual(0);
    expect(frameAfterDrag(3, -9999, 48, 300)).toBeLessThan(48);
  });

  it("không có khung nào thì luôn là 0, không chia cho 0", () => {
    expect(frameAfterDrag(0, 100, 0, 300)).toBe(0);
    expect(stepFrame(0, 1, 0)).toBe(0);
  });

  it("bước từng khung vòng ở hai đầu", () => {
    expect(stepFrame(47, 1, 48)).toBe(0);
    expect(stepFrame(0, -1, 48)).toBe(47);
    expect(stepFrame(5, 1, 48)).toBe(6);
  });
});
