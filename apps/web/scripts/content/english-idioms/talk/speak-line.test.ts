import { describe, expect, it } from "vitest";
import { speakLine, withSpeakLine } from "./speak-line";

const BLOCK = '<h2 id="muc-noi-thu-viet-thu">Try speaking, try writing</h2><p>Write or say your answer first.</p>';

describe("dòng Speak with Rosie", () => {
  it("trỏ tới phòng nói của đúng bài, như Book 1", () => {
    expect(speakLine(6, 6)).toContain('href="/talk/english-idioms/6"');
    expect(speakLine(6, 6)).toContain("🎙️ Speak with Rosie");
    expect(speakLine(6, 6)).toContain("all six idioms");
    expect(speakLine(177, 4)).toContain("all 4 idioms");
  });

  it("thêm vào cuối khối, giữ nguyên phần cũ, và chạy lại không nhân đôi", () => {
    const once = withSpeakLine(BLOCK, 7, 6)!;
    expect(once.startsWith(BLOCK)).toBe(true);
    expect(once.match(/Speak with Rosie/g)).toHaveLength(1);
    expect(withSpeakLine(once, 7, 6)).toBeNull();
  });

  it("không đụng khối khác", () => {
    expect(withSpeakLine("<p>Quick review</p>", 7, 6)).toBeNull();
  });
});
