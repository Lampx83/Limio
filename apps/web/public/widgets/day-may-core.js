/*
 * Lõi của hoạt động "Dạy máy nhận ra quả" (day-may.html): máy học bằng cách ghi nhớ ảnh đã dán nhãn, gặp quả mới thì
 * tìm quả giống nhất. Hàm thuần, không đụng DOM, dùng chung cho widget và test (window.DayMay / module.exports).
 *
 * Mỗi quả chỉ có hai đặc điểm: `mau` 0 (xanh) → 1 (đỏ), `dang` 0 (tròn) → 1 (thuôn). Bộ ảnh đầu cố ý thiếu: táo nào cũng
 * đỏ, lê nào cũng xanh, nên máy tưởng màu là dấu hiệu nhận ra quả.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.DayMay = factory();
})(typeof self !== "undefined" ? self : this, function () {
  function q(id, that, mau, dang, la) {
    var o = { id: id, that: that, mau: mau, dang: dang };
    if (la) o.la = true;
    return o;
  }

  var DAY = [
    q("d1", "tao", 0.95, 0.08), q("d2", "le", 0.05, 0.9), q("d3", "tao", 0.85, 0.2), q("d4", "le", 0.2, 0.8),
    q("d5", "le", 0.1, 0.7), q("d6", "tao", 1, 0.25), q("d7", "le", 0.28, 0.95), q("d8", "tao", 0.78, 0.05),
  ];

  var THU = [
    q("thu-tao-do", "tao", 0.9, 0.14), q("thu-tao-xanh", "tao", 0.08, 0.16),
    q("thu-le-xanh", "le", 0.15, 0.86), q("thu-le-do", "le", 0.92, 0.84),
  ];

  /** Ảnh để dạy thêm; `la` = loại quả bộ ảnh đầu chưa có. */
  var KHAY = [
    q("k1", "tao", 0.92, 0.18), q("k2", "tao", 0.12, 0.1, true), q("k3", "le", 0.12, 0.82), q("k4", "le", 0.88, 0.9, true),
    q("k5", "tao", 0.2, 0.22, true), q("k6", "le", 0.22, 0.88), q("k7", "le", 0.96, 0.78, true), q("k8", "tao", 0.82, 0.1),
  ];

  function khac(a, b) {
    var m = a.mau - b.mau, d = a.dang - b.dang;
    return Math.sqrt(m * m + d * d);
  }

  /** Quả đã học giống `x` nhất và nhãn của nó; null nếu chưa học quả nào. */
  function doan(hoc, x) {
    var gan = null, it = Infinity;
    for (var i = 0; i < hoc.length; i++) {
      var k = khac(hoc[i], x);
      if (k < it) { it = k; gan = hoc[i]; }
    }
    return gan ? { nhan: gan.nhan, gan: gan } : null;
  }

  /** Số quả trong `thu` mà máy đoán đúng. */
  function diem(hoc, thu) {
    return thu.filter(function (x) { var r = doan(hoc, x); return r && r.nhan === x.that; }).length;
  }

  return { DAY: DAY, THU: THU, KHAY: KHAY, doan: doan, diem: diem };
});
