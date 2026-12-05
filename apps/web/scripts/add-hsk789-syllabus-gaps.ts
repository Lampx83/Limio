/**
 * Bổ sung những mục của Đại cương HSK 3.0 (cấp 7–9) mà đối chiếu 25/11/2026 thấy chưa được dạy:
 *   từ 高龄 (hsk-8-goc, thẻ từ) và 5 mục ngữ pháp: 一则…二则…三则, 可否, 动词+得个, 想X之所想，急X之所急, 犯得着 (hsk-9-goc).
 * Mỗi mục thêm một tiểu mục vào cuối phần Ngữ pháp của một bài khoá đã có sẵn mục Ngữ pháp; cập nhật dòng "Nắm N điểm ngữ pháp" / "Ngữ pháp:".
 *   tsx scripts/add-hsk789-syllabus-gaps.ts <thư mục sao lưu> [--dry-run]
 * Idempotent (nhận biết bằng id tiểu mục / thẻ đã có). Không đọc cột `type`.
 */
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const dir = process.argv[2];
const dry = process.argv.includes("--dry-run");
if (!dir) throw new Error("Thiếu thư mục sao lưu");

const S = (t: string) => `<span style="font-size:1.3em">${t}</span>`;
const R = (han: string, py: string) => `{{${S(han)}^${py}}}`;
/** Câu ví dụ: danh sách đoạn [chữ Hán, phiên âm] hoặc dấu câu (chuỗi đơn). */
const ex = (parts: (string | [string, string])[], vi: string) =>
  `<li style="margin:.2rem 0"><strong>${parts.map((p) => (typeof p === "string" ? S(p) : R(p[0], p[1]))).join("")}</strong> — ${vi}</li>`;
const H3 = (id: string, n: number, inner: string) =>
  `<h3 id="${id}" style="font-size:1.42rem;margin:1.5rem 0 .4rem;scroll-margin-top:5rem;border-left:3px solid rgba(219,90,140,.55);padding-left:.6rem;color:rgb(214,67,124)">${n}. ${inner}</h3>`;
const NOTE = (inner: string) =>
  `<aside style="border-left:4px solid rgba(59,130,246,.6);background:rgba(59,130,246,.07);border-radius:0 .45rem .45rem 0;padding:.8rem 1rem;margin:1.1rem 0"><div style="font-size:1rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:rgb(59,130,246);margin:0 0 .3rem">📌 Ghi nhớ</div><div style="font-size:1.25rem;line-height:1.8">${inner}</div></aside>`;
const P = (inner: string) => `<p style="margin:.7rem 0;font-size:1.25rem;line-height:1.8">${inner}</p>`;
const UL = (items: string[]) => `<ul style="margin:.7rem 0;padding-left:1.4rem;font-size:1.25rem;line-height:1.8">${items.join("")}</ul>`;

type Spec = { course: number; mo: number; lo: number; title: string; id: string; name: string; build: (n: number) => string };

