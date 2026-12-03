/**
 * Thêm Bài 0.2 (vần), 0.3 (phụ âm đầu), 0.4 (ghép âm) — bản chữ, chưa có audio — vào module "Chủ đề 0 · 开始之前" của hsk-1-goc,
 * sau Bài 0.1 do người khác tạo. Module phải có sẵn (script không tạo, không đổi thứ tự module).
 *   tsx scripts/add-hsk1-pronunciation.ts <nhật ký> <email chủ> [--dry-run] [--rollback]
 * Idempotent: bài trùng tiêu đề thì bỏ qua. Hoàn tác: --rollback xoá các bài theo nhật ký.
 * Không đọc cột `type` của khối có sẵn (enum prod mới hơn client dev).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";
import { createLesson, deleteLesson } from "../src/courses/lessons";
import { createContentItem, deleteContentItem } from "../src/courses/contents";
import { validateContentPayload } from "../src/courses/contentSchemas";
import { PracticeSpec, practiceProblems } from "./practice-spec";
import { importPractice } from "./import-course";

const args = process.argv.slice(2);
const [logFile, email] = args.filter((a) => !a.startsWith("--"));
const dry = args.includes("--dry-run");
const rollback = args.includes("--rollback");
if (!logFile || !email) throw new Error("Cần <nhật ký> <email chủ>");

// ───────────────────────── Bộ dựng HTML (cùng kiểu với các bài HSK 1 hiện có) ─────────────────────────
const MUTED = "rgba(127,127,127,0.95)";
const LINE = "rgba(127,127,127,0.32)";
const P = "margin:.7rem 0;font-size:1.25rem;line-height:1.8";
const hz = (s: string) => `<span style="font-size:1.3em">${s}</span>`;
const h2 = (id: string, zh: string, vi: string) =>
  `<h2 id="${id}" style="font-size:1.7rem;margin:2.4rem 0 .9rem;scroll-margin-top:5rem;display:flex;align-items:center;gap:.65rem;padding-bottom:.45rem;border-bottom:2px solid rgba(59,130,246,.38);color:rgb(40,118,245)"><span>${hz(zh)} · ${vi}</span></h2>`;
const p = (s: string) => `<p style="${P}">${s}</p>`;
const ul = (items: string[]) => `<ul style="margin:.6rem 0;padding-left:1.3rem;font-size:1.25rem;line-height:1.8">${items.map((i) => `<li style="margin:.3rem 0">${i}</li>`).join("")}</ul>`;
const COLORS = { blue: "59,130,246", green: "34,139,110", amber: "217,119,6", violet: "139,92,246" } as const;
const callout = (kind: keyof typeof COLORS, label: string, inner: string, aria = label) =>
  `<section aria-label="${aria}" style="border-left:4px solid rgba(${COLORS[kind]},.55);background:rgba(${COLORS[kind]},.06);border-radius:.35rem;padding:.9rem 1.1rem;margin:1.2rem 0"><div style="font-size:1rem;font-weight:600;color:${MUTED};letter-spacing:.04em;text-transform:uppercase;margin:0 0 .35rem">${label}</div>${inner}</section>`;
const cp = (s: string) => `<p style="margin:0 0 .5rem;font-size:1.25rem;line-height:1.7">${s}</p>`;
const cul = (items: string[]) => `<ul style="margin:0;padding-left:1.3rem;font-size:1.25rem;line-height:1.7">${items.map((i) => `<li style="margin:.3rem 0">${i}</li>`).join("")}</ul>`;
const TH = "padding:.55rem .6rem;text-align:left;font-size:1rem;font-weight:600;background:rgba(13,148,136,.10);border-bottom:2px solid rgba(13,148,136,.35)";
const TD = `padding:.55rem .6rem;border-bottom:1px solid ${LINE};font-size:1.25rem;line-height:1.7;vertical-align:top`;
const table = (head: string[], rows: string[][]) =>
  `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;margin:.7rem 0"><thead><tr>${head.map((h) => `<th style="${TH}">${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td style="${TD}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const goals = (items: string[]) => callout("blue", "Mục tiêu bài học", cp("Học xong bài này, bạn có thể:") + cul(items), "Mục tiêu bài học");
const summary = (items: string[]) => callout("green", "Tổng kết", cul(items), "Tổng kết bài học");
const NO_AUDIO = callout(
  "violet",
  "Về âm thanh",
  cp("Bài này chưa có audio riêng. Mô tả bằng chữ chỉ cho bạn cách đọc gần đúng, nên hãy so với giọng đọc thật: sang bài Khởi động của Chủ đề 1, bấm nút loa ở từng thẻ từ, nghe vài lần rồi đối chiếu với những gì bạn vừa học."),
  "Về âm thanh",
);
const PRACTICE_INTRO = p("Làm các câu dưới đây để kiểm tra những gì vừa học. Sai cũng không sao, mỗi câu có giải thích.");

// ───────────────────────── Câu luyện (chỉ trắc nghiệm chữ) ─────────────────────────
type Q = { q: string; right: string; wrong: [string, string, string]; why: string };
/** Vị trí đáp án đúng xoay vòng theo số thứ tự câu để không lúc nào cũng đứng đầu (xác định). */
function mcqs(list: Q[]) {
  return list.map((x, i) => {
    const opts = [...x.wrong];
    opts.splice((i * 3 + 1) % 4, 0, x.right);
    return { type: "mcq" as const, prompt: x.q, options: opts.map((label) => ({ label, isCorrect: label === x.right })), explanation: x.why };
  });
}

