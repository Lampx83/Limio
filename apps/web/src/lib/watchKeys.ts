/**
 * Video nằm trong bài văn bản mà người học phải xem đủ: đánh dấu `<video data-watch-key="khoá">`. Bài có video đánh dấu thì điều kiện
 * "xem video" của bài tính theo TỪNG video đó (video khối riêng ở đầu bài, vd video giới thiệu, không tính). Khoá chỉ gồm chữ, số, `_`, `-`.
 */
const VIDEO_TAG = /<video\b[^>]*>/gi;
const KEY = /\sdata-watch-key\s*=\s*(["'])([A-Za-z0-9_-]{1,40})\1/i;

export function requiredWatchKeys(htmls: string[]): string[] {
  const keys = new Set<string>();
  for (const html of htmls) {
    for (const [tag] of html.matchAll(VIDEO_TAG)) {
      const key = KEY.exec(tag)?.[2];
      if (key) keys.add(key);
    }
  }
  return [...keys];
}
