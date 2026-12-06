/** Chính tả Mỹ: cùng bộ luật CHUNG của us_english.py. Trả [chữ mới, số chỗ đã đổi]. Không đụng thành ngữ «mum's the word». */
const keepCase = (src: string, dst: string) =>
  src.length > 1 && src === src.toUpperCase() ? dst.toUpperCase() : src[0] === src[0]!.toUpperCase() ? dst[0]!.toUpperCase() + dst.slice(1) : dst;

const word = (pattern: string, to: string): [RegExp, (m: string) => string] => [new RegExp(pattern, "gi"), (m) => keepCase(m, to)];

const RULES: [RegExp, (m: string) => string][] = [
  word("neighbour", "neighbor"),
  word("colour", "color"),
  word("favourite", "favorite"),
  word("honour", "honor"),
  word("recognis", "recogniz"),
  word("realis(?=e|ed|es|ing|ation)", "realiz"),
  word("organis(?=e|ed|es|ing|ation)", "organiz"),
  word("\\bgrey(?=\\b|ing|ish)", "gray"),
  word("\\bcosy\\b", "cozy"),
  word("\\bcentre\\b", "center"),
  word("\\bprogramme\\b", "program"),
  word("\\bpyjamas\\b", "pajamas"),
  word("\\bmummy\\b", "mommy"),
  [/\b[Mm]um\b(?!'s the word)(?!’s the word)/g, (m) => (m[0] === "M" ? "Mom" : "mom")],
];

export function toUsSpelling(text: string): [string, number] {
  let n = 0, out = text;
  for (const [rx, fn] of RULES) out = out.replace(rx, (m) => { n++; return fn(m); });
  return [out, n];
}
