import { APP_TIMEZONE } from "@/lib/datetime";

/** Giao diện Giáng sinh — luật ngày và trang (docs/tieu-chi/giao-dien-giang-sinh.md). */
export const XMAS_THEME_KEY = "theme.xmas";
export const XMAS_MODES = ["auto", "on", "off"] as const;
export type XmasMode = (typeof XMAS_MODES)[number];

export function parseXmasMode(value: string | null | undefined): XmasMode {
  return XMAS_MODES.find((m) => m === value) ?? "auto";
}

/** 15/12 đến hết 01/01, theo giờ Việt Nam. */
export function isXmasPeriod(now: Date): boolean {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIMEZONE,
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const num = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const month = num("month");
  const day = num("day");
  return (month === 12 && day >= 15) || (month === 1 && day === 1);
}

export function isXmasOn(mode: XmasMode, now: Date): boolean {
  return mode === "on" || (mode === "auto" && isXmasPeriod(now));
}

/** Trang được có tuyết và cây thông. Danh sách cho phép, để trang học, thi, soạn bài mới thêm sau này không tự dính tuyết. */
const FESTIVE_PATHS = new Set([
  "/",
  "/signin",
  "/register",
  "/register/instructor",
  "/catalog",
  "/tournaments",
  "/me/dashboard",
  "/instructor/dashboard",
  "/admin/dashboard",
]);

export function isFestivePath(pathname: string): boolean {
  return FESTIVE_PATHS.has(pathname);
}

/**
 * Các dịp lễ khác trong năm dùng tệp chung public/le-hoi.js (chép nguyên, không sửa ở đây): tệp tự bật và tự tắt theo ngày Việt Nam.
 * Không có "noel" vì Noel đã có giao diện riêng ở trên; thêm vào là chồng hai lớp tuyết.
 */
export const HOLIDAY_EVENTS = ["tet", "8-3", "2-9", "trung-thu", "20-11"] as const;

/** Danh sách isFestivePath viết thành regex cho le-hoi.js, vì tệp đó đọc location.pathname (còn nguyên basePath). */
export function festivePathPattern(basePath: string): string {
  const pages = [...FESTIVE_PATHS].filter((p) => p !== "/").join("|");
  return `^${basePath}(?:/|${pages})?$`;
}
