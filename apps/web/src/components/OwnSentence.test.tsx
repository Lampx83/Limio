import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import OwnSentence, { type OwnSentenceData } from "./OwnSentence";
import VocabListView from "./VocabListView";

const own: OwnSentenceData = { sentence: "He lend me hand.", corrected: "He lent me a hand.", note: "Past tense.", usesTerm: true, changed: true, picture: "waiting", pictureUrl: null };
const text = (html: string) => html.replace(/<[^>]+>/g, " ");
const render = (o?: OwnSentenceData | null) => renderToStaticMarkup(<OwnSentence courseId="c1" itemId="i1" term="lend a hand" initial={o} />);

describe("câu của tôi", () => {
  it("chưa có câu: chỉ một nút mở", () => {
    const html = render(null);
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).not.toContain("<textarea");
  });

  it("có câu: hiện câu đã sửa, câu đã viết, lời giải thích và việc đang chờ vẽ", () => {
    const shown = text(render(own));
    for (const part of ["He lent me a hand.", "He lend me hand.", "Past tense."]) expect(shown).toContain(part);
    expect(render(own)).toContain('data-picture="waiting"');
    expect(render(own)).not.toContain("<img");
  });

  it("câu không cần sửa thì không lặp lại câu đã viết", () => {
    const shown = text(render({ ...own, changed: false, sentence: own.corrected }));
    expect(shown.split(own.corrected)).toHaveLength(2);
  });

  it("vẽ xong thì hiện hình qua đường chỉ chủ nhân lấy được", () => {
    expect(render({ ...own, picture: "ready", pictureUrl: "/api/courses/c1/flashcards/sentence/i1/picture?v=ab" })).toMatch(/<img[^>]+src="[^"]*\/api\/courses\/c1\/flashcards\/sentence\/i1\/picture\?v=ab"/);
  });

  it("danh sách từ chỉ bày «câu của tôi» khi trang bật cho người học", () => {
    const items = [{ id: "a", term: "sleep on it", meaning: "think first" }];
    expect(renderToStaticMarkup(<VocabListView items={items} ownSentenceCourseId="c1" />)).toContain("data-own-sentence");
    expect(renderToStaticMarkup(<VocabListView items={items} />)).not.toContain("data-own-sentence");
  });
});
