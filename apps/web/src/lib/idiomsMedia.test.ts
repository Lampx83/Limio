import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { IDIOMS_COPY } from "./idiomsLanding";
import { IDIOMS_INK, IDIOMS_VIDEOS, idiomsVideoCaption, idiomsVideoCode, pickIdiomsInk, pickIdiomsVideos } from "./idiomsMedia";

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}
const publicFile = (path: string) => existsSync(join(__dirname, "../../public", path));

describe("trang giới thiệu — tranh mực ngẫu nhiên", () => {
  it("hai tranh khác nhau, chữ dưới thẻ đúng tranh, tệp có thật", () => {
    for (let i = 1; i < 100; i++) {
      const [a, b] = pickIdiomsInk(seeded(i));
      expect(a!.src).not.toBe(b!.src);
    }
    const all = pickIdiomsInk(() => 0, IDIOMS_INK.length);
    expect(all.filter((p) => !publicFile(p.src))).toEqual([]);
    expect(all.find((p) => p.src.endsWith("/1-3.webp"))!.idiom).toBe("couch potato");
    expect(all.find((p) => p.src.endsWith("/1-5.webp"))!.idiom).toBe("a piece of cake");
  });
});

describe("trang giới thiệu — phim và bài hát ngẫu nhiên", () => {
  it("30 video: 24 phim và 6 bài hát, ảnh chờ có thật", () => {
    expect(IDIOMS_VIDEOS).toHaveLength(30);
    expect(IDIOMS_VIDEOS.filter((v) => v.idiom)).toHaveLength(24);
    expect(IDIOMS_VIDEOS.filter((v) => !publicFile(v.poster))).toEqual([]);
  });

  it("khung lớn lần lượt đủ mọi video; bốn phim nhỏ khác nhau và khác khung lớn", () => {
    const seen = new Set<string>();
    for (let i = 1; i < 600; i++) {
      const { main, more } = pickIdiomsVideos(seeded(i * 7919));
      seen.add(main.code);
      expect(more).toHaveLength(4);
      expect(more.every((m) => m.idiom)).toBe(true);
      expect(new Set([main.code, ...more.map((m) => m.code)]).size).toBe(5);
    }
    expect(seen.size).toBe(30);
  });

  it("máy chủ không có video trong kho thì dùng bài hát có sẵn", () => {
    const { main } = pickIdiomsVideos(seeded(5), false);
    expect(publicFile(main.src)).toBe(true);
    expect(publicFile(main.poster)).toBe(true);
  });

  it("chú thích đi theo đúng video", () => {
    const vi = IDIOMS_COPY.vi.demo;
    expect(idiomsVideoCaption(IDIOMS_VIDEOS.find((v) => v.code === "bai602b")!, vi)).toContain("hit the nail on the head");
    expect(idiomsVideoCaption(IDIOMS_VIDEOS.find((v) => v.code === "song1-l3")!, vi)).toContain("Lesson 3");
    expect(idiomsVideoCaption(IDIOMS_VIDEOS.find((v) => v.code === "song1")!, vi)).toContain("Leo’s First Week");
  });

  it("đường công khai chỉ phát đúng các video trong danh sách", () => {
    expect(idiomsVideoCode("bai601a.mp4")).toBe("bai601a");
    for (const bad of ["bai605a.mp4", "intro601.mp4", "../pages/01.jpg", "bai601a.mp4.json", "bai601a"]) expect(idiomsVideoCode(bad)).toBeNull();
  });
});