// ───────────────────────── Bài 2: vần ─────────────────────────
const L2 = {
  title: "Bài 0.2 · 韵母「Vần cơ bản」",
  description: "Sáu vần đơn, các vần ghép thường gặp và cách viết y, w khi vần đứng một mình.",
  durationMin: 12,
  html: [
    goals([
      "Đọc sáu vần đơn a, o, e, i, u, ü.",
      "Đọc được các vần ghép thường gặp bằng cách so với tiếng Việt.",
      "Biết cách viết y, w và ü khi vần đứng một mình hoặc sau j, q, x.",
    ]),
    h2("muc-van-don", "单韵母", "Sáu vần đơn"),
    p("Phần lớn các vần có cách đọc gần với tiếng Việt. Mô tả dưới đây là gần đúng, nghe giọng thật mới chuẩn."),
    table(
      ["Vần", "Gần với tiếng Việt", "Mẹo"],
      [
        ["a", "«a»", "Mở miệng rộng, lưỡi thấp."],
        ["o", "«ô»", "Môi tròn. Sau b, p, m, f thường nghe như «ua» ngắn: bō nghe gần «pua»."],
        ["e", "gần «ơ», lùi về sau hơn", "Đọc «ô» rồi bỏ tròn môi, kéo môi sang hai bên."],
        ["i", "«i»", "Môi bẹt, lưỡi cao."],
        ["u", "«u»", "Môi tròn và chúm."],
        ["ü", "không có trong tiếng Việt", "Đọc «i» nhưng chúm môi như đọc «u», giữ nguyên vị trí lưỡi của «i»."],
      ],
    ),
    callout(
      "amber",
      "Lưu ý chữ ü",
      cp("Ü viết hai chấm khi đứng sau n hoặc l: nǚ, lǜ. Sau <strong>j, q, x</strong> và <strong>y</strong>, hai chấm được bỏ nhưng vẫn đọc là ü: ju, qu, xu, yu đều là ü, không phải u.") +
        cp("Vần e đứng sau i hoặc ü (ie, üe) đọc gần «ê»: xiè, xué."),
      "Lưu ý chữ ü",
    ),
    h2("muc-van-ghep", "复韵母", "Vần ghép thường gặp"),
    table(
      ["Vần", "Gần với tiếng Việt", "Ví dụ trong khoá"],
      [
        ["ai", "«ai»", `tài ${hz("太")}`],
        ["ei", "«ây»", `méi ${hz("没")}`],
        ["ao", "«ao»", `hǎo ${hz("好")}`],
        ["ou", "«âu»", `yǒu ${hz("有")}`],
        ["an", "«an»", `hàn ${hz("汉")}`],
        ["en", "«ân»", `rén ${hz("人")}`],
        ["ang", "«ang»", `máng ${hz("忙")}`],
        ["eng", "«ơng»", `péng ${hz("朋")}`],
        ["ong", "gần «ung»", `zhōng ${hz("中")}`],
        ["in / ing", "«in» / «inh»", `nín ${hz("您")}, míng ${hz("名")}`],
        ["ian", "«iên»", `jiàn ${hz("见")}`],
      ],
    ),
    callout(
      "amber",
      "Chỗ người Việt hay nhầm",
      cul([
        "<strong>ong</strong> không đọc như «ong» của tiếng Việt: zhōng gần «trung» hơn «trong».",
        "<strong>ei</strong> đọc «ây» và <strong>ou</strong> đọc «âu», chứ không phải «ê-i» và «ô-u» tách rời.",
        "<strong>eng</strong> kết thúc bằng âm mũi sau (như «ơng»), khác với <strong>en</strong> kết thúc bằng âm mũi trước (như «ân»).",
      ]),
      "Chỗ người Việt hay nhầm",
    ),
    h2("muc-y-w", "y · w", "Khi vần đứng một mình"),
    p("Vần bắt đầu bằng i, u hoặc ü mà không có phụ âm đứng trước thì đổi cách viết cho dễ đọc. Đây chỉ là quy tắc chính tả, cách đọc không đổi:"),
    table(
      ["Vần", "Viết thành", "Ví dụ"],
      [
        ["i", "yi", `yī ${hz("一")}`],
        ["iou", "you", `yǒu ${hz("有")}`],
        ["u, uo", "wu, wo", `wǒ ${hz("我")}`],
        ["ü, üe", "yu, yue", `yuè ${hz("月")}`],
      ],
    ),
    NO_AUDIO,
    h2("muc-cach-luyen", "练习", "Cách luyện"),
    ul([
      "Đọc chậm từng vần, nhìn gương để kiểm tra môi: a mở, i bẹt, u và ü tròn.",
      "Cặp u – ü: đọc «u», giữ môi tròn, rồi nâng lưỡi lên như đọc «i». Đó là ü.",
      "Đọc to các từ trong bảng ví dụ ba lần, mỗi lần chậm lại.",
    ]),
  ].join(""),
  practiceTitle: "Luyện vần",
  questions: mcqs([
    { q: "Vần ü đọc thế nào?", right: "Đọc «i» nhưng chúm môi tròn", wrong: ["Đọc «u» với môi bẹt", "Đọc «ô» mở rộng miệng", "Đọc «ư» như tiếng Việt"], why: "ü có vị trí lưỡi của «i» nhưng môi tròn như khi đọc «u»." },
    { q: "Trong «ju», vần được đọc là gì?", right: "ü", wrong: ["u như «u» tiếng Việt", "ô", "ư"], why: "Sau j, q, x, y, hai chấm của ü được bỏ nhưng vẫn đọc là ü." },
    { q: "Vần «ei» gần nhất với vần nào của tiếng Việt?", right: "«ây»", wrong: ["«ôi»", "«ơi»", "«ai»"], why: "ei đọc liền thành «ây», ví dụ méi nghe gần «mấy»." },
    { q: "Vần «ou» gần nhất với vần nào của tiếng Việt?", right: "«âu»", wrong: ["«ao»", "«ô»", "«ơ»"], why: "ou đọc liền thành «âu», đừng tách thành «ô» rồi «u»." },
    { q: "Vần i đứng một mình (không có phụ âm) được viết là gì?", right: "yi", wrong: ["wi", "yu", "wu"], why: "i đứng một mình thành yi, ví dụ yī (一). wu là cách viết của u, yu là của ü." },
    { q: "Vần uo đứng một mình được viết là gì?", right: "wo", wrong: ["yo", "uo", "wu"], why: "u đứng đầu âm tiết đổi thành w: uo → wo, ví dụ wǒ (我)." },
    { q: "Vần nào đọc gần «iên» của tiếng Việt?", right: "ian", wrong: ["ang", "ong", "ei"], why: "ian gần «iên», ví dụ jiàn (见) nghe gần «chiến»." },
    { q: "Vần «ong» trong zhōng (中) đọc gần với âm nào?", right: "«ung»", wrong: ["«ong» tiếng Việt", "«ơng»", "«ang»"], why: "ong đọc gần «ung», nên zhōng nghe gần «trung», không phải «trong»." },
  ]),
  summary: summary([
    "Sáu vần đơn: a, o, e, i, u, ü. Phần khó nhất là ü: «i» với môi tròn.",
    "Sau j, q, x, y, chữ u thật ra đọc là ü.",
    "ei ≈ «ây», ou ≈ «âu», ong ≈ «ung», ian ≈ «iên».",
    "i, u, ü đứng một mình viết thành yi, wu, yu.",
  ]),
};