const SPECS: Spec[] = [
  {
    course: 9, mo: 0, lo: 2, title: "Bài khoá 1 · 课文1「翻开旧相册」", id: "muc-mr-san-ze", name: "一则……二则……三则……",
    build: (n) =>
      H3("muc-mr-san-ze", n, `Mở rộng: ${R("一则", "yì zé")}……，${R("二则", "èr zé")}……，${R("三则", "sān zé")}……`) +
      NOTE(`<strong>Cấu trúc</strong> ${R("一则", "yì zé")} + lý do 1，${R("二则", "èr zé")} + lý do 2，${R("三则", "sān zé")} + lý do 3`) +
      P(`Khi có ba lý do hoặc ba mặt của một việc, thêm ${R("三则", "sān zé")} làm vế thứ ba. Đây là cách nói văn viết, trang trọng hơn ${R("一来", "yì lái")}……${R("二来", "èr lái")}……${R("三来", "sān lái")}……; các vế cùng một kiểu và thường đứng sau dấu hai chấm hoặc dấu chấm phẩy.`) +
      UL([
        ex([["我想搬回老街住", "wǒ xiǎng bān huí lǎo jiē zhù"], "：", ["一则离父母近", "yì zé lí fù mǔ jìn"], "，", ["二则房租便宜", "èr zé fáng zū pián yi"], "，", ["三则邻居都熟", "sān zé lín jū dōu shú"], "。"], "Tôi muốn dọn về phố cũ ở: một là gần bố mẹ, hai là tiền nhà rẻ, ba là hàng xóm đều quen."),
        ex([["这本相册要好好保存", "zhè běn xiàng cè yào hǎo hǎo bǎo cún"], "：", ["一则是家里的纪念", "yì zé shì jiā li de jì niàn"], "，", ["二则是老街的记录", "èr zé shì lǎo jiē de jì lù"], "，", ["三则可以讲给孩子们听", "sān zé kě yǐ jiǎng gěi hái zi men tīng"], "。"], "Cuốn album này cần giữ gìn cẩn thận: một là kỷ niệm của gia đình, hai là ghi chép về phố cũ, ba là có thể kể cho bọn trẻ nghe."),
      ]) +
      P(`<strong>Lưu ý:</strong> ${R("三则", "sān zé")} chỉ dùng khi phía trước đã có ${R("一则", "yì zé")}、${R("二则", "èr zé")}; không đứng riêng. Đừng nhầm với lượng từ ${R("则", "zé")} trong ${R("一则消息", "yì zé xiāo xi")} (một mẩu tin).`),
  },
  {
    course: 9, mo: 0, lo: 3, title: "Bài khoá 2 · 课文2「老房子的故事」", id: "muc-mr-ke-fou", name: "可否",
    build: (n) =>
      H3("muc-mr-ke-fou", n, `${R("可否", "kě fǒu")} (có thể… được không)`) +
      NOTE(`<strong>Cấu trúc</strong> ${R("可否", "kě fǒu")} + động từ / cụm câu？ (= ${R("能不能", "néng bu néng")} / ${R("可不可以", "kě bu kě yǐ")})`) +
      P(`${R("可否", "kě fǒu")} nghĩa là “có thể hay không”, dùng để đề nghị hoặc xin phép một cách lịch sự, hay gặp trong thư từ, thông báo và lời nói trang trọng. Câu đã có ${R("可否", "kě fǒu")} thì không thêm ${R("吗", "ma")} ở cuối.`) +
      UL([
        ex([["可否借一步说话", "kě fǒu jiè yí bù shuō huà"], "？"], "Có thể nói riêng với nhau một chút được không?"),
        ex([["此事可否容我再考虑几天", "cǐ shì kě fǒu róng wǒ zài kǎo lǜ jǐ tiān"], "？"], "Việc này có thể cho tôi cân nhắc thêm vài ngày được không?"),
        ex([["老照片可否留给我", "lǎo zhào piàn kě fǒu liú gěi wǒ"], "？"], "Ảnh cũ có thể để lại cho tôi được không?"),
      ]) +
      P(`<strong>Lưu ý:</strong> trong hội thoại thân mật, ${R("能不能", "néng bu néng")} / ${R("可以吗", "kě yǐ ma")} tự nhiên hơn; dùng ${R("可否", "kě fǒu")} với bạn bè thân nghe như đang đọc văn bản.`),
  },
  {
    course: 9, mo: 0, lo: 4, title: "Bài khoá 3 · 课文3「老朋友来了」", id: "muc-mr-xiang-zhi-suo-xiang", name: "想X之所想，急X之所急",
    build: (n) =>
      H3("muc-mr-xiang-zhi-suo-xiang", n, `${R("想X之所想", "xiǎng X zhī suǒ xiǎng")}，${R("急X之所急", "jí X zhī suǒ jí")}`) +
      NOTE(`<strong>Cấu trúc</strong> ${R("想", "xiǎng")} + X + ${R("之所想", "zhī suǒ xiǎng")}，${R("急", "jí")} + X + ${R("之所急", "zhī suǒ jí")}  (X: người mình quan tâm)`) +
      P(`Nghĩa là nghĩ điều người ta đang nghĩ, lo điều người ta đang lo — đặt mình vào vị trí của họ. ${R("之", "zhī")} là trợ từ văn ngôn; ${R("所想", "suǒ xiǎng")} / ${R("所急", "suǒ jí")} là “điều (họ) nghĩ” / “điều (họ) lo”. Hai vế đối nhau, hay dùng khi nói về thái độ phục vụ hoặc sự quan tâm giữa bạn bè, đồng nghiệp.`) +
      UL([
        ex([["老朋友总是想我之所想", "lǎo péng you zǒng shì xiǎng wǒ zhī suǒ xiǎng"], "，", ["急我之所急", "jí wǒ zhī suǒ jí"], "。"], "Người bạn cũ luôn nghĩ điều tôi nghĩ, lo điều tôi lo."),
        ex([["做服务工作", "zuò fú wù gōng zuò"], "，", ["要想客户之所想", "yào xiǎng kè hù zhī suǒ xiǎng"], "，", ["急客户之所急", "jí kè hù zhī suǒ jí"], "。"], "Làm công việc dịch vụ thì phải nghĩ điều khách nghĩ, lo điều khách lo."),
      ]) +
      P(`<strong>Lưu ý:</strong> X ở hai vế phải là cùng một người (${R("我", "wǒ")}、${R("他", "tā")}、${R("客户", "kè hù")}…), không đổi giữa chừng; cả cụm là thành ngữ khen nên không dùng với ý chê.`),
  },
  {
    course: 9, mo: 0, lo: 6, title: "Bài khoá 5 · 课文5「天伦之乐」", id: "muc-mr-de-ge", name: "动词+得个……",
    build: (n) =>
      H3("muc-mr-de-ge", n, `动词 + ${R("得个", "de ge")}……`) +
      NOTE(`<strong>Cấu trúc</strong> động từ + ${R("得个", "de ge")} + kết quả (${R("痛快", "tòng kuài")} / ${R("精光", "jīng guāng")} / ${R("不欢而散", "bù huān ér sàn")}…)`) +
      P(`Cách nói khẩu ngữ để nhấn mạnh kết quả hay mức độ của hành động: làm xong thì “được một cái…” (rất đã, sạch trơn, không vui…). ${R("个", "ge")} ở đây chỉ đệm, không đếm gì; phần sau ${R("得个", "de ge")} thường là tính từ, thành ngữ hoặc cụm chỉ kết quả.`) +
      UL([
        ex([["孩子们吃得个精光", "hái zi men chī de ge jīng guāng"], "。"], "Bọn trẻ ăn sạch trơn."),
        ex([["一家人聊得个痛快", "yì jiā rén liáo de ge tòng kuài"], "。"], "Cả nhà trò chuyện một trận thật đã."),
        ex([["他们争得个不欢而散", "tā men zhēng de ge bù huān ér sàn"], "。"], "Họ tranh cãi rồi chia tay trong không vui."),
      ]) +
      P(`<strong>Lưu ý:</strong> đây là khẩu ngữ, ít dùng trong văn bản trang trọng; ${R("得", "de")} đọc nhẹ, đừng đọc dé hay děi.`),
  },
  {
    course: 9, mo: 0, lo: 7, title: "Bài khoá 6 · 课文6「名声与是非」", id: "muc-mr-fan-de-zhao", name: "犯得着",
    build: (n) =>
      H3("muc-mr-fan-de-zhao", n, `${R("犯得着", "fàn de zháo")} / ${R("犯不着", "fàn bu zháo")}`) +
      NOTE(`<strong>Cấu trúc</strong> ${R("犯得着", "fàn de zháo")} + động từ + ${R("吗", "ma")}？ / ${R("犯不着", "fàn bu zháo")} + động từ`) +
      P(`${R("犯得着", "fàn de zháo")} nghĩa là “đáng (để làm)”, hầu như chỉ gặp ở câu hỏi phản vấn (“có đáng… không?”) hoặc dạng phủ định ${R("犯不着", "fàn bu zháo")} (“không đáng”). Dùng khi cân nhắc một việc có đáng bỏ công, bỏ tiền hay nổi giận hay không. ${R("着", "zháo")} đọc zháo.`) +
      UL([
        ex([["为这点小事", "wèi zhè diǎn xiǎo shì"], "，", ["犯得着生这么大的气吗", "fàn de zháo shēng zhè me dà de qì ma"], "？"], "Vì chút chuyện nhỏ này, có đáng giận đến thế không?"),
        ex([["犯不着为了几句闲话跟人吵架", "fàn bu zháo wèi le jǐ jù xián huà gēn rén chǎo jià"], "。"], "Không đáng vì mấy câu nói tầm phào mà cãi nhau với người ta."),
      ]) +
      P(`<strong>Lưu ý:</strong> muốn nói khẳng định “rất đáng” thì dùng ${R("值得", "zhí dé")}, không nói ${R("很犯得着", "hěn fàn de zháo")}.`),
  },
];

