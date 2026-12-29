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

  /** Màn hẹp, lật lùi: ở mức này mép ngoài tờ giấy vừa chạm mép trái màn hình (nhỏ hơn là đã ló ra). */
  const PEEK = 0.62;
  /**
   * Tờ giấy đang ở phần t nào khi ngón tay đã kéo `distance`. Lật tới và lật ở sách mở hai trang: theo dragProgress.
   * Một trang mà lật lùi thì nửa đầu đường lật nằm khuất ngoài mép trái, người kéo không thấy gì và tưởng không lùi được
   * (người đọc báo 29/12/2026), nên bỏ qua phần khuất: tờ giấy ló ra ngay và phủ kín khi kéo hết bề ngang trang.
   */
  const dragPose = (forward, distance, pageWidth, single) =>
    forward ? dragProgress(distance, pageWidth) : single ? PEEK * (1 - clamp(distance / pageWidth, 0, 1)) : 1 - dragProgress(distance, pageWidth);

  /** Thả ngón tay: 1 là lật, 0 là trả trang về. Đi một phần năm trang hay hất nhẹ là đủ; hất ngược lại là đổi ý. */
  const swiped = (distance, velocity, pageWidth) => (velocity < -0.3 ? 0 : distance >= pageWidth * 0.2 || (velocity > 0.3 && distance >= 24) ? 1 : 0);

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


  /* ───── «Song studio»: điền từ và karaoke (góp ý thầy Báu 09/12/2026) ───── */
  /** Chữ trong lời bài hát để so sánh: thường, bỏ dấu câu, «’» thành «'». */
  const lyricWord = (w) => String(w).toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z']/g, "").replace(/^'+|'+$/g, "");
  const SMALL = new Set(["that", "this", "with", "have", "from", "they", "them", "then", "than", "what", "when", "were", "will", "your", "just", "into", "very", "been", "there", "their", "says", "said"]);
  /**
   * Chọn `count` chữ để chừa trống, rải đều theo bài: mỗi lần một dòng, lấy chữ dài nhất (≥ 4 chữ cái, không phải chữ đệm).
   * Cùng bài cho cùng kết quả (người học làm lại vẫn thấy đúng những ô đó). Trả về [{ line, word }] theo thứ tự bài hát.
   */
  function pickGaps(lines, count) {
    const seen = new Set();
    const usable = [];
    lines.forEach((line, li) => {
      const text = line.words.map((w) => lyricWord(w.w)).join(" ");
      if (seen.has(text)) return;                          // điệp khúc lặp lại: chỉ tính dòng đầu tiên
      seen.add(text);
      const options = line.words.map((w, wi) => ({ wi, text: lyricWord(w.w) })).filter((x) => x.text.length >= 4 && !SMALL.has(x.text)).sort((a, b) => b.text.length - a.text.length || b.wi - a.wi);
      if (options.length) usable.push({ li, options });
    });
    const want = Math.min(count, usable.length), picked = [], taken = new Set();
    for (let k = 0; k < want; k++) {
      const start = Math.min(usable.length - 1, Math.floor(((k + 0.5) * usable.length) / want));
      for (let d = 0; d < usable.length; d++) {                // gặp chữ đã chừa rồi thì xét dòng kế bên
        const at = usable[(start + d) % usable.length];
        const pick = at.options.find((o) => !taken.has(o.text));
        if (pick && !picked.some((x) => x.line === at.li)) { taken.add(pick.text); picked.push({ line: at.li, word: pick.wi }); break; }
      }
    }
    return picked.sort((a, b) => a.line - b.line);
  }
  /**
   * Nghe chép («Dictation», góp ý thầy Báu 09/12/2026): so câu học viên gõ với câu trong phim, từng chữ một.
   * Chữ so không phân biệt hoa thường và bỏ dấu câu (it’s = It's); chữ dài từ 5 ký tự lệch đúng một ký tự (gõ sai chính tả nhẹ) tính
   * là «typo»: được nửa điểm và hiện lại chữ đúng, vì mục tiêu là nghe ra, không phải thi chính tả. Ghép theo dãy con chung dài nhất nên
   * thiếu hay thừa một chữ giữa câu không làm lệch cả phần sau.
   */
  const dictWord = (w) => String(w).toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9']/g, "").replace(/^'+|'+$/g, "");
  /** "ok" nếu giống hệt; "typo" nếu cả hai từ 5 ký tự trở lên và lệch đúng một ký tự (thay, thêm hoặc bớt); còn lại "". */
  const near = (a, b) => {
    if (a === b) return "ok";
    if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return "";
    let i = 0;
    while (a[i] === b[i]) i++;
    const [x, y] = a.length === b.length ? [a.slice(i + 1), b.slice(i + 1)] : a.length > b.length ? [a.slice(i + 1), b.slice(i)] : [a.slice(i), b.slice(i + 1)];
    return x === y ? "typo" : "";
  };
  function dictate(target, typed) {
    const goal = String(target).split(/\s+/).filter((w) => dictWord(w));
    const said = String(typed).split(/\s+/).filter((w) => dictWord(w));
    const g = goal.map(dictWord), t = said.map(dictWord);
    const grid = Array.from({ length: g.length + 1 }, () => new Array(t.length + 1).fill(0));
    for (let i = g.length - 1; i >= 0; i--) for (let j = t.length - 1; j >= 0; j--) grid[i][j] = near(g[i], t[j]) ? grid[i + 1][j + 1] + 1 : Math.max(grid[i + 1][j], grid[i][j + 1]);
    const words = goal.map((shown) => ({ shown, state: "miss", typed: "" }));
    const used = new Set();
    let i = 0, j = 0;
    while (i < g.length && j < t.length) {
      const kind = near(g[i], t[j]);
      if (kind && grid[i][j] === grid[i + 1][j + 1] + 1) { words[i].state = kind; words[i].typed = said[j]; used.add(j); i++; j++; }
      else if (grid[i + 1][j] >= grid[i][j + 1]) i++;
      else j++;
    }
    const right = words.filter((w) => w.state === "ok").length, typos = words.filter((w) => w.state === "typo").length;
    const extra = said.filter((_, k) => !used.has(k));
    const accuracy = g.length ? (right + typos * 0.5) / g.length : 0;
    return { words, extra, right, typos, total: g.length, accuracy, pass: g.length > 0 && accuracy >= 0.9 && extra.length <= 1 };
  }
  /** Gõ đúng chữ ở ô trống: so không phân biệt hoa thường, bỏ dấu câu. */
  const gapRight = (typed, answer) => lyricWord(typed) === lyricWord(answer);

  /**
   * Chấm karaoke (vui là chính, không phải thi): `heard` là các đoạn máy nghe được, mỗi đoạn { t: giây trong bài hát, text }.
   * Một dòng được tính theo số chữ của dòng đó mà máy nghe thấy trong khoảng của dòng (rộng thêm `slack` giây hai đầu).
   * Máy nhận dạng giọng hát kém hơn giọng nói nên ngưỡng rộng: dòng nghe được từ 40% chữ trở lên tính là «hát đúng».
   */
  function singScore(lines, heard, slack = 2.5) {
    const per = lines.map((line) => {
      const bag = heard.filter((h) => h.t >= line.start - slack && h.t <= line.end + slack).flatMap((h) => String(h.text).split(/\s+/).map(lyricWord)).filter(Boolean);
      const left = [...bag];
      const words = line.words.map((w) => lyricWord(w.w)).filter(Boolean);
      const matched = words.filter((w) => { const at = left.indexOf(w); if (at < 0) return false; left.splice(at, 1); return true; }).length;
      return { matched, total: words.length, nailed: words.length > 0 && matched / words.length >= 0.4 };
    });
    const total = per.reduce((a, l) => a + l.total, 0), matched = per.reduce((a, l) => a + l.matched, 0);
    const lines_ = per.filter((l) => l.nailed).length;
    return { per, matched, total, nailed: lines_, share: total ? matched / total : 0, stars: matched === 0 ? 0 : Math.max(1, Math.min(5, Math.ceil((matched / total) * 8))) };
  }
  /** Dòng đang hát ở giây `t` (−1 nếu đang ở đoạn nhạc không lời). */
  const lineAt = (lines, t) => lines.findIndex((l) => t >= l.start - 0.2 && t < l.end + 0.6);

  /**
   * Nối thành ngữ với nghĩa (trang «Guess first»). `pairs`: { hàng bên trái: hàng bên phải }; `pick`: đầu đang chọn { side: "l"|"r", i } hoặc null.
   * Bấm một đầu rồi đầu bên kia thì nối (đầu nào đã có dây thì dây cũ bị thay, nên đổi ý chỉ cần chọn lại). Bấm lại đầu đang chọn:
   * có dây thì gỡ dây, chưa có thì chỉ bỏ chọn. Không chấm đúng sai: trang này để đoán, đáp án nằm ở trang sau. Trả về trạng thái mới.
   */
  function matchTap(pairs, pick, side, i) {
    const next = { ...pairs };
    if (pick && pick.side !== side) {
      const left = side === "l" ? i : pick.i, right = side === "r" ? i : pick.i;
      for (const l of Object.keys(next).map(Number)) if (l === left || next[l] === right) delete next[l];
      next[left] = right;
      return { pairs: next, pick: null };
    }
    if (pick && pick.i === i) {
      const left = side === "l" ? i : Object.keys(next).map(Number).find((l) => next[l] === i);
      if (left !== undefined) delete next[left];
      return { pairs: next, pick: null };
    }
    return { pairs: next, pick: { side, i } };
  }

  /** Khoá nhớ trang và tên tệp PDF của cuốn đang mở (/read/english-idioms-<n>/); Book 1 giữ khoá cũ để không mất chỗ đang đọc. */
  function bookIds(pathname) {
    const m = /\/read\/(english-idioms-(\d+))\//.exec(pathname);
    return { page: m ? `idioms-page-${m[1]}` : "idioms-page", pdf: `English-Idioms-Book-${m ? m[2] : 1}.pdf` };
  }

  globalThis.FlipCore = { bookIds, matchTap, dictate, lyricWord, pickGaps, gapRight, singScore, lineAt, gradable, grade, tally, setFor, clamp, spreads, spreadOf, angles, stripCount, perspective, zoomAt, farOut, swipe, dragProgress, dragPose, swiped, settle, label, sameWord };
})();
