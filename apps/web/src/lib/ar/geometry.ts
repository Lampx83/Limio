/**
 * Hình học của trang AR (docs/tieu-chi/ar-sach.md): từ ma trận của bộ nhận diện tranh ra chỗ đặt phim trên màn hình.
 * Hàm thuần.
 */

export interface Point {
  x: number;
  y: number;
}
/** Trên-trái, trên-phải, dưới-phải, dưới-trái. */
export type Quad = [Point, Point, Point, Point];

/**
 * Bốn góc tranh tính theo điểm ảnh của khung camera. `world` và `projection` là ma trận 4×4 xếp theo cột như mind-ar
 * trả về; trong hệ đó y đi LÊN, nên góc trên-trái của tranh là (0, cao).
 */
export function targetCorners(
  world: ArrayLike<number>,
  projection: ArrayLike<number>,
  markerWidth: number,
  markerHeight: number,
  inputWidth: number,
  inputHeight: number,
): Quad {
  const mul = (m: ArrayLike<number>, v: number[]) => [0, 1, 2, 3].map((r) => m[r]! * v[0]! + m[r + 4]! * v[1]! + m[r + 8]! * v[2]! + m[r + 12]! * v[3]!);
  const corner = (x: number, y: number): Point => {
    const clip = mul(projection, mul(world, [x, y, 0, 1]));
    return { x: ((clip[0]! / clip[3]! + 1) / 2) * inputWidth, y: ((1 - clip[1]! / clip[3]!) / 2) * inputHeight };
  };
  return [corner(0, markerHeight), corner(markerWidth, markerHeight), corner(markerWidth, 0), corner(0, 0)];
}

/** Điểm của khung camera → điểm của ô hiển thị khi video phủ kín ô (`object-fit: cover`). */
export function coverPoint(p: Point, inputWidth: number, inputHeight: number, boxWidth: number, boxHeight: number): Point {
  const scale = Math.max(boxWidth / inputWidth, boxHeight / inputHeight);
  return { x: p.x * scale + (boxWidth - inputWidth * scale) / 2, y: p.y * scale + (boxHeight - inputHeight * scale) / 2 };
}

/**
 * `matrix3d(...)` đưa ô (0,0)-(width,height), gốc biến đổi ở góc trên-trái, vào đúng tứ giác. Tứ giác suy biến → null.
 */
export function quadMatrix3d(width: number, height: number, quad: Quad): string | null {
  const from: Point[] = [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }];
  // x' = (ax + by + c) / (gx + hy + 1), y' = (dx + ey + f) / (gx + hy + 1): 8 ẩn, 8 phương trình.
  const rows = from.flatMap((p, i) => {
    const q = quad[i]!;
    return [
      [p.x, p.y, 1, 0, 0, 0, -q.x * p.x, -q.x * p.y, q.x],
      [0, 0, 0, p.x, p.y, 1, -q.y * p.x, -q.y * p.y, q.y],
    ];
  });
  for (let col = 0; col < 8; col++) {
    let pivot = col;
    for (let r = col + 1; r < 8; r++) if (Math.abs(rows[r]![col]!) > Math.abs(rows[pivot]![col]!)) pivot = r;
    if (Math.abs(rows[pivot]![col]!) < 1e-9) return null;
    [rows[col], rows[pivot]] = [rows[pivot]!, rows[col]!];
    for (let r = 0; r < 8; r++) {
      if (r === col) continue;
      const k = rows[r]![col]! / rows[col]![col]!;
      for (let c = col; c < 9; c++) rows[r]![c]! -= k * rows[col]![c]!;
    }
  }
  const [a, b, c, d, e, f, g, h] = rows.map((r, i) => r[8]! / r[i]!) as [number, number, number, number, number, number, number, number];
  return `matrix3d(${[a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, 1].join(",")})`;
}
