/**
 * Nhóm tác giả bộ English Idioms: trang «About the authors» trong sách và mục tác giả ở trang giới thiệu khoá /english-idioms.
 *
 * Thầy Lâm chốt 08/12/2026: tên nhóm «Edtech Lab - Idioms English Textbook» (giữ đúng thứ tự chữ), bốn tác giả theo thứ tự thầy kể,
 * tên đầy đủ do thầy gõ (sách tiếng Anh viết không dấu). Học vị, đơn vị tra trên trang hồ sơ của trường (nguồn ở
 * `source`). Thầy Nguyễn Đình Báu chưa có trang hồ sơ: học vị Thạc sĩ do thầy Lâm cho biết; CHƯA XÁC MINH chuyên ngành và hướng nghiên
 * cứu, nên để trống, không đoán.
 * Không ghi hướng nghiên cứu (thầy bỏ 08/12/2026: «không cần»).
 * Không ghi học hàm (không ai là PGS., GS.), không ghi điện thoại, email.
 */
export const IDIOMS_TEAM = "Edtech Lab - Idioms English Textbook";

export type IdiomsAuthorText = {
  /** Danh xưng trước tên («Dr.», «TS.»); trống khi chưa xác minh học vị. */
  title: string;
  name: string;
  role?: string;
  unit: string;
  degree?: string;
};

/**
 * `photo`: chân dung vẽ màu nước từ ảnh thật (thầy 08/12/2026 bỏ bản 3D nhà Rosie, «dùng phong cách vẽ màu nước»; duyệt Lâm, Thảo, Huyền),
 * tệp `author-<photo>.jpg` trong thư mục assets của sách (trên 232: ~/limio-test/in/assets30). Thầy Báu vẽ từ ảnh thật thầy Lâm gửi 08/12/2026. Cả bộ cắt chung một khuôn: mặt cùng cỡ, nền mờ dần cùng màu giấy.
 * Chưa có ảnh đã duyệt thì để trống: trang sách hiện chữ viết tắt như cũ.
 */
export type IdiomsAuthor = { source?: string; photo?: string; en: IdiomsAuthorText; vi: IdiomsAuthorText };

export const IDIOMS_AUTHORS: IdiomsAuthor[] = [
  {
    source: "https://fit.neu.edu.vn/en/lecturer/phd-pham-xuan-lam",
    photo: "lam",
    en: {
      title: "Dr.",
      name: "Pham Xuan Lam",
      unit: "Dean, Faculty of Information Technology, National Economics University (NEU), Hanoi",
      degree: "PhD in Computer Science, National Central University, Taiwan",
    },
    vi: {
      title: "TS.",
      name: "Phạm Xuân Lâm",
      unit: "Trưởng khoa Công nghệ thông tin, Đại học Kinh tế Quốc dân (NEU)",
      degree: "Tiến sĩ Khoa học máy tính, Đại học Quốc lập Trung ương (National Central University), Đài Loan",
    },
  },
  {
    source: "https://fed.hust.edu.vn/vi/bo-mon/nhom-chuyen-mon-cong-nghe-giao-duc/ts-nguyen-thi-huyen-293950.html",
    photo: "huyen",
    en: {
      title: "Dr.",
      name: "Nguyen Thi Huyen",
      // thầy 08/12/2026: «chỉ ghi là faculty of Education thôi», «bỏ cái science technology»; tên trường giữ nguyên
      unit: "Lecturer and director of the Educational Technology program, Faculty of Education, Hanoi University of Science and Technology",
      degree: "PhD in Educational Technology, National Central University, Taiwan",
    },
    vi: {
      title: "TS.",
      name: "Nguyễn Thị Huyền",
      unit: "Giảng viên, Giám đốc chương trình đào tạo ngành Công nghệ Giáo dục, Khoa Khoa học và Công nghệ Giáo dục, Đại học Bách khoa Hà Nội",
      degree: "Tiến sĩ Công nghệ giáo dục, Đại học Quốc lập Trung ương (National Central University), Đài Loan",
    },
  },
  {
    source: "https://fit.neu.edu.vn/en/lecturer/pham-thao-1",
    photo: "thao",
    en: {
      title: "Dr.",
      name: "Pham Thao",
      unit: "Lecturer, Faculty of Information Technology, NEU; in charge of the EdTech Lab, School of Technology, NEU",
      degree: "PhD in Network Learning Technology, National Central University, Taiwan",
    },
    vi: {
      title: "TS.",
      name: "Phạm Thảo",
      unit: "Giảng viên Khoa Công nghệ thông tin, NEU; phụ trách EdTech Lab, Trường Công nghệ, NEU",
      degree: "Tiến sĩ Công nghệ học tập qua mạng (Network Learning Technology), Đại học Quốc lập Trung ương (National Central University), Đài Loan",
    },
  },
  {
    // học vị: thầy Lâm nói 08/12/2026 «riêng thầy Báu là Thạc sỹ»; chuyên ngành thạc sĩ chưa xác minh nên không ghi
    photo: "bau",
    en: { title: "", name: "Nguyen Dinh Bau", unit: "Lecturer, Faculty of Foreign Languages, National Economics University (NEU), Hanoi", degree: "Master's degree" },
    vi: { title: "ThS.", name: "Nguyễn Đình Báu", unit: "Giảng viên Khoa Ngoại ngữ, Đại học Kinh tế Quốc dân (NEU)" },
  },
];

/** Chữ lồng trong huy hiệu: chữ đầu hai tiếng cuối của tên (Xuan Lam → XL). */
export const authorInitials = (name: string) => name.split(" ").slice(-2).map((w) => w[0]).join("").toUpperCase();
