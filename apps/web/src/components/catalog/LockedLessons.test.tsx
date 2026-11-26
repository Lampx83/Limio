import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LockedLessonLink, LockedLessonsProvider, type LockedLessonsConfig } from "./LockedLessons";

const config: LockedLessonsConfig = {
  courseId: "c1",
  slug: "hsk-4-quyen-1",
  inviteOnly: false,
  priceCents: null,
  originalPriceCents: 599000,
  currency: "VND",
  paymentEnabled: true,
  accessPlans: [{ id: "p1", label: "1 năm", durationMonths: 12, priceCents: 199000, currency: "VND" }],
  paymentProviders: ["sepay_pg"],
  noGateway: false,
  transferInstructions: null,
  trialLessons: [{ id: "l2", title: "Bài khoá 1" }],
  labels: { title: "Đăng ký để học tiếp", body: "Bài «{title}» ...", trial: "Hoặc học thử", inviteTitle: "Vào bằng link mời", inviteBody: "Cần link mời", close: "Đóng", freeHint: "Khoá miễn phí." },
};

describe("LockedLessonLink", () => {
  it("không có Provider (hoặc chưa có JS) vẫn là liên kết tới ô đăng ký như trước", () => {
    const html = renderToStaticMarkup(<LockedLessonLink title="Khởi động">Khởi động</LockedLessonLink>);
    expect(html).toContain('href="#dang-ky"');
    expect(html).toContain("Khởi động");
  });
  it("có Provider: vẫn dựng liên kết, popup chưa hiện cho tới khi bấm", () => {
    const html = renderToStaticMarkup(
      <LockedLessonsProvider config={config}>
        <LockedLessonLink title="Khởi động">Khởi động</LockedLessonLink>
      </LockedLessonsProvider>,
    );
    expect(html).toContain('href="#dang-ky"');
    expect(html).not.toContain("role=\"dialog\"");
  });
});
