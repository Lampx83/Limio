// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CourseTools from "./CourseTools";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});
const mount = (dictionary: boolean, review: string | null) => act(async () => root.render(<CourseTools courseId="c1" slug="hsk-1-goc" dictionary={dictionary} review={review} />));
const hrefs = () => [...host.querySelectorAll("a")].map((a) => a.getAttribute("href"));

describe("CourseTools", () => {
  it("khoá có từ vựng: ô tra từ, từ điển và thẻ lật nằm chung một khối", async () => {
    await mount(true, "12 thẻ chờ ôn");
    expect(host.querySelector("h2")!.textContent).toBe("Công cụ học");
    expect(host.querySelector('input[type="search"]')).not.toBeNull();
    expect(hrefs()).toEqual(["/learn/hsk-1-goc/dictionary", "/learn/hsk-1-goc/flashcards"]);
    expect(host.textContent).toContain("12 thẻ chờ ôn");
  });

  it("chỉ có công cụ nào thì hiện công cụ đó; không có gì thì không có khối", async () => {
    await mount(false, "1 thẻ chờ ôn");
    expect(host.querySelector("input")).toBeNull();
    expect(hrefs()).toEqual(["/learn/hsk-1-goc/flashcards"]);
    await mount(false, null);
    expect(host.innerHTML).toBe("");
  });
});
