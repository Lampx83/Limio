import { describe, expect, it } from "vitest";
import { Matrix4, Vector3 } from "three";
import { overlayCamera } from "./overlayCamera";
import { targetCorners } from "./geometry";

const [W, H, w, h] = [640, 480, 400, 225];
/** Ma trận chiếu kiểu mind-ar: tiêu cự `f` điểm ảnh, tâm ở giữa khung. */
const f = 600;
const projection = [(2 * f) / W, 0, 0, 0, 0, (2 * f) / H, 0, 0, 0, 0, -1.0002, -1, 0, 0, -20.002, 0];
/** Tranh đối diện máy ảnh, tâm tranh lệch (dx, dy), cách 700. */
const facing = (dx = 0, dy = 0) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, dx - w / 2, dy - h / 2, -700, 1];

const onScreen = (p: [number, number, number], world: number[]) => {
  const cam = overlayCamera(world, projection, w, h, 3.7, [0, 1, 0]);
  const v = new Vector3(...p).applyMatrix4(cam.view).applyMatrix4(cam.projection);
  return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H };
};

describe("overlayCamera (mô hình 3D đứng trên tranh)", () => {
  it("tâm mô hình nằm đúng giữa bức tranh, kể cả khi tranh lệch khỏi giữa khung", () => {
    for (const world of [facing(), facing(90, -40)]) {
      const q = targetCorners(world, projection, w, h, W, H);
      const at = onScreen([0, 1, 0], world);
      expect(at.x).toBeCloseTo((q[0].x + q[2].x) / 2, 3);
      expect(at.y).toBeCloseTo((q[0].y + q[2].y) / 2, 3);
    }
  });
  it("bề ngang mô hình bằng ba phần tư bề ngang tranh", () => {
    const q = targetCorners(facing(), projection, w, h, W, H);
    const wide = onScreen([3.7, 1, 0], facing()).x - onScreen([-3.7, 1, 0], facing()).x;
    expect(wide / (q[1].x - q[0].x)).toBeCloseTo(0.75, 2);
  });
  it("đầu ở trên, và phần trước của mô hình thấp hơn phần sau (nhìn chếch từ trên xuống)", () => {
    expect(onScreen([0, 2, 0], facing()).y).toBeLessThan(onScreen([0, 0, 0], facing()).y);
    expect(onScreen([0, 0, 1], facing()).y).toBeGreaterThan(onScreen([0, 0, -1], facing()).y);
  });
  it("nhìn chếch tranh cỡ nào thì vẫn thấy mô hình từ trên xuống 28°, không lộ gầm; chếch quá thì nó đứng thẳng trên trang", () => {
    const seenFrom = (tilt: number) => {
      // Tranh ngả ra sau `tilt` độ quanh tâm: như cầm máy nhìn chếch một cuốn sách nằm trên bàn.
      const world = new Matrix4().makeTranslation(0, 0, -700).multiply(new Matrix4().makeRotationX((-tilt * Math.PI) / 180)).multiply(new Matrix4().makeTranslation(-w / 2, -h / 2, 0));
      const { view } = overlayCamera(world.elements, projection, w, h, 3.7, [0, 1, 0]);
      const eye = new Vector3().applyMatrix4(view.clone().invert()).sub(new Vector3(0, 1, 0));
      return (Math.atan2(eye.y, Math.hypot(eye.x, eye.z)) * 180) / Math.PI;
    };
    for (const tilt of [0, 30, 45, 60]) expect(seenFrom(tilt)).toBeCloseTo(28, 3);
    expect(seenFrom(75)).toBeCloseTo(15, 3);
  });
  it("ma trận nhìn không mang độ phóng, để ánh sáng và bóng đúng", () => {
    const { view } = overlayCamera(facing(), projection, w, h, 3.7, [0, 1, 0]);
    expect(new Vector3().setFromMatrixScale(view).x).toBeCloseTo(1, 6);
  });
});
