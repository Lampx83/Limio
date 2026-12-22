import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const tsx = createRequire(import.meta.url).resolve("tsx/cli");
const web = fileURLToPath(new URL("../..", import.meta.url));

/**
 * Máy sản xuất chạy bằng `tsx` trong apps/web (gói CommonJS) nên nạp core-lms bằng `require`, và với `require` thì lamejs trả
 * bản rỗng. Vitest và Next nạp bằng `import` nên không thấy lỗi đó: phải mở đúng loại tiến trình của máy.
 */
describe("tiếng đọc trong máy sản xuất", () => {
  it("mã hoá được MP3 khi chạy bằng tsx", async () => {
    const code = `import { encodeMp3Async } from "@feedbackme/core-lms";
encodeMp3Async({ sampleRate: 48000, samples: new Int16Array(48000) }).then((mp3) => console.log("bytes=" + mp3.length), (e) => console.log("loi: " + e.message));`;
    const { stdout } = await promisify(execFile)(process.execPath, [tsx, "-e", code], { cwd: web });
    expect(stdout).toMatch(/bytes=\d{4,}/);
  }, 60_000);
});
