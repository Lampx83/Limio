import { describe, expect, it } from "vitest";
import { coverPoint, quadMatrix3d, targetCorners, type Point } from "./geometry";

const IW = 640;
const IH = 480;
const F = IH / 2 / Math.tan((45 * Math.PI) / 180 / 2);
const MW = 400;
const MH = 225;

/** Tư thế bất kỳ của tranh trước camera: xoay quanh x, y rồi tịnh tiến (toạ độ tranh: gốc trên-trái, y xuống). */
function pose(rx: number, ry: number, t: [number, number, number]) {
  const [cx, sx, cy, sy] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry)];
  return [
    [cy, sy * sx, sy * cx, t[0]],
    [0, cx, -sx, t[1]],
    [-sy, cy * sx, cy * cx, t[2]],
  ];
}

// Hai ma trận dựng đúng như bộ nhận diện (mind-ar 1.2.5, controller._glModelViewMatrix và _glProjectionMatrix).
const worldMatrix = (m: number[][]) => [
  m[0]![0]!, -m[1]![0]!, -m[2]![0]!, 0,
  -m[0]![1]!, m[1]![1]!, m[2]![1]!, 0,
  -m[0]![2]!, m[1]![2]!, m[2]![2]!, 0,
  m[0]![1]! * MH + m[0]![3]!, -(m[1]![1]! * MH + m[1]![3]!), -(m[2]![1]! * MH + m[2]![3]!), 1,
];
const projection = (() => {
  const near = 10;
  const far = 100000;
  const p = [
    [(2 * F) / IW, 0, -((2 * (IW / 2)) / IW - 1), 0],
    [0, (2 * F) / IH, -((2 * (IH / 2)) / IH - 1), 0],
    [0, 0, -(far + near) / (far - near), (-2 * far * near) / (far - near)],
    [0, 0, -1, 0],
  ];
  return [0, 1, 2, 3].flatMap((c) => [0, 1, 2, 3].map((r) => p[r]![c]!));
})();

/** Chiếu pinhole trực tiếp, không qua hai ma trận trên: chuẩn để đối chiếu. */
function pinhole(m: number[][], x: number, y: number): Point {
  const c = m.map((row) => row[0]! * x + row[1]! * y + row[3]!);
  return { x: (F * c[0]!) / c[2]! + IW / 2, y: (F * c[1]!) / c[2]! + IH / 2 };
}
const close = (a: Point, b: Point) => {
  expect(a.x).toBeCloseTo(b.x, 6);
  expect(a.y).toBeCloseTo(b.y, 6);
};

describe("bốn góc tranh trên khung camera", () => {
  it("tranh nghiêng: góc trên-trái, trên-phải, dưới-phải, dưới-trái khớp phép chiếu pinhole", () => {
    const m = pose(0.35, -0.4, [-180, -90, 900]);
    const got = targetCorners(worldMatrix(m), projection, MW, MH, IW, IH);
    const want = [pinhole(m, 0, 0), pinhole(m, MW, 0), pinhole(m, MW, MH), pinhole(m, 0, MH)];
    got.forEach((p, i) => close(p, want[i]!));
  });
});

describe("khung camera phủ kín ô hiển thị (object-fit: cover)", () => {
  it("camera ngang trong ô dọc: phóng theo chiều cao, cắt đều hai bên", () => {
    close(coverPoint({ x: 320, y: 240 }, 640, 480, 360, 720), { x: 180, y: 360 });
    close(coverPoint({ x: 0, y: 0 }, 640, 480, 360, 720), { x: -300, y: 0 });
  });
});

function apply(css: string, p: Point): Point {
  const v = css.slice("matrix3d(".length, -1).split(",").map(Number);
  const w = v[3]! * p.x + v[7]! * p.y + v[15]!;
  return { x: (v[0]! * p.x + v[4]! * p.y + v[12]!) / w, y: (v[1]! * p.x + v[5]! * p.y + v[13]!) / w };
}

describe("matrix3d đặt phim đè lên tranh", () => {
  it("bốn góc của ô rơi đúng bốn góc của tứ giác", () => {
    const quad: [Point, Point, Point, Point] = [
      { x: 40, y: 60 },
      { x: 330, y: 85 },
      { x: 300, y: 290 },
      { x: 55, y: 250 },
    ];
    const css = quadMatrix3d(1000, 560, quad)!;
    expect(css.startsWith("matrix3d(")).toBe(true);
    [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 560 }, { x: 0, y: 560 }].forEach((p, i) => close(apply(css, p), quad[i]!));
  });

  it("tứ giác suy biến (ba điểm thẳng hàng) thì trả null thay vì ma trận rác", () => {
    const flat: [Point, Point, Point, Point] = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }, { x: 30, y: 0 }];
    expect(quadMatrix3d(100, 100, flat)).toBeNull();
  });
});
