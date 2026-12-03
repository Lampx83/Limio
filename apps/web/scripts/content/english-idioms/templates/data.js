// Nội dung mẫu chung cho 10 phương án: bài 6, thành ngữ «under the weather» (nghĩa và ví dụ lấy từ khoá).
// Hình là khung của phim nhân vật (phong cách 21) để video bài học khớp với phim: lit = nghĩa đen, fig = nghĩa bóng.
const D = {
  course: "English Idioms",
  lesson: 6,
  topic: "Weather (1)",
  idiom: "under the weather",
  literalVi: "Đứng ngay dưới trời mưa",
  vi: "Thấy hơi ốm",
  viLong: "ở «dưới thời tiết»: trong người hơi mệt, không khoẻ",
  en: "slightly ill or not feeling well",
  ex: "I'm feeling a bit under the weather, so I'll stay home.",
  exKey: "under the weather",
  exVi: "Tôi thấy hơi mệt trong người nên sẽ ở nhà.",
  lit: "assets/cast-den.jpg", // ông Arthur đứng dưới đám mây mưa
  fig: "assets/cast-F.jpg", // ông ốm trên ghế, Rosie mang cốc nóng
  fun: "assets/cast-T.jpg", // lều chăn có mặt trời giấy
  rosie: "assets/nv-rosie.jpg",
  claire: "assets/nv-claire.jpg",
  // đáp án đúng đứng ở vị trí C
  options: ["Bối rối, đầu óc mù mịt", "Sung sướng như trên mây", "Hơi ốm, trong người không khoẻ", "Mơ mộng viển vông"],
  answer: 2,
  others: [
    { i: "in a fog", vi: "lơ mơ" },
    { i: "on cloud nine", vi: "sung sướng" },
    { i: "under the weather", vi: "hơi ốm" },
    { i: "head in the clouds", vi: "mơ mộng" },
  ],
};

// Mốc thời gian chung (giây). Tiếng được trộn theo đúng các mốc này trong render.py.
const T = { idiom: 0.8, guess: 3.6, c3: 3.9, c2: 5.0, c1: 6.1, reveal: 7.2, example: 11.2, say: 11.5, close: 16.8, end: 20.0 };
