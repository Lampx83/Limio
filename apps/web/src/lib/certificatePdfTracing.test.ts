import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config.mjs";

// pdfkit nạp phông bằng createRequire nên Next không tự dò ra; thiếu file là chứng nhận PDF hỏng trên bản đóng gói
// trong khi dev vẫn chạy. Test này giữ outputFileTracingIncludes khớp với pdfkit đang cài (vd. sau khi nâng phiên bản).
// Chỉ cần hai ký hiệu glob mà cấu hình đang dùng: "**/" (mọi thư mục con) và "*".
function globToRegExp(glob: string): RegExp {
  const body = glob
    .split(/(\*\*\/|\*)/)
    .map((part) => (part === "**/" ? "(?:.*/)?" : part === "*" ? "[^/]*" : part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")))
    .join("");
  return new RegExp(`^${body}$`);
}

describe("đóng gói phông của pdfkit cho chứng nhận PDF", () => {
  const webDir = realpathSync(resolve(__dirname, "../.."));
  const patterns: string[] = nextConfig.outputFileTracingIncludes?.["/api/certificates/**"] ?? [];
  const isIncluded = (file: string) => patterns.some((p) => globToRegExp(p).test(relative(webDir, file)));

  it("gồm mọi file phông pdfkit cần, kể cả file được require tiếp", () => {
    const fromRenderer = createRequire(createRequire(resolve(webDir, "package.json")).resolve("@react-pdf/renderer"));
    const pdfkitDir = resolve(dirname(fromRenderer.resolve("pdfkit")), "..");
    const source = readFileSync(resolve(pdfkitDir, "js/pdfkit.node.mjs"), "utf8");
    const queue = [...source.matchAll(/#standard-fonts\/(\w+)/g)].map((m) => resolve(pdfkitDir, `js/standard-fonts/${m[1]}.cjs`));
    expect(queue.length).toBeGreaterThan(0);

    const missing: string[] = [];
    const seen = new Set<string>();
    while (queue.length) {
      const file = queue.pop()!;
      if (seen.has(file)) continue;
      seen.add(file);
      if (!existsSync(file) || !isIncluded(file)) {
        missing.push(file);
        continue;
      }
      for (const m of readFileSync(file, "utf8").matchAll(/require\(['"](\.[^'"]+)['"]\)/g)) queue.push(resolve(dirname(file), m[1]!));
    }
    expect(missing).toEqual([]);
  });
});