// ───────────────────────── Bài 3: phụ âm đầu ─────────────────────────
const L3 = {
  title: "Bài 0.3 · 声母「Phụ âm đầu」",
  description: "21 phụ âm đầu chia sáu nhóm, cặp bật hơi và không bật hơi, nhóm cong lưỡi.",
  durationMin: 15,
  html: [
    goals([
      "Chia 21 phụ âm đầu thành sáu nhóm để nhớ.",
      "Phân biệt cặp bật hơi và không bật hơi bằng cách thử tờ giấy.",
      "Biết nhóm cong lưỡi zh, ch, sh, r và cách đọc chữ i đứng sau chúng.",
    ]),
    h2("muc-sau-nhom", "声母", "Sáu nhóm phụ âm"),
    p("Học theo nhóm dễ nhớ hơn học từng chữ cái. Cột «gần với tiếng Việt» chỉ là điểm tựa; một số âm không có trong tiếng Việt."),
    table(
      ["Nhóm", "Phụ âm", "Gần với tiếng Việt"],
      [
        ["1. Hai môi, răng môi", "b, p, m, f", "b ≈ «p» trong «pa» (không phải «b» tiếng Việt); p ≈ như b nhưng bật hơi mạnh; m ≈ «m»; f ≈ «ph»."],
        ["2. Đầu lưỡi", "d, t, n, l", "d ≈ «t» tiếng Việt; t ≈ «th» (bật hơi); n ≈ «n»; l ≈ «l»."],
        ["3. Cuống lưỡi", "g, k, h", "g ≈ «c, k» tiếng Việt; k ≈ như g nhưng bật hơi mạnh; h ≈ «kh» nhẹ."],
        ["4. Lưỡi mặt (môi bẹt)", "j, q, x", "j ≈ gần «ch» của «chi»; q ≈ như j nhưng bật hơi; x ≈ gần «xi», lưỡi bẹt."],
        ["5. Đầu lưỡi phẳng", "z, c, s", "z ≈ «ts» dính liền, không có trong tiếng Việt; c ≈ như z nhưng bật hơi; s ≈ «x» (giọng miền Bắc)."],
        ["6. Cong lưỡi", "zh, ch, sh, r", "zh ≈ «tr»; ch ≈ như zh nhưng bật hơi; sh ≈ «s» cong lưỡi; r ≈ «r» cong lưỡi, nhẹ."],
      ],
    ),
    p("Hai điểm khiến người Việt thường đọc lệch: tiếng Việt không phân biệt bật hơi như tiếng Trung, và người miền Bắc thường chưa quen cong lưỡi ở nhóm 6."),
    h2("muc-bat-hoi", "送气", "Bật hơi và không bật hơi"),
    p("Sáu cặp phụ âm chỉ khác nhau ở chỗ có bật hơi hay không:"),
    table(
      ["Không bật hơi", "Bật hơi"],
      [
        ["b", "p"],
        ["d", "t"],
        ["g", "k"],
        ["j", "q"],
        ["z", "c"],
        ["zh", "ch"],
      ],
    ),
    callout(
      "amber",
      "Thử bằng tờ giấy",
      cp("Cầm một tờ giấy mỏng trước miệng. Khi đọc <strong>p, t, k, q, c, ch</strong> (bật hơi), tờ giấy bay rõ. Khi đọc <strong>b, d, g, j, z, zh</strong>, tờ giấy gần như đứng yên.") +
        cp("Đây là chỗ đổi nghĩa: bā ≠ pā, dà ≠ tà. Đừng bỏ qua."),
      "Thử bằng tờ giấy",
    ),
    h2("muc-i-dac-biet", "zhi chi shi", "Chữ i sau zh, ch, sh, r, z, c, s"),
    p(`Sau bảy phụ âm này, chữ <strong>i</strong> không đọc là «i». Nó chỉ là phần kéo dài của chính phụ âm, nghe gần «ư» mờ. Ví dụ ${hz("是")} shì nghe gần «sư» thanh 4, chứ không phải «si».`),
    NO_AUDIO,
    h2("muc-cach-luyen", "练习", "Cách luyện"),
    ul([
      "Đọc mỗi nhóm một lượt cùng vần a: ba, pa, ma, fa; da, ta, na, la; ga, ka, ha.",
      "Làm lại cặp bật hơi với tờ giấy trước gương cho đến khi tờ giấy bay đúng chỗ.",
      "Đọc nhóm 6 chậm, giữ đầu lưỡi cong lên chạm vòm trên trước khi bật ra.",
    ]),
  ].join(""),
  practiceTitle: "Luyện phụ âm đầu",
  questions: mcqs([
    { q: "Phụ âm nào làm tờ giấy bay (bật hơi)?", right: "p", wrong: ["b", "d", "g"], why: "p, t, k, q, c, ch là các âm bật hơi. b, d, g, j, z, zh không bật hơi." },
    { q: "Pinyin «h» gần với âm nào của tiếng Việt nhất?", right: "«kh»", wrong: ["«h»", "«g»", "«ph»"], why: "h trong pinyin là âm xát ở cuống lưỡi, gần «kh» của tiếng Việt." },
    { q: "Pinyin «f» gần với âm nào của tiếng Việt?", right: "«ph»", wrong: ["«b»", "«v»", "«p»"], why: "f là âm răng môi, giống «ph» của tiếng Việt." },
    { q: "Pinyin «d» (không bật hơi) gần với âm nào của tiếng Việt?", right: "«t»", wrong: ["«đ»", "«th»", "«d»"], why: "d trong pinyin không bật hơi nên gần «t» tiếng Việt. Còn t của pinyin bật hơi, gần «th»." },
    { q: "Nhóm nào là nhóm phụ âm cong lưỡi?", right: "zh, ch, sh, r", wrong: ["b, p, m, f", "j, q, x", "d, t, n, l"], why: "Chữ h đi sau z, c, s là dấu hiệu cong lưỡi, cộng thêm r." },
    { q: "Trong shì (是), chữ i đọc thế nào?", right: "Không đọc thành «i», chỉ kéo dài phụ âm sh", wrong: ["Đọc «i» như «si»", "Đọc «ê»", "Đọc «ơ»"], why: "Sau zh, ch, sh, r, z, c, s, chữ i chỉ là phần kéo dài của phụ âm, nghe gần «ư» mờ." },
    { q: "Cặp nào chỉ khác nhau ở chỗ bật hơi?", right: "g – k", wrong: ["m – n", "f – h", "l – r"], why: "g và k cùng chỗ phát âm, chỉ khác bật hơi. Các cặp còn lại khác chỗ phát âm." },
    { q: "Trong «bā» và «pā», điều gì khác nhau?", right: "bā không bật hơi, pā bật hơi", wrong: ["bā có thanh khác pā", "Hai âm giống hệt nhau", "pā có vần khác bā"], why: "Chỉ phụ âm đầu khác nhau (b không bật hơi, p bật hơi), và nó đổi nghĩa." },
  ]),
  summary: summary([
    "21 phụ âm chia sáu nhóm: b p m f / d t n l / g k h / j q x / z c s / zh ch sh r.",
    "Sáu cặp khác nhau ở bật hơi: b–p, d–t, g–k, j–q, z–c, zh–ch. Thử bằng tờ giấy.",
    "d tiếng Trung gần «t» tiếng Việt, t gần «th»; h gần «kh»; f gần «ph».",
    "Sau zh, ch, sh, r, z, c, s, chữ i không đọc là «i».",
  ]),
};

