import { describe, expect, it } from "vitest";
import { lectureScript, questionInput, readingMarkdown, withPicture, cleanReading } from "./content";

const reading = {
  intro: "Xác suất đo khả năng một việc xảy ra.",
  sections: [
    { heading: "Phép thử", body: "Tung đồng xu là một **phép thử**." },
    { heading: "Biến cố", body: "- Mặt sấp\n- Mặt ngửa" },
  ],
  summary: ["Phép thử cho nhiều kết quả.", "Biến cố là một nhóm kết quả."],
};

describe("cleanReading", () => {
  it("bỏ mục rỗng, bỏ dấu # AI tự thêm vào tiêu đề", () => {
    const r = cleanReading({ intro: " a ", sections: [{ heading: "## Phép thử", body: "x" }, { heading: "", body: "y" }, { heading: "z", body: " " }], summary: ["", "ý"] });
    expect(r).toEqual({ intro: "a", sections: [{ heading: "Phép thử", body: "x" }], summary: ["ý"] });
  });
  it("tiêu đề lồng trong thân mục hạ xuống ###, để không bị coi là mục mới", () => {
    expect(cleanReading({ intro: "", sections: [{ heading: "A", body: "## con\nchữ" }], summary: [] }).sections[0]!.body).toBe("### con\nchữ");
  });
});

describe("readingMarkdown", () => {
  it("mở đầu, mỗi mục một tiêu đề ##, rồi tóm tắt", () => {
    const md = readingMarkdown(reading);
    expect(md.startsWith("Xác suất đo khả năng")).toBe(true);
    expect(md).toContain("## Phép thử\n\nTung đồng xu");
    expect(md).toContain("## Tóm tắt\n\n- Phép thử cho nhiều kết quả.");
  });
});

describe("withPicture", () => {
  const md = readingMarkdown(reading);
  it("đặt tranh trên cùng", () => {
    expect(withPicture(md, "/api/lesson-media/images/a.webp", "Tung [xu]").startsWith("![Tung xu](/api/lesson-media/images/a.webp)\n\n")).toBe(true);
  });
  it("vẽ lại thì thay tranh cũ, không chồng thêm", () => {
    const twice = withPicture(withPicture(md, "/a.webp", "a"), "/b.webp", "b");
    expect(twice.match(/!\[/g)).toHaveLength(1);
    expect(twice).toContain("/b.webp");
  });
});

describe("lectureScript", () => {
  it("mở đầu, từng mục theo đúng tiêu đề, tóm tắt là lời kết", () => {
    const s = lectureScript(withPicture(readingMarkdown(reading), "/a.webp", "a"));
    expect(s.map((x) => x.anchor)).toEqual(["mo-dau", "Phép thử", "Biến cố", "tong-ket"]);
    expect(s[0]!.text).toBe("Xác suất đo khả năng một việc xảy ra.");
    expect(s[1]!.text).toBe("Phép thử. Tung đồng xu là một phép thử.");
    expect(s[2]!.text).toContain("Mặt sấp");
    expect(s[2]!.text).not.toContain("-");
  });
  it("hai mục trùng tên không làm hỏng kịch bản", () => {
    const s = lectureScript("## Ví dụ\n\nmột\n\n## Ví dụ\n\nhai");
    expect(new Set(s.map((x) => x.anchor)).size).toBe(s.length);
  });
});

describe("questionInput", () => {
  const q = { type: "mcq" as const, prompt: "Câu?", explanation: "vì", skillCodes: [], options: [{ label: "A", isCorrect: true, misconceptionHint: null }, { label: "B", isCorrect: false, misconceptionHint: "x" }] };
  it("đổi câu AI sinh thành câu của quiz", () => {
    expect(questionInput(q)).toEqual({ type: "mcq", prompt: "Câu?", explanation: "vì", options: [{ label: "A", isCorrect: true }, { label: "B", isCorrect: false }] });
  });
  it("bỏ câu sai dạng", () => {
    expect(questionInput({ ...q, type: "true_false", options: [q.options[0]!] })).toBeNull();
    expect(questionInput({ ...q, options: q.options.map((o) => ({ ...o, isCorrect: false })) })).toBeNull();
    expect(questionInput({ ...q, prompt: " " })).toBeNull();
  });
});
