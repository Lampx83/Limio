import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import AvatarImage from "./AvatarImage";
import UserAvatar from "./UserAvatar";

describe("AvatarImage", () => {
  it("có src thì render ảnh", () => {
    const html = renderToStaticMarkup(
      <AvatarImage src="/api/avatars/a-1.png" className="h-7 w-7" fallback={<span>HN</span>} />,
    );
    expect(html).toContain('src="/api/avatars/a-1.png"');
    expect(html).not.toContain("HN");
  });

  it("không có src thì render đường lùi, không render thẻ img rỗng", () => {
    for (const src of [null, undefined, ""]) {
      const html = renderToStaticMarkup(<AvatarImage src={src} fallback={<span>HN</span>} />);
      expect(html).toBe("<span>HN</span>");
    }
  });
});

describe("UserAvatar", () => {
  it("không có ảnh thì hiện chữ cái đầu của tên", () => {
    const html = renderToStaticMarkup(<UserAvatar name="Huyen Nguyen Thi" />);
    expect(html).toContain(">H<");
    expect(html).not.toContain("<img");
  });

  it("có ảnh thì render ảnh, và vẫn mang sẵn chữ cái đầu làm đường lùi", () => {
    const html = renderToStaticMarkup(
      <UserAvatar name="Huyen Nguyen Thi" imageUrl="/api/avatars/a-1.png" />,
    );
    expect(html).toContain('src="/api/avatars/a-1.png"');
  });

  it("tên rỗng thì vẫn có nhãn và không vỡ", () => {
    const html = renderToStaticMarkup(<UserAvatar name="   " />);
    expect(html).toContain(">?<");
    expect(html).toContain('aria-label="Người dùng"');
  });
});
