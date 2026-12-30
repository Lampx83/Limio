/* Sách lật: tờ giấy đang lật được chia thành nhiều dải dọc nối nhau trong không gian 3D nên cong được như giấy thật. */
(function () {
  const BOOK = window.BOOK;
  const core = window.FlipCore;
  const $ = (id) => document.getElementById(id);
  const stage = $("stage"), zoomer = $("zoomer"), book = $("book"), leafEl = $("leaf"), cast = $("cast");
  const sides = { left: $("left"), right: $("right") };
  const edges = { left: $("edges-left"), right: $("edges-right") };
  const total = BOOK.pages.length;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const asset = (path) => (BOOK.v ? `${path}?v=${BOOK.v}` : path);
  const src = (n) => asset(`pages/${String(n).padStart(2, "0")}.jpg`);
  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* xem riêng tư */ } },
  };

  let single = false, list = core.spreads(total, false), index = 0;
  let pageW = 0, pageH = 0;
  let reading = store.get("idioms-read") === "on", shown = 0; // đọc chữ lớn; trang đang bày ở chế độ đó
  let turn = null; // { from, to, t, strips[], rigid, frame }

  /* ───── tải trước ảnh trang ───── */
  const cache = new Map();
  function preload(n) {
    if (n < 1 || n > total || cache.has(n)) return;
    const image = new Image();
    image.src = src(n);
    cache.set(n, image);
  }
  const preloadAround = (page) => [0, 1, 2, 3, 4, -1, -2, -3].forEach((d) => preload(page + d));

  /* ───── bố cục ───── */
  const currentPage = () => { const s = list[index]; return s.right ?? s.left; };
  const writing = () => document.activeElement?.classList?.contains("pen") === true;
  let laidWidth = 0, owed = false;
  function layout() {
    // bàn phím điện thoại bật lên có thể làm khung thấp đi: đang gõ thì để yên, dựng lại trang là mất ô đang gõ
    if (writing() && window.innerWidth === laidWidth) return void (owed = true);
    laidWidth = window.innerWidth;
    owed = false;
    const page = pageW ? currentPage() : initialPage();
    finishNow();
    // điện thoại hiện trang kiểu máy tính: phóng lại nút và chữ trước khi đo khung sách
    const far = core.farOut({ w: window.innerWidth, h: window.innerHeight }, { w: window.screen.width, h: window.screen.height }, window.matchMedia("(pointer: coarse)").matches);
    const app = document.querySelector(".app");
    app.classList.toggle("far", far > 1);
    app.style.setProperty("--far", far);
    const { width, height, top: stageTop } = stage.getBoundingClientRect();
    const phone = width / far < 640;
    leaveZoom();
    single = reading || phone || width < height * 1.05;
    list = core.spreads(total, single);
    index = core.spreadOf(list, page);
    const columns = single ? 1 : 2;
    const margin = single ? (phone ? 7 * far : 18) : Math.max(36, width * 0.05);
    pageH = Math.floor(Math.min(height - (phone ? 12 : 34), (width - margin * 2) / columns / BOOK.aspect));
    pageW = Math.floor(pageH * BOOK.aspect);
    const bookTop = Math.max(4, (height - pageH - 20) / 2);
    const depth = core.perspective(pageW, pageH, stageTop + bookTop - 4);
    Object.assign(book.style, { width: `${pageW * columns}px`, height: `${pageH}px`, left: `${(width - pageW * columns) / 2}px`, top: `${bookTop}px`, perspective: `${depth}px` });
    book.style.perspectiveOrigin = `${single ? 0 : pageW}px 50%`;
    book.classList.toggle("small", pageW < 300);
    for (const side of ["left", "right"]) sides[side].style.width = `${pageW}px`;
    sides.left.style.left = "0px";
    sides.right.style.left = `${single ? 0 : pageW}px`;
    // lời mời đọc chữ lớn nằm ở khoảng trống dưới trang, chỉ hiện khi có chỗ
    const below = bookTop + pageH + 20;
    $("invite").style.top = `${below / far}px`;
    $("invite").hidden = reading || !phone || below + 46 * far > height;
    $("slider").max = String(list.length - 1);
    rest();
  }

  /** Bìa đang gập thì dời sách vào giữa. */
  function offset(spread) {
    if (single) return 0;
    if (spread.left === null) return -pageW / 2;
    if (spread.right === null) return pageW / 2;
    return 0;
  }

  function paint(side, n) {
    const node = sides[side];
    node.hidden = n === null;
    node.replaceChildren();
    if (n === null) return;
    preload(n);
    node.style.backgroundImage = `url("${src(n)}")`;
    node.setAttribute("aria-label", `Page ${n}`);
  }

  function stacks(spread) {
    const most = single && (window.innerWidth < 640 || document.querySelector(".app.far")) ? 5 : 15;
    const thick = (pages) => (pages <= 0 ? 0 : Math.min(most, 2 + pages * 0.55));
    const before = spread.left ?? (spread.right ?? 1) - 1;
    const after = total - (spread.right ?? spread.left ?? total);
    const left = single || spread.left === null ? 0 : thick(before - 1);
    const right = spread.right === null ? 0 : thick(after);
    Object.assign(edges.left.style, { width: `${left}px`, left: `${-left}px` });
    Object.assign(edges.right.style, { width: `${right}px`, left: `${(single ? 1 : 2) * pageW}px` });
  }

  /** Trạng thái nằm yên: hai trang, vùng bấm, thanh dưới. */
  function rest() {
    const spread = list[index];
    leafEl.hidden = true;
    cast.style.opacity = "0";
    paint("left", spread.left);
    paint("right", spread.right);
    for (const side of ["left", "right"]) if (spread[side] !== null) hotspots(side, spread[side]);
    stacks(spread);
    book.style.transform = `translateX(${offset(spread)}px)`;
    $("slider").value = String(index);
    $("where").textContent = core.label(spread, total);
    $("prev").disabled = index === 0;
    $("next").disabled = index === list.length - 1;
    const page = currentPage();
    preloadAround(page);
    store.set(core.bookIds(location.pathname).page, String(page));
    if (reading) renderReading(page);
    else placeFilm();
    try { history.replaceState(null, "", page === 1 ? location.pathname + location.search : `#page-${page}`); } catch { /* khung xem không cho đổi địa chỉ */ }
  }

  /* ───── chỗ viết: gõ ngay trên trang, chữ hiện như viết tay, lưu trên máy người đọc ───── */
  const SHEET = 800; // ô viết dàn theo bề ngang này rồi co theo sách: cỡ chữ luôn trên 16px nên điện thoại không tự phóng to khi chạm
  const inked = (key) => store.get(`idioms-write-${key}`) ?? "";
  const keep = (key, text) => store.set(`idioms-write-${key}`, text);
  const rowHeight = (spot) => (spot.h * SHEET) / BOOK.aspect / spot.lines;
  function place(node, spot) {
    const row = rowHeight(spot), drop = row * 0.1; // hạ nhẹ cho nét chữ đậu trên dòng kẻ
    Object.assign(node.style, { left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.w * SHEET}px`, height: `${row * spot.lines + drop}px`, paddingTop: `${drop}px`, lineHeight: `${row}px`, fontSize: `${row * 0.86}px`, transform: `scale(${pageW / SHEET})` });
    return node;
  }
  function field(tag, key, spot) {
    const node = el(tag, { className: "pen", value: inked(key), spellcheck: false, autocomplete: "off" });
    node.dataset.key = key;
    node.addEventListener("input", () => delete node.dataset.mark);
    node.setAttribute("aria-label", (spot?.lines ?? 1) > 1 ? "Write your sentence" : "Write your answer");
    if ((spot?.lines ?? 1) > 1) node.placeholder = "Write here…";
    return node;
  }
  function pen(spot) {
    const area = place(field("textarea", spot.key, spot), spot);
    let last = area.value;
    area.addEventListener("input", () => {
      if (area.scrollHeight > area.clientHeight + 2) { // hết dòng kẻ thì thôi nhận chữ
        const at = Math.max(0, area.selectionStart - (area.value.length - last.length));
        area.value = last;
        area.setSelectionRange(at, at);
        return;
      }
      last = area.value;
      keep(spot.key, last);
    });
    // đang viết thì bấm, kéo trong ô là chuyện chọn chữ, không lật trang
    area.addEventListener("pointerdown", (event) => { if (document.activeElement === area) event.stopPropagation(); });
    return area;
  }
  /** Chữ đã viết đi theo tờ giấy đang lật và nằm sẵn trên trang bên dưới. */
  function inkLayer(n, shift = 0) {
    const copies = (BOOK.pages[n - 1].write ?? []).filter((spot) => inked(spot.key)).map((spot) => place(el("div", { className: "pen", textContent: inked(spot.key) }), spot));
    if (!copies.length) return "";
    const layer = el("div", { className: "ink" }, ...copies);
    Object.assign(layer.style, { left: `${-shift}px`, width: `${pageW}px`, height: `${pageH}px` });
    return layer;
  }
  document.addEventListener("focusout", () => setTimeout(() => { if (owed && !writing()) layout(); }, 300));

  /* ───── vùng bấm trên trang ───── */
  const OPEN = '<svg viewBox="0 0 24 24"><path d="M8 5h11v11h-2.600V9.400L6.800 19 5 17.200 14.600 7.600H8z"/></svg>';
  const PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4.500v15l12.500-7.500z"/></svg>';
  const filmName = (id) => BOOK.films?.[id] ?? "Film";
  /** Phim được đưa vào sách dần: tệp chưa có thì nói rõ, tải lại trang sau là thấy. */
  const pending = () => el("p", { className: "pending", textContent: "This film is still being made. Please come back soon." });
  const AGAIN = '<svg viewBox="0 0 24 24"><path d="M12 5V1.800L6.800 6.500 12 11V8a5 5 0 1 1-5 5H4a8 8 0 1 0 8-8z"/></svg>';

  /* ───── phim lọt trong khung tranh ───── */
  let film = null; // { node, video, page?, spot?, restore? }
  const closer = (shut) => {
    const node = el("button", { className: "shut", textContent: "×", title: "Close film" });
    node.setAttribute("aria-label", "Close film");
    node.addEventListener("click", shut);
    return node;
  };
  const WIDE = '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
  const NARROW = '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>';
  /** Nút toàn màn hình của khung phim: cả khung (nút, thanh tua) lên toàn màn hình; iPhone không cho thì dùng trình phát của máy. */
  const widen = (video) => {
    const node = el("button", { className: "wide" });
    const dress = () => {
      const on = !!document.fullscreenElement && document.fullscreenElement === node.parentNode;
      node.innerHTML = on ? NARROW : WIDE;
      node.setAttribute("aria-label", on ? "Exit full screen" : "Full screen");
      node.title = on ? "Exit full screen" : "Full screen";
    };
    dress();
    document.addEventListener("fullscreenchange", dress);
    node.addEventListener("click", () => {
      const screen = node.parentNode;
      if (document.fullscreenElement === screen) return void Promise.resolve(document.exitFullscreen()).catch(() => {});
      if (screen.requestFullscreen) return void Promise.resolve(screen.requestFullscreen()).catch(() => video.webkitEnterFullscreen?.());
      video.webkitEnterFullscreen?.();
    });
    if (!document.fullscreenEnabled && !video.webkitEnterFullscreen) node.hidden = true;
    return node;
  };
  /** Bức tranh sống dậy: phim chiếu đủ khung hình ngay tại chỗ bức tranh. Chạm vào hình để dừng hay chạy tiếp. */
  function makeScreen(id) {
    const video = el("video", { src: asset(`videos/${id}.mp4`), autoplay: true, playsInline: true });
    video.setAttribute("aria-label", filmName(id));
    const tap = el("button", { className: "tap" });
    const seek = el("input", { className: "seek", type: "range", min: 0, max: 1000, value: 0 });
    seek.setAttribute("aria-label", "Move through the film");
    const node = el("div", { className: "screen" }, video, tap, seek, closer(stopFilm), widen(video));
    studioPills(id, node, "on-screen");
    dictationPill(id, node, "on-screen");
    const dress = (state) => {
      node.dataset.state = state;
      tap.innerHTML = `<span class="knob">${state === "ended" ? AGAIN : PLAY}</span>`;
      tap.setAttribute("aria-label", state === "playing" ? "Pause film" : state === "ended" ? "Watch again" : "Play film");
    };
    const follow = () => {
      const done = video.duration ? video.currentTime / video.duration : 0;
      seek.value = String(Math.round(done * 1000));
      seek.style.setProperty("--done", `${done * 100}%`);
    };
    const play = () => video.play()?.catch(() => dress("paused"));
    video.addEventListener("error", () => { node.classList.add("lit"); tap.replaceWith(pending()); video.hidden = true; seek.hidden = true; });
    video.addEventListener("loadeddata", () => node.classList.add("lit"));
    video.addEventListener("playing", () => dress("playing"));
    video.addEventListener("pause", () => dress(video.ended ? "ended" : "paused"));
    video.addEventListener("ended", () => dress("ended"));
    video.addEventListener("timeupdate", follow);
    video.addEventListener("seeked", follow);
    tap.addEventListener("click", () => {
      if (video.ended) video.currentTime = 0;
      if (video.paused) play();
      else video.pause();
    });
    seek.addEventListener("input", () => { if (video.duration) video.currentTime = (seek.value / 1000) * video.duration; });
    // bấm, kéo trên khung phim là chuyện của phim, không lật trang
    for (const kind of ["pointerdown", "pointermove", "pointerup", "click"]) node.addEventListener(kind, (event) => event.stopPropagation());
    dress("playing");
    return { node, video, play };
  }
  function stopFilm() {
    if (!film) return;
    const { node, video, restore } = film;
    film = null;
    video.pause();
    if (document.fullscreenElement === node) Promise.resolve(document.exitFullscreen()).catch(() => {});
    node.remove();
    restore?.();
  }
  /** Đặt khung phim đúng lên bức tranh của trang đang mở; trang đó không còn trước mắt thì tắt. */
  function placeFilm() {
    if (!film?.spot) return;
    const spread = list[index];
    const side = spread.left === film.page ? "left" : spread.right === film.page ? "right" : null;
    if (!side) return stopFilm();
    const art = film.spot.art;
    Object.assign(film.node.style, { left: `${parseFloat(sides[side].style.left) + art.x * pageW}px`, top: `${art.y * pageH}px`, width: `${art.w * pageW}px`, height: `${art.h * pageH}px` });
  }
  function playOnPage(page, spot) {
    finishNow();
    stopFilm();
    $("hint").classList.add("gone");
    film = { ...makeScreen(spot.video), page, spot };
    book.append(film.node);
    placeFilm();
    film.play();
  }
  /** Ở chế độ đọc chữ lớn: phim thế đúng chỗ bức tranh. */
  function playInText(host) {
    stopFilm();
    const made = makeScreen(host.dataset.video);
    const picture = host.querySelector(":scope > img");
    picture.before(made.node);
    picture.hidden = true;
    const go = host.querySelector(":scope > .go");
    go.hidden = true;
    film = { ...made, restore: () => { picture.hidden = false; go.hidden = false; } };
    film.play();
  }

  /* ───── phim xem to giữa màn hình (nút Play film cạnh mã QR) ───── */
  function openFilm(id) {
    const video = el("video", { src: asset(`videos/${id}.mp4`), poster: asset(`posters/${id}.jpg`), controls: true, autoplay: true, playsInline: true });
    video.setAttribute("aria-label", filmName(id));
    video.addEventListener("error", () => video.replaceWith(pending()));
    const marquee = el("div", { className: "marquee" }, video);
    openSheet(filmName(id), marquee);
    studioPills(id, marquee, "under");
    dictationPill(id, marquee, "under");
    $("sheet").classList.add("cinema");
    video.play()?.catch(() => {});
  }


  /* ───── «Song studio»: nghe và điền từ (bật/tắt phụ đề), karaoke có chấm (góp ý thầy Báu 09/12/2026) ─────
     Video của studio là hình nền KHÔNG có chữ + tiếng hát (studio_assets.py), lời và mốc từng chữ ở <mã>-studio.json; phụ đề do trang
     tự vẽ nên bật/tắt được. Bài nào chưa có tệp studio thì không hiện nút. */
  const STUDIO = new Map();
  const studioData = (id) => {
    if (!STUDIO.has(id)) STUDIO.set(id, fetch(asset(`videos/${id}-studio.json`)).then((r) => (r.ok ? r.json() : null)).catch(() => null));
    return STUDIO.get(id);
  };
  let studioStop = null;
  /** Hai nút «Fill the gaps» và «Karaoke» cạnh phim bài hát; chỉ hiện khi bài có tệp studio. */
  function studioPills(id, into, className = "") {
    if (!/^song/.test(id)) return;
    studioData(id).then((data) => {
      if (!data?.lines?.length) return;
      const row = el("div", { className: `studio-pills ${className}` });
      for (const [mode, text] of [["gaps", "✎ Fill the gaps"], ["sing", "♪ Karaoke"]]) {
        const pill = el("button", { className: "pill", type: "button", textContent: text });
        for (const type of ["pointerdown", "wheel"]) pill.addEventListener(type, (event) => event.stopPropagation());
        pill.addEventListener("click", (event) => { event.stopPropagation(); openStudio(id, mode); });
        row.append(pill);
      }
      into.append(row);
    });
  }
  async function openStudio(id, mode = "gaps") {
    const data = await studioData(id);
    if (!data?.lines?.length) return;
    const lines = data.lines;
    const title = filmName(id).replace(/^Song: /, "");
    const video = el("video", { src: asset(`videos/${id}-studio.mp4`), playsInline: true, preload: "auto" });
    video.setAttribute("aria-label", title);
    const caption = el("p", { className: "caption" });
    caption.setAttribute("aria-live", "off");
    const stage = el("div", { className: "stage" }, video, caption);
    const play = el("button", { className: "pill big", type: "button", textContent: "▶ Play" });
    const subs = el("button", { className: "pill", type: "button" });
    const bar = el("div", { className: "studio-bar" }, play, subs);
    const panel = el("div", { className: "studio-panel" });
    const tabs = el("div", { className: "studio-tabs", role: "tablist" });
    let subtitles = mode === "listen", clipEnd = null, singing = null;
    const paintSubs = () => { subs.textContent = subtitles ? "Subtitles: on" : "Subtitles: off"; subs.setAttribute("aria-pressed", String(subtitles)); caption.hidden = !subtitles; };
    const tick = () => {
      const t = video.currentTime;
      if (clipEnd !== null && t >= clipEnd) { clipEnd = null; video.pause(); }
      const at = core.lineAt(lines, t);
      if (at < 0) caption.textContent = "";
      else if (caption.dataset.at !== String(at)) { caption.dataset.at = String(at); caption.replaceChildren(...lines[at].words.map((w) => el("span", { textContent: w.w + " " }))); }
      if (at >= 0) [...caption.children].forEach((span, i) => span.classList.toggle("sung", lines[at].words[i].s <= t));
      for (const row of panel.querySelectorAll("[data-line]")) row.classList.toggle("now", Number(row.dataset.line) === at);
    };
    const timer = setInterval(tick, 100);
    const sync = () => { play.textContent = video.paused ? (video.ended || video.currentTime > 0.5 ? "▶ Play again" : "▶ Play") : "❚❚ Pause"; };
    for (const type of ["play", "pause", "ended", "seeked"]) video.addEventListener(type, sync);
    play.addEventListener("click", () => { clipEnd = null; if (video.ended) video.currentTime = 0; video.paused ? video.play().catch(() => {}) : video.pause(); });
    subs.addEventListener("click", () => { subtitles = !subtitles; paintSubs(); });
    /** Nghe lại đúng một dòng rồi dừng. */
    const hearLine = (i) => { video.currentTime = Math.max(0, lines[i].start - 0.3); clipEnd = lines[i].end + 0.4; video.play().catch(() => {}); };

    function gapsMode() {
      subtitles = false; paintSubs();
      const count = Math.max(5, Math.min(7, Math.round(lines.length / 3)));
      const gaps = core.pickGaps(lines, count), inputs = [];
      const rows = lines.map((line, li) => {
        const hear = el("button", { className: "ear", type: "button", textContent: "▶", title: "Hear this line" });
        hear.setAttribute("aria-label", `Hear line ${li + 1} again`);
        hear.addEventListener("click", () => hearLine(li));
        const text = el("span", { className: "words" });
        line.words.forEach((w, wi) => {
          if (gaps.some((g) => g.line === li && g.word === wi)) {
            const input = el("input", { className: "gap", type: "text", autocomplete: "off", spellcheck: false, size: Math.max(4, core.lyricWord(w.w).length + 1) });
            input.setAttribute("aria-label", `Missing word, line ${li + 1}`);
            input.dataset.answer = w.w;
            inputs.push(input);
            text.append(input, " ");
          } else text.append(`${w.w} `);
        });
        return el("div", { className: "lyric", "data-line": String(li) }, hear, text);
      });
      const result = el("p", { className: "result", role: "status" });
      const howBefore = `Listen and type the ${inputs.length} missing words. Subtitles are off. Tap ▶ beside a line to hear it again, then press Check.`;
      const how = el("p", { className: "how", textContent: howBefore });
      const check = el("button", { className: "pill big", type: "button", textContent: "Check" });
      const again = el("button", { className: "pill", type: "button", textContent: "Try again", hidden: true });
      check.addEventListener("click", () => {
        let right = 0;
        for (const input of inputs) {
          const ok = core.gapRight(input.value, input.dataset.answer);
          right += ok ? 1 : 0;
          input.classList.toggle("ok", ok); input.classList.toggle("no", !ok);
          if (!ok) input.title = `Answer: ${input.dataset.answer.replace(/[^\w’']/g, "")}`;
          if (!ok && !input.nextSibling?.classList?.contains?.("fix")) input.after(el("b", { className: "fix", textContent: ` ${input.dataset.answer.replace(/[^\w’']/g, "")}` }));
        }
        subtitles = true; paintSubs();                         // bật phụ đề để đối chiếu
        how.textContent = "Subtitles are on now. Tap ▶ beside a line to listen again and compare, or press Try again.";
        result.textContent = right === inputs.length ? `All ${right} right. Beautiful listening!` : `${right} of ${inputs.length} right. Subtitles are on now: listen again and compare.`;
        check.hidden = true; again.hidden = false;
      });
      again.addEventListener("click", () => { for (const input of inputs) { input.value = ""; input.classList.remove("ok", "no"); input.nextElementSibling?.classList.contains("fix") && input.nextElementSibling.remove(); } subtitles = false; paintSubs(); how.textContent = howBefore; result.textContent = ""; check.hidden = false; again.hidden = true; });
      panel.replaceChildren(how, ...rows, el("div", { className: "studio-bar" }, check, again), result);
    }

    function singMode() {
      subtitles = true; paintSubs();
      const rows = lines.map((line, li) => el("div", { className: "lyric", "data-line": String(li) }, el("span", { className: "words", textContent: line.text })));
      const result = el("div", { className: "result", role: "status" });
      const go = el("button", { className: "pill big", type: "button", textContent: "🎤 Start singing" });
      const note = el("p", { className: "how", textContent: "Put on headphones so the microphone hears only you, then sing along with the words. Rosie counts the words she hears. It is just for fun." });
      let heard = [], rec = null, active = false;
      const finish = () => {
        if (!active) return; active = false;
        try { rec?.stop(); } catch { /* already stopped */ }
        video.pause(); singing = null;
        const score = core.singScore(lines, heard);
        const verdict = score.stars === 0 ? "I could not hear you this time. Check the microphone and the headphones, then try again." : score.stars <= 2 ? "A brave start! Sing a little louder and try once more." : score.stars <= 4 ? "Lovely singing! Your voice came through on many lines." : "Superstar! You sang almost every line.";
        result.replaceChildren(el("p", { className: "stars", textContent: `${"★".repeat(score.stars)}${"☆".repeat(5 - score.stars)}` }), el("p", { textContent: `${score.nailed} of ${lines.length} lines sung. ${verdict}` }));
        rows.forEach((row, i) => row.classList.toggle("done", score.per[i].nailed));
        go.textContent = "🎤 Sing again"; go.disabled = false;
      };
      go.addEventListener("click", () => {
        if (active) return finish();
        if (!Listener) return void result.replaceChildren(say("This browser cannot listen yet. Try Chrome, Edge or Safari, on your phone or computer."));
        heard = []; result.replaceChildren(); rows.forEach((row) => row.classList.remove("done"));
        rec = new Listener(); rec.lang = "en-US"; rec.continuous = true; rec.interimResults = false;
        let failed = "";
        rec.onresult = (event) => { for (let i = event.resultIndex; i < event.results.length; i++) if (event.results[i].isFinal) heard.push({ t: video.currentTime, text: event.results[i][0].transcript }); };
        rec.onerror = (event) => { failed = event.error; };
        rec.onend = () => { if (!active) return; if (MIC_ERRORS[failed]) { active = false; video.pause(); result.replaceChildren(say(MIC_ERRORS[failed])); go.textContent = "🎤 Start singing"; return; } try { rec.start(); } catch { /* browser stops long listening: finish() ends it */ } };
        try { rec.start(); } catch { return void result.replaceChildren(say("I couldn’t start listening. Tap again in a moment.")); }
        active = true; singing = finish; go.textContent = "■ Stop";
        video.currentTime = 0; video.play().catch(() => {});
      });
      video.addEventListener("ended", finish);
      panel.replaceChildren(note, el("div", { className: "studio-bar" }, go), ...rows, result);
    }

    const modes = { listen: ["Listen", () => { subtitles = true; paintSubs(); const rows = lines.map((l, li) => { const b = el("button", { className: "ear", type: "button", textContent: "▶" }); b.addEventListener("click", () => hearLine(li)); return el("div", { className: "lyric", "data-line": String(li) }, b, el("span", { className: "words", textContent: l.text })); }); panel.replaceChildren(el("p", { className: "how", textContent: "Listen, and tap ▶ beside any line to hear it again. Turn the subtitles off to test your ears." }), ...rows); }], gaps: ["Fill the gaps", gapsMode], sing: ["Karaoke", singMode] };
    const choose = (name) => {
      singing?.(); video.pause(); clipEnd = null; caption.dataset.at = "";
      for (const [key, button] of Object.entries(tabButtons)) { button.setAttribute("aria-selected", String(key === name)); button.classList.toggle("on", key === name); }
      modes[name][1]();
    };
    const tabButtons = Object.fromEntries(Object.entries(modes).map(([key, [label]]) => {
      const button = el("button", { className: "tab", type: "button", role: "tab", textContent: label });
      button.addEventListener("click", () => choose(key));
      tabs.append(button);
      return [key, button];
    }));
    paintSubs(); sync();
    openSheet(`Song studio · ${title}`, el("div", { className: "studio" }, tabs, el("div", { className: "studio-side" }, stage, bar), panel));
    $("sheet").classList.add("studio-open");
    studioStop = () => { clearInterval(timer); singing?.(); video.pause(); studioStop = null; };
    choose(mode);
  }

  /* ───── «Dictation» (nghe chép) dưới phim: nghe từng câu thoại rồi gõ lại (góp ý thầy Báu 09/12/2026) ─────
     Dùng chính tiếng của phim (thẻ audio phát tệp mp4, hình bị che bằng ảnh chờ nên phụ đề in sẵn không lộ đáp án). Câu và mốc giờ ở
     <mã>-dictation.json (assemble.py đọc từ phụ đề của phim); phim nào chưa có tệp thì không hiện nút. Chấm bằng core.dictate. */
  const DICTATION = new Map();
  const dictationData = (id) => {
    if (!DICTATION.has(id)) DICTATION.set(id, fetch(asset(`videos/${id}-dictation.json`)).then((r) => (r.ok ? r.json() : null)).catch(() => null));
    return DICTATION.get(id);
  };
  function dictationPill(id, into, className = "") {
    if (!/^bai\d+[a-f]$/.test(id)) return;
    dictationData(id).then((data) => {
      if (!data?.lines?.length) return;
      const pill = el("button", { className: "pill", type: "button", textContent: "✎ Dictation" });
      pill.title = "Listen to the film and type what you hear";
      for (const type of ["pointerdown", "wheel"]) pill.addEventListener(type, (event) => event.stopPropagation());
      pill.addEventListener("click", (event) => { event.stopPropagation(); openDictation(id); });
      const row = into.querySelector(".studio-pills") ?? into.appendChild(el("div", { className: `studio-pills ${className}` }));
      row.append(pill);
    });
  }
  async function openDictation(id) {
    const data = await dictationData(id);
    const lines = data?.lines;
    if (!lines?.length) return;
    const memory = `dictation:${id}`;
    let best = [];
    try { best = JSON.parse(store.get(memory) || "[]"); } catch { best = []; }
    const audio = new Audio(asset(`videos/${id}.mp4`));
    audio.preload = "auto";
    const stage = el("div", { className: "stage" }, el("img", { src: asset(`posters/${id}.jpg`), alt: "" }));
    const badge = el("p", { className: "dict-badge" });
    stage.append(badge);
    const dots = el("div", { className: "dict-dots", role: "list" });
    const body = el("div", { className: "studio-panel" });
    let at = 0, stopAt = null;
    const tick = setInterval(() => { if (stopAt !== null && audio.currentTime >= stopAt) { stopAt = null; audio.pause(); } }, 80);
    const hear = (rate) => { const line = lines[at]; audio.pause(); audio.currentTime = Math.max(0, line.start - 0.3); audio.playbackRate = rate; stopAt = line.end + 0.5; audio.play().catch(() => {}); };
    const paintDots = () => {
      dots.replaceChildren(...lines.map((_, i) => {
        const dot = el("button", { className: `dot${i === at ? " now" : ""}${(best[i] ?? 0) >= 0.9 ? " done" : ""}`, type: "button", textContent: String(i + 1), role: "listitem" });
        dot.setAttribute("aria-label", `Sentence ${i + 1}${(best[i] ?? 0) >= 0.9 ? ", done" : ""}`);
        dot.addEventListener("click", () => go(i));
        return dot;
      }));
      badge.textContent = `Sentence ${at + 1} of ${lines.length}`;
    };
    function go(i) {
      at = i; stopAt = null; audio.pause();
      paintDots();
      const area = el("textarea", { className: "dict-input", rows: 2, placeholder: "Type what you hear…", autocomplete: "off", spellcheck: false });
      area.setAttribute("autocapitalize", "none"); area.setAttribute("autocorrect", "off");
      area.setAttribute("aria-label", `Type sentence ${i + 1}`);
      const result = el("div", { className: "dict-result", role: "status" });
      const listen = el("button", { className: "pill big", type: "button", textContent: "▶ Listen" });
      const slow = el("button", { className: "pill", type: "button", textContent: "🐢 Slower" });
      const hint = el("button", { className: "pill", type: "button", textContent: "Hint" });
      const check = el("button", { className: "pill big", type: "button", textContent: "Check" });
      const reveal = el("button", { className: "pill", type: "button", textContent: "Show the sentence" });
      const next = el("button", { className: "pill big", type: "button", textContent: i + 1 < lines.length ? "Next sentence ›" : "Finish ›", hidden: true });
      listen.addEventListener("click", () => hear(1));
      slow.addEventListener("click", () => hear(0.7));
      hint.addEventListener("click", () => {
        const bare = lines[i].text.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}’']/gu, "")).filter(Boolean);
        result.replaceChildren(el("p", { className: "dict-hint", textContent: `${bare.length} words: ${bare.map((w) => `${w[0]}${"·".repeat(w.length - 1)}`).join("  ")}` }));
      });
      const verdict = (r, final) => {
        const mark = r.words.map((w) => {
          const span = el("span", { className: `w ${w.state}`, textContent: w.shown });
          if (w.state === "typo") span.title = `You typed “${w.typed}”`;
          return span;
        });
        const line = el("p", { className: "dict-line" });
        mark.forEach((m) => line.append(m, " "));
        const pct = Math.round(r.accuracy * 100);
        const note = final ? "Here is the sentence." : r.accuracy === 1 && !r.extra.length ? "Perfect! Every word right." : r.pass ? `${pct}%. Nearly perfect: look at the marked words.` : r.accuracy >= 0.5 ? `${pct}%. Good try! Listen again and fix the red words.` : "Listen again, a little slower, and try once more.";
        const parts = [el("p", { className: "dict-note", textContent: note }), line];
        if (r.extra.length) parts.push(el("p", { className: "dict-extra", textContent: `Extra words you typed: ${r.extra.join(" ")}` }));
        result.replaceChildren(...parts);
      };
      const finishCard = () => {
        const done = lines.filter((_, k) => (best[k] ?? 0) >= 0.9).length;
        const average = Math.round((lines.reduce((sum, _, k) => sum + (best[k] ?? 0), 0) / lines.length) * 100);
        const watch = el("button", { className: "pill", type: "button", textContent: "▶ Watch the film" });
        watch.addEventListener("click", () => openFilm(id));
        const again = el("button", { className: "pill big", type: "button", textContent: "Start again" });
        again.addEventListener("click", () => go(0));
        body.replaceChildren(el("p", { className: "dict-sum", textContent: done === lines.length ? "All sentences done. Your listening is sharp!" : `${done} of ${lines.length} sentences right (${average}% overall).` }),
          el("p", { className: "how", textContent: done === lines.length ? "Watch the film again and see how many words you caught." : "Go back to any sentence with its number above and try again." }), el("div", { className: "studio-bar" }, watch, again));
      };
      const doCheck = () => {
        const r = core.dictate(lines[i].text, area.value);
        if (!r.total) return;
        if (!area.value.trim()) { area.focus(); area.classList.add("empty"); setTimeout(() => area.classList.remove("empty"), 1200); return void result.replaceChildren(el("p", { className: "dict-note", textContent: "Type what you hear first. Press ▶ Listen if you need to hear it again." })); }
        best[i] = Math.max(best[i] ?? 0, r.accuracy);
        store.set(memory, JSON.stringify(best));
        verdict(r, false);
        paintDots();
        next.hidden = false;
        if (r.pass) area.classList.add("ok"); else area.classList.remove("ok");
      };
      check.addEventListener("click", doCheck);
      area.addEventListener("keydown", (event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); doCheck(); } });
      reveal.addEventListener("click", () => { verdict(core.dictate(lines[i].text, lines[i].text), true); next.hidden = false; });
      next.addEventListener("click", () => (i + 1 < lines.length ? go(i + 1) : finishCard()));
      body.replaceChildren(el("p", { className: "how", textContent: i === 0 ? "Listen to what is said in the film, then type it. Press ▶ as many times as you like. The words are hidden until you check." : "Listen, then type what you hear." }),
        el("div", { className: "studio-bar" }, listen, slow, hint), area, el("div", { className: "studio-bar" }, check, reveal, next), result);
    }
    openSheet(`Dictation · ${filmName(id)}`, el("div", { className: "studio dict" }, el("div", { className: "studio-side" }, stage, dots), body));
    $("sheet").classList.add("studio-open");
    studioStop = () => { clearInterval(tick); audio.pause(); studioStop = null; };
    const todo = lines.findIndex((_, k) => (best[k] ?? 0) < 0.9);   // mở lại thì vào câu đầu tiên chưa đạt
    go(todo < 0 ? 0 : todo);
  }

  /** Tiếng đọc một thành ngữ (nút «Hear it»): bấm lần nữa thì dừng. */
  let voice = null;
  function hear(key) {
    const again = voice && !voice.paused && voice.dataset.key === key;
    voice?.pause();
    if (again) return;
    voice = new Audio(asset(`audio/${key}.mp4`));
    voice.dataset.key = key;
    voice.play()?.catch(() => {});
  }

  /**
   * Chân dung sống (thầy 08/12/2026: «di chuột vào mặt nhân vật thì cho nó chuyển động… không di chuột thì nhân vật cũng tự chuyển
   * động rồi lại quay lại trạng thái ban đầu»). Clip live-<id>.mp4 cắt khớp ảnh vòm in trên trang và chạy xuôi rồi ngược, nên khung
   * cuối trùng ảnh: hiện clip lên thay ảnh, cho chạy, hết lượt thì ẩn đi là nhân vật về đúng dáng cũ. Rê chuột vào: chạy lặp đến khi
   * rời chuột thì chạy nốt lượt đang dở. Để yên: thỉnh thoảng một người trên trang đang mở tự cử động một lượt.
   */
  function liveFace(spot) {
    const video = el("video", { className: "live", muted: true, playsInline: true, preload: "none", disablePictureInPicture: true });
    video.setAttribute("aria-hidden", "true");
    video.setAttribute("muted", "");
    Object.assign(video.style, { left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.w * 100}%`, height: `${spot.h * 100}%` });
    const load = () => { if (!video.src) { video.preload = "auto"; video.src = asset(`videos/live-${spot.id}.mp4`); } };
    const stop = () => { video.classList.remove("on"); video.loop = false; };
    video.addEventListener("ended", () => { stop(); video.currentTime = 0; });
    video.addEventListener("error", () => video.remove());
    video.wake = (again) => {
      if (video.classList.contains("on") && !again) return;
      load();
      video.loop = again;
      video.play()?.then(() => video.classList.add("on")).catch(stop);
    };
    video.addEventListener("pointerenter", (event) => { if (event.pointerType === "mouse" && !turn) video.wake(true); });
    video.addEventListener("pointerleave", () => { video.loop = false; });
    // tải sẵn khi trang hiện ra để lúc rê chuột vào nhân vật cử động ngay
    setTimeout(load, 600);
    return video;
  }
  /**
   * Tranh ở trang mở đầu Lesson: rê chuột vào thì tranh trôi chậm vào gần (kiểu máy quay lia trên ảnh), rời chuột thì lùi về.
   * Lớp phủ là chính ảnh trang, cắt đúng khung vòm, nên lúc đứng yên không thấy gì khác trang in.
   */
  function drift(n, spot) {
    const frame = el("div", { className: "drift" });
    frame.setAttribute("aria-hidden", "true");
    Object.assign(frame.style, { left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.w * 100}%`, height: `${spot.h * 100}%` });
    const pic = el("div");
    Object.assign(pic.style, {
      width: `${100 / spot.w}%`, height: `${100 / spot.h}%`, left: `${(-spot.x / spot.w) * 100}%`, top: `${(-spot.y / spot.h) * 100}%`,
      backgroundImage: `url("${src(n)}")`, transformOrigin: `${(spot.x + spot.w / 2) * 100}% ${(spot.y + spot.h / 2) * 100}%`,
    });
    frame.append(pic);
    frame.wake = () => {
      frame.classList.add("on");
      clearTimeout(frame.rest);
      frame.rest = setTimeout(() => frame.classList.remove("on"), 4200);
    };
    frame.addEventListener("pointerenter", (event) => { if (event.pointerType === "mouse" && !turn) { clearTimeout(frame.rest); frame.classList.add("on"); } });
    frame.addEventListener("pointerleave", () => frame.classList.remove("on"));
    return frame;
  }
  // nhân vật tự cử động: mỗi 6–12 giây một người (không ai đang cử động thì mới gọi người mới)
  (function idle() {
    setTimeout(() => {
      const faces = [...document.querySelectorAll(".side:not([hidden]) :is(video.live, .drift)")];
      if (!turn && !still.matches && !document.hidden && faces.length && !faces.some((v) => v.classList.contains("on"))) {
        faces[Math.floor(Math.random() * faces.length)].wake(false);
      }
      idle();
    }, 6000 + Math.random() * 6000);
  })();

  /* ───── «Guess first»: nối thành ngữ với nghĩa bằng cách bấm hai đầu; dây lưu trên máy người đọc, không chấm đúng sai ───── */
  const pairsOf = (key) => { try { return JSON.parse(store.get(`idioms-match-${key}`) ?? "{}") || {}; } catch { return {}; } };
  function matcher(spot) {
    const layer = el("div", { className: "match-layer" });
    const NS = "http://www.w3.org/2000/svg", W = 1000 * BOOK.aspect, H = 1000;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    layer.append(svg);
    let pairs = pairsOf(spot.key), pick = null;
    const dots = [];
    for (const [i, row] of spot.rows.entries()) {
      for (const side of ["l", "r"]) {
        const dot = el("button", { className: "match-dot", type: "button", title: side === "l" ? "Pick this idiom" : "Pick this meaning" });
        dot.setAttribute("aria-label", `${side === "l" ? "Idiom" : "Meaning"} ${i + 1}`);
        Object.assign(dot.style, { left: `${row[side].x * 100}%`, top: `${row[side].y * 100}%` });
        dot.addEventListener("click", (event) => {
          event.stopPropagation();
          if (dragged) return event.preventDefault();
          ({ pairs, pick } = core.matchTap(pairs, pick, side, i));
          store.set(`idioms-match-${spot.key}`, JSON.stringify(pairs));
          draw();
        });
        dots.push({ dot, side, i });
        layer.append(dot);
      }
    }
    function draw() {
      svg.replaceChildren();
      for (const [l, r] of Object.entries(pairs)) {
        const a = spot.rows[l]?.l, b = spot.rows[r]?.r;
        if (!a || !b) continue;
        const line = document.createElementNS(NS, "line");
        line.setAttribute("x1", a.x * W); line.setAttribute("y1", a.y * H); line.setAttribute("x2", b.x * W); line.setAttribute("y2", b.y * H);
        svg.append(line);
      }
      const linked = { l: new Set(Object.keys(pairs).map(Number)), r: new Set(Object.values(pairs)) };
      for (const { dot, side, i } of dots) {
        dot.classList.toggle("linked", linked[side].has(i));
        dot.classList.toggle("picked", !!pick && pick.side === side && pick.i === i);
      }
    }
    draw();
    return layer;
  }

  /** Ô vuông thay mã QR và đường dẫn nguồn đã vẽ sẵn trên ảnh trang: chỉ đặt vùng bấm. Khung phim thì thêm nút. */
  function hotspots(side, n) {
    for (const spot of BOOK.pages[n - 1].hot) {
      const label = spot.link ? "Open the link" : spot.quiz ? "Start quiz" : "Play";
      const title = spot.audio ? "Hear it" : spot.link ? `Open ${spot.link}` : spot.quiz ? "Start the quiz" : `Play film: ${filmName(spot.video)}`;
      const node = spot.link
        ? el("a", { className: "hot tile", href: spot.link, target: "_blank", rel: "noopener", draggable: false, title })
        : el("button", { className: `hot${spot.tile ? " tile" : ""}`, title });
      node.setAttribute("aria-label", title);
      Object.assign(node.style, { left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.w * 100}%`, height: `${spot.h * 100}%` });
      if (!spot.tile && !spot.link && !spot.audio) node.innerHTML = `<span class="badge">${PLAY}<b>${label}</b></span>`;
      node.addEventListener("click", (event) => {
        event.stopPropagation();
        if (dragged) return event.preventDefault();
        if (spot.link) return;
        if (spot.audio) return hear(spot.audio);
        if (spot.quiz) openQuiz(spot.quiz);
        else if (spot.art) playOnPage(n, spot);
        else openFilm(spot.video);
      });
      sides[side].append(node);
    }
    for (const spot of BOOK.pages[n - 1].write ?? []) {
      const area = pen(spot);
      sides[side].append(area);
      const ask = rosie(sides[side], spot.key, area, spot);
      if (ask) sides[side].append(ask);
    }
    for (const spot of BOOK.pages[n - 1].speak ?? []) {
      const mic = speakButton(sides[side], spot.key, spot, null);
      if (mic) sides[side].append(mic);
    }
    for (const spot of BOOK.pages[n - 1].live ?? []) sides[side].append(liveFace(spot));
    for (const spot of BOOK.pages[n - 1].drift ?? []) sides[side].append(drift(n, spot));
    for (const spot of BOOK.pages[n - 1].match ?? []) sides[side].append(matcher(spot));
    if (gradableOn(n).length) {
      const check = pill("Check my answers", "check-answers", () => checkPage(n, sides[side]));
      sides[side].append(check);
    }
    if (BOOK.review === n && mistakes().length) sides[side].append(pill(`Practice my mistakes (${mistakes().length})`, "practise-missed", () => openQuiz("mistakes")));
  }

  /* ───── Rosie: đọc câu tự viết ở ô «Your own sentence», nhắc khi chưa biết viết ─────
     Nhắc thì làm ngay trên máy (nghĩa, câu hỏi gợi, khung câu). Đọc câu thì gửi lên limio.vn, đường «Câu của tôi»:
     /api/books/<sách>/own-sentence. Mở sách ngoài limio.vn (tệp, artifact) thì chỉ còn nhắc. */
  const ROSIE_BOOK = /^https?:$/.test(location.protocol) ? /\/read\/([a-z0-9-]+)\//.exec(location.pathname)?.[1] ?? null : null;
  const ROSIE_FACE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13.2" r="6.4" fill="#f7dfc8" stroke="#8a4a24" stroke-width=".9"/><path d="M5.400 12.600C4.300 8 7.400 3.800 12 3.800s7.700 4.200 6.600 8.800c-.8-1.800-1.900-3-3.400-3.600-2.400 1-6.200 1-8.200-.2-.6 1.300-1 2.300-1.600 3.800z" fill="#b4532a"/><path d="M6.100 9.500c3.200-2.300 8.600-2.300 11.800 0" stroke="#3f8a4a" stroke-width="1.5" fill="none" stroke-linecap="round"/><circle cx="9.900" cy="13.500" r=".75" fill="#3b2a1a"/><circle cx="14.100" cy="13.500" r=".75" fill="#3b2a1a"/><path d="M10.300 16.200c1 .8 2.400.8 3.400 0" stroke="#8a4a24" stroke-width=".9" fill="none" stroke-linecap="round"/></svg>';
  const ROSIE_WAIT = 15000; // ô trống mà đã chạm vào chừng này lâu: Rosie tự nhắc (một lần mỗi ô)
  const nudged = new Set();
  const hintLevel = new Map();
  const ownIdiom = (key) => {
    if (/^l\d+\.r1$/.test(key)) return { name: "", challenge: true };   // «Say it, write it» cuối bài: nói câu trả lời, không gắn với một thành ngữ
    const found = /^l(\d+)\.([os])(\d+)$/.exec(key);
    if (!found) return null;
    const set = BOOK.sets ? BOOK.sets[found[1]] : BOOK;
    return set?.idioms?.[found[3] - 1] ?? null;
  };
  const wordsIn = (text) => text.trim().split(/\s+/).filter(Boolean).length;
  const rosieMeaning = (idiom) => idiom.meaning.replace(/\s+$/, "").replace(/[^.!?]$/, "$&.");
  const HINTS = [
    (idiom) => [`“${idiom.name}” means ${rosieMeaning(idiom)}`, "Think of one real moment from your week. Who was there, and what happened?"],
    (idiom) => ["Start with when and who, then add the idiom.", `For example: “Last Saturday, my brother …” and then “${idiom.name}”.`],
    () => ["Keep it short: five to twelve words is plenty.", "Say it aloud first, then write it on the lines."],
  ];
  const ROSIE_ERRORS = {
    401: "Sign in on limio.vn and I’ll read your sentence.",
    403: "Join this course on limio.vn and I’ll read your sentences.",
    404: "I can’t find this idiom in your course yet.",
    402: "I’ve read a lot today. Let’s look at it again tomorrow.",
    429: "I’ve read a lot today. Let’s look at it again tomorrow.",
  };

  function rosieNote(host, anchor, parts) {
    host.querySelector(`.rosie-note[data-key="${anchor.key}"]`)?.remove();
    const note = el("div", { className: "rosie-note", role: "status" });
    note.dataset.key = anchor.key;
    for (const part of parts) note.append(part);
    note.append(el("p", { className: "sign", textContent: "— Rosie" }));
    const close = el("button", { className: "x", type: "button", textContent: "×", title: "Close" });
    close.setAttribute("aria-label", "Close Rosie’s note");
    close.addEventListener("click", () => note.remove());
    note.prepend(close);
    for (const type of ["pointerdown", "click", "wheel"]) note.addEventListener(type, (event) => event.stopPropagation());
    if (anchor.spot) { // trang lật: đặt sát dưới ô viết, gần đáy trang thì đặt lên trên
      const { x, y, w, h } = anchor.spot, below = y + h < 0.66;
      Object.assign(note.style, { left: `${Math.max(0.04, Math.min(x, 0.96 - Math.max(w, 0.5))) * 100}%`, width: `${Math.max(w, 0.5) * 100}%`, fontSize: `${Math.max(11, pageW * 0.026)}px`,
        ...(below ? { top: `calc(${(y + h) * 100}% + 4px)` } : { bottom: `calc(${(1 - y) * 100}% + 6px)` }) });
      host.append(note);
    } else anchor.after.after(note);
    return note;
  }
  const say = (text, cls = "") => el("p", { className: cls, textContent: text });

  function rosieHint(host, anchor, idiom) {
    const level = hintLevel.get(anchor.key) ?? 0;
    hintLevel.set(anchor.key, (level + 1) % HINTS.length);
    rosieNote(host, anchor, HINTS[level](idiom).map((line) => say(line)));
  }

  async function rosieRead(host, anchor, idiom, field, button) {
    const sentence = field.value.replace(/\s+/g, " ").trim();
    if (!ROSIE_BOOK) return rosieNote(host, anchor, [say("Open this book on limio.vn and I’ll read your sentence.")]);
    if (wordsIn(sentence) > 40) return rosieNote(host, anchor, [say("That’s a long one! Try one sentence of up to forty words.")]);
    button.disabled = true;
    button.classList.add("busy");
    const reading = rosieNote(host, anchor, [say("Reading…", "hand")]);
    try {
      const res = await fetch(`/api/books/${ROSIE_BOOK}/own-sentence`, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ term: idiom.name, sentence }) });
      const body = await res.json().catch(() => ({}));
      reading.remove();
      if (!res.ok || !body.own) {
        const text = body.error === "validation_failed" ? "Write a whole sentence, at least three words, and I’ll read it." : ROSIE_ERRORS[res.status] ?? "I couldn’t read it just now. Try again in a moment.";
        return rosieNote(host, anchor, [say(text)]);
      }
      const own = body.own, parts = [];
      if (own.changed && field.value.replace(/\s+/g, " ").trim() !== own.corrected) {
        parts.push(say("Here’s how I’d write it:"), say(own.corrected, "hand"));
        const use = el("button", { className: "use", type: "button", textContent: "Use this sentence" });
        use.addEventListener("click", () => {
          field.value = own.corrected;
          keep(anchor.key, own.corrected);
          field.dispatchEvent(new Event("input"));
          // câu trên dòng giờ chính là câu Rosie viết: lời giải thích bên dưới vẫn đúng, không coi là cũ
          use.closest(".rosie-note")?.classList.remove("stale");
          use.remove();
        });
        parts.push(use);
      }
      if (own.note) parts.push(say(own.note));
      if (!own.usesTerm) parts.push(say(`Can you fit “${idiom.name}” in, with its meaning? ${rosieMeaning(idiom)}`));
      else if (!own.changed && !own.note) parts.push(say(`That sentence works: “${idiom.name}” is used just right.`));
      rosieNote(host, anchor, parts);
    } catch {
      reading.remove();
      rosieNote(host, anchor, [say("I couldn’t reach limio.vn. Check the connection and try again.")]);
    } finally {
      button.disabled = false;
      button.classList.remove("busy");
    }
  }

  /** Nút Rosie cạnh một ô câu tự viết. `spot` (trang lật) hoặc `after` (chế độ chữ lớn: đặt nút và lời nhắn sau ô). */
  function rosie(host, key, field, spot) {
    const idiom = ownIdiom(key);
    if (!idiom) return null;
    const button = el("button", { className: "rosie", type: "button", title: `Rosie reads your sentence with “${idiom.name}”, or gives you a hint` });
    button.innerHTML = `${ROSIE_FACE}<span>Rosie</span>`;
    button.setAttribute("aria-label", `Ask Rosie about your sentence with “${idiom.name}”`);
    const anchor = { key, spot, after: button };
    if (spot) Object.assign(button.style, { left: `${(spot.x + spot.w) * 100}%`, top: `${(spot.y + spot.h) * 100}%`, fontSize: `${Math.max(11, pageW * 0.024)}px` });
    for (const type of ["pointerdown", "wheel"]) button.addEventListener(type, (event) => event.stopPropagation());
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      if (wordsIn(field.value) < 3) rosieHint(host, anchor, idiom);
      else rosieRead(host, anchor, idiom, field, button);
    });
    let timer = 0;
    const wait = () => {
      clearTimeout(timer);
      if (nudged.has(key) || wordsIn(field.value) > 0) return;
      timer = setTimeout(() => {
        if (document.activeElement !== field || wordsIn(field.value) > 0 || !field.isConnected) return;
        nudged.add(key);
        button.classList.add("nudge");
        rosieHint(host, anchor, idiom);
      }, ROSIE_WAIT);
    };
    field.addEventListener("focus", wait);
    field.addEventListener("input", () => { clearTimeout(timer); host.querySelector(`.rosie-note[data-key="${key}"]`)?.classList.add("stale"); });
    field.addEventListener("blur", () => clearTimeout(timer));
    return button;
  }

  /* ───── «Say it with Rosie»: luyện nói ngay dưới ô viết (thầy 09/12/2026: «phải nói được», nói trên điện thoại hoặc máy tính) ─────
     Trình duyệt nghe và chép lời (Web Speech API: Chrome, Edge, Safari), rồi Rosie đọc câu vừa nói qua đúng đường «Câu của tôi». */
  const Listener = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  let listening = null;
  const MIC_ERRORS = {
    "not-allowed": "Let limio.vn use your microphone (the browser asks once), then tap again.",
    "service-not-allowed": "Let limio.vn use your microphone (the browser asks once), then tap again.",
    "audio-capture": "I can’t find a microphone. Plug one in or use your phone.",
    network: "I couldn’t hear you through the connection. Try again in a moment.",
  };
  /* Ghi âm giọng mình để nghe lại (góp ý thầy Báu 09/12/2026: «Say it» = ghi âm và chấm nói). Làm cố gắng, không bắt buộc:
     trình duyệt không cho ghi (iPhone hay tranh micro với nhận dạng giọng) thì chỉ không có nút nghe lại. */
  const CAN_TAPE = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder) && !/iP(hone|ad|od)/.test(navigator.userAgent) && !(/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
  function tape() {
    let recorder = null, stream = null, closed = false;
    const chunks = [];
    let done = null;
    const finished = new Promise((resolve) => { done = resolve; });
    if (CAN_TAPE) {
      navigator.mediaDevices.getUserMedia({ audio: true }).then((got) => {
        if (closed) return got.getTracks().forEach((t) => t.stop());
        stream = got;
        recorder = new MediaRecorder(got);
        recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
        recorder.onstop = () => { got.getTracks().forEach((t) => t.stop()); done(chunks.length ? URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType || "audio/webm" })) : null); };
        recorder.start();
      }).catch(() => done(null));
    } else done(null);
    return { stop() { closed = true; if (recorder && recorder.state !== "inactive") recorder.stop(); else if (!recorder) done(null); return finished; } };
  }
  /** Điểm «nói rõ» = độ chắc chắn trình duyệt báo khi nghe (không phải thi phát âm): sao, lời khích lệ, nút nghe lại giọng mình. */
  const CLEAR = [[0.9, "Very clear"], [0.75, "Clear"], [0.55, "Good, say the words a little slower"], [0, "Try again, slowly and a little louder"]];
  function clarity(sure, voice) {
    const out = [];
    if (sure?.length) {
      const score = sure.reduce((a, b) => a + b, 0) / sure.length;
      const stars = Math.max(1, Math.min(5, Math.round(score * 5)));
      const note = el("p", { className: "clear", textContent: `${"★".repeat(stars)}${"☆".repeat(5 - stars)}  ${CLEAR.find(([min]) => score >= min)[1]}` });
      note.title = "How clearly the browser could hear you. It is a friendly guide, not an exam.";
      out.push(note);
    }
    if (voice) {
      const slot = el("p", { className: "replay" });
      Promise.resolve(voice).then((url) => {
        if (!url) return slot.remove();
        const play = el("button", { className: "use", type: "button", textContent: "▶ Hear yourself" });
        const audio = new Audio(url);
        play.addEventListener("click", () => { audio.currentTime = 0; audio.play().catch(() => {}); });
        slot.append(play);
      });
      out.push(slot);
    }
    return out;
  }
  function rosieListen(host, anchor, idiom, button) {
    if (listening) return listening.stop();
    if (!ROSIE_BOOK) return rosieNote(host, anchor, [say("Open this book on limio.vn and I’ll listen to you.")]);
    if (!Listener) return rosieNote(host, anchor, [say("This browser can’t listen yet. Try Chrome, Edge or Safari, on your phone or computer.")]);
    const rec = new Listener();
    rec.lang = "en-US";
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let heard = "", failed = "", sure = [];
    const take = tape();                                   // ghi âm kèm theo (nếu máy cho), để nghe lại giọng mình
    const live = say("…", "hand heard");
    rosieNote(host, anchor, [say(idiom.challenge ? "I’m listening. Say your answer to the challenge, then stop." : `I’m listening. Say a sentence with “${idiom.name}”, then stop.`), live]);
    rec.onresult = (event) => {
      heard = [...event.results].map((r) => r[0].transcript).join(" ").replace(/\s+/g, " ").trim();
      sure = [...event.results].filter((r) => r.isFinal && r[0].confidence > 0).map((r) => r[0].confidence);
      live.textContent = heard || "…";
    };
    rec.onerror = (event) => { failed = event.error; };
    rec.onend = () => {
      listening = null;
      button.classList.remove("live");
      const voice = take.stop();
      if (MIC_ERRORS[failed]) return rosieNote(host, anchor, [say(MIC_ERRORS[failed])]);
      if (!heard) return rosieNote(host, anchor, [say("I didn’t catch anything. Tap the microphone and try again, a little louder.")]);
      rosieHeard(host, anchor, idiom, heard, { sure, voice });
    };
    try {
      rec.start();
      listening = rec;
      button.classList.add("live");
    } catch {
      rosieNote(host, anchor, [say("I couldn’t start listening. Tap again in a moment.")]);
    }
  }
  async function rosieHeard(host, anchor, idiom, heard, extra = {}) {
    const parts = [say("I heard you say:"), say(heard, "hand"), ...clarity(extra.sure, extra.voice)];
    if (wordsIn(heard) < 3) return rosieNote(host, anchor, [...parts, say(idiom.challenge ? "Try a whole sentence, at least three words." : `Try a whole sentence, at least three words, with “${idiom.name}”.`)]);
    if (idiom.challenge) return rosieNote(host, anchor, [...parts, say("Now read the sample under the box and compare. Tap the microphone to say it again.", "again")]);
    rosieNote(host, anchor, [...parts, say("Thinking…", "hand")]);
    try {
      const res = await fetch(`/api/books/${ROSIE_BOOK}/own-sentence`, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ term: idiom.name, sentence: heard.slice(0, 400) }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.own) return rosieNote(host, anchor, [...parts, say(ROSIE_ERRORS[res.status] ?? "I couldn’t think about it just now. Try again in a moment.")]);
      const own = body.own;
      if (own.changed && own.corrected && own.corrected.toLowerCase() !== heard.toLowerCase()) parts.push(say("Try saying it like this:"), say(own.corrected, "hand"));
      if (own.note) parts.push(say(own.note));
      if (!own.usesTerm) parts.push(say(`I didn’t hear “${idiom.name}”. Say it again and put the idiom in. ${rosieMeaning(idiom)}`));
      else if (!own.changed && !own.note) parts.push(say(`Well said: “${idiom.name}” is used just right.`));
      parts.push(say("Tap the microphone to say it again.", "again"));
      rosieNote(host, anchor, parts);
    } catch {
      rosieNote(host, anchor, [...parts, say("I couldn’t reach limio.vn. Check the connection and try again.")]);
    }
  }
  /** Nút micro: trang lật đặt đè lên hàng «Say it with Rosie» đã in trên ảnh trang; chế độ chữ lớn biến chính hàng đó thành nút. */
  function speakButton(host, key, spot, node) {
    const idiom = ownIdiom(key);
    if (!idiom) return null;
    const title = idiom.challenge ? "Say your answer out loud; Rosie listens" : `Say a sentence with “${idiom.name}” out loud; Rosie listens`;
    const button = node ?? el("button", { className: "hot tile speak-hot", type: "button" });
    button.title = title;
    button.setAttribute("aria-label", title);
    if (node) { node.setAttribute("role", "button"); node.tabIndex = 0; node.classList.add("speak-hot"); }
    if (spot) Object.assign(button.style, { left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.w * 100}%`, height: `${spot.h * 100}%` });
    const anchor = { key: `${key}:speak`, spot, after: button };
    const go = (event) => { event.stopPropagation(); if (!dragged) rosieListen(host, anchor, idiom, button); };
    for (const type of ["pointerdown", "wheel"]) button.addEventListener(type, (event) => event.stopPropagation());
    button.addEventListener("click", go);
    if (node) node.addEventListener("keydown", (event) => (event.key === "Enter" || event.key === " ") && (event.preventDefault(), go(event)));
    return button;
  }

  /* ───── làm bài ngay trên trang, gom câu sai ───── */
  const WRONG = "idioms-wrong";
  const setOf = (code) => (BOOK.sets ? BOOK.sets[code] : BOOK);
  const gradableOn = (n) => (BOOK.pages[n - 1].write ?? []).map((spot) => ({ key: spot.key, ...core.gradable(spot.key) })).filter((item) => item.kind && setOf(item.set)?.quiz);
  /** Mã câu trong sổ: «601.q3». Mã cũ không còn khớp câu nào thì bỏ qua. */
  const asItem = (id) => core.gradable(`l${id}`);
  const exists = (id) => {
    const item = asItem(id);
    return Boolean(item && setOf(item.set)?.quiz?.[{ q: "situations", t: "judgements", f: "fills" }[item.kind]]?.[item.i]);
  };
  const mistakes = () => {
    try { return JSON.parse(store.get(WRONG) ?? "[]").filter(exists); } catch { return []; }
  };
  const remember = (id, right) => store.set(WRONG, JSON.stringify(core.tally(mistakes(), id, right)));
  function pill(text, name, act) {
    const node = el("button", { className: name, textContent: text });
    node.addEventListener("pointerdown", (event) => event.stopPropagation());
    node.addEventListener("click", (event) => { event.stopPropagation(); act(); });
    return node;
  }
  /** Chấm những ô đã viết trên trang; ô còn trống thì để yên. */
  function checkPage(n, host) {
    const done = gradableOn(n).map((item) => ({ item, typed: inked(item.key).trim() })).filter((row) => row.typed);
    if (!done.length) return openSheet("Your answers", el("div", { className: "card" }, el("p", { textContent: "Write your answers on the lines first, then check them here." })));
    const wrong = [];
    for (const { item, typed } of done) {
      const result = core.grade(setOf(item.set), item, typed);
      remember(`${item.set}.${item.kind}${item.i + 1}`, result.right);
      for (const node of host.querySelectorAll(`.pen[data-key="${item.key}"]`)) node.dataset.mark = result.right ? "right" : "wrong";
      if (!result.right) wrong.push(result);
    }
    const list = el("ul", { className: "missed" }, ...wrong.map((r) => el("li", {}, el("span", { textContent: r.prompt }), el("b", { textContent: r.answer }))));
    const card = el("div", { className: "card" },
      el("h3", { textContent: wrong.length ? "Have another look" : "All correct" }),
      el("p", { className: "score", textContent: `${done.length - wrong.length} / ${done.length}` }));
    if (wrong.length) card.append(list, el("p", { className: "note", textContent: "The ones you missed are kept. Practice them again at the end of the book, or now." }));
    if (mistakes().length) card.append(el("div", { className: "actions" }, pill(`Practice my mistakes (${mistakes().length})`, "tool primary", () => openQuiz("mistakes"))));
    openSheet("Your answers", card);
  }

  /* ───── tờ giấy đang lật ───── */
  /** Dựng tờ nằm giữa hai thế mở a < b: mặt trước là trang phải của a, mặt sau là trang trái của b. */
  /** Các dải giấy chồng lên nhau SEAM px để không hở khe sáng khi tờ cong (khớp `.face` trong reader.css; thầy 09/12/2026: «có 1 line trắng khi lật sách»). */
  const SEAM = 3;
  function lift(a, b) {
    stopFilm();
    const from = list[a], to = list[b];
    const front = from.right;
    const back = single ? null : to.left;
    const rigid = [front, back].some((n) => n === 1 || n === total);
    const count = rigid || still.matches ? 1 : core.stripCount(pageW, window.matchMedia("(pointer: coarse)").matches);
    // dải rộng số nguyên (cạnh dải rơi đúng điểm ảnh, không hở khe sáng khi tờ cong); dải cuối nhận phần dư
    const width = count > 1 ? Math.round(pageW / count) : pageW;
    const starts = Array.from({ length: count }, (_, i) => i * width);
    const ends = starts.map((x, i) => (i === count - 1 ? pageW : x + width));
    leafEl.replaceChildren();
    Object.assign(leafEl.style, { left: `${single ? 0 : pageW}px`, width: `${pageW}px` });
    const strips = [];
    let parent = leafEl;
    for (let i = 0; i < count; i++) {
      const strip = el("div", { className: "strip" });
      Object.assign(strip.style, { width: `${ends[i] - starts[i]}px`, left: `${i ? width : 0}px` });
      const faceFront = el("div", { className: "face front" });
      const faceBack = el("div", { className: "face back" });
      const backAt = pageW - ends[i];                       // chỗ của dải này trên mặt sau (lật ngược)
      Object.assign(faceFront.style, { backgroundImage: `url("${src(front)}")`, backgroundSize: `${pageW}px ${pageH}px`, backgroundPosition: `${-starts[i]}px 0` });
      if (back !== null) Object.assign(faceBack.style, { backgroundImage: `url("${src(back)}")`, backgroundSize: `${pageW}px ${pageH}px`, backgroundPosition: `${-backAt + SEAM}px 0` });
      faceFront.append(inkLayer(front, starts[i]));
      if (back !== null) faceBack.append(inkLayer(back, backAt - SEAM));
      // bóng gáy theo tờ giấy (thầy 08/12: «có ngay cả khi đang lật… nhạt dần rồi đậm dần»): trang nằm phẳng thì đậm như trang tĩnh,
      // dựng đứng thì tan hết, nên lúc tờ hạ xuống bóng đã có sẵn, không bật ra đột ngột
      if (starts[i] < pageW * 0.16) {
        faceFront.append(el("div", { className: "gutter", style: `left:${-starts[i]}px;width:${pageW}px` }));
        if (back !== null) faceBack.append(el("div", { className: "gutter", style: `left:${-backAt + SEAM}px;width:${pageW}px` }));
      }
      strip.append(faceFront, faceBack);
      parent.append(strip);
      parent = strip;
      strips.push(strip);
    }
    leafEl.hidden = false;
    paint("left", single ? null : from.left);
    paint("right", to.right);
    if (!single && from.left !== null) sides.left.append(inkLayer(from.left));
    if (to.right !== null) sides.right.append(inkLayer(to.right));
    return { a, b, strips, rigid, width, t: 0, frame: 0 };
  }

  function pose(t) {
    turn.t = t;
    const bend = turn.rigid || still.matches ? 0 : 86;
    const angles = core.angles(t, turn.strips.length, bend);
    const shade = (angle) => 0.42 * Math.pow(Math.sin((angle * Math.PI) / 180), 1.5);
    let previous = 0, edge = 0;
    // theo tiến độ cả tờ chứ không theo dải sát gáy (dải đó dựng lên, hạ xuống rất nhanh nên bóng chớp tắt)
    leafEl.style.setProperty("--s", Math.abs(Math.cos(Math.PI * t)).toFixed(3));
    turn.strips.forEach((strip, i) => {
      const angle = angles[i];
      strip.style.transform = `rotateY(${-(angle - previous)}deg)`;
      const inner = i ? (angles[i - 1] + angle) / 2 : angle;
      const outer = i < angles.length - 1 ? (angle + angles[i + 1]) / 2 : angle;
      strip.style.setProperty("--a", shade(inner).toFixed(3));
      strip.style.setProperty("--b", shade(outer).toFixed(3));
      // vệt sáng chạy theo sống cong của tờ giấy
      const gloss = turn.rigid ? 0 : 0.3 * Math.sin(Math.PI * t) * Math.max(0, 1 - Math.abs(i / turn.strips.length - 0.62) * 3.2);
      strip.style.setProperty("--g", gloss.toFixed(3));
      previous = angle;
      edge += turn.width * Math.cos((angle * Math.PI) / 180);
    });
    // bóng đổ xuống trang bên dưới, rộng theo hình chiếu của tờ giấy
    const spine = single ? 0 : pageW;
    const lifted = Math.sin(Math.PI * t);
    const reach = Math.min(pageW, Math.abs(edge) + pageW * 0.16 * lifted);
    Object.assign(cast.style, {
      opacity: String(single && edge < 0 ? 0 : lifted),
      width: `${reach}px`,
      left: `${edge >= 0 ? spine : spine - reach}px`,
      background: `linear-gradient(to ${edge >= 0 ? "right" : "left"}, rgba(20,14,4,.34), rgba(20,14,4,.18) 70%, transparent)`,
    });
    book.style.transform = `translateX(${offset(list[turn.a]) * (1 - t) + offset(list[turn.b]) * t}px)`;
  }

  function animate(target, done) {
    const start = turn.t;
    const span = Math.abs(target - start);
    const duration = still.matches ? 1 : Math.max(220, (turn.rigid ? 780 : 920) * span);
    const began = performance.now();
    const step = (now) => {
      const p = core.clamp((now - began) / duration, 0, 1);
      const eased = span > 0.95 ? 0.5 - Math.cos(Math.PI * p) / 2 : 1 - Math.pow(1 - p, 3);
      pose(start + (target - start) * eased);
      if (p < 1) turn.frame = requestAnimationFrame(step);
      else done();
    };
    turn.target = target;
    turn.frame = requestAnimationFrame(step);
  }

  function land(target) {
    index = target ? turn.b : turn.a;
    cancelAnimationFrame(turn.frame);
    turn = null;
    rest();
  }

  /** Đang lật dở mà có lệnh mới thì cho tờ cũ hạ xuống ngay. */
  function finishNow() {
    if (turn) land(turn.target ?? 0);
  }

  function go(destination) {
    finishNow();
    const to = core.clamp(destination, 0, list.length - 1);
    if (to === index) return;
    leaveZoom();
    $("hint").classList.add("gone");
    if (reading) { index = to; rest(); return; }
    const forward = to > index;
    turn = lift(Math.min(index, to), Math.max(index, to));
    pose(forward ? 0 : 1);
    rustle(turn.rigid);
    animate(forward ? 1 : 0, () => land(forward ? 1 : 0));
  }

  /* ───── kéo tay, bấm, phím ───── */
  let press = null, dragged = false;
  stage.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.isPrimary || zoomed) return;
    dragged = false;
    press = { x: event.clientX, y: event.clientY, id: event.pointerId, forward: null, last: [], onBook: book.contains(event.target) };
  });
  stage.addEventListener("pointermove", (event) => {
    if (zoomed) return;                                 // đang phóng: kéo/cuộn để xem (khối «ngón tay» bên dưới), không đuổi theo chuột
    if (!press || event.pointerId !== press.id) return;
    const dx = event.clientX - press.x;
    if (press.forward === null) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(event.clientY - press.y)) return;
      finishNow();
      const forward = dx < 0;
      if (forward ? index >= list.length - 1 : index <= 0) return void (press = null);
      press.forward = forward;
      dragged = true;
      stage.setPointerCapture(event.pointerId);
      $("hint").classList.add("gone");
      turn = lift(forward ? index : index - 1, forward ? index + 1 : index);
      press.rigid = turn.rigid;
    }
    if (!turn) return;
    press.moved = Math.max(0, press.forward ? -dx : dx);
    const progress = core.dragProgress(press.moved, pageW);
    press.last.push([performance.now(), progress]);
    if (press.last.length > 4) press.last.shift();
    pose(core.dragPose(press.forward, press.moved, pageW, single));
  });
  function release(event) {
    if (!press || event.pointerId !== press.id) return;
    const { forward, last, onBook, x, rigid, moved } = press;
    press = null;
    if (forward !== null && turn) {
      const progress = forward ? turn.t : 1 - turn.t;
      const [first, end] = [last[0], last[last.length - 1]];
      const velocity = first && end && end[0] > first[0] && performance.now() - end[0] < 90 ? ((end[1] - first[1]) * 1.5 * pageW) / (end[0] - first[0]) : 0;
      // chuột trên sách mở hai trang: kéo quá nửa mới lật; ngón tay thì vuốt ngắn là lật
      const done = event.pointerType === "mouse" && !single ? core.settle(progress, velocity) : core.swiped(moved, velocity, pageW);
      const target = forward ? done : 1 - done;
      if (done) rustle(rigid);
      animate(target, () => land(target));
      return;
    }
    if (event.type !== "pointerup" || !onBook || event.target.closest(".hot, .pen, .match-dot") || Math.abs(event.clientX - x) > 6) return;
    const box = book.getBoundingClientRect();
    const spread = list[index];
    const half = single ? box.left + pageW * 0.32 : box.left + box.width / 2;
    const back = spread.left === null && !single ? false : spread.right === null && !single ? true : event.clientX < half;
    go(index + (back ? -1 : 1));
  }
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);

  document.addEventListener("keydown", (event) => {
    if (!$("sheet").hidden) {
      if (event.key === "Escape") closeSheet();
      return;
    }
    // phim đang toàn màn hình: cách là dừng/chạy, mũi tên tua 5 giây, không lật trang
    if (film && document.fullscreenElement === film.node) {
      const { video } = film;
      if (event.key === " ") video.paused ? video.play()?.catch(() => {}) : video.pause();
      else if (event.key === "ArrowRight" || event.key === "ArrowLeft") video.currentTime = Math.max(0, video.currentTime + (event.key === "ArrowRight" ? 5 : -5));
      else return;
      return void event.preventDefault();
    }
    // đang đứng trong khung phim thì phím mũi tên là để tua, không lật trang
    if (event.target.tagName === "TEXTAREA" || event.target.tagName === "INPUT") return void (event.key === "Escape" && event.target.blur());
    if (event.target.tagName === "VIDEO" && event.key !== "Escape") return;
    const keys = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 };
    if (event.key in keys) go((turn ? (turn.target ? turn.b : turn.a) : index) + keys[event.key]);
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(list.length - 1);
    else if (event.key === "Escape") { stopFilm(); leaveZoom(); }
    else return;
    event.preventDefault();
  });
  $("prev").addEventListener("click", () => go((turn ? (turn.target ? turn.b : turn.a) : index) - 1));
  $("next").addEventListener("click", () => go((turn ? (turn.target ? turn.b : turn.a) : index) + 1));
  $("slider").addEventListener("input", (event) => { $("where").textContent = core.label(list[+event.target.value], total); });
  $("slider").addEventListener("change", (event) => go(+event.target.value));

  /* ───── tiếng giấy ───── */
  let audio = null, soundOn = store.get("idioms-sound") !== "off";
  $("sound").setAttribute("aria-pressed", String(soundOn));
  $("sound").addEventListener("click", () => {
    soundOn = !soundOn;
    store.set("idioms-sound", soundOn ? "on" : "off");
    $("sound").setAttribute("aria-pressed", String(soundOn));
    if (soundOn) rustle(false);
  });
  /** Tiếng sột soạt tự tổng hợp: nhiễu trắng qua bộ lọc trượt, bìa cứng thì thêm tiếng cộp trầm. */
  function rustle(rigid) {
    if (!soundOn) return;
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume();
      const length = 0.5, rate = audio.sampleRate;
      const buffer = audio.createBuffer(1, length * rate, rate);
      const data = buffer.getChannelData(0);
      let grain = 1;
      for (let i = 0; i < data.length; i++) {
        const p = i / data.length;
        if (i % 180 === 0) grain = 0.45 + Math.random() * 0.55;
        data[i] = (Math.random() * 2 - 1) * Math.pow(Math.sin(Math.PI * Math.pow(p, 0.7)), 2) * grain;
      }
      const noise = new AudioBufferSourceNode(audio, { buffer });
      const filter = new BiquadFilterNode(audio, { type: "bandpass", frequency: 2600, Q: 0.6 });
      filter.frequency.exponentialRampToValueAtTime(900, audio.currentTime + length);
      noise.connect(filter).connect(new GainNode(audio, { gain: rigid ? 0.09 : 0.16 })).connect(audio.destination);
      noise.start();
      if (rigid) {
        const thud = new OscillatorNode(audio, { frequency: 92 });
        const gain = new GainNode(audio, { gain: 0 });
        const at = audio.currentTime + 0.62;
        gain.gain.setValueAtTime(0.16, at);
        gain.gain.exponentialRampToValueAtTime(0.001, at + 0.14);
        thud.connect(gain).connect(audio.destination);
        thud.start(at);
        thud.stop(at + 0.16);
      }
    } catch { /* máy không cho phát tiếng */ }
  }

  /* ───── phóng to (chụm hai ngón, nút kính lúp), toàn màn hình ───── */
  let zoomed = false, view = { s: 1, x: 0, y: 0 };
  const frame = () => stage.getBoundingClientRect();
  const at = (event) => { const box = frame(); return { x: event.clientX - box.left, y: event.clientY - box.top }; };
  function applyView(next, glide) {
    view = next;
    zoomed = view.s > 1.001;
    stage.classList.toggle("zoomed", zoomed);
    $("zoom").setAttribute("aria-pressed", String(zoomed));
    if (zoomed) $("zoom").dataset.level = `${Math.round(view.s * 100)}%`; else delete $("zoom").dataset.level;
    $("unzoom").hidden = !zoomed;
    zoomer.style.transition = glide ? "" : "none";
    zoomer.style.transform = zoomed ? `translate(${view.x}px, ${view.y}px) scale(${view.s})` : "";
  }
  /** Mức phóng cố định, bấm nút kính lúp để đổi lần lượt rồi về vừa trang (góp ý người dùng 09/12/2026: «zoom di chuyển theo chuột, nhìn lâu chóng mặt»). */
  const LEVELS = () => (single ? [1.6, 2.4, 3.2] : [1.5, 2, 3]);
  function setZoom(on) {
    const { width, height } = frame();
    const flat = { s: 1, x: 0, y: 0 };
    applyView(on ? core.zoomAt(flat, LEVELS()[0], width / 2, height / 2, width, height) : flat, true);
  }
  function stepZoom() {
    const { width, height } = frame();
    const next = LEVELS().find((level) => level > view.s + 0.05);
    applyView(next ? core.zoomAt(view, next, width / 2, height / 2, width, height) : { s: 1, x: 0, y: 0 }, true);
  }
  function leaveZoom() { if (zoomed) setZoom(false); }
  $("zoom").addEventListener("click", () => { finishNow(); stepZoom(); });
  $("unzoom").addEventListener("click", () => setZoom(false));

  /* ngón tay: hai ngón chụm để phóng, một ngón kéo khi đang phóng */
  const fingers = new Map();
  let gesture = null;
  function grip() {
    const [a, b = a] = [...fingers.values()];
    gesture = a ? { view, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y), two: fingers.size > 1 } : null;
  }
  stage.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && (!zoomed || event.button !== 0)) return;   // chuột chỉ kéo được khi đang phóng
    if (event.isPrimary) { fingers.clear(); dragged = false; }
    fingers.set(event.pointerId, at(event));
    if (fingers.size === 2 && press) { // ngón thứ hai chạm xuống: bỏ tờ đang kéo dở
      if (turn && press.forward !== null) land(press.forward ? 0 : 1);
      press = null;
    }
    if (fingers.size > 1 || zoomed) grip();
  });
  stage.addEventListener("pointermove", (event) => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, at(event));
    if (!gesture) return;
    const [a, b = a] = [...fingers.values()];
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    if (gesture.two || Math.hypot(x - gesture.x, y - gesture.y) > 6) dragged = true;
    const scale = gesture.two && gesture.d ? (gesture.view.s * Math.hypot(a.x - b.x, a.y - b.y)) / gesture.d : gesture.view.s;
    const { width, height } = frame();
    applyView(core.zoomAt(gesture.view, scale, gesture.x, gesture.y, width, height, x - gesture.x, y - gesture.y), false);
  });
  function lifted(event) {
    if (!fingers.delete(event.pointerId)) return;
    gesture = null;
    if (fingers.size && zoomed) grip();
  }
  stage.addEventListener("pointerup", lifted);
  stage.addEventListener("pointercancel", lifted);

  /** Con lăn / hai ngón trên bàn di chuột: dời trang đang phóng, không đổi mức phóng. */
  stage.addEventListener("wheel", (event) => {
    if (!zoomed) return;
    event.preventDefault();
    const { width, height } = frame();
    applyView(core.zoomAt(view, view.s, width / 2, height / 2, width, height, -event.deltaX, -event.deltaY), false);
  }, { passive: false });

  let zoomPress = null;
  stage.addEventListener("pointerdown", (event) => { zoomPress = zoomed ? { x: event.clientX, y: event.clientY } : null; });
  stage.addEventListener("pointerup", (event) => {
    if (zoomPress && !event.target.closest(".hot, .invite, .pen") && Math.hypot(event.clientX - zoomPress.x, event.clientY - zoomPress.y) < 6 && event.pointerType === "mouse") setZoom(false);
    zoomPress = null;
  });

  /* ───── đọc chữ lớn: cùng nội dung của trang, dàn lại cho màn hẹp ───── */
  const page$ = $("reading");
  const action = (text, icon = "") => {
    const node = el("button", { className: "go" });
    node.innerHTML = icon;
    node.append(text);
    return node;
  };
  function renderReading(n) {
    if (n === shown) return;
    shown = n;
    stopFilm();
    page$.innerHTML = BOOK.pages[n - 1].read ?? "";
    const article = page$.querySelector("article") ?? page$.appendChild(el("article"));
    for (const node of article.querySelectorAll("[data-video], [data-quiz]")) {
      const { video, onpage } = node.dataset;
      node.addEventListener("click", () => (onpage !== undefined ? playInText(node) : video ? openFilm(video) : openQuiz(node.dataset.quiz)));
      node.append(action(video ? "Play" : "Start quiz", PLAY));
    }
    for (const node of article.querySelectorAll("[data-audio]")) {
      node.setAttribute("role", "button");
      node.tabIndex = 0;
      node.addEventListener("click", () => hear(node.dataset.audio));
      node.addEventListener("keydown", (event) => (event.key === "Enter" || event.key === " ") && (event.preventDefault(), hear(node.dataset.audio)));
    }
    for (const node of article.querySelectorAll("[data-link]:not(a)")) {
      const link = el("a", { className: "go", href: node.dataset.link, target: "_blank", rel: "noopener" });
      link.innerHTML = OPEN;
      link.append("Open on limio.vn");
      node.append(link);
    }
    for (const slot of article.querySelectorAll("[data-write]")) {
      const key = slot.dataset.write, spot = BOOK.pages[n - 1].write?.find((s) => s.key === key);
      const node = field(slot.tagName === "U" ? "input" : "textarea", key, spot);
      if (node.tagName === "TEXTAREA") node.rows = Math.max(2, spot?.lines ?? 2);
      // không nhận quá chỗ trên trang giấy: chừng một chữ cho mỗi 0,42 cỡ chữ bề ngang
      if (spot) node.maxLength = Math.round((spot.lines * spot.w * SHEET) / (rowHeight(spot) * 0.86 * 0.42));
      node.addEventListener("input", () => keep(key, node.value));
      slot.append(node);
      const ask = rosie(article, key, node, null);
      if (ask) slot.append(ask);
    }
    for (const node of article.querySelectorAll("[data-speak]")) speakButton(article, node.dataset.speak, null, node);
    for (const item of article.querySelectorAll(".contents li")) {
      const target = Number(item.querySelector("b")?.textContent);
      const link = el("button", {});
      link.append(...item.childNodes);
      link.addEventListener("click", () => go(core.spreadOf(list, target)));
      item.append(link);
    }
    if (gradableOn(n).length) article.append(pill("Check my answers", "go", () => checkPage(n, article)));
    if (BOOK.review === n && mistakes().length) article.append(pill(`Practice my mistakes (${mistakes().length})`, "go", () => openQuiz("mistakes")));
    const match = article.querySelector(".match");
    if (match) {
      const start = action("Match them on screen");
      start.addEventListener("click", () => openQuiz());
      match.after(start);
    }
    if (n < total) {
      const onward = action("Next page");
      onward.classList.add("onward");
      onward.addEventListener("click", () => go(index + 1));
      article.append(onward);
    }
    page$.scrollTop = 0;
  }
  function setReading(on) {
    finishNow();
    leaveZoom();
    reading = on;
    shown = 0;
    stopFilm();
    store.set("idioms-read", on ? "on" : "off");
    dress();
    layout();
  }
  function dress() {
    $("read-open").setAttribute("aria-pressed", String(reading));
    page$.hidden = !reading;
    stage.style.visibility = reading ? "hidden" : "";
    if (!reading) page$.replaceChildren();
  }
  $("read-open").addEventListener("click", () => setReading(!reading));
  $("invite").addEventListener("click", () => setReading(true));
  let touch = null;
  page$.addEventListener("pointerdown", (event) => { touch = event.pointerType === "mouse" || !event.isPrimary || event.target === document.activeElement ? null : { x: event.clientX, y: event.clientY }; });
  page$.addEventListener("pointerup", (event) => {
    if (!touch) return;
    const way = core.swipe(event.clientX - touch.x, event.clientY - touch.y);
    touch = null;
    if (way) go(index + way);
  });
  // Bản in (mã QR thay cho nút bấm) chỉ có khi bản dựng kèm book.pdf: hỏi một byte, có thì hiện nút tải.
  if (location.protocol.startsWith("http")) {
    fetch(asset("book.pdf"), { headers: { Range: "bytes=0-0" } })
      .then((res) => { if (res.ok) { $("pdf").href = asset("book.pdf"); $("pdf").download = core.bookIds(location.pathname).pdf; $("pdf").hidden = false; } })
      .catch(() => {});
  }
  if (!document.documentElement.requestFullscreen) $("full").hidden = true;
  $("full").addEventListener("click", () => {
    const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    Promise.resolve(request).catch(() => {});
  });

  /* ───── tấm phủ: phim, mục trang, quiz ───── */
  let opener = null;
  function openSheet(title, ...content) {
    studioStop?.();
    finishNow();
    stopFilm();
    leaveZoom();
    if ($("sheet").hidden) opener = document.activeElement;
    $("sheet").classList.remove("cinema", "studio-open");
    $("sheet-title").textContent = title;
    $("sheet-body").replaceChildren(...content);
    $("sheet").hidden = false;
    $("sheet-close").focus();
  }
  function closeSheet() {
    studioStop?.();
    $("sheet-body").replaceChildren();
    $("sheet").classList.remove("studio-open");
    $("sheet").hidden = true;
    $("sheet").classList.remove("cinema");
    opener?.focus?.();
  }
  $("sheet-close").addEventListener("click", closeSheet);
  $("sheet").addEventListener("click", (event) => { if (event.target === $("sheet")) closeSheet(); });

  $("contents-open").addEventListener("click", () => {
    const grid = el("div", { className: "thumbs" });
    core.spreads(total, false).forEach((spread) => {
      const button = el("button", { className: "pair" });
      for (const n of [spread.left, spread.right]) button.append(n === null ? el("i") : el("img", { src: src(n), alt: "", loading: "lazy" }));
      const name = core.label(spread, total).replace(` of ${total}`, "");
      button.append(el("span", { textContent: name }));
      const target = core.spreadOf(list, spread.right ?? spread.left);
      if (target === index) button.setAttribute("aria-current", "true");
      button.addEventListener("click", () => {
        closeSheet();
        go(core.spreadOf(list, single ? spread.left ?? spread.right : spread.right ?? spread.left));
      });
      grid.append(button);
    });
    openSheet("All pages", grid);
  });

  /* ───── quiz trong sách: chấm tại chỗ, không đụng tiến độ trên web ───── */
  let idioms = BOOK.idioms;
  const meaningOf = (i) => `${idioms[i].name}: ${idioms[i].meaning}`;
  const button = (text, className = "tool") => el("button", { className, textContent: text });

  /** `id`: mã bộ câu hỏi ghi trên nút của trang; không có thì (sách nhiều bài) lấy bài đang đọc; "mistakes" là sổ câu sai. */
  function openQuiz(id) {
    const reader = reading ? shown : list[index].left ?? list[index].right;
    const again = id === "mistakes";
    const key = again || !BOOK.sets ? null : BOOK.sets[id] ? String(id) : core.setFor(BOOK.sets, reader);
    let set = key ? BOOK.sets[key] : BOOK;
    const heading = again ? "Your mistakes" : set.title ?? "Practice quiz";
    const tag = key ?? Object.keys(BOOK.sets ?? {})[0] ?? "0";
    /** Một bước: `record` là mã câu trong sổ câu sai (bước nối cặp không ghi). */
    const step = (code, kind, i) => ({
      record: `${code}.${kind}${i + 1}`,
      make: (n) => {
        set = setOf(code) ?? BOOK;
        idioms = set.idioms;
        const { quiz } = set;
        if (kind === "q") return choiceStep("Which idiom fits best?", quiz.situations[i].answer, n, el("p", { textContent: quiz.situations[i].text }));
        return kind === "t" ? judgeStep(quiz.judgements[i], n) : fillStep(quiz.fills[i], n);
      },
    });
    const whole = () => {
      idioms = set.idioms;
      return [{ record: null, make: matchStep },
        ...["q", "t", "f"].flatMap((kind) => set.quiz[{ q: "situations", t: "judgements", f: "fills" }[kind]].map((_, i) => step(tag, kind, i)))];
    };
    const steps = again ? mistakes().map((m) => asItem(m)).map((item) => step(item.set, item.kind, item.i)) : whole();
    let at = 0, score = 0, current = null;
    const show = () => {
      if (at === steps.length) {
        const retry = button("Try again", "tool primary");
        retry.addEventListener("click", () => openQuiz(again ? "mistakes" : key));
        const left = mistakes().length;
        const actions = el("div", { className: "actions" });
        if (!again || left) actions.append(retry);
        if (!again && left) actions.append(pill(`Practice my mistakes (${left})`, "tool", () => openQuiz("mistakes")));
        const card = el("div", { className: "card" },
          el("h3", { textContent: score === steps.length ? "All correct" : "Your score" }),
          el("p", { className: "score", textContent: `${score} / ${steps.length}` }),
          el("p", { textContent: "Come back tomorrow and in a week, and try to recall each answer before you check it." }));
        if (set.quizLink) card.append(el("p", { className: "note" }, "This practice stays inside the book. To keep your results, ", el("a", { href: set.quizLink, target: "_blank", rel: "noopener", textContent: "take the quiz on limio.vn" }), "."));
        card.append(actions);
        return openSheet(heading, card);
      }
      current = steps[at].record;
      openSheet(heading, steps[at].make(at + 1));
    };
    function shell(title, number, ...content) {
      const verdict = el("p", { className: "verdict" });
      verdict.setAttribute("aria-live", "polite");
      const next = button(number === steps.length ? "See my score" : "Next question", "tool primary");
      next.disabled = true;
      next.addEventListener("click", () => { at++; show(); });
      const actions = el("div", { className: "actions" }, next);
      const card = el("div", { className: "card" }, el("p", { className: "step", textContent: `Question ${number} of ${steps.length}` }), el("h3", { textContent: title }), ...content, verdict, actions);
      const record = current;
      const answered = (right, explanation) => {
        if (right) score++;
        if (record) remember(record, right);
        verdict.replaceChildren(el("b", { className: right ? "right" : "wrong", textContent: right ? "Correct. " : "Not quite. " }), explanation);
        next.disabled = false;
        next.focus();
      };
      return { card, actions, answered };
    }
    function choiceStep(title, answer, number, clue) {
      const options = el("div", { className: "options" });
      const { card, answered } = shell(title, number, clue, options);
      idioms.forEach((idiom, i) => {
        const option = button(idiom.name, "opt");
        option.addEventListener("click", () => {
          [...options.children].forEach((o) => (o.disabled = true));
          options.children[answer].classList.add("right");
          if (i !== answer) option.classList.add("wrong");
          answered(i === answer, meaningOf(answer));
        });
        options.append(option);
      });
      return card;
    }
    function judgeStep(item, number) {
      const options = el("div", { className: "options" });
      const { card, answered } = shell("Is the idiom used correctly?", number, el("p", { textContent: item.text }), options);
      const answer = item.correct ? 0 : 1;
      ["Right", "Wrong"].forEach((label, i) => {
        const option = button(label, "opt");
        option.addEventListener("click", () => {
          [...options.children].forEach((o) => (o.disabled = true));
          options.children[answer].classList.add("right");
          if (i !== answer) option.classList.add("wrong");
          answered(i === answer, meaningOf(item.idiom));
        });
        options.append(option);
      });
      return card;
    }
    function fillStep(fill, number) {
      const input = el("input", { id: `fill-${number}`, autocomplete: "off", spellcheck: false });
      input.setAttribute("aria-label", "Missing word");
      const [before, after = ""] = fill.stem.split("____");
      const line = el("p", { className: "fill" }, before.trim(), input, after.trim());
      const { card, actions, answered } = shell("Complete the idiom with one word", number, line);
      const check = button("Check");
      const run = () => {
        if (check.disabled || !input.value.trim()) return;
        check.disabled = input.disabled = true;
        const right = [fill.answer, ...(fill.accept ?? [])].some((word) => core.sameWord(input.value, word));
        answered(right, `${fill.stem.replace("____", fill.answer)}`);
      };
      check.addEventListener("click", run);
      input.addEventListener("keydown", (event) => { if (event.key === "Enter") run(); });
      actions.prepend(check);
      return card;
    }
    function matchStep(number) {
      const wires = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      const left = el("div", { className: "col" }), right = el("div", { className: "col" });
      const board = el("div", { className: "match" }, left, right);
      board.append(wires);
      const pairs = new Map(); // thành ngữ → vị trí nghĩa
      let picked = null, checked = false;
      const { card, actions, answered } = shell("Match each phrase with its meaning", number, el("p", { className: "note", textContent: "Tap a phrase, then tap its meaning." }), board);
      const check = button("Check");
      check.disabled = true;
      const draw = () => {
        const base = board.getBoundingClientRect();
        wires.replaceChildren();
        for (const [i, j] of pairs) {
          const a = left.children[i].getBoundingClientRect(), b = right.children[j].getBoundingClientRect();
          const x1 = a.right - base.left, y1 = a.top + a.height / 2 - base.top, x2 = b.left - base.left, y2 = b.top + b.height / 2 - base.top;
          const bow = (x2 - x1) * 0.55;
          const path = document.createElementNS(wires.namespaceURI, "path");
          path.setAttribute("d", `M${x1} ${y1}C${x1 + bow} ${y1} ${x2 - bow} ${y2} ${x2} ${y2}`);
          if (checked) path.setAttribute("class", set.guess[j].idiom === i ? "right" : "wrong");
          wires.append(path);
        }
        [...left.children].forEach((o, i) => o.classList.toggle("picked", i === picked));
        check.disabled = checked || pairs.size < idioms.length;
      };
      idioms.forEach((idiom, i) => {
        const option = button(idiom.name, "opt");
        option.addEventListener("click", () => { picked = i; draw(); });
        left.append(option);
      });
      set.guess.forEach((choice, j) => {
        const option = button(choice.meaning, "opt");
        option.addEventListener("click", () => {
          if (picked === null) return;
          for (const [i, other] of pairs) if (other === j) pairs.delete(i);
          pairs.set(picked, j);
          picked = [...idioms.keys()].find((i) => !pairs.has(i)) ?? null;
          draw();
        });
        right.append(option);
      });
      check.addEventListener("click", () => {
        checked = true;
        picked = null;
        draw();
        [...left.children, ...right.children].forEach((o) => (o.disabled = true));
        const hits = [...pairs].filter(([i, j]) => set.guess[j].idiom === i).length;
        answered(hits === idioms.length, `${hits} of ${idioms.length} pairs are right.`);
      });
      actions.prepend(check);
      new ResizeObserver(draw).observe(board);
      return card;
    }
    if (!steps.length) return openSheet(heading, el("div", { className: "card" }, el("p", { textContent: "No mistakes to practice. Well done." })));
    show();
  }
  $("quiz-open").addEventListener("click", () => openQuiz());
  // Nút quay về web: trỏ tới đúng bài của trang đang đọc (sách nhiều bài), sách một bài thì về bài đó
  const lessonLink = () => {
    const at = reading ? shown : list[index].left ?? list[index].right;
    const set = BOOK.sets ? BOOK.sets[core.setFor(BOOK.sets, at)] : BOOK;
    return set?.lessonLink ?? BOOK.lessonLink ?? $("lesson-open").href;
  };
  for (const kind of ["pointerdown", "focus", "click"]) $("lesson-open").addEventListener(kind, () => { $("lesson-open").href = lessonLink(); });

  /* ───── khởi động ───── */
  function initialPage() {
    const fromHash = /^#page-(\d+)$/.exec(location.hash);
    const page = fromHash ? +fromHash[1] : +(store.get(core.bookIds(location.pathname).page) ?? 1);
    return page >= 1 && page <= total ? page : 1;
  }
  window.addEventListener("hashchange", () => { const m = /^#page-(\d+)$/.exec(location.hash); if (m) go(core.spreadOf(list, +m[1])); });
  let resizing = 0;
  new ResizeObserver(() => { cancelAnimationFrame(resizing); resizing = requestAnimationFrame(layout); }).observe(stage);
  if (window.matchMedia("(pointer: coarse)").matches) $("hint").textContent = "Swipe to turn the page. Pinch to zoom.";
  dress();
  layout();
  if (index > 0) $("hint").classList.add("gone");
  speakUi();
  feedbackHub(() => (reading ? shown : currentPage()));
})();

