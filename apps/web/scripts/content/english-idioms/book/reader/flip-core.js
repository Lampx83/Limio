/* Phần tính toán của sách lật, không đụng DOM (nhúng thẳng vào trang; test ở flip-core.test.ts). */
(function () {
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  /** Hai trang mở: bìa trước đứng một mình bên phải, bìa sau một mình bên trái. Màn hẹp: mỗi lần một trang. */
  function spreads(total, single) {
    if (single) return Array.from({ length: total }, (_, i) => ({ left: null, right: i + 1 }));
    const list = [{ left: null, right: 1 }];
    for (let n = 2; n <= total; n += 2) list.push({ left: n, right: n + 1 <= total ? n + 1 : null });
    return list;
  }

  const spreadOf = (list, page) => Math.max(0, list.findIndex((s) => s.left === page || s.right === page));

  /**
   * Góc (độ, 0 = nằm bên phải, 180 = nằm bên trái) của từng dải giấy tính từ gáy, khi lật được phần t.
   * Giữa chừng dải ở gáy đi trước, mép ngoài đi sau, nên tờ giấy cong; hai đầu thì phẳng.
   */
  function angles(t, strips, bend) {
    const arc = bend * Math.sin(Math.PI * t);
    return Array.from({ length: strips }, (_, i) => {
      const along = strips > 1 ? i / (strips - 1) : 0.35;
      return clamp(180 * t + arc * (0.35 - along), 0, 180);
    });
  }

  const dragProgress = (distance, pageWidth) => clamp(distance / (1.5 * pageWidth), 0, 1);

  /** Thả tay: hất nhanh thì theo chiều hất (vận tốc px/ms, dương = đang lật tới), không thì theo nửa đường. */
  function settle(t, velocity) {
    if (velocity > 0.45) return 1;
    if (velocity < -0.45) return 0;
    return t > 0.4 ? 1 : 0;
  }

  function label(spread, total) {
    const { left, right } = spread;
    if (left === null && right === 1) return "Cover";
    if (right === null && left === total) return "Back cover";
    if (left !== null && right !== null) return `Pages ${left}–${right} of ${total}`;
    return `Page ${left ?? right} of ${total}`;
  }

  const plain = (s) => s.toLowerCase().replace(/[^a-z']/g, "");
  const sameWord = (typed, answer) => plain(typed) !== "" && plain(typed) === plain(answer);

  globalThis.FlipCore = { clamp, spreads, spreadOf, angles, dragProgress, settle, label, sameWord };
})();
