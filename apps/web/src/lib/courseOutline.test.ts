import { describe, expect, it } from "vitest";
import { visibleOutline } from "./courseOutline";

const lesson = (id: string, isHidden = false) => ({ id, isHidden });

describe("visibleOutline", () => {
  it("trang khoá công khai không liệt kê chương ẩn hay bài ẩn", () => {
    const modules = [
      { id: "new", isHidden: false, lessons: [lesson("a"), lesson("b", true)] },
      { id: "old", isHidden: true, lessons: [lesson("c")] },
      { id: "empty", isHidden: false, lessons: [] },
    ];
    expect(visibleOutline(modules)).toEqual([
      { id: "new", isHidden: false, lessons: [lesson("a")] },
      { id: "empty", isHidden: false, lessons: [] },
    ]);
  });
});
