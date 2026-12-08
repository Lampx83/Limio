/**
 * Nhóm tác giả bộ English Idioms: trang «About the authors» trong sách và mục tác giả ở trang giới thiệu khoá /english-idioms.
 *
 * Thầy Lâm chốt 08/12/2026: tên nhóm «Edtech Lab - Idioms English Textbook» (giữ đúng thứ tự chữ), bốn tác giả theo thứ tự thầy kể,
 * tên đầy đủ do thầy gõ (sách tiếng Anh viết không dấu). Học vị, đơn vị, hướng nghiên cứu tra trên trang hồ sơ của trường (nguồn ở
 * `source`). Thầy Nguyễn Đình Báu chưa có trang hồ sơ: học vị Thạc sĩ do thầy Lâm cho biết; CHƯA XÁC MINH chuyên ngành và hướng nghiên
 * cứu, nên để trống, không đoán.
 * Hướng nghiên cứu của cô Huyền bỏ mục AI tạo sinh: sách không nhắc AI ngoài dòng nhỏ ở trang bản quyền (thầy 05/12, 07/12).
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
  focus?: string;
};

export type IdiomsAuthor = { source?: string; en: IdiomsAuthorText; vi: IdiomsAuthorText };

export const IDIOMS_AUTHORS: IdiomsAuthor[] = [
  {
    source: "https://fit.neu.edu.vn/en/lecturer/phd-pham-xuan-lam",
    en: {
      title: "Dr.",
      name: "Pham Xuan Lam",
      role: "Team lead, and the idea behind the series",
      unit: "Dean, Faculty of Information Technology, National Economics University (NEU), Hanoi",
      degree: "PhD in Computer Science, National Central University, Taiwan",
      focus: "Educational technology, mobile apps, intelligent systems",
    },
    vi: {
      title: "TS.",
      name: "Phạm Xuân Lâm",
      role: "Trưởng nhóm, người khởi xướng bộ sách",
      unit: "Trưởng khoa Công nghệ thông tin, Đại học Kinh tế Quốc dân (NEU)",
      degree: "Tiến sĩ Khoa học máy tính, Đại học Quốc lập Trung ương (National Central University), Đài Loan",
      focus: "Công nghệ giáo dục, ứng dụng di động, hệ thống thông minh",
    },
  },
  {
    source: "https://fed.hust.edu.vn/vi/bo-mon/nhom-chuyen-mon-cong-nghe-giao-duc/ts-nguyen-thi-huyen-293950.html",
    en: {
      title: "Dr.",
      name: "Nguyen Thi Huyen",
      unit: "Lecturer and director of the Educational Technology program, Faculty of Education Science and Technology, Hanoi University of Science and Technology",
      degree: "PhD in Educational Technology, National Central University, Taiwan",
      focus: "Interactive learning, mobile and micro-learning, game-based learning",
    },
    vi: {
      title: "TS.",
      name: "Nguyễn Thị Huyền",
      unit: "Giảng viên, Giám đốc chương trình đào tạo ngành Công nghệ Giáo dục, Khoa Khoa học và Công nghệ Giáo dục, Đại học Bách khoa Hà Nội",
      degree: "Tiến sĩ Công nghệ giáo dục, Đại học Quốc lập Trung ương (National Central University), Đài Loan",
      focus: "Học tập tương tác, học trên di động và học vi mô, học qua trò chơi",
    },
  },
  {
    source: "https://fit.neu.edu.vn/en/lecturer/pham-thao-1",
    en: {
      title: "Dr.",
      name: "Pham Thao",
      unit: "Lecturer, Faculty of Information Technology, NEU; in charge of the EdTech Lab, School of Technology, NEU",
      degree: "PhD in Network Learning Technology, National Central University, Taiwan",
      focus: "Learning analytics, educational technology, eye tracking",
    },
    vi: {
      title: "TS.",
      name: "Phạm Thảo",
      unit: "Giảng viên Khoa Công nghệ thông tin, NEU; phụ trách EdTech Lab, Trường Công nghệ, NEU",
      degree: "Tiến sĩ Công nghệ học tập qua mạng (Network Learning Technology), Đại học Quốc lập Trung ương (National Central University), Đài Loan",
      focus: "Phân tích học tập, công nghệ giáo dục, eye-tracking",
    },
  },
  {
    // học vị: thầy Lâm nói 08/12/2026 «riêng thầy Báu là Thạc sỹ»; chuyên ngành thạc sĩ chưa xác minh nên không ghi
    en: { title: "", name: "Nguyen Dinh Bau", unit: "Lecturer, Faculty of Foreign Languages, National Economics University (NEU), Hanoi", degree: "Master's degree" },
    vi: { title: "ThS.", name: "Nguyễn Đình Báu", unit: "Giảng viên Khoa Ngoại ngữ, Đại học Kinh tế Quốc dân (NEU)" },
  },
];

/** Chữ lồng trong huy hiệu: chữ đầu hai tiếng cuối của tên (Xuan Lam → XL). */
export const authorInitials = (name: string) => name.split(" ").slice(-2).map((w) => w[0]).join("").toUpperCase();
