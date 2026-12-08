import { describe, expect, it } from "vitest";
import { DUB_FILMS, findDubFilm, isNarratorLine, parseVtt } from "./dubFilms";

const VTT = `WEBVTT

00:00:02.000 --> 00:00:05.880
Why is there a couch potato on my sofa?

00:00:06.630 --> 00:00:08.794
couch potato

00:00:13.794 --> 00:00:17.434
You've been lying there watching TV all day.

00:00:31.394 --> 00:00:34.958
couch potato: A lazy TV watcher
`;

describe("dubFilms", () => {
  it("đọc mốc và chữ từng câu", () => {
    const c = parseVtt(VTT);
    expect(c).toHaveLength(4);
    expect(c[0]).toEqual({ start: 2, end: 5.88, text: "Why is there a couch potato on my sofa?" });
    expect(c[2]!.start).toBeCloseTo(13.794);
  });

  it("chỉ lồng câu của nhân vật, bỏ câu người dẫn", () => {
    const dub = parseVtt(VTT).filter((x) => !isNarratorLine(x.text, "couch potato"));
    expect(dub.map((x) => x.text)).toEqual([
      "Why is there a couch potato on my sofa?",
      "You've been lying there watching TV all day.",
    ]);
  });

  it("khoá phim là chữ thường và gạch nối, không trùng", () => {
    const keys = DUB_FILMS.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of keys) expect(k).toMatch(/^[a-z0-9-]{1,48}$/);
    expect(findDubFilm("nope")).toBeNull();
  });
});
