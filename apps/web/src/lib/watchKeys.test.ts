import { describe, expect, it } from "vitest";
import { requiredWatchKeys } from "./watchKeys";

describe("requiredWatchKeys — video trong bài văn bản phải xem đủ", () => {
  it("lấy khoá của mọi video có data-watch-key, giữ thứ tự, không lặp", () => {
    const a = '<p>x</p><video controls data-watch-key="bai001a" src="/1.mp4"></video><video data-watch-key=\'bai001b\'></video>';
    const b = '<video poster="/p.jpg" data-watch-key="bai001c"></video><video data-watch-key="bai001a"></video>';
    expect(requiredWatchKeys([a, b])).toEqual(["bai001a", "bai001b", "bai001c"]);
  });

  it("bỏ qua video không đánh dấu, thẻ khác có thuộc tính trùng tên và khoá sai dạng", () => {
    expect(requiredWatchKeys(['<video src="/1.mp4"></video><div data-watch-key="x"></div><video data-watch-key="có dấu"></video>'])).toEqual([]);
  });
});
