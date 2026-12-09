/**
 * Nội dung trang giới thiệu khoá Vietnamese Idioms (/vietnamese-idioms), làm theo khuôn trang English Idioms
 * (lib/idiomsLanding.ts). Chỉ một ngôn ngữ (tiếng Việt, kèm nghĩa tiếng Anh ở phần nếm thử). Chỉ nêu những gì khoá đã có thật:
 * Book 1 (30 thành ngữ, 5 bài, 30 phim). Chưa nói tới Book 2 trở đi, sách giấy hay giá: chưa xác minh.
 * Ảnh ở public/brand/vi-idioms (cắt từ ảnh khung và chân dung của khoá, xem scripts/content/vietnamese-idioms).
 */
export const VI_IDIOMS_SLUG = "vietnamese-idioms";
export const VI_IDIOMS_PATH = "/vietnamese-idioms";
export const VI_IDIOMS_SHARE_IMAGE = "/brand/vi-idioms/cover.jpg";

/** Nhân vật Book 1 (nguồn: scripts/content/vietnamese-idioms/nhan-vat.json; tuổi và vai giữ nguyên như hồ sơ nhân vật). */
export type ViFamilyMember = { img: string; name: string; age: string; role: string; says: string };

export const VI_IDIOMS_COPY = {
  metaTitle: "Vietnamese Idioms: học thành ngữ Việt",
  metaDescription:
    "Học 30 thành ngữ, tục ngữ Việt Nam qua chuyện nhà Bống năm tuần trước Tết: mỗi câu có tranh, phim ngắn, nghĩa kèm tiếng Anh và bài luyện. Học trực tuyến.",
  eyebrow: "Vietnamese Idioms · Book 1",
  heroLead: "Học thành ngữ Việt qua",
  heroAccent: "chuyện nhà Bống",
  intro:
    "Năm tuần trước Tết ở quán phở Ngõ Nhỏ, một cô bé hiểu mọi thứ theo nghĩa đen và cả nhà đầy những câu thành ngữ. Mỗi câu có một bức tranh, một phim ngắn và bài luyện để nhớ lâu.",
  start: "Bắt đầu học Book 1",
  stats: [
    { n: "30", label: "thành ngữ, tục ngữ" },
    { n: "5", label: "bài, mỗi bài 6 câu" },
    { n: "30", label: "phim ngắn" },
  ],
  familyTitle: "Gặp gia đình Bống",
  familySub: "Tám nhân vật xuất hiện suốt Book 1. Mỗi người có một câu cửa miệng, và thành ngữ cứ thế đi vào chuyện.",
  family: [
    { img: "bong", name: "Bống", age: "13 tuổi", role: "Cháu gái, hiểu mọi thứ theo nghĩa đen", says: "Nghĩa đen hay nghĩa bóng ạ?" },
    { img: "bach", name: "Ông Bách", age: "74 tuổi", role: "Ông nội, thầy giáo Ngữ văn về hưu", says: "Tục ngữ có câu…" },
    { img: "ut", name: "Chú Út", age: "25 tuổi", role: "Em của bố, vừa nghỉ việc văn phòng, làm nội dung trên mạng", says: "Dễ ợt!" },
    { img: "quan", name: "Bố Quân", age: "41 tuổi", role: "Bố Bống, chủ quán phở", says: "Thôi, từ từ đã." },
    { img: "thao", name: "Mẹ Thảo", age: "38 tuổi", role: "Mẹ Bống, kế toán", says: "Để mình tính lại đã." },
    { img: "tu", name: "Bà Tư", age: "70 tuổi", role: "Bà ngoại, ở Cần Thơ, lên Hà Nội ăn Tết", says: "Trời đất ơi!" },
    { img: "tam", name: "Bà Tám", age: "58 tuổi", role: "Hàng xóm đối diện, hay hóng chuyện nhưng tốt bụng", says: "Này, bà có nghe gì chưa?" },
    { img: "com", name: "Cốm", age: "chó 3 tuổi", role: "Chó của nhà, ngồi cửa quán", says: "" },
  ] as ViFamilyMember[],
  insideTitle: "Trong một Book có gì",
  insideSub: "Mỗi thành ngữ đến với bạn bằng nhiều cách: nhìn tranh, xem phim, đọc truyện, đoán nghĩa, rồi tự nói lại.",
  inside: [
    { t: "Mỗi câu một bức tranh", d: "Cảnh trong nhà Bống kể nghĩa đen của thành ngữ, để bạn thấy trước khi hiểu." },
    { t: "Mỗi câu một phim ngắn", d: "Ba mươi phim ngắn của Book 1, cùng những nhân vật bạn vừa gặp." },
    { t: "Truyện mở đầu mỗi bài", d: "Mỗi bài bắt đầu bằng một câu chuyện nhỏ, sáu thành ngữ lần lượt xuất hiện trong đó." },
    { t: "Đoán nghĩa, luyện tập", d: "Chọn thành ngữ hợp với tình huống, điền chỗ trống, xem lại bảng ôn nhanh." },
  ],
  demo: {
    filmCap: "Ăn không ngồi rồi: chú Út nằm võng giữa giờ đông khách.",
    scenes: "Thêm vài phim của Book 1",
    storyLabel: "Truyện mở đầu Bài 1: Nồi nước dùng",
    story:
      "Đầu tháng Chạp, quán Phở Ngõ Nhỏ đông khách. Bống mài một cây đinh để làm kim, chú Út nằm võng, bếp ga hết giữa giờ đông.",
    speakLabel: "Nói thử",
    speak: "Kể một việc bạn đã kiên trì làm một thời gian dài mới thành. Dùng ít nhất một thành ngữ của bài.",
    quizQ: "Cô giáo chỉ làm mẫu một bài toán mà Bống làm được cả chục bài tương tự. Thành ngữ nào hợp nhất?",
    quizOptions: ["Học một biết mười", "Nước đổ đầu vịt", "Ếch ngồi đáy giếng"],
    quizRight: "Đúng rồi! Học một biết mười: học nhanh, từ một điều suy ra nhiều điều.",
    quizWrong: "Chưa đúng, thử câu khác nhé.",
  },
  moreFilms: [
    { img: "02", idiom: "Nước chảy đá mòn" },
    { img: "09", idiom: "Tre già măng mọc" },
    { img: "17", idiom: "Chín người mười ý" },
    { img: "25", idiom: "Nhập gia tùy tục" },
  ],
  lessonsTitle: "Năm bài, năm tuần trước Tết",
  lessonsSub: "Từ đầu tháng Chạp đến ngày hai mươi chín Tết, mỗi tuần một chủ đề và sáu thành ngữ.",
  lessons: [
    { n: 1, t: "Nồi nước dùng", d: "chăm chỉ, kiên trì, lười biếng" },
    { n: 2, t: "Cuốn sổ bìa xanh", d: "gia đình, biết ơn, các thế hệ" },
    { n: 3, t: "Tin đồn trong ngõ", d: "hàng xóm, lời nói" },
    { n: 4, t: "Quán phở và chuyện làm ăn", d: "nghề, tiền, chất lượng" },
    { n: 5, t: "Tết Bắc, Tết Nam", d: "vùng miền, nếp cũ, nếp mới" },
  ],
  tasteTitle: "Nếm thử Book 1",
  tasteSub: "Sáu trong ba mươi thành ngữ, mỗi câu một bức tranh của Book 1.",
  taste: [
    { img: "an-khong-ngoi-roi", idiom: "Ăn không ngồi rồi", mean: "Sống nhàn rỗi, chẳng làm việc gì có ích", en: "To lounge about and do nothing useful" },
    { img: "gung-cang-gia", idiom: "Gừng càng già càng cay", mean: "Người lớn tuổi, nhiều kinh nghiệm thì càng vững vàng, sắc sảo", en: "The older the ginger, the sharper its bite" },
    { img: "tai-vach-mach-rung", idiom: "Tai vách mạch rừng", mean: "Nói chuyện kín cũng có thể bị người khác nghe thấy", en: "Walls have ears" },
    { img: "mot-nghe-cho-chin", idiom: "Một nghề cho chín còn hơn chín nghề", mean: "Thành thạo một nghề tốt hơn làm nhiều nghề dở dang", en: "Better to master one trade than dabble in nine" },
    { img: "di-mot-ngay-dang", idiom: "Đi một ngày đàng, học một sàng khôn", mean: "Đi nhiều thì học được nhiều điều", en: "Travel broadens the mind" },
    { img: "ech-ngoi-day-gieng", idiom: "Ếch ngồi đáy giếng", mean: "Hiểu biết hạn hẹp vì ít đi, ít thấy", en: "A frog in a well (narrow-minded)" },
  ],
  nextTitle: "Book 1 đã sẵn sàng",
  nextBody: "Các Book tiếp theo đang được soạn. Hiện khoá có Book 1 đầy đủ để học ngay.",
  closing: "Học thành ngữ như nghe một câu chuyện.",
  closingBody: "Vào khoá, đọc truyện, xem phim và làm bài ở nhịp của bạn.",
  footnote: "Vietnamese Idioms · Limio",
};

export type ViIdiomsCopy = typeof VI_IDIOMS_COPY;