const GAOLING = {
  course: 8, mo: 0, lo: 5, title: "Bài khoá 4 · 课文4「林雨和方强听到消息」",
  card: {
    term: "高龄", reading: "gāo líng", meaning: "tt. · cao tuổi (nói về người già)",
    example: "他已经是高龄老人了，不能再让他操心。",
    exampleReading: "Tā yǐ jīng shì gāo líng lǎo rén le, bù néng zài ràng tā cāo xīn.",
    exampleMeaning: "Ông ấy đã là người cao tuổi rồi, không nên để ông phải lo nghĩ nữa.",
    note: 'Từ nhận biết. Hán–Việt "cao linh". 高龄 nói về người đã lớn tuổi, thường đi với 老人 (高龄老人); trang trọng hơn 年纪大 và hay gặp trong tin tức, thông báo.',
  },
};

const plain = (h: string) => h.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();

async function loadLesson(slug: string, mo: number, lo: number, title: string) {
  const course = await prisma.course.findUnique({ where: { slug }, select: { id: true } });
  if (!course) throw new Error("không có khoá " + slug);
  const mods = await prisma.module.findMany({
    where: { courseId: course.id },
    orderBy: { orderIndex: "asc" },
    select: { lessons: { orderBy: { orderIndex: "asc" }, select: { title: true, contentItems: { where: { isHidden: false }, orderBy: { orderIndex: "asc" }, select: { id: true, payload: true } } } } },
  });
  const les = mods[mo]?.lessons[lo];
  if (!les || les.title !== title) throw new Error(`bài lệch: ${slug} ${mo}|${lo} (${les?.title})`);
  return les.contentItems.map((it) => ({ id: it.id, payload: JSON.parse(JSON.stringify(it.payload)) as any, orig: it.payload as any }));
}

