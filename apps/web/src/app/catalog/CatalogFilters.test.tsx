// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import CatalogFilters from "./CatalogFilters";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
});

describe("CatalogFilters", () => {
  it("đóng sẵn trên điện thoại, bấm «Bộ lọc» mới mở; ô chọn vẫn nằm trong form khi đóng", () => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() =>
      root!.render(
        <CatalogFilters query="python" activeCount={2}>
          <select name="level" defaultValue="beginner">
            <option value="beginner">x</option>
          </select>
        </CatalogFilters>,
      ),
    );
    const button = host.querySelector("button[aria-controls]") as HTMLButtonElement;
    const panel = host.querySelector("#catalog-filter-panel")!;
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(panel.classList.contains("hidden")).toBe(true);
    expect(panel.classList.contains("lg:contents")).toBe(true);
    expect(button.textContent).toContain("2");
    expect(Object.fromEntries(new FormData(host.querySelector("form")!))).toEqual({ q: "python", level: "beginner" });

    act(() => button.click());
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(panel.classList.contains("hidden")).toBe(false);
  });
});
