/**
 * Nhận dạng ảnh bằng BYTE THẬT (magic number), không tin `file.type` của client.
 *
 * Vì sao cần: trong multipart, `file.type` do trình duyệt khai theo ĐUÔI TÊN FILE.
 * Một file SVG đặt tên `anh.png` sẽ được khai là `image/png`, qua lọt mọi kiểm tra
 * dựa trên MIME, rồi được lưu với đuôi .png — lúc phục vụ, route gắn
 * `content-type: image/png` cho một thân SVG và trình duyệt hiện ảnh vỡ.
 * (Đã xảy ra thật trên limio.hust.edu.vn, avatar 178 byte SVG, 22/11/2026.)
 *
 * Chỉ nhận 4 định dạng raster mà hệ thống cho phép tải lên. SVG cố ý KHÔNG nằm
 * trong danh sách: SVG là XML, chạy được script, nên không hợp làm ảnh do người
 * dùng tải lên và phục vụ lại từ cùng tên miền.
 */
export type SniffedImageMime = "image/jpeg" | "image/png" | "image/gif" | "image/webp";

/** Đuôi file chuẩn cho mỗi loại đã nhận dạng — dùng khi đặt tên file lưu trữ. */
export const IMAGE_EXT: Record<SniffedImageMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
};

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(buf: Buffer, bytes: number[]): boolean {
  if (buf.length < bytes.length) return false;
  return bytes.every((b, i) => buf[i] === b);
}

function ascii(buf: Buffer, start: number, len: number): string | null {
  if (buf.length < start + len) return null;
  return buf.toString("latin1", start, start + len);
}

/** Trả về loại ảnh đọc được từ byte đầu file, hoặc null nếu không phải ảnh được phép. */
export function sniffImageMime(buf: Buffer): SniffedImageMime | null {
  if (startsWith(buf, PNG_MAGIC)) return "image/png";
  // JPEG: SOI (FF D8) + marker đầu tiên (FF). Đủ để phân biệt, không cần soi EOI.
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return "image/jpeg";
  const head6 = ascii(buf, 0, 6);
  if (head6 === "GIF87a" || head6 === "GIF89a") return "image/gif";
  // WEBP = container RIFF, 4 byte chữ ký ở offset 8.
  if (ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 4) === "WEBP") return "image/webp";
  return null;
}
