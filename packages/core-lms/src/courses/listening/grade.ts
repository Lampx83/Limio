/**
 * Chấm nới cho form và dictation của bài nghe: chỉ dùng cho khối `listening_lesson`, không đổi cách chấm của Bài luyện hay Đề thi.
 */

const NOT = /\b(do|does|did|is|are|was|were|have|has|had|would|could|should|must|need)n't\b/g;
const IS = /\b(what|where|who|how|when|why|that|there|here|it|he|she|name)'s\b/g;

/** Chữ thường, một kiểu dấu nháy, dạng rút gọn viết đủ. */
function expand(raw: string): string {
  return raw
    .normalize("NFKC")
    .replace(/[\u2018\u2019\u02BC\u0060\u00B4]/g, "'")
    .replace(/[\u2010-\u2015]/g, "-")
    .toLowerCase()
    .replace(/\bo\.?k\b\.?/g, "okay")
    .replace(/\bcan't\b/g, "cannot")
    .replace(/\bcan not\b/g, "cannot")
    .replace(/\bwon't\b/g, "will not")
    .replace(NOT, "$1 not")
    .replace(IS, "$1 is")
    .replace(/\bi'm\b/g, "i am")
    .replace(/'re\b/g, " are")
    .replace(/'ve\b/g, " have")
    .replace(/'ll\b/g, " will")
    .replace(/'d\b/g, " would");
}

/** Tên có dấu nối hoặc dấu nháy (Al-Mansour, O'Brien) viết liền hay cách đều được. */
function sentenceForms(raw: string): string[] {
  const s = expand(raw);
  return ["", " "].map((sep) =>
    s
      .replace(/['-]/g, sep)
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

export function gradeDictation(given: string, key: string): boolean {
  const keys = sentenceForms(key);
  return sentenceForms(given).some((g) => g !== "" && keys.includes(g));
}

/** Email giữ dấu chấm và @; còn lại chỉ so chữ và số nên khoảng trắng, gạch nối trong số điện thoại không quan trọng. */
function fieldForm(raw: string, email: boolean): string {
  const s = expand(raw);
  if (email) return s.replace(/\s+/g, "");
  return s.replace(/^\s*(a|an|the)\s+/, "").replace(/[^\p{L}\p{N}]/gu, "");
}

/** So ý theo từ khoá: bỏ dấu tiếng Việt, dấu câu và dấu nối; so theo từng từ nên "her" không khớp "mother". */
const words = (raw: string) => ` ${expand(raw).normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const NEGATIVE = / (not|no|never|cannot) /;

export function hasKeyword(text: string, keyword: string): boolean {
  const k = words(keyword).trimEnd();
  return words(text).includes(keyword.endsWith("*") ? k : `${k} `);
}

export function matchesIdea(given: string, row: { answers: string[]; keywords?: string[][]; need?: number }): boolean {
  if (!row.keywords || !given.trim()) return false;
  // "not friendly" có từ khoá nhưng trái ý: để sinh viên tự so với câu mẫu.
  if (NEGATIVE.test(words(given)) && !NEGATIVE.test(words(row.answers[0]!))) return false;
  return row.keywords.filter((group) => group.some((k) => hasKeyword(given, k))).length >= (row.need ?? row.keywords.length);
}

export interface GradableRow { before?: string; after?: string; kind?: string; answers: string[]; keywords?: string[][]; need?: number }

export function gradeField(raw: string, row: GradableRow): boolean {
  if (matchesIdea(raw, row)) return true;
  // "at 6:15", "about 6:45": giới từ trước giờ, ngày không phải thứ cần nghe.
  const given = row.kind === "datetime" ? raw.replace(/^\s*((at|about|around|on|in)\s+)+/i, "") : raw;
  return row.answers.some((answer) => {
    const email = answer.includes("@");
    const key = fieldForm(answer, email);
    let g = fieldForm(given, email).replace(/\.$/, "");
    if (!g) return false;
    if (g === key) return true;
    // Sinh viên chép lại cả phần in sẵn ("Alessandro Ricci", "chris.obrien21@email.com"): vẫn đúng.
    const before = fieldForm(row.before ?? "", email);
    const after = fieldForm(row.after ?? "", email);
    if (before && g.startsWith(before)) g = g.slice(before.length);
    if (g === key) return true;
    return !!after && g.endsWith(after) && g.slice(0, -after.length) === key;
  });
}
