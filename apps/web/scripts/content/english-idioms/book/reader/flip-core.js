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

  /**
   * Độ sâu 3D (px). Tờ đang lật nhô về phía người xem nên trông cao hơn cuốn sách, nhiều nhất khi mép ngoài gần mắt
   * nhất (nhô đúng một bề ngang trang): mỗi đầu cao thêm pageH·pageW / 2(p − pageW). Chọn p để phần đó không quá `room`,
   * khoảng trống từ mép trên cuốn sách tới mép trên cửa sổ.
   */
  const perspective = (pageW, pageH, room) => pageW * Math.max(8, 1 + pageH / (2 * Math.max(1, room)));

  const MAX_ZOOM = 3.2;
  /**
   * Phóng khung sách quanh điểm (fx, fy) rồi dời thêm (dx, dy); `view` = { s, x, y } với gốc biến đổi ở góc trên trái.
   * Không cho kéo trang ra khỏi khung rộng × cao.
   */
  const zoomAt = (view, scale, fx, fy, width, height, dx = 0, dy = 0) => {
    const s = clamp(scale, 1, MAX_ZOOM);
    if (s === 1) return { s: 1, x: 0, y: 0 };
    const place = (at, was, move, size) => clamp(at - ((at - was) * s) / view.s + move, size * (1 - s), 0) || 0;
    return { s, x: place(fx, view.x, dx, width), y: place(fy, view.y, dy, height) };
  };

  /**
   * Điện thoại bật "trang web cho máy tính" bỏ qua thẻ viewport: trang dàn rộng ~980 rồi thu nhỏ, nút và chữ bé tí.
   * Trả về số lần cần phóng lại (1 = trang đang đúng cỡ). iOS luôn báo cỡ màn hình theo chiều dọc.
   */
  function farOut(view, screen, coarse) {
    const across = view.w > view.h ? Math.max(screen.w, screen.h) : Math.min(screen.w, screen.h);
    if (!coarse || !across) return 1;
    const times = view.w / across;
    return times > 1.4 ? Math.min(times, 2.8) : 1;
  }

  /** Vuốt khi đọc chữ lớn: 1 sang trang sau, -1 về trang trước, 0 là cuộn dọc hay chạm. */
  const swipe = (dx, dy) => (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5 ? 0 : dx < 0 ? 1 : -1);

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

  /** Phim 1280×720 lọt trong khung tranh: phóng sao cho vùng hình `view` phủ kín khung tỉ lệ `aspect`; số đo theo % khung. */
  function cover([x, y, w, h], aspect) {
    const wide = aspect > w / h;
    const seen = wide ? { w, h: w / aspect } : { w: h * aspect, h };
    const left = x + (w - seen.w) / 2, top = y + (h - seen.h) / 2;
    return { width: (1280 / seen.w) * 100, height: (720 / seen.h) * 100, left: (-left / seen.w) * 100, top: (-top / seen.h) * 100 };
  }
  const cueAt = (cues, t) => cues?.find(([a, b]) => t >= a && t < b)?.[2] ?? "";

  globalThis.FlipCore = { cover, cueAt, clamp, spreads, spreadOf, angles, perspective, zoomAt, farOut, swipe, dragProgress, settle, label, sameWord };
})();
