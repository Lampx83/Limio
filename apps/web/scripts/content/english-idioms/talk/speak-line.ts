/** Dòng «🎙️ Speak with Rosie» ở cuối khối «Try speaking, try writing» (khuôn của Book 1, thêm cho Lesson 6–177). */
/** Dòng mời vào phòng nói, y hệt Book 1 (chỉ đổi số bài và chữ «sáu»). */
export function speakLine(n: number, idiomCount: number): string {
  const all = idiomCount === 6 ? "all six idioms" : `all ${idiomCount} idioms`;
  return (
    `<p style="margin:1.2rem 0 .4rem;display:flex;flex-wrap:wrap;align-items:center;gap:.6rem .9rem"><a href="/talk/english-idioms/${n}" style="display:inline-flex;align-items:center;gap:.5rem;padding:.7rem 1.3rem;border-radius:999px;background:#0d4f49;color:#fff;font-weight:600;font-size:1.1rem;text-decoration:none">🎙️ Speak with Rosie</a>` +
    `<span style="font-size:1.05rem;color:#4b5563">Answer Rosie out loud and try to use ${all}. She gives you one tip after each answer.</span></p>`
  );
}

/** Thêm dòng vào cuối html của khối «Try speaking, try writing»; trả null nếu đã có dòng hoặc không phải khối đó. */
export function withSpeakLine(html: string, n: number, idiomCount: number): string | null {
  if (!html.includes('id="muc-noi-thu-viet-thu"') || html.includes("Speak with Rosie")) return null;
  return html + speakLine(n, idiomCount);
}

