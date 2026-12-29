// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

import OralGradeForm from "./OralGradeForm";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const calls: { url: string; method?: string; body: unknown }[] = [];
let root: Root;
let el: HTMLDivElement;

beforeEach(() => {
  calls.length = 0;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : null });
    return Response.json(url.endsWith("/generate") ? { aiSuggestedScore: 64, aiSummary: "mới" } : { ok: true });
  });
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(async () => {
  await act(async () => root.unmount());
  el.remove();
  vi.unstubAllGlobals();
});

const base = {
  examId: "e1", attemptId: "a1", aiSuggestedScore: 82.5, aiSummary: "tóm tắt", aiRubricBreakdown: null,
  instructorScore: null, instructorNotes: "", graded: false, measure: true,
};
const show = (p: Partial<typeof base> & { instructorScore?: number | null } = {}) =>
  act(async () => root.render(<OralGradeForm {...base} {...(p as object)} />));
const box = () => el.querySelector<HTMLInputElement>('input[type="number"]')!;
const button = (text: string) => [...el.querySelectorAll("button")].find((b) => b.textContent?.includes(text));
const type = (v: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(), v);
    box().dispatchEvent(new Event("input", { bubbles: true }));
  });
const click = (text: string) => act(async () => button(text)!.click());
const submit = async () => {
  await act(async () => el.querySelector("form")!.requestSubmit());
  return calls.find((c) => c.method === "PATCH")?.body as { score: number; decision?: Record<string, unknown> } | undefined;
};

describe("OralGradeForm — ô điểm không điền sẵn điểm AI", () => {
  it("ô điểm trống khi chưa chốt; không gửi được khi còn trống", async () => {
    await show();
    expect(box().value).toBe("");
    expect(await submit()).toBeUndefined();
  });

  it("bấm Dùng điểm AI thì điền điểm (cả số lẻ) và ghi used_ai", async () => {
    await show();
    await click("Dùng điểm AI");
    expect(box().value).toBe("82.5");
    const b = await submit();
    expect(b).toMatchObject({ score: 82.5, decision: { source: "used_ai" } });
    expect(b!.decision!.aiScoreShownAt).toBeTruthy();
    expect(b!.decision!.aiScoreUsedAt).toBeTruthy();
  });

  it("dùng điểm AI rồi sửa thì ghi edited_ai", async () => {
    await show();
    await click("Dùng điểm AI");
    await type("70");
    expect(await submit()).toMatchObject({ score: 70, decision: { source: "edited_ai" } });
  });

  it("tự nhập, dù trùng điểm AI, vẫn là typed", async () => {
    await show();
    await type("82.5");
    expect(await submit()).toMatchObject({ score: 82.5, decision: { source: "typed", aiScoreUsedAt: null } });
  });

  it("chấm lại bằng AI không đổi điểm đang nhập; điểm AI mới dùng được", async () => {
    await show();
    await type("50");
    await click("Chấm bằng AI");
    expect(box().value).toBe("50");
    await click("Dùng điểm AI");
    expect(box().value).toBe("64");
  });

  it("báo một lần khi giảng viên thấy điểm AI; đang thu gọn thì chưa thấy", async () => {
    await show({ graded: true, instructorScore: 60 } as never);
    expect(calls).toHaveLength(0);
    await click("Sửa điểm");
    expect(box().value).toBe("60");
    expect(calls.filter((c) => c.url.endsWith("/evaluation/viewed"))).toHaveLength(1);
  });

  it("máy không bật đo thì giữ cách cũ: điền sẵn, không gửi gì thêm", async () => {
    await show({ measure: false } as never);
    expect(box().value).toBe("82.5");
    expect(button("Dùng điểm AI")).toBeUndefined();
    const b = await submit();
    expect(b).toEqual({ score: 82.5 });
    expect(calls).toHaveLength(1);
  });
});
