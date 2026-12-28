import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { lmsErrorMessage } from "./lmsErrors";
import { SCORM_MAX_BYTES } from "./mediaLimits";

const read = (p: string) => readFileSync(resolve(__dirname, p), "utf8");
const MB = 1024 * 1024;

function limitMb(src: string, name: string): number {
  const m = src.match(new RegExp(`${name} = (\\d+) \\* 1024 \\* 1024`));
  if (!m) throw new Error(`Không tìm thấy ${name}`);
  return Number(m[1]);
}

describe("giới hạn thân yêu cầu của Next (middlewareClientMaxBodySize)", () => {
  // Thiếu cấu hình này Next cắt thân ở 10 MB và mọi tệp lớn hơn tải lên đều hỏng.
  const next = Number(read("../../next.config.mjs").match(/middlewareClientMaxBodySize: "(\d+)mb"/)?.[1]);
  const scorm = limitMb(read("../../../../packages/core-lms/src/scorm/scorm.ts"), "MAX_PACKAGE_SIZE_BYTES");

  it("lớn hơn tệp lớn nhất mà các route cho phép", () => {
    const h5p = limitMb(read("../../../../packages/core-lms/src/h5p/h5p.ts"), "MAX_PACKAGE_SIZE_BYTES");
    const submission = limitMb(read("../app/api/assignments/submissions/upload/route.ts"), "MAX_BYTES");
    expect(next).toBeGreaterThan(Math.max(scorm, h5p, submission));
  });

  it("mức SCORM ở giao diện khớp core-lms và câu báo lỗi nói đúng mức đó", () => {
    expect(SCORM_MAX_BYTES).toBe(scorm * MB);
    expect(lmsErrorMessage("package_too_large", 413)).toContain(`${scorm} MB`);
  });
});
