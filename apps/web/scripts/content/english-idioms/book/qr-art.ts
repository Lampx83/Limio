/**
 * Mã QR vẽ kiểu sách (thầy 08/12/2026: «Mã qr trong flip book hơi xấu, ko nghệ thuật lắm, có thêm lựa chọn nào ko»).
 * Lấy ma trận điểm từ QRCodeSVG rồi vẽ lại: chấm tròn, mắt bo góc, có thể có chân dung Rosie ở giữa. Mã vẫn phải quét được:
 * điểm luôn sẫm trên nền sáng, chừa lề, mức sửa lỗi H khi che giữa (mỗi kiểu đều kiểm bằng máy đọc mã trước khi dùng).
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QRCodeSVG } from "qrcode.react";

export type QrStyle = "plain" | "dots" | "rounded" | "seal";

/** Ma trận điểm: true = điểm sẫm. Đọc từ các đoạn `M x y h n v1 H x z` mà QRCodeSVG vẽ. */
export function qrMatrix(value: string, level: "M" | "H" = "M"): boolean[][] {
  const svg = renderToStaticMarkup(createElement(QRCodeSVG, { value, level, marginSize: 0, size: 100 }));
  const n = Number(/viewBox="0 0 (\d+) /.exec(svg)![1]);
  const grid = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const dark = /<path fill="#000000" d="([^"]+)"/.exec(svg)![1];
  for (const m of dark.matchAll(/M(\d+)[ ,](\d+) ?h(\d+)/g)) {
    const [x, y, w] = [Number(m[1]), Number(m[2]), Number(m[3])];
    for (let i = 0; i < w; i++) grid[y]![x + i] = true;
  }
  return grid;
}

const INK = "#14332F";
const GOLD = "#B08A3E";
const PAPER = "#FFFDF6";

/** Ba mắt định vị (7×7 ở ba góc) vẽ riêng, nên bỏ qua khi vẽ điểm thường. */
const inEye = (x: number, y: number, n: number) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);

// Mắt định vị giữ vuông: thử 08/12/2026, bo tròn mắt (hay vẽ mắt hình tròn) thì máy đọc mã OpenCV trượt ở cỡ in 22 mm.
function eye(x: number, y: number, style: QrStyle) {
  return `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" fill="none" stroke="${INK}" stroke-width="1"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="${style === "seal" ? GOLD : INK}"/>`;
}

/**
 * SVG mã QR theo kiểu `style`. `center`: ảnh tròn ở giữa (chỉ kiểu seal), đường dẫn tương đối tới thư mục sách.
 * Lề 2 ô như bản cũ; nền giấy kem thay nền trắng.
 */
export function artQr(value: string, style: QrStyle, center = "assets/rosie.jpg"): string {
  const seal = style === "seal";
  const grid = qrMatrix(value, seal ? "H" : "M");
  const n = grid.length;
  const pad = 2;
  const size = n + pad * 2;
  // giữa mã để trống cho chân dung: khoảng 22% cạnh, mức H chịu được tới khoảng 30% hỏng
  const hole = seal ? Math.round(n * 0.22) | 1 : 0;
  const lo = (n - hole) / 2;
  const inHole = (x: number, y: number) => seal && x >= lo - 0.5 && x < lo + hole + 0.5 && y >= lo - 0.5 && y < lo + hole + 0.5;
  const cells: string[] = [];
  grid.forEach((row, y) =>
    row.forEach((on, x) => {
      if (!on || inEye(x, y, n) || inHole(x, y)) return;
      if (style === "plain") cells.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
      else if (style === "rounded") cells.push(`<rect x="${x + 0.06}" y="${y + 0.06}" width="0.88" height="0.88" rx="0.32"/>`);
      else cells.push(`<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.43"/>`);
    }),
  );
  const eyes = [eye(0, 0, style), eye(n - 7, 0, style), eye(0, n - 7, style)].join("");
  const plainEyes = style === "plain" ? grid.flatMap((row, y) => row.map((on, x) => (on && inEye(x, y, n) ? `<rect x="${x}" y="${y}" width="1" height="1"/>` : ""))).join("") : "";
  const middle = seal
    ? `<clipPath id="qrc"><circle cx="${n / 2}" cy="${n / 2}" r="${hole / 2 + 0.2}"/></clipPath><circle cx="${n / 2}" cy="${n / 2}" r="${hole / 2 + 0.55}" fill="${PAPER}" stroke="${GOLD}" stroke-width="0.35"/><image href="${center}" x="${lo - 0.2}" y="${lo - 0.2}" width="${hole + 0.4}" height="${hole + 0.4}" preserveAspectRatio="xMidYMid slice" clip-path="url(#qrc)"/>`
    : "";
  return `<svg viewBox="${-pad} ${-pad} ${size} ${size}" role="img" aria-label="QR code"><rect x="${-pad}" y="${-pad}" width="${size}" height="${size}" fill="${PAPER}"/><g fill="${INK}" shape-rendering="${style === "plain" ? "crispEdges" : "geometricPrecision"}">${cells.join("")}${plainEyes}</g>${style === "plain" ? "" : eyes}${middle}</svg>`;
}
