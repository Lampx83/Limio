import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import PublicLessonNav from "./PublicLessonNav";

const lessons = [
  { id: "a", title: "2.4 Gini impurity", module: { title: "Trees" } },
  { id: "b", title: "2.5 Random Forest", module: { title: "Trees" } },
  { id: "c", title: "3.1 Accuracy", module: { title: "Evaluation" } },
];
const render = (currentId: string, list = lessons) => renderToStaticMarkup(<PublicLessonNav slug="ml" currentId={currentId} lessons={list} t={(k) => k} />);

describe("PublicLessonNav", () => {
  it("bài giữa có bài trước, bài tiếp và liên kết tới mọi bài khác; không tự liên kết về mình", () => {
    const html = render("b");
    expect(html).toMatch(/rel="prev"[^>]*href="\/learn\/ml\/lessons\/a"|href="\/learn\/ml\/lessons\/a"[^>]*rel="prev"/);
    expect(html).toMatch(/rel="next"[^>]*href="\/learn\/ml\/lessons\/c"|href="\/learn\/ml\/lessons\/c"[^>]*rel="next"/);
    expect(html).not.toContain('href="/learn/ml/lessons/b"');
    expect(html.match(/<h3/g)).toHaveLength(2);
  });
  it("bài đầu không có bài trước, bài cuối không có bài tiếp", () => {
    expect(render("a")).not.toContain('rel="prev"');
    expect(render("c")).not.toContain('rel="next"');
  });
  it("chỉ một bài mở thì không hiện gì", () => {
    expect(render("a", lessons.slice(0, 1))).toBe("");
  });
});
