import { describe, expect, it } from "vitest";
import { contentItemText, htmlToText, pickLessonText } from "../aiTutor/lessonText";

/** Trợ giảng AI đọc được MỌI loại nội dung chữ của bài, và chọn đúng phần liên quan khi bài quá dài. */

describe("htmlToText", () => {
  it("bỏ thẻ, script, style và giữ ranh giới đoạn", () => {
    const t = htmlToText('<h2 style="color:red">Độ tương phản</h2><p>Tối thiểu&nbsp;4.5:1 &amp; rõ.</p><style>.a{}</style><script>x()</script><ul><li>một</li><li>hai</li></ul>');
    expect(t).toBe("## Độ tương phản\nTối thiểu 4.5:1 & rõ.\n- một\n- hai");
  });
  it("đổi ký hiệu phiên âm {{chữ ^pinyin}} thành chữ (pinyin)", () => {
    expect(htmlToText("<p>{{<span>租</span> ^zū}}、{{按时^àn shí}}</p>")).toBe("租 (zū)、按时 (àn shí)");
  });
  it("giữ được ô bảng cạnh nhau trên một dòng", () => {
    expect(htmlToText("<table><tr><td>Thay vì</td><td>Hãy làm</td></tr><tr><td>a</td><td>b</td></tr></table>")).toBe("Thay vì | Hãy làm\na | b");
  });
});

describe("contentItemText", () => {
  it("đọc văn bản richtext và markdown", () => {
    expect(contentItemText("richtext", { html: "<p>Xin chào</p>" })).toBe("Xin chào");
    expect(contentItemText("markdown", { body: "# A" })).toBe("# A");
  });
  it("đọc từ vựng: từ, phiên âm, nghĩa, ghi chú, ví dụ", () => {
    const t = contentItemText("vocab_list", { title: "Từ mới", items: [{ id: "1", term: "租", reading: "zū", meaning: "thuê", note: "khác 借", example: "我想租房。", exampleMeaning: "Tôi muốn thuê nhà.", audioUrl: "/x.mp3" }] });
    expect(t).toContain("Từ mới");
    expect(t).toContain("租 (zū): thuê");
    expect(t).toContain("khác 借");
    expect(t).toContain("我想租房。");
    expect(t).not.toContain("x.mp3");
  });
  it("đọc hội thoại: người nói, lời, bản dịch", () => {
    const t = contentItemText("dialogue", { title: "课文1A", turns: [{ speaker: "林雨", text: "也来得及。", reading: "Yě láidejí.", translation: "Vẫn còn kịp.", audioUrl: "/a.mp3" }] });
    expect(t).toContain("课文1A");
    expect(t).toContain("林雨: 也来得及。 (Vẫn còn kịp.)");
  });
  it("video, tệp, liên kết chỉ nêu tên, không đưa đường dẫn nội bộ", () => {
    expect(contentItemText("video", { url: "/api/lesson-media/v.mp4", title: "Mở bài", caption: "5 bước" })).toBe("[Video: Mở bài. 5 bước]");
    expect(contentItemText("video", { url: "/api/lesson-media/v.mp4" })).toBe("[Video]");
    expect(contentItemText("pdf", { title: "Slide 1", url: "/x.pdf" })).toBe("[File: Slide 1]");
  });
  it("KHÔNG BAO GIỜ đưa ghi chú của giảng viên", () => {
    expect(contentItemText("teacher_note", { html: "<p>Đáp án: B</p>" })).toBe("");
  });
  it("payload hỏng thì trả chuỗi rỗng, không ném lỗi", () => {
    expect(contentItemText("richtext", null)).toBe("");
    expect(contentItemText("vocab_list", { items: "x" })).toBe("");
    expect(contentItemText("dialogue", { turns: [null, 3] })).toBe("");
  });
});

describe("pickLessonText", () => {
  const doan = (ten: string, chu: string) => `## ${ten}\n${`${chu} `.repeat(60).trim()}`;
  const bai = [doan("Mở đầu", "chuyện chung"), doan("Màu trạng thái", "thành công cảnh báo"), doan("Mù màu", "đỏ lục khó phân biệt"), doan("Bàn phím", "tiêu điểm nhìn rõ")].join("\n\n");

  it("bài ngắn thì giữ nguyên", () => {
    expect(pickLessonText("abc", "câu hỏi", 100)).toBe("abc");
  });
  it("bài dài thì giữ mục liên quan tới câu hỏi, giữ mở đầu, không vượt giới hạn", () => {
    const t = pickLessonText(bai, "Người mù màu đỏ lục nhìn thế nào ạ?", 2_000);
    expect(t.length).toBeLessThanOrEqual(2_000);
    expect(t).toContain("đỏ lục khó phân biệt");
    expect(t.startsWith("## Mở đầu")).toBe(true);
    expect(t).toContain("[…]");
  });
  it("vẫn nêu tên các mục bị lược để trợ giảng biết bài có gì", () => {
    const t = pickLessonText(bai, "mù màu", 2_000);
    expect(t).toMatch(/Bàn phím/);
  });
  it("tìm được chữ Hán dù không có dấu cách", () => {
    const zh = [doan("Mở đầu", "chuyện chung"), doan("Ngữ pháp A", "忽然下雨了"), doan("Ngữ pháp B", "七点半出门也来得及"), doan("Khác", "không liên quan")].join("\n\n");
    expect(pickLessonText(zh, "来得及 dùng thế nào?", 1_900)).toContain("七点半出门也来得及");
  });
  it("một đoạn dài không có xuống dòng vẫn bị cắt đúng giới hạn", () => {
    expect(pickLessonText("chữ ".repeat(5_000), "gì đó", 3_000).length).toBeLessThanOrEqual(3_000);
  });
});
