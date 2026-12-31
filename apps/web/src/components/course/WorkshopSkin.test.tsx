import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WeekGauge, WeekIcon } from "./WorkshopSkin";

const g = (value: number) => renderToStaticMarkup(<WeekGauge data={{ weeks: 8, value, week: 2, done: 5, total: 32 }} weekLabel="Tuần 2" lessonsLabel="5/32 bài" />);

describe("WeekGauge (AC3)", () => {
  it("mặt số 1–8, nhãn cho trình đọc màn hình, kim theo tiến độ", () => {
    const html = g(2);
    expect(html.match(/ws-num/g)).toHaveLength(8);
    expect(html).toContain('aria-label="Tuần 2. 5/32 bài"');
    expect(html).toContain("--deg:210deg");
  });
  it("kim ở 0 khi chưa học (không vẽ cung đã học), không vượt vạch cuối", () => {
    expect(g(0)).toContain("--deg:150deg");
    expect(g(0)).not.toContain("ws-done");
    expect(g(9)).toContain("--deg:390deg");
  });
});

describe("WeekIcon (AC4)", () => {
  it("có biểu tượng cho tám tuần, không có cho chương khác", () => {
    for (let n = 1; n <= 8; n++) expect(renderToStaticMarkup(<WeekIcon title={`Tuần ${n}: X`} />)).toContain("<svg");
    expect(renderToStaticMarkup(<WeekIcon title="Unit 1" />)).toBe("");
    expect(renderToStaticMarkup(<WeekIcon title="Tuần 9" />)).toBe("");
  });
});
