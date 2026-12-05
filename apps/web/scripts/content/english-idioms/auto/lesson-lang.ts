/** Công cụ gắn media chạy song song với việc chuyển khoá sang tiếng Anh: tìm bài ở cả hai tên và chèn chữ đúng ngôn ngữ của bài. */
export function titlePrefixes(prefix: string): string[] {
  const m = /^Bài (\d+) ·$/.exec(prefix);
  return m ? [prefix, `Lesson ${m[1]} ·`] : [prefix];
}

export function wordsFor(lessonTitle: string): { alt(text: string): string; noAudio: string } {
  const english = lessonTitle.startsWith("Lesson ");
  return {
    alt: (text) => (english ? text.replace(/^Minh hoạ: /, "Illustration: ") : text),
    noAudio: english ? "Your browser cannot play this audio." : "Trình duyệt không hỗ trợ phát âm thanh.",
  };
}
