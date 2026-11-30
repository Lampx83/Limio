import { describe, expect, it } from "vitest";
import { IMAGE_EXT, looksLikeSvg, sniffImageMime, sniffUploadedImage } from "./imageSniff";

const png = () => Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const jpeg = () => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]);
const gif = (v: "87a" | "89a") => Buffer.from(`GIF${v}xxxxxx`, "latin1");
const webp = () => {
  const b = Buffer.alloc(16);
  b.write("RIFF", 0, "latin1");
  b.writeUInt32LE(8, 4);
  b.write("WEBP", 8, "latin1");
  return b;
};

describe("sniffImageMime", () => {
  it("nhận ra đúng 4 định dạng ảnh được phép", () => {
    expect(sniffImageMime(png())).toBe("image/png");
    expect(sniffImageMime(jpeg())).toBe("image/jpeg");
    expect(sniffImageMime(gif("87a"))).toBe("image/gif");
    expect(sniffImageMime(gif("89a"))).toBe("image/gif");
    expect(sniffImageMime(webp())).toBe("image/webp");
  });

  // Ca thật đã xảy ra trên limio.hust.edu.vn (22/11/2026): avatar của một tài
  // khoản là 178 byte SVG nhưng tên file .png, nên route phục vụ với
  // content-type: image/png — trình duyệt không giải mã được, hiện ảnh vỡ ở
  // mọi nơi. Trình duyệt tự khai file.type theo đuôi tên file, nên khai báo
  // của client KHÔNG đủ để tin.
  it("từ chối SVG đội lốt PNG", () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="120"></svg>',
      "utf8",
    );
    expect(sniffImageMime(svg)).toBeNull();
  });

  it("từ chối nội dung không phải ảnh", () => {
    expect(sniffImageMime(Buffer.from("%PDF-1.7\n", "latin1"))).toBeNull();
    expect(sniffImageMime(Buffer.from("xin chào", "utf8"))).toBeNull();
    // RIFF nhưng không phải WEBP (vd. file .wav)
    const wav = Buffer.alloc(16);
    wav.write("RIFF", 0, "latin1");
    wav.write("WAVE", 8, "latin1");
    expect(sniffImageMime(wav)).toBeNull();
  });

  it("không đọc quá cuối buffer khi file quá ngắn", () => {
    expect(sniffImageMime(Buffer.alloc(0))).toBeNull();
    expect(sniffImageMime(Buffer.from([0x89, 0x50]))).toBeNull();
    expect(sniffImageMime(Buffer.from("RIFF", "latin1"))).toBeNull();
  });
});

describe("looksLikeSvg", () => {
  it("nhận ra SVG dù có BOM, khai báo XML, chú thích hay khoảng trắng đầu file", () => {
    expect(looksLikeSvg(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>', "utf8"))).toBe(true);
    expect(looksLikeSvg(Buffer.from('\n\t <svg viewBox="0 0 10 10"></svg>', "utf8"))).toBe(true);
    expect(looksLikeSvg(Buffer.from('<?xml version="1.0"?><svg></svg>', "utf8"))).toBe(true);
    expect(looksLikeSvg(Buffer.from("<!-- vẽ tay --><SVG></SVG>", "utf8"))).toBe(true);
    expect(looksLikeSvg(Buffer.from("﻿<svg></svg>", "utf8"))).toBe(true);
  });

  it("không nhận HTML, ảnh nhị phân hay chữ thường", () => {
    expect(looksLikeSvg(Buffer.from("<html><body><svg></svg></body></html>", "utf8"))).toBe(false);
    expect(looksLikeSvg(png())).toBe(false);
    expect(looksLikeSvg(Buffer.from("xin chào", "utf8"))).toBe(false);
    expect(looksLikeSvg(Buffer.alloc(0))).toBe(false);
  });
});

describe("sniffUploadedImage", () => {
  it("chỉ trả SVG khi route cho phép SVG", () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>', "utf8");
    expect(sniffUploadedImage(svg, { allowSvg: true })).toBe("image/svg+xml");
    expect(sniffUploadedImage(svg)).toBeNull();
  });

  it("ảnh raster thì cho phép SVG hay không cũng như nhau", () => {
    expect(sniffUploadedImage(png())).toBe("image/png");
    expect(sniffUploadedImage(png(), { allowSvg: true })).toBe("image/png");
    expect(sniffUploadedImage(webp(), { allowSvg: true })).toBe("image/webp");
  });

  it("mọi loại trả về đều có đuôi file trong IMAGE_EXT", () => {
    expect(IMAGE_EXT["image/svg+xml"]).toBe("svg");
    expect(IMAGE_EXT[sniffUploadedImage(jpeg())!]).toBe("jpg");
  });
});
