import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * next/font/google tải font từ Google lúc build. Google thỉnh thoảng trả đường dẫn không có đuôi .woff2, trình tải của Next
 * vỡ và cả lượt deploy hỏng (19/12/2026: hai lượt liền trên server 224). Font phải nằm sẵn trong repo (next/font/local).
 */
const SRC = resolve(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe("font lưu sẵn trong repo", () => {
  const files = sourceFiles(SRC).map((path) => ({ path, text: readFileSync(path, "utf8") }));

  it("không tệp nào nạp next/font/google", () => {
    expect(files.filter((f) => /from\s+["']next\/font\/google["']/.test(f.text)).map((f) => f.path)).toEqual([]);
  });

  it("mọi tệp font được khai báo đều có thật", () => {
    const local = files.filter((f) => /from\s+["']next\/font\/local["']/.test(f.text));
    const fonts = local.flatMap((f) =>
      [...f.text.matchAll(/["'](\.[^"']+\.woff2?)["']/g)].map((m) => resolve(dirname(f.path), m[1]!)),
    );
    expect(local.length).toBeGreaterThanOrEqual(4);
    expect(fonts.length).toBeGreaterThanOrEqual(15);
    expect(fonts.filter((p) => !existsSync(p))).toEqual([]);
  });

  it("font chữ chính giữ đúng tên Inter mà globals.css gọi", () => {
    const layout = files.find((f) => f.path === join(SRC, "app", "layout.tsx"))!.text;
    expect(layout).toMatch(/prop:\s*"font-family",\s*value:\s*"Inter"/);
  });
});
