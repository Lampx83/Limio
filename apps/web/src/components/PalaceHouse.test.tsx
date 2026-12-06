// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PalaceHouse from "./PalaceHouse";
import { I18nProvider } from "@/lib/i18n/client";

const locus = (n: number, term: string) => ({ itemId: `i${n}`, term, meaning: `meaning ${n}`, audioUrl: `/a${n}.mp4`, imageUrl: `/p${n}.webp` });
const ROOMS = [
  { lessonId: "l1", title: "Lesson 1", loci: [locus(1, "couch potato"), locus(2, "lend a hand"), locus(3, "take it easy")] },
  { lessonId: "l2", title: "Lesson 2", loci: [locus(4, "hit the books")] },
];

let box: HTMLDivElement;
let root: Root;
let played: string[] = [];
const fetchMock = vi.fn();
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  played = [];
  fetchMock.mockReset().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("Audio", class { constructor(public src: string) {} play() { played.push(this.src); return Promise.resolve(); } pause() {} });
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
  act(() => root.render(<I18nProvider lang="en"><PalaceHouse courseId="c1" rooms={ROOMS} /></I18nProvider>));
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
  vi.unstubAllGlobals();
});

const facing = () => box.querySelector<HTMLElement>('[data-wall]:not([aria-hidden="true"])')!;
const button = (label: string, within: Element = box) => Array.from(within.querySelectorAll("button")).find((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").includes(label))!;
const press = async (el: Element) => {
  await act(async () => {
    (el as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 0));
  });
};

describe("nhà 3D của Rosie", () => {
  it("đứng nhìn một bức tường; quay phải đi qua từng bức rồi tới cửa; tường khuất không bấm được", async () => {
    expect(facing().textContent).toContain("couch potato");
    expect(facing().textContent).not.toContain("lend a hand");
    for (const hidden of box.querySelectorAll('[data-wall][aria-hidden="true"] button')) expect((hidden as HTMLButtonElement).tabIndex).toBe(-1);
    await press(button("Turn right"));
    expect(facing().textContent).toContain("lend a hand");
    await press(button("Turn right"));
    expect(facing().textContent).toContain("take it easy");
    await press(button("Turn right"));
    await press(button("Next room", facing()));
    expect(box.textContent).toContain("Lesson 2");
    expect(facing().textContent).toContain("hit the books");
  });

  it("lúc đi xem: bấm bức tranh thì hiện nghĩa và đọc to", async () => {
    expect(facing().textContent).not.toContain("meaning 1");
    await press(facing().querySelector("button[data-picture]")!);
    expect(facing().textContent).toContain("meaning 1");
    expect(played).toEqual(["/a1.mp4"]);
  });

  it("lúc nhớ lại: giấu tên và hình, xem đáp án rồi tự đánh giá, gửi lên máy chủ", async () => {
    await press(button("Recall"));
    expect(facing().textContent).not.toContain("couch potato");
    expect(facing().querySelector("img")).toBeNull();
    await press(button("Show", facing()));
    expect(facing().textContent).toContain("couch potato");
    await press(button("I forgot", facing()));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/courses/c1/palace/recall");
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ itemId: "i1", remembered: false });
    expect(body.recallId).toMatch(/^[0-9a-f-]{36}$/);
    expect(facing().textContent).toContain("Saved");
    expect(button("I forgot", facing())).toBeUndefined();
  });

  it("gửi không được thì nói rõ và cho bấm lại", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false });
    await press(button("Recall"));
    await press(button("Show", facing()));
    await press(button("I remembered", facing()));
    expect(facing().textContent).toContain("not saved");
    await press(button("I remembered", facing()));
    expect(facing().textContent).toContain("Saved");
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body).recallId).toBe(JSON.parse(fetchMock.mock.calls[0]![1].body).recallId);
  });
});