// ───────────────────────── Bài 4: ghép âm ─────────────────────────
const L4 = {
  title: "Bài 0.4 · 拼读「Ghép âm và đọc thành tiếng」",
  description: "Ghép phụ âm, vần, thanh thành âm tiết; đọc các từ đầu tiên; luật biến thanh 3+3, 不, 一.",
  durationMin: 15,
  html: [
    goals([
      "Ghép phụ âm, vần và thanh thành một âm tiết.",
      "Đọc to các từ đầu tiên của Chủ đề 1 từ pinyin.",
      "Biết ba luật biến thanh thường gặp: 3+3, 不 và 一.",
    ]),
    h2("muc-ghep", "拼读", "Ghép âm tiết"),
    p("Công thức luôn là <strong>phụ âm đầu + vần + thanh</strong>. Đọc từ trái sang phải, nối liền, không ngắt giữa phụ âm và vần."),
    table(
      ["Chữ", "Phụ âm", "Vần", "Thanh", "Âm tiết"],
      [
        [hz("你"), "n", "i", "3", "nǐ"],
        [hz("好"), "h", "ao", "3", "hǎo"],
        [hz("谢"), "x", "ie", "4", "xiè"],
        [hz("再"), "z", "ai", "4", "zài"],
        [hz("见"), "j", "ian", "4", "jiàn"],
        [hz("师"), "sh", "i", "1", "shī"],
        [hz("中"), "zh", "ong", "1", "zhōng"],
        [hz("国"), "g", "uo", "2", "guó"],
      ],
    ),
    h2("muc-doc-tu", "词", "Đọc cả từ"),
    p("Đọc từng âm tiết trước, rồi nối lại. Che cột pinyin để thử đọc từ chữ Hán sau khi đã nhớ."),
    table(
      ["Từ", "Pinyin", "Nghĩa"],
      [
        [hz("你好"), "nǐ hǎo", "xin chào"],
        [hz("谢谢"), "xièxie", "cảm ơn"],
        [hz("再见"), "zàijiàn", "tạm biệt"],
        [hz("老师"), "lǎoshī", "thầy cô, giáo viên"],
        [hz("学生"), "xuéshēng", "học sinh, sinh viên"],
        [hz("朋友"), "péngyou", "bạn"],
        [hz("中国"), "Zhōngguó", "Trung Quốc"],
        [hz("人"), "rén", "người"],
      ],
    ),
    h2("muc-bian-diao", "变调", "Ba luật biến thanh"),
    p("Khi nói nhanh, một số thanh đổi theo thanh đứng cạnh. Biết ba luật sau là đủ cho cấp độ đầu:"),
    table(
      ["Luật", "Cách đọc", "Ví dụ"],
      [
        ["Hai thanh 3 đứng liền", "Âm đầu đọc thành thanh 2", `nǐ hǎo đọc thành ní hǎo (${hz("你好")})`],
        [`${hz("不")} bù trước thanh 4`, "bù đọc thành bú", `bú shì (${hz("不是")})`],
        [`${hz("一")} yī trước thanh 4`, "yī đọc thành yí", `yí gè (${hz("一个")})`],
        [`${hz("一")} yī trước thanh 1, 2, 3`, "yī đọc thành yì", `yì nián (${hz("一年")})`],
      ],
    ),
    callout(
      "violet",
      "Khoá này ghi pinyin thế nào?",
      cp("Với hai thanh 3 liền nhau, khoá này vẫn ghi thanh gốc: <strong>nǐ hǎo</strong>, và bạn tự chuyển khi đọc. Với <strong>不</strong> và <strong>一</strong>, khoá ghi đúng như cách đọc thực tế: <strong>bú shì</strong>, <strong>yí gè</strong>. Nếu thấy hai kiểu ghi khác nhau, đó là chủ ý."),
      "Cách ghi pinyin trong khoá",
    ),
    NO_AUDIO,
    h2("muc-cach-luyen", "练习", "Cách luyện"),
    ul([
      "Mỗi ngày đọc to cả bảng từ ở trên một lần, giữ đúng thanh.",
      "Sang Chủ đề 1, pinyin hiện sẵn dưới chữ Hán. Hãy đọc pinyin thành tiếng trước, rồi mới nhìn chữ Hán.",
      "Chưa cần nhớ cách viết chữ Hán ở giai đoạn này. Chỉ cần nhận ra mặt chữ và đọc được.",
    ]),
  ].join(""),
  practiceTitle: "Luyện ghép âm",
  questions: mcqs([
    { q: "Pinyin nào nghĩa là «cảm ơn»?", right: "xièxie", wrong: ["zàijiàn", "nǐ hǎo", "lǎoshī"], why: "谢谢 đọc xièxie. zàijiàn là tạm biệt, nǐ hǎo là xin chào, lǎoshī là thầy cô." },
    { q: "Pinyin nào nghĩa là «tạm biệt»?", right: "zàijiàn", wrong: ["xièxie", "péngyou", "Zhōngguó"], why: "再见 đọc zàijiàn: zài + jiàn." },
    { q: "Âm tiết «hǎo» gồm những phần nào?", right: "h + ao + thanh 3", wrong: ["h + a + thanh 3", "ha + o + thanh 3", "h + ao + thanh 1"], why: "hǎo = phụ âm h, vần ao, thanh 3 (dấu ˇ trên a)." },
    { q: "Khi nói «nǐ hǎo», chữ nǐ thực tế được đọc với thanh nào?", right: "Thanh 2", wrong: ["Thanh 1", "Thanh 3", "Thanh 4"], why: "Hai thanh 3 đứng liền thì âm đầu đọc thành thanh 2: ní hǎo." },
    { q: "不是 (không phải là) trong khoá này ghi là «bú shì». Vì sao «bù» thành «bú»?", right: "Vì đứng trước thanh 4", wrong: ["Vì đứng trước thanh 1", "Vì đứng cuối câu", "Vì đứng sau thanh nhẹ"], why: "不 đổi từ thanh 4 sang thanh 2 khi đứng trước một âm tiết thanh 4 (shì)." },
    { q: "Hai âm tiết trong Zhōngguó (中国) mang thanh nào?", right: "Thanh 1 rồi thanh 2", wrong: ["Thanh 2 rồi thanh 1", "Thanh 3 rồi thanh 4", "Thanh 4 rồi thanh nhẹ"], why: "zhōng thanh 1, guó thanh 2." },
    { q: "一个 đọc là «yí gè». Vì sao «yī» thành «yí»?", right: "Vì đứng trước thanh 4 (gè)", wrong: ["Vì đứng trước thanh 1", "Vì đứng đầu câu", "Vì gè là thanh nhẹ"], why: "一 đổi sang thanh 2 (yí) khi đứng trước thanh 4. Trước thanh 1, 2, 3 thì đổi sang thanh 4 (yì)." },
    { q: "lǎoshī (老师) nghĩa là gì?", right: "Thầy cô, giáo viên", wrong: ["Học sinh", "Bạn bè", "Người Trung Quốc"], why: "老师 là thầy cô, giáo viên. 学生 là học sinh, 朋友 là bạn." },
  ]),
  summary: summary([
    "Âm tiết = phụ âm đầu + vần + thanh. Đọc nối liền từ trái sang phải.",
    "Tám từ đầu tiên: nǐ hǎo, xièxie, zàijiàn, lǎoshī, xuéshēng, péngyou, Zhōngguó, rén.",
    "Ba luật biến thanh: 3+3 → 2+3; 不 bù → bú trước thanh 4; 一 yī → yí trước thanh 4 và yì trước thanh 1, 2, 3.",
    "Sang Chủ đề 1: đọc pinyin thành tiếng trước, nhìn chữ Hán sau.",
  ]),
};