/**
 * Góp ý qua Feedback Hub ngay trong sách lật (thầy 08/12/2026: «Khi đọc sách và khi xem video, giáo trình trên web, cho phép dùng cái
 * feedback hub để góp ý nhé»). Sách là trang tĩnh, không có layout của web, nên tự nạp widget: xin token ở /api/feedback-token
 * (trả kèm địa chỉ hub và mã dự án), được thì hiện nút «Feedback». Mỗi góp ý mang theo sách, trang đang mở và phim đang xem.
 * Hub chưa bật hay chưa đăng nhập thì nút vẫn ẩn, sách chạy như cũ.
 */
function feedbackHub(pageNow) {
  const button = document.getElementById("feedback");
  // mở thử dạng tệp (try_volume.py, file://) thì không có máy chủ để xin token: bỏ qua, không để lỗi lọt vào bảng kiểm
  if (!button || !window.fetch || !/^https?:$/.test(location.protocol)) return;
  const slug = (/^\/read\/([^/]+)\//.exec(location.pathname) || [])[1] || "book";
  fetch("/api/feedback-token", { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : null))
    .then((cfg) => {
      if (!cfg || !cfg.hub) return;
      const script = document.createElement("script");
      script.src = `${cfg.hub}/widget.js`;
      script.async = true;
      script.onload = () => {
        const hub = window.FeedbackHub;
        if (!hub) return;
        let lang = "en";
        try { lang = localStorage.getItem("flip-ui-lang") || document.documentElement.lang || "en"; } catch { /* mặc định tiếng Anh */ }
        hub.init({
          project: cfg.project || "limio",
          hub: cfg.hub,
          tokenUrl: "/api/feedback-token",
          fab: false,
          trigger: "#feedback",
          locale: lang === "vi" ? "vi" : "en",
          colorScheme: "light",
          getContext: () => {
            const extra = { book: slug, page: String(pageNow()), viewport: `${window.innerWidth}x${window.innerHeight}` };
            const video = [...document.querySelectorAll("video")].find((v) => v.currentSrc && !v.paused) || [...document.querySelectorAll("video")].find((v) => v.currentSrc && v.currentTime > 0);
            if (video) {
              extra.video = decodeURIComponent(video.currentSrc.split("/").pop().split("?")[0]);
              extra.videoTime = `${Math.floor(video.currentTime / 60)}:${String(Math.floor(video.currentTime % 60)).padStart(2, "0")}`;
            }
            return { contentRef: `book:${slug}:page:${pageNow()}`, extra };
          },
        });
        button.hidden = false;
      };
      document.head.appendChild(script);
    })
    .catch(() => { /* không có hub: giữ nút ẩn */ });
}

/**
 * Đổi ngôn ngữ giao diện sách lật Anh ⇄ Việt (thầy 08/12/2026: «khi xem flip book thì có thể chuyển ngôn ngữ»). Chỉ đổi phần khung
 * (thanh công cụ, chân trang, nhãn số trang, lời nhắc), nội dung trang sách giữ ngôn ngữ của sách. Mặc định là ngôn ngữ của sách
 * (data-base, sách tiếng Việt đổi thành "vi" qua ui-vi.json); lựa chọn của người đọc được nhớ trong localStorage.
 */
function speakUi() {
  const button = document.getElementById("lang");
  if (!button) return;
  // id → [chữ trên nút, nhãn đọc màn hình]; null là giữ nguyên
  const UI = {
    en: {
      "lesson-open": ["Lesson", "Back to the lesson on limio.vn"], "quiz-open": ["Quiz", "Quiz"], "read-open": ["Large text", "Large text"],
      "contents-open": ["Pages", "All pages"], sound: ["Sound", "Page sound"], zoom: ["Zoom", "Magnify"], pdf: ["PDF", "Download the printed book (PDF)"], feedback: ["Feedback", "Send feedback about this page"],
      full: [null, "Full screen"], prev: [null, "Previous page"], next: [null, "Next page"], slider: [null, "Go to page"], "sheet-close": ["Close", null],
      book: [null, "Book. Use the left and right arrow keys to turn pages."], unzoom: ["Fit page", null], invite: ["Read this page in large text", null],
    },
    vi: {
      "lesson-open": ["Bài học", "Quay lại bài học trên limio.vn"], "quiz-open": ["Luyện tập", "Luyện tập"], "read-open": ["Chữ lớn", "Chữ lớn"],
      "contents-open": ["Trang", "Tất cả các trang"], sound: ["Âm thanh", "Âm thanh lật trang"], zoom: ["Phóng to", "Phóng to"], pdf: ["PDF", "Tải sách in (PDF)"], feedback: ["Góp ý", "Góp ý về trang này"],
      full: [null, "Toàn màn hình"], prev: [null, "Trang trước"], next: [null, "Trang sau"], slider: [null, "Đến trang"], "sheet-close": ["Đóng", null],
      book: [null, "Sách. Dùng phím mũi tên trái, phải để lật trang."], unzoom: ["Vừa trang", null], invite: ["Đọc trang này bằng chữ lớn", null],
    },
  };
  const HINT = {
    en: ["Drag a page corner, click, or use the arrow keys", "Swipe to turn the page. Pinch to zoom."],
    vi: ["Kéo góc trang, bấm, hoặc dùng phím mũi tên", "Vuốt để lật trang. Chụm hai ngón để phóng to."],
  };
  // nhãn số trang do flip-core viết ra (tiếng Anh, hoặc tiếng Việt ở sách tiếng Việt): dịch qua lại
  const LABEL = {
    vi: [[/^Back cover$/, "Bìa sau"], [/^Cover$/, "Bìa"], [/^Pages (\d+)–(\d+) of (\d+)$/, "Trang $1–$2 / $3"], [/^Page (\d+) of (\d+)$/, "Trang $1 / $2"], [/^Pages (\d+)–(\d+)$/, "Trang $1–$2"], [/^Page (\d+)$/, "Trang $1"]],
    en: [[/^Bìa sau$/, "Back cover"], [/^Bìa$/, "Cover"], [/^Trang (\d+)–(\d+) \/ (\d+)$/, "Pages $1–$2 of $3"], [/^Trang (\d+) \/ (\d+)$/, "Page $1 of $2"], [/^Trang (\d+)–(\d+)$/, "Pages $1–$2"], [/^Trang (\d+)$/, "Page $1"]],
  };
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  let lang = button.dataset.base || "en";
  try { lang = localStorage.getItem("flip-ui-lang") || lang; } catch { /* trình duyệt chặn bộ nhớ: dùng mặc định */ }
  const relabel = (node) => {
    for (const [re, to] of LABEL[lang]) if (re.test(node.textContent)) { node.textContent = node.textContent.replace(re, to); return; }
  };
  const apply = () => {
    for (const [id, [text, label]] of Object.entries(UI[lang])) {
      const node = document.getElementById(id);
      if (!node) continue;
      if (text !== null) {
        const span = node.querySelector(":scope > span");
        if (span) span.textContent = text;
        else { const last = [...node.childNodes].reverse().find((c) => c.nodeType === 3 && c.textContent.trim()); if (last) last.textContent = ` ${text}`; else node.textContent = text; }
      }
      if (label !== null) { node.setAttribute("aria-label", label); if (node.hasAttribute("title")) node.title = label; }
    }
    const hint = document.getElementById("hint");
    if (hint) hint.textContent = HINT[lang][coarse ? 1 : 0];
    const where = document.getElementById("where");
    if (where) relabel(where);
    const other = lang === "vi" ? "en" : "vi";
    button.querySelector("b").textContent = other.toUpperCase();
    const name = other === "vi" ? "Tiếng Việt" : "English";
    button.setAttribute("aria-label", name);
    button.title = name;
    document.documentElement.lang = lang;
  };
  const where = document.getElementById("where");
  if (where) new MutationObserver(() => relabel(where)).observe(where, { childList: true, characterData: true, subtree: true });
  button.addEventListener("click", () => {
    lang = lang === "vi" ? "en" : "vi";
    try { localStorage.setItem("flip-ui-lang", lang); } catch { /* không nhớ được cũng không sao */ }
    apply();
  });
  apply();
}
