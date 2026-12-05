// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

import SectionsClient from "./SectionsClient";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const section = {
  id: "s1",
  name: "Cao đẳng Dược 14A19",
  termLabel: null,
  description: null,
  inviteCode: "57325F",
  isDefault: false,
  feedbackVariant: "personalized",
  enrolledCount: 4,
  createdAt: "2026-10-30T01:07:00.000Z",
};

let schedules: Record<string, { hasSchedule: boolean; text: string }> | null = null;
const fetchMock = vi.fn(async () => ({
  ok: true,
  status: 200,
  json: async () => ({ sections: [section], unassigned: 0, schedules, unassignedAttendance: null }),
}));

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  schedules = null;
  vi.stubGlobal("fetch", fetchMock);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

async function openRow() {
  await act(async () => root.render(<SectionsClient courseId="c1" />));
  await act(async () => (host.querySelector('[data-testid="section-row-s1"]') as HTMLElement).click());
}
const qrLinks = () => [...host.querySelectorAll("a")].filter((a) => a.textContent?.trim() === "Điểm danh QR");

describe("dòng lớp mở rộng", () => {
  it("có nút Điểm danh QR dẫn thẳng tới trang mở phiên của lớp", async () => {
    await openRow();
    expect(qrLinks().map((a) => a.getAttribute("href"))).toEqual(["/instructor/courses/c1/sections/s1/qr"]);
  });

  it("khoá trung tâm cũng có đúng một nút, cạnh Lịch dạy", async () => {
    schedules = { s1: { hasSchedule: true, text: "Thứ Hai 08:00" } };
    await openRow();
    expect(qrLinks()).toHaveLength(1);
    expect(qrLinks()[0]!.parentElement!.textContent).toContain("Lịch dạy");
  });
});
