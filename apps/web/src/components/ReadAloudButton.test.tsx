import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ReadAloudResultView } from "./ReadAloudButton";
import VocabListView from "./VocabListView";

const items = [
  { id: "a", term: "sleep on it", meaning: "think first", example: "Let me sleep on it." },
  { id: "b", term: "wait and see", meaning: "be patient" },
];
const count = (html: string) => html.split("data-read-aloud").length - 1;

describe("nói thử câu ví dụ", () => {
  it("chỉ có nút ở thẻ có câu ví dụ, và chỉ khi trang bật cho người học", () => {
    expect(count(renderToStaticMarkup(<VocabListView items={items} readAloudId="block1" />))).toBe(1);
    expect(count(renderToStaticMarkup(<VocabListView items={items} />))).toBe(0);
  });

  it("kết quả đánh dấu từng từ, từ sót được nói cả bằng chữ cho trình đọc màn hình", () => {
    const html = renderToStaticMarkup(
      <ReadAloudResultView result={{ matched: 1, total: 2, heard: "sleep", words: [{ word: "Sleep", heard: true }, { word: "on", heard: false }] }} />,
    );
    expect(html).toMatch(/data-heard="true"[^>]*>Sleep/);
    expect(html).toMatch(/data-heard="false"[^>]*>on/);
    expect(html).toContain("sr-only");
    expect(html.replace(/<[^>]+>/g, " ")).toContain("1/2");
  });
});
