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
   * Số dải ghép thành tờ giấy đang lật: dải hẹp thì mỗi nếp gập giữa hai dải nhỏ (khoảng 2°), tờ cong mượt, không gấp khúc.
   * Máy cảm ứng (điện thoại, máy tính bảng) dùng dải rộng hơn và ít dải hơn cho nhẹ máy.
   */
  const stripCount = (pageW, coarse) => clamp(Math.round(pageW / (coarse ? 16 : 11)), 16, coarse ? 30 : 44);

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

  const plain = (s) => s.toLowerCase().replace(/’/g, "'").replace(/[^a-z']/g, "");
  const sameWord = (typed, answer) => plain(typed) !== "" && plain(typed) === plain(answer);

  /** Sách nhiều bài: bộ câu hỏi của bài chứa trang đang đọc (bài cuối cùng mở trước hoặc tại trang đó). */
  const setFor = (sets, page) => {
    const ordered = Object.entries(sets).sort((a, b) => a[1].from - b[1].from);
    return (ordered.filter(([, set]) => set.from <= page).at(-1) ?? ordered[0])[0];
  };

  /** Ô viết nào trên trang là câu trả lời chấm được: «l601.q3» → bài 601, câu tình huống thứ ba. */
  function gradable(key) {
    const found = /^l(\d+)\.([qtf])(\d+)$/.exec(key);
    return found ? { set: found[1], kind: found[2], i: found[3] - 1 } : null;
  }
  const OWNER = "(?:one's|someone's|my|your|his|her|its|our|their)";
  /** Gõ tên thành ngữ: «one's», «someone's» thay bằng sở hữu nào cũng được. */
  const sameIdiom = (typed, name) => new RegExp(`^${plain(name).replace(/someone's|one's/g, OWNER)}$`).test(plain(typed));
  const YES = ["right", "true", "yes", "correct"], NO = ["wrong", "false", "no", "incorrect"];

  /** Chấm chữ gõ ở một câu: `set` là bộ câu hỏi của bài, `item` là { kind, i }. */
  function grade(set, item, typed) {
    const { quiz, idioms } = set;
    if (item.kind === "q") {
      const s = quiz.situations[item.i], name = idioms[s.answer].name;
      return { right: sameIdiom(typed, name), answer: name, prompt: s.text };
    }
    if (item.kind === "t") {
      const j = quiz.judgements[item.i], said = plain(typed);
      return { right: (j.correct ? YES : NO).includes(said), answer: j.correct ? "right" : "wrong", prompt: j.text };
    }
    const f = quiz.fills[item.i];
    return { right: [f.answer, ...(f.accept ?? [])].some((word) => sameWord(typed, word)), answer: f.answer, prompt: f.stem };
  }

  /** Sổ câu sai: sai thì ghi một lần, làm đúng thì gạch đi. */
  const tally = (list, id, right) => (right ? list.filter((x) => x !== id) : list.includes(id) ? list : [...list, id]);

  globalThis.FlipCore = { gradable, grade, tally, setFor, clamp, spreads, spreadOf, angles, stripCount, perspective, zoomAt, farOut, swipe, dragProgress, settle, label, sameWord };
})();
