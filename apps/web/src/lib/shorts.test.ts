import { describe, expect, it } from "vitest";
import { channelsOf, mergeShorts, parseShorts, shortFileKey, shortFileType, startIndex } from "./shorts";

const one = { id: "piece-of-cake-1", title: "a piece of cake", meaning: "something very easy to do", video: "piece-of-cake-1.mp4", poster: "piece-of-cake-1.jpg", card: "601e", channel: "english-idioms" };

describe("parseShorts", () => {
  it("giữ đúng thứ tự trong danh sách", () => {
    const two = { ...one, id: "b", video: "b.mp4", poster: "b.jpg" };
    expect(parseShorts([one, two]).map((s) => s.id)).toEqual(["piece-of-cake-1", "b"]);
  });

  it("bỏ mục thiếu tên, tệp lạ hoặc trùng mã, không làm hỏng cả trang", () => {
    const list = [one, { ...one, id: "x", title: "" }, { ...one, id: "y", video: "../../secret.mp4" }, { ...one }, null, "abc"];
    expect(parseShorts(list)).toEqual([one]);
  });

  it("mã thẻ không có thật thì bỏ đường dẫn thẻ, vẫn giữ video", () => {
    expect(parseShorts([{ ...one, card: "zzzz" }])[0]!.card).toBeUndefined();
  });

  it("không phải danh sách thì coi như chưa có video", () => {
    expect(parseShorts({})).toEqual([]);
    expect(parseShorts(null)).toEqual([]);
  });
});

describe("kênh", () => {
  const other = { id: "b", title: "b", video: "b.mp4", poster: "b.jpg" };

  it("video có thẻ thành ngữ mà không ghi kênh thì vào kênh English Idioms", () => {
    expect(parseShorts([{ ...one, channel: undefined }])[0]!.channel).toBe("english-idioms");
  });

  it("giữ kênh ghi trong danh sách; mã kênh lạ thì bỏ", () => {
    expect(parseShorts([{ ...other, channel: "chinese-hsk" }])[0]!.channel).toBe("chinese-hsk");
    expect(parseShorts([{ ...other, channel: "../x" }])[0]!.channel).toBeUndefined();
  });

  it("liệt kê mỗi kênh một lần, có tên đọc được", () => {
    const list = parseShorts([one, { ...other, channel: "chinese-hsk" }, { ...one, id: "c" }]);
    expect(channelsOf(list)).toEqual([
      { slug: "english-idioms", name: "English Idioms" },
      { slug: "chinese-hsk", name: "Chinese Hsk" },
    ]);
  });
});

describe("mergeShorts", () => {
  const video = (id: string, card?: string, file = id) =>
    ({ id, title: id, meaning: "", video: `${file}.mp4`, poster: `${file}.jpg`, ...(card ? { card } : {}) });

  it("bộ mới của một thành ngữ thay cả cụm cũ, đúng chỗ, kể cả khi mã video đổi", () => {
    const old = [video("a-1", "601a"), video("piece-of-cake-1", "601e"), video("piece-of-cake-2", "601e"), video("z")];
    const add = [video("a-piece-of-cake-1", "601e"), video("a-piece-of-cake-2", "601e")];
    expect(mergeShorts(old, add).map((s) => s.id)).toEqual(["a-1", "a-piece-of-cake-1", "a-piece-of-cake-2", "z"]);
  });

  it("thành ngữ chưa có thì nối vào cuối, video cũ giữ nguyên", () => {
    expect(mergeShorts([video("a-1", "601a")], [video("b-1", "601b"), video("w")]).map((s) => s.id)).toEqual(["a-1", "b-1", "w"]);
  });

  it("video không có thẻ thì thay theo mã", () => {
    expect(mergeShorts([video("w", undefined, "cu")], [video("w", undefined, "moi")])).toEqual([video("w", undefined, "moi")]);
  });
});

describe("tệp của Shorts", () => {
  it("chỉ nhận video và ảnh bìa tên gọn", () => {
    expect(shortFileType("piece-of-cake-1.mp4")).toBe("video/mp4");
    expect(shortFileType("a.jpg")).toBe("image/jpeg");
    for (const bad of ["index.json", "a.html", "../a.mp4", "x/a.mp4", "A B.mp4", ".mp4"]) expect(shortFileType(bad)).toBeNull();
  });

  it("nằm trong thư mục riêng của Shorts", () => {
    expect(shortFileKey("a.mp4")).toEqual({ layer: "private", key: "shorts/a.mp4" });
  });
});

describe("startIndex", () => {
  const list = parseShorts([one, { ...one, id: "b", video: "b.mp4", poster: "b.jpg" }]);
  it("mở đúng video trong link chia sẻ", () => {
    expect(startIndex(list, "b")).toBe(1);
  });
  it("link lạ hoặc không có thì bắt đầu từ đầu", () => {
    expect(startIndex(list, "khong-co")).toBe(0);
    expect(startIndex(list, undefined)).toBe(0);
  });
});