async function main() {
  mkdirSync(dir!, { recursive: true });
  const backups: any[] = [];
  const writes: { id: string; payload: any }[] = [];
  const touch = (it: { id: string; payload: any; orig: any }) => {
    if (!writes.find((w) => w.id === it.id)) backups.push({ id: it.id, payload: it.orig });
    const w = writes.find((x) => x.id === it.id);
    if (w) w.payload = it.payload; else writes.push({ id: it.id, payload: it.payload });
  };

  for (const s of SPECS) {
    const items = await loadLesson(`hsk-${s.course}-goc`, s.mo, s.lo, s.title);
    if (items.some((it) => typeof it.payload.html === "string" && it.payload.html.includes(`id="${s.id}"`))) { console.log("đã có", s.id); continue; }
    const g = items.find((it) => typeof it.payload.html === "string" && it.payload.html.includes('id="muc-ngu-phap"') && it.payload.html.includes('id="muc-van-hoa"'));
    if (!g) { console.error("không thấy mục Ngữ pháp + Văn hoá trong cùng khối:", s.id); continue; }
    const h: string = g.payload.html;
    const a = h.indexOf('id="muc-ngu-phap"');
    const v = h.lastIndexOf("<h2", h.indexOf('id="muc-van-hoa"'));
    if (v < a) { console.error("thứ tự mục lạ:", s.id); continue; }
    const n = (h.slice(a, v).match(/<h3 id="muc-/g) ?? []).length + 1;
    g.payload.html = h.slice(0, v) + s.build(n) + h.slice(v);
    touch(g);
    for (const it of items) {
      if (typeof it.payload.html !== "string") continue;
      let t: string = it.payload.html;
      const t0 = t;
      if (t.includes("Mục tiêu bài học")) t = t.replace(/(Nắm )(\d+)( điểm ngữ pháp: )((?:(?!<\/li>)[\s\S])*?)(\.?)(<\/li>)/, (_m, a1, n1, a3, a4, _a5, a6) => `${a1}${Number(n1) + 1}${a3}${a4}; ${s.name}.${a6}`);
      if (t.includes("Tổng kết bài học")) t = t.replace(/(Ngữ pháp: )((?:(?!<\/li>)[\s\S])*?)(\.?)(<\/li>)/, (_m, a1, a2, _a3, a4) => `${a1}${a2}; ${s.name}.${a4}`);
      if (t !== t0) { it.payload.html = t; touch(it); }
    }
    console.log("thêm", s.id, "→", s.title, "(mục số", n + ")");
  }

  {
    const items = await loadLesson("hsk-8-goc", GAOLING.mo, GAOLING.lo, GAOLING.title);
    const vocab = items.find((it) => Array.isArray(it.payload.items));
    if (!vocab) throw new Error("không có khối thẻ từ HSK 8");
    if (vocab.payload.items.some((c: any) => c.term === GAOLING.card.term)) console.log("đã có 高龄");
    else {
      vocab.payload.items.push({ id: randomUUID(), ...GAOLING.card });
      touch(vocab);
      const tok = R(GAOLING.card.term, GAOLING.card.reading);
      for (const it of items) {
        if (typeof it.payload.html !== "string") continue;
        let t: string = it.payload.html;
        const t0 = t;
        t = t.replace(/Hiểu (\d+) từ mới của bài/, (_m, c) => `Hiểu ${Number(c) + 1} từ mới của bài`);
        t = t.replace(/(Từ cần nhận biết: [\s\S]*?)\.(<\/li>)/, (_m, a, b) => `${a}, ${tok}.${b}`);
        if (t !== t0) { it.payload.html = t; touch(it); }
      }
      console.log("thêm thẻ 高龄 vào", GAOLING.title);
    }
  }

  console.log("khối ghi:", writes.length);
  if (dry) console.log("DRY-RUN: chưa ghi.");
  else {
    writeFileSync(`${dir}/backup-${Date.now()}.json`, JSON.stringify(backups));
    for (const w of writes) await prisma.contentItem.update({ where: { id: w.id }, data: { payload: w.payload }, select: { id: true } });
    console.log(`Đã ghi ${writes.length} khối; sao lưu trong ${dir}`);
  }
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
void plain;
