import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  usePathname: () => "/learn/english-idioms",
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next-auth/react", () => ({ signOut: () => {}, useSession: () => ({ data: null, update: () => {} }) }));

import UserMenu from "./UserMenu";

describe("UserMenu trên màn hẹp", () => {
  const html = renderToStaticMarkup(
    <UserMenu name="Phạm Xuân Lâm" email="a@limio.test" roles={["learner"]} activeRole="learner" />,
  );

  it("chữ tên chỉ hiện từ lg và không xuống dòng", () => {
    const cls = html.match(/<span class="([^"]*)">Phạm Xuân Lâm<\/span>/)?.[1]?.split(" ") ?? [];
    expect(cls).toEqual(expect.arrayContaining(["hidden", "lg:inline", "truncate"]));
    expect(cls.some((c) => /^(sm|md):inline/.test(c))).toBe(false);
  });

  it("tên vẫn đọc được bằng trình đọc màn hình khi chữ bị ẩn", () => {
    expect(html).toMatch(/aria-label="[^"]*Phạm Xuân Lâm"/);
  });
});
