// Nội dung mẫu chung cho 10 phương án: bài 3, thành ngữ «a wolf in sheep's clothing» (ảnh và nghĩa lấy từ khoá).
const D = {
  course: "English Idioms",
  lesson: 3,
  topic: "Animals",
  topicVi: "Động vật: tính cách con người",
  idiom: "a wolf in sheep's clothing",
  literalVi: "Một con sói mặc bộ lông cừu",
  vi: "Kẻ giả hiền",
  viLong: "sói đội lốt cừu: trông hiền mà nguy hiểm",
  en: "someone who seems friendly or harmless but is actually dangerous",
  ex: "The charming salesman turned out to be a wolf in sheep's clothing.",
  exKey: "a wolf in sheep's clothing",
  exVi: "Người bán hàng duyên dáng hoá ra là sói đội lốt cừu.",
  img: "assets/l003-3.webp",
  // đáp án đúng đứng ở vị trí C
  options: ["Người hay bắt chước người khác", "Người hăng hái quá mức", "Kẻ trông hiền mà nguy hiểm", "Người hay vật đỉnh nhất"],
  answer: 2,
  others: [
    { i: "copycat", vi: "kẻ bắt chước", img: "assets/l003-1.webp" },
    { i: "eager beaver", vi: "người hăng hái", img: "assets/l003-2.webp" },
    { i: "a wolf in sheep's clothing", vi: "kẻ giả hiền", img: "assets/l003-3.webp" },
    { i: "the bee's knees", vi: "đỉnh nhất", img: "assets/l003-4.webp" },
  ],
};

// Mốc thời gian chung (giây). Tiếng được trộn theo đúng các mốc này trong render.py.
const T = { idiom: 0.8, guess: 3.6, c3: 3.9, c2: 5.0, c1: 6.1, reveal: 7.2, example: 11.2, say: 11.5, close: 16.8, end: 20.0 };