const LESSONS = [L2, L3, L4];

async function main() {
  // Kiểm trước: mọi khối và mọi đề phải qua bộ kiểm của chính hệ thống.
  let bad = 0;
  for (const l of LESSONS) {
    for (const pl of [{ html: l.html }, { html: PRACTICE_INTRO }, { html: l.summary }]) {
      try { validateContentPayload("richtext", pl); } catch (e) { bad++; console.error("richtext lỗi", l.title, String(e).slice(0, 200)); }
    }
    const spec = PracticeSpec.parse({ title: l.practiceTitle, passages: [], questions: l.questions });
    const probs = practiceProblems(spec, l.title);
    if (probs.length) { bad++; console.error(probs.join("\n")); }
    for (const q of l.questions) if (new Set(q.options.map((o) => o.label)).size !== 4 || q.options.filter((o) => o.isCorrect).length !== 1) { bad++; console.error("đáp án lỗi:", q.prompt); }
  }
  if (bad) throw new Error(`${bad} lỗi kiểm trước`);
  console.log(`Kiểm trước đạt: ${LESSONS.length} bài, ${LESSONS.reduce((n, l) => n + l.questions.length, 0)} câu.`);

  const actor = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!actor) throw new Error("không có người dùng " + email);
  const course = await prisma.course.findUnique({ where: { slug: "hsk-1-goc" }, select: { id: true } });
  if (!course) throw new Error("không có khoá hsk-1-goc");

  if (rollback) {
    // Xoá từng khối trước (khối bài luyện kéo theo đề ẩn), rồi bài; module có sẵn của người khác giữ nguyên.
    const prev = JSON.parse(readFileSync(logFile!, "utf8")) as { lessons: { lessonId: string; itemIds: string[] }[] };
    for (const l of prev.lessons) {
      for (const id of l.itemIds) await deleteContentItem(actor.id, id);
      await deleteLesson(actor.id, l.lessonId);
    }
    console.log("đã xoá", prev.lessons.length, "bài theo nhật ký", logFile);
    await prisma.$disconnect();
    return;
  }

  // Module Chủ đề 0 do người khác tạo (Bài 0.1); script này chỉ thêm các bài sau nó, không đụng gì đã có.
  const mod = await prisma.module.findFirst({
    where: { courseId: course.id, title: { startsWith: "Chủ đề 0 ·" } },
    select: { id: true, title: true, lessons: { orderBy: { orderIndex: "asc" }, select: { title: true, orderIndex: true } } },
  });
  if (!mod) throw new Error("chưa có module Chủ đề 0 (Bài 0.1) — dừng, không tự tạo");
  const have = new Set(mod.lessons.map((l) => l.title));
  const todo = LESSONS.filter((l) => !have.has(l.title));
  let next = Math.max(-1, ...mod.lessons.map((l) => l.orderIndex)) + 1;
  console.log(`Module "${mod.title}" đang có ${mod.lessons.length} bài (${[...have].join(" | ")}); sẽ thêm ${todo.length}: ${todo.map((l) => l.title).join(" | ")}`);
  if (dry || !todo.length) { console.log(dry ? "DRY-RUN: chưa ghi." : "Không có gì để thêm."); await prisma.$disconnect(); return; }

  const log: { moduleId: string; lessons: { title: string; lessonId: string; itemIds: string[] }[] } = { moduleId: mod.id, lessons: [] };
  for (const l of todo) {
    const { lessonId } = await createLesson(actor.id, mod.id, { title: l.title, description: l.description, orderIndex: next++, durationSec: l.durationMin * 60, languageSkill: "listening" });
    const itemIds: string[] = [];
    log.lessons.push({ title: l.title, lessonId, itemIds });
    writeFileSync(logFile!, JSON.stringify(log, null, 1));
    let oi = 0;
    const add = async (html: string) => { const { contentItemId } = await createContentItem(actor.id, lessonId, { type: "richtext", orderIndex: oi++, payload: { html } }); itemIds.push(contentItemId); writeFileSync(logFile!, JSON.stringify(log, null, 1)); };
    await add(l.html);
    await add(PRACTICE_INTRO);
    await importPractice(actor.id, lessonId, PracticeSpec.parse({ title: l.practiceTitle, passages: [], questions: l.questions }), oi, ".");
    const made = await prisma.contentItem.findFirst({ where: { lessonId, orderIndex: oi }, select: { id: true } });
    if (!made) throw new Error("không thấy khối luyện vừa tạo: " + l.title);
    itemIds.push(made.id);
    oi++;
    await add(l.summary);
    console.log("đã tạo", l.title, itemIds.length, "khối");
  }
  console.log("xong. Nhật ký:", logFile);
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
