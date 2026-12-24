/*
 * Bộ hình ngày lễ riêng của Limio, dùng cùng le-hoi.js: chiếc xe đạp có bánh là lát chanh, lăn ngang chân màn hình một lượt, mỗi dịp chở một
 * thứ. Noel không có ở đây vì Limio có giao diện Noel riêng (components/xmas). Tiêu chí: docs/tieu-chi/trang-tri-ngay-le.md.
 */
window.LE_HOI_RIENG = function (L) {
  var f = L.f, HONG = "#ec4899", W = 240, H = 176;

  // Lát chanh cùng hình với logo (LimeSliceIcon, khung 32).
  function chanh(x, y, r, cls) {
    return "<g transform='translate(" + f(x) + " " + f(y) + ") scale(" + (r / 15).toFixed(3) + ")'><g" + (cls ? " class='" + cls + "'" : "") + "><circle r='15' fill='#3f6212'/><circle r='14' fill='#65a30d'/><circle r='12' fill='#ecfccb'/><path d='M0-11.500V11.500M-11.500 0H11.500M-8.100-8.100L8.100 8.100M8.100-8.100L-8.100 8.100' stroke='#84cc16' stroke-width='1.400' stroke-linecap='round'/><circle r='1.600' fill='#84cc16'/><ellipse cx='-3' cy='-3' rx='.6' ry='1' fill='#365314'/><ellipse cx='3' cy='3' rx='.6' ry='1' fill='#365314'/></g></g>";
  }
  function cuc(x, y, r) { return L.bloom(x, y, r, "#ffce3d", "#b5651d", 13, x * 7, 0.2); }
  function sach(x, y, w, h, c) { return "<rect x='" + f(x) + "' y='" + f(y) + "' width='" + w + "' height='" + h + "' rx='2' fill='" + c + "'/><path d='M" + f(x + 7) + " " + f(y) + "v" + h + "M" + f(x + w - 7) + " " + f(y) + "v" + h + "' stroke='#fff' stroke-opacity='.6' stroke-width='1.800'/>"; }
  function gio(x, y, w, h) { return "<path d='M" + x + " " + y + "h" + w + "l-" + f(w * 0.12) + " " + h + "h-" + f(w * 0.76) + "z' fill='#c08a4e'/><path d='M" + f(x + 2) + " " + f(y + h * 0.36) + "h" + (w - 4) + "M" + f(x + 4) + " " + f(y + h * 0.7) + "h" + (w - 8) + "' stroke='#8d5f32' stroke-width='2'/><path d='M" + (x - 2) + " " + y + "h" + (w + 4) + "' stroke='#8d5f32' stroke-width='4' stroke-linecap='round'/>"; }

  // Hàng chở theo dịp: [phía sau, giỏ trước]. Thùng sau có mặt trên ở y = 88, x từ 14 đến 92; giỏ trước ở x từ 186 đến 224, miệng y = 82.
  var HANG = {
    tet: [function () {
      var s = "<path d='M37 88l-6-24h44l-6 24z' fill='#c92a2a'/><path d='M28 60h50v7H28z' fill='#a51d1d'/><g fill='none' stroke='#5b3323' stroke-linecap='round'><path d='M53 62Q51 44 55 24' stroke-width='5'/><path d='M53 48Q38 42 28 22M54 40Q70 34 82 18M54 32Q46 20 46 8M55 28Q64 18 66 6' stroke-width='3'/></g>";
      [[28, 20], [22, 32], [36, 36], [40, 22], [46, 8], [55, 16], [66, 6], [68, 24], [82, 17], [78, 32], [58, 34], [34, 10], [76, 6]].forEach(function (p, i) { s += L.bloom(p[0], p[1], 9, i % 3 ? "#ff8fab" : "#ffc2d1", "#c8324f", 5, i * 31, 0.44); });
      return s;
    }, function () { // bánh chưng buộc lạt
      return "<rect x='191' y='56' width='28' height='26' rx='2' fill='#3f7d3a'/><path d='M200 56v26M210 56v26M191 65h28M191 74h28' stroke='#f1e6b8' stroke-width='1.600'/>";
    }],
    "8-3": [function () {
      var s = "";
      [[22, 78], [40, 80], [58, 79], [76, 80], [88, 76], [28, 62], [46, 63], [64, 62], [80, 62], [36, 47], [54, 45], [71, 48], [48, 31], [62, 32]].forEach(function (p, i) { s += "<ellipse cx='" + (p[0] + 8) + "' cy='" + (p[1] + 5) + "' rx='8' ry='3.500' transform='rotate(35 " + p[0] + " " + p[1] + ")' fill='#4b7d4c'/>" + (i % 4 === 3 ? L.bloom(p[0], p[1], 11, "#fffaf0", "#f0b33c", 9, i * 20, 0.24) : L.rose(p[0], p[1], 9.5, i % 2 ? "#e8566b" : "#f79ab0", "#b9283f", "#fff0ea")); });
      return s;
    }, function () { return L.rose(196, 76, 8, "#f79ab0", "#b9283f", "#fff0ea") + L.bloom(208, 70, 9, "#fffaf0", "#f0b33c", 9, 0, 0.24) + L.rose(218, 77, 8, "#e8566b", "#b9283f", "#fff0ea"); }],
    "2-9": [function () { // cờ Tổ quốc trên cán, sen hồng ở thùng
      var s = "<path d='M30 88V4' stroke='#8a6a3a' stroke-width='3.500' stroke-linecap='round'/>" + L.flag(31, 6, 66, 0);
      [[52, 80], [68, 74], [84, 81]].forEach(function (p) { s += sen(p[0], p[1]); });
      return s;
    }, function () { return sen(198, 76) + sen(213, 74); }],
    "trung-thu": [function () { // cành treo đèn ông sao
      return "<path d='M22 88V26Q24 8 46 8H97' fill='none' stroke='#8a5a34' stroke-width='4' stroke-linecap='round'/><path d='M56 8v10M97 8v8' stroke='#c89234' stroke-width='1.600'/>" + L.starLantern(56, 42, 23) + L.lantern(97, 29, 9, "#f0a63a", "#a8641a") + "<path d='M46 88q0-13 13-13h14q13 0 13 13z' fill='#c9853c'/><path d='M52 81h28M59 75v13M73 75v13' stroke='#8f5520' stroke-width='1.800'/>";
    }, function () { return L.lantern(205, 66, 13, "#e2433b", "#96202a"); }],
    "20-11": [function () {
      var s = sach(18, 74, 70, 14, "#db2777") + sach(24, 61, 60, 13, "#4d7c0f") + sach(20, 49, 62, 12, "#2f6fa8");
      return s + "<path d='M52 49Q50 38 46 30M54 49V26M56 49Q60 38 66 30' stroke='#4d7440' stroke-width='3' fill='none'/>" + cuc(41, 25, 13) + cuc(69, 25, 13) + cuc(55, 14, 14);
    }, function () { return cuc(197, 74, 10) + cuc(213, 72, 11) + "<path d='M201 86l4-6' stroke='#4d7440' stroke-width='2'/>"; }]
  };
  function sen(x, y) { return "<g transform='translate(" + x + " " + y + ")'><path d='M0 6C-14 4-15-7-13-11-7-9-2-3 0 6 2-3 7-9 13-11 15-7 14 4 0 6z' fill='#f7a8c4'/><path d='M0 6C-8 0-8-12 0-18 8-12 8 0 0 6z' fill='#ef7fa9'/></g>"; }

  /** Xe đạp thồ bánh chanh, khung 240 x 176, đầu xe bên phải, mặt đất ở y = 172. */
  function xe(id, dung) {
    var h = HANG[id], lop = dung ? "" : "banh";
    return "<ellipse cx='122' cy='172' rx='106' ry='3.500' fill='#1c2a10' opacity='.18'/>" + h[0]() + h[1]() +
      "<g fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M14 90H92' stroke='#8d5f32' stroke-width='6'/><path d='M22 92L54 136L84 92' stroke='#6b7280' stroke-width='3'/><path d='M54 136L104 98H170L122 138H54M104 98L122 138M186 136L166 82' stroke='" + HONG + "' stroke-width='6'/><path d='M104 98L100 84M166 82Q164 72 152 74' stroke='#374151' stroke-width='4.500'/><path d='M174 100L190 98' stroke='#6b7280' stroke-width='3'/></g>" +
      "<path d='M86 84q14-7 30 0q-3 6-15 5-11 0-15-5z' fill='#374151'/>" + gio(186, 82, 38, 26) + chanh(54, 136, 35, lop) + chanh(186, 136, 35, lop) +
      "<circle cx='122' cy='138' r='7' fill='#374151'/><path d='M122 138l10 14M126 153h13' stroke='#374151' stroke-width='3.500' stroke-linecap='round'/>";
  }

  // Cảnh trên thiệp: xe bánh chanh đi dưới mặt trời hoặc mặt trăng cũng là lát chanh.
  function canh(id, moTa, troi, doi, them) {
    return function () {
      var d = id === "trung-thu" || id === "2-9";
      return L.pic(moTa, L.sky(troi[0], troi[1], troi[2], "<radialGradient id='ha'><stop offset='0' stop-color='#fdffe0' stop-opacity='.85'/><stop offset='1' stop-color='#fdffe0' stop-opacity='0'/></radialGradient>") + (d ? L.stars(40, 170) : "") +
        "<circle cx='258' cy='88' r='98' fill='url(#ha)'/>" + chanh(258, 88, 46) + them() +
        "<path d='M0 262q70-44 160-20t220-18v136H0z' fill='" + doi[0] + "'/><path d='M0 316q120-20 220-8t160-8v60H0z' fill='" + doi[1] + "'/><path d='M0 338h380' stroke='#fff' stroke-opacity='.35' stroke-width='3' stroke-dasharray='22 16'/>" +
        "<g transform='translate(52 122) scale(1.14)'>" + xe(id, true) + "</g>");
    };
  }
  function may() { return "<g fill='#fff' opacity='.8'><path d='M30 84q5-18 25-14 11-18 30-5 22-2 20 19zM322 156q4-13 17-10 8-12 22-4 15-1 14 14z'/></g>"; }
  function truong() { return "<g transform='translate(252 -6)'><path d='M22 262v-58h96v58z' fill='#f4d9a0'/><path d='M14 206h112l-18-20H32z' fill='#b4532f'/><path d='M60 262v-26h20v26z' fill='#8a4a33'/><path d='M34 216h14v14H34zM92 216h14v14H92zM34 238h14v14H34zM92 238h14v14H92z' fill='#7fb0c9'/></g>"; }

  // Vật treo ở góc: lát chanh kèm món của dịp đó.
  function treo(mon) { return function () { return L.orna(chanh(23, 33, 18) + mon()); }; }
  function xeLan(id) {
    return { kieu: "bay", w: W, h: H, wNho: 168, giay: 15, sau: 1.5, nhun: 1.5, song: 5, svg: function () { return "<svg viewBox='0 0 " + W + " " + H + "'>" + xe(id) + "</svg>"; },
      get y() { var w = innerWidth < 640 ? 168 : W; return Math.max(0, 1 - (w * H / W + 6) / innerHeight); } }; // đứng sát mép dưới ở mọi cỡ màn hình
  }
  function hoaLogo(ve) { return { kieu: "gan", vao: "[data-app-chrome] a[href$='/'] svg", w: 22, h: 22, wNho: 18, ax: 0.88, ay: 0.12, bx: 0.5, by: 0.5, svg: function () { return "<svg viewBox='-13 -13 26 26'>" + ve() + "</svg>"; } }; }

  function dip(id, ve, treoVe, canhVe, vi, en) {
    return { lop: [xeLan(id), hoaLogo(ve)], orn: treo(treoVe), scene: canhVe, vi: { h: vi[0], p: vi[1] }, en: { h: en[0], p: en[1] } };
  }
  function dao(x, y, r) { return L.bloom(x, y, r, "#ff8fab", "#c8324f", 5, 0, 0.44); }
  function hong(x, y, r) { return L.rose(x, y, r, "#e8566b", "#b9283f", "#fff0ea"); }

  return {
    chung: { garland: false, fall: "none", card: ["#24400d", "#e4f2c4"], nutMau: ["#db2777", "#ffffff"], nut: ["Cho xe chạy", "Ride again"],
      css: ".banh{animation:lan 1.7s linear infinite}@keyframes lan{to{transform:rotate(360deg)}}" },
    tet: dip("tet", function () { return dao(0, 0, 12); }, function () { return dao(36, 46, 9) + dao(26, 52, 6); },
      canh("tet", "Xe đạp bánh chanh chở cành đào và bánh chưng", ["#ffd9c2", "#ffc2b8", "#ffe9cf"], ["#8fbf5a", "#6b9a3c"], may),
      ["Chúc mừng năm mới", "Chúc bạn một năm khoẻ, vui và học đâu nhớ đấy."], ["Happy Lunar New Year", "Wishing you a healthy year, full of things worth learning."]),
    "8-3": dip("8-3", function () { return hong(0, 0, 10); }, function () { return hong(35, 46, 8); },
      canh("8-3", "Xe đạp bánh chanh chở đầy hoa", ["#ffe3ea", "#ffd0dc", "#fff1e0"], ["#a3cf73", "#7fb04c"], may),
      ["Mừng ngày 8 tháng 3", "Chúc các cô và các bạn nữ một ngày thật tươi."], ["Happy Women's Day", "Wishing every woman here a bright day."]),
    "2-9": dip("2-9", function () { return L.flag(-12, -8, 24, 0); }, function () { return L.flag(22, 40, 21, 0); },
      canh("2-9", "Xe đạp bánh chanh treo cờ Tổ quốc, pháo hoa trên trời", ["#16264f", "#6a4580", "#f29a63"], ["#38583a", "#27432c"], function () { return L.burst(76, 74, 40, "#ffd27a") + L.burst(150, 44, 26, "#ff9d8a"); }),
      ["Mừng Quốc khánh 2/9", "Nghỉ lễ thật vui, rồi mình cùng vào năm học mới."], ["Vietnam National Day", "Enjoy the holiday. See you in the new school year."]),
    "trung-thu": dip("trung-thu", function () { return L.starLantern(0, 0, 11); }, function () { return L.starLantern(35, 46, 9); },
      canh("trung-thu", "Xe đạp bánh chanh chở đèn ông sao dưới trăng", ["#101a45", "#3a3274", "#a8627a"], ["#2f5136", "#203c28"], function () { return ""; }),
      ["Trung thu vui vẻ", "Học xong bài rồi thì đi rước đèn thôi!"], ["Happy Mid-Autumn", "Lesson done? Time to light a lantern."]),
    "20-11": dip("20-11", function () { return cuc(0, 0, 12); }, function () { return cuc(35, 46, 9); },
      canh("20-11", "Xe đạp bánh chanh chở sách và hoa cúc đến trường", ["#cfe8f2", "#e8f1dc", "#ffe7b5"], ["#9cc866", "#769f45"], function () { return may() + truong(); }),
      ["Tri ân thầy cô", "Cảm ơn các thầy cô đã đi cùng người học từng chặng."], ["Thank you, teachers", "Thank you for travelling every stretch with your students."])
  };
};
