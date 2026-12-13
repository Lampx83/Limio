import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { StepView } from "@/lib/courseMaterials";
import type { CourseSummary } from "./loadMaterials";
import { peekOf, ProcessFlow } from "./ProcessFlow";

vi.mock("./RunButton", () => ({ RunButton: () => null }));

const step = (key: string, label: string, stage: number) =>
  ({ key, label, stage, part: "chu", needs: [], status: "done", statusLabel: "Đã xong", items: [], why: "", needsLabels: [], done: 1, total: 2, unit: "", note: "" }) as unknown as StepView;
const steps = [step("idioms", "Chọn thành ngữ", 1), step("frames", "Ảnh cảnh phim", 2), step("audio", "Tiếng đọc", 2), step("exercises", "Bài tập", 3)];
const course = (profile: object) => ({ key: "k", title: "K", profile, steps, machineAt: null, machineStale: false }) as unknown as CourseSummary;
const idioms = { key: "english-idioms", flow: "english-idioms-xem", landing: "/english-idioms" };

describe("bấm một bước để xem nội dung", () => {
  it("bước có ô xem mở đúng mục của trang «từng mục»; tiếng đọc xem chung với tranh", () => {
    expect(peekOf(idioms, "frames")).toEqual({ src: "/read/english-idioms-xem/index.html#peek=frames" });
    expect(peekOf(idioms, "audio")).toEqual({ src: "/read/english-idioms-xem/index.html#peek=pictures" });
    expect(peekOf(idioms, "landing")).toEqual({ href: "/english-idioms" });
  });

  it("bước chưa có gì để xem, hay giáo trình chưa có trang «từng mục», thì không bấm được", () => {
    expect(peekOf(idioms, "exercises")).toBeNull();
    expect(peekOf({}, "frames")).toBeNull();
  });

  it("thẻ xem được có nút «Xem nội dung», thẻ khác thì không", () => {
    const html = renderToStaticMarkup(<ProcessFlow course={course(idioms)} />);
    expect(html.match(/>Xem nội dung</g)).toHaveLength(3);
    expect(renderToStaticMarkup(<ProcessFlow course={course({ key: "hsk" })} />)).not.toContain("Xem nội dung");
  });
});

describe("sơ đồ xếp ngang", () => {
  const html = renderToStaticMarkup(<ProcessFlow course={course(idioms)} />);

  it("mỗi bước một cột, từ trái sang phải theo thứ tự phụ thuộc, có mũi tên giữa các cột", () => {
    expect(html.match(/Bước \d/g)).toEqual(["Bước 1", "Bước 2", "Bước 3"]);
    expect(html.match(/→/g)).toHaveLength(2);
    expect(html).toContain("overflow-x-auto");
    expect(html).toContain("Đọc từ trái sang phải");
    expect(html.indexOf("Chọn thành ngữ")).toBeLessThan(html.indexOf("Ảnh cảnh phim"));
    expect(html.indexOf("Tiếng đọc")).toBeLessThan(html.indexOf("Bài tập"));
  });
});
