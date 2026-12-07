import { describe, expect, it } from "vitest";
import { cleanHtml, imageName, lessonUnits, ruby, splitTitle, topLevelBlocks, turnUnit, vocabUnit, type Lesson } from "./layout";

describe("sách lật HSK: chữ và khối", () => {
  it("chữ Hán kèm pinyin của nền tảng thành ruby, bỏ thẻ thừa trong chữ", () => {
    expect(ruby("{{<span>你好</span>^nǐ hǎo}}!")).toBe("<ruby>你好<rt>nǐ hǎo</rt></ruby>!");
    expect(ruby("không có gì")).toBe("không có gì");
  });

  it("tách tên bài thành phần Việt và phần Hán", () => {
    expect(splitTitle("Bài khoá 1 · 课文1「你好，谢谢」")).toEqual({ vi: "Bài khoá 1", zh: "课文1「你好，谢谢」" });
    expect(splitTitle("Khởi động")).toEqual({ vi: "Khởi động", zh: "" });
  });

  it("lấy tên tệp ảnh từ đường dẫn của nền tảng", () => {
    expect(imageName("/api/lesson-media/images/abc-123.webp")).toBe("abc-123.webp");
    expect(imageName("https://x.test/a.png")).toBeNull();
  });

  it("làm sạch HTML: bỏ style, mục lục, liên kết; ảnh trỏ vào assets; tiêu đề mục gọn", () => {
    const html =
      '<nav aria-label="m"><ol><li>x</li></ol></nav>' +
      '<h2 id="a" style="x"><span>1</span><span><span>对话</span> A · Hội thoại A</span></h2>' +
      '<p style="margin:0">Xem <a href="#b">mục</a></p>' +
      '<figure><img src="/api/lesson-media/images/p.webp" alt="cảnh" loading="lazy"></figure>';
    const out = cleanHtml(html);
    expect(out).not.toContain("nav");
    expect(out).not.toContain("style=");
    expect(out).not.toContain("<a");
    expect(out).toContain('<h3 class="sec"><b>对话</b> A · Hội thoại A</h3>');
    expect(out).toContain('<img src="assets/p.webp" alt="cảnh">');
  });

  it("tách khối cấp cao nhất, giữ nguyên khối lồng nhau và thẻ ảnh đơn", () => {
    const blocks = topLevelBlocks("<p>a</p><ul><li><ul><li>b</li></ul></li></ul><img src=\"assets/x.webp\">chữ trần");
    expect(blocks).toEqual(["<p>a</p>", "<ul><li><ul><li>b</li></ul></li></ul>", '<img src="assets/x.webp">', "<p>chữ trần</p>"]);
  });

  it("một lượt thoại và một thẻ từ mang đủ chữ Hán, pinyin, nghĩa; chữ người dùng nhập được thoát", () => {
    const turn = turnUnit({ speaker: "阮梅", text: "你好<script>", reading: "nǐhǎo", translation: "Chào" });
    expect(turn).toContain("阮梅");
    expect(turn).toContain("你好&lt;script&gt;");
    const word = vocabUnit({ term: "你好", reading: "nǐhǎo", meaning: "Xin chào", example: "你好!", exampleReading: "Nǐhǎo!", exampleMeaning: "Chào!", note: "⭐ Cần nhớ ngay. Dùng khi gặp." });
    expect(word).toContain("你好");
    expect(word).toContain("star");
    expect(word).toContain("Dùng khi gặp.");
    expect(word).not.toContain('class="note">⭐');
  });

  it("bài học: giữ thứ tự khối, bỏ bảng phân bố cả khoá, thêm ô làm bài trên web khi bài có luyện tập", () => {
    const lesson: Lesson = {
      title: "Bài mở đầu · 开篇",
      description: "mô tả",
      items: [
        { type: "richtext", payload: { html: '<p>Lời nói đầu</p><h2 id="muc-bang-phan-bo-noi-dung"><span>5</span><span>Bảng</span></h2><p>cả khoá</p>' } },
        { type: "dialogue", payload: { turns: [{ text: "好", speaker: "A" }] } },
        { type: "exam_practice", payload: {} },
      ],
    };
    const section = lessonUnits(lesson, 0, "https://limio.vn/learn/hsk-1-goc");
    const text = section.units.join("");
    expect(section).toMatchObject({ vi: "Bài mở đầu", zh: "开篇", id: "lesson-0" });
    expect(text).toContain("Lời nói đầu");
    expect(text).not.toContain("cả khoá");
    expect(text.indexOf("Lời nói đầu")).toBeLessThan(text.indexOf("好"));
    expect(text).toContain('data-link="https://limio.vn/learn/hsk-1-goc"');
  });
});
