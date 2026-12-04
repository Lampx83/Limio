// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { bookLinkTarget } from "@/lib/bookLinks";
import LessonTabs from "./LessonTabs";

vi.mock("@/lib/auth", () => ({ auth: async () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }), useSearchParams: () => new URLSearchParams("tab=tasks") }));
vi.mock("@/lib/i18n/client", () => ({ useT: () => (key: string) => key }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("mã quiz trong sách", () => {
  it("neo của link quiz trỏ đúng vào khu tab bài tập trên trang bài", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    act(() => root.render(<LessonTabs tabs={[{ key: "tasks", label: "Bài tập", icon: "x" }]} defaultTab="tasks">{{ tasks: <p>quiz</p> }}</LessonTabs>));
    const anchor = bookLinkTarget("ei1q")!.split("#")[1]!;
    expect(document.getElementById(anchor)?.querySelector('[role="tabpanel"]')).toBeTruthy();
    act(() => root.unmount());
  });
});
