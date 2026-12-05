// 10 khuôn video mở bài: giới thiệu 4 thành ngữ bằng hình (tranh mực; sau này thay bằng cảnh phim) và đọc tên, KHÔNG giải nghĩa.
// Mỗi khuôn build(stage, pending, after) → frame(t), khung là hàm thuần của t. Chữ trên khung chỉ có tên thành ngữ và lời mời đoán.
const clamp = (x) => Math.min(1, Math.max(0, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, p) => a + (b - a) * p;
const out = (p) => 1 - Math.pow(1 - p, 3);
const io = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const back = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : 1 + 2.7 * Math.pow(p - 1, 3) + 1.7 * Math.pow(p - 1, 2));
const el = (parent, css, html = "", tag = "div") => { const e = document.createElement(tag); e.style.cssText = css; e.innerHTML = html; parent.appendChild(e); return e; };

const INK = "#2B1B10", PAPER = "#F4ECDD", CREAM = "#FFFAF0", GOLD = "#FFD166", ASK = "Đoán nghĩa trước khi xem tiếp";
const SERIF = "'Noto Serif Display', serif", SANS = "'Be Vietnam Pro', sans-serif";
const N = F.items.length;
const nextAt = (k) => (k + 1 < N ? F.items[k + 1].at : F.card);
const current = (t) => { if (t >= F.card) return N; let k = 0; while (k + 1 < N && t >= F.items[k + 1].at) k++; return k; }; // N = màn chốt
const show = (e, on) => { e.style.display = on ? "block" : "none"; return on; };

// Hình của một thành ngữ: tranh tĩnh, hoặc khung của cảnh phim khi bai.json có «clip» (mobai.py tách khung).
const media = (parent, css, it, pending) => {
  const box = el(parent, css + ";overflow:hidden");
  const im = el(box, "left:0;top:0;width:100%;height:100%", "", "img");
  const src = (u) => (it.frames ? DIR + it.frames + String(Math.min(it.n, Math.floor(Math.max(0, u) * it.fps) + 1)).padStart(4, "0") + ".jpg" : DIR + it.image);
  im.src = im.dataset.src = src(0);
  if (it.focus) im.style.objectPosition = it.focus;               // ô hẹp cắt ngang khung phim: giữ đúng nhân vật
  return { box, im, at(u) { const s = src(u); if (im.dataset.src !== s) { im.dataset.src = s; im.src = s; pending.push(im.decode()); } } };
};

// Tên thành ngữ, tô sáng lần lượt từng từ theo giọng đọc.
const nameLine = (parent, css, it) => {
  const e = el(parent, "white-space:nowrap;" + css, it.idiom.split(" ").map((w) => `<span style="display:inline-block;padding:0 .14em;border-radius:.18em">${w}</span>`).join(""));
  const words = [...e.children];
  return { e, say(t, bg = GOLD, ink = "") { words.forEach((w, i) => { const d = (it.dur * 0.85) / words.length, a = it.say + d * i, hot = t >= a && t < a + d; w.style.background = hot ? bg : "transparent"; w.style.color = hot && ink ? ink : "inherit"; w.style.transform = `translateY(${hot ? -4 : 0}px)`; }); } };
};
const band = (parent, top, height) => el(parent, `left:0;top:${top}px;width:1280px;height:${height}px;display:flex;justify-content:center;align-items:center`);
const rise = (e, t, it, dy = 50) => { const q = back(seg(t, it.say - 0.35, it.say + 0.15)); e.style.opacity = seg(t, it.say - 0.35, it.say - 0.05); e.style.transform = `translateY(${(1 - q) * dy}px)`; };
const askLine = (parent, color, top = 650) => el(parent, `left:0;top:${top}px;width:1280px;text-align:center;font:800 34px/56px ${SANS};color:${color}`, ASK);

// Màn chốt dùng chung: bốn hình cao bằng nhau xếp 2×2, kèm lời mời đoán.
const board = (s, pending, { bg, card = CREAM, ink = INK, ask = GOLD, radius = 16, tilt = 0, border = "none" }) => {
  const b = el(s, `left:0;top:0;width:1280px;height:720px;background:${bg};z-index:50`);
  const cells = F.items.map((it, k) => {
    const c = el(b, `left:${166 + (k % 2) * 482}px;top:${12 + Math.floor(k / 2) * 322}px;width:466px;height:310px;border-radius:${radius}px;overflow:hidden;background:${card};box-shadow:0 14px 28px rgba(0,0,0,.32)`);
    const m = media(c, "left:0;top:0;width:466px;height:260px", it, pending);
    el(c, `left:0;top:260px;width:466px;height:50px;text-align:center;font:800 30px/48px ${SERIF};color:${ink};white-space:nowrap`, it.idiom);
    el(c, `left:0;top:0;width:466px;height:310px;border:${border};border-radius:${radius}px`);
    return { c, m, k };
  });
  const q = askLine(b, ask);
  return (t) => {
    if (!show(b, t >= F.card)) return;
    b.style.opacity = out(seg(t, F.card, F.card + 0.35));
    cells.forEach(({ c, m, k }) => { const a = F.card + 0.1 + k * 0.18, p = back(seg(t, a, a + 0.5)); c.style.transform = `scale(${0.6 + 0.4 * p}) rotate(${(k % 2 ? 1 : -1) * tilt}deg)`; c.style.opacity = seg(t, a, a + 0.2); m.at(t - F.card); });
    q.style.opacity = out(seg(t, F.card + 1.1, F.card + 1.6));
  };
};

const TEMPLATES = [
  { id: 1, name: "Cận cảnh",
    build(s, pending) {
      s.style.background = PAPER;
      const pages = F.items.map((it, k) => {
        const page = el(s, `left:0;top:0;width:1280px;height:720px;background:${PAPER}`);
        const m = media(page, "left:106px;top:0;width:1068px;height:596px", it, pending);
        m.box.style.webkitMaskImage = "linear-gradient(90deg,transparent,#000 7%,#000 93%,transparent)";
        const n = nameLine(band(page, 596, 118), `position:static;font:800 62px/1.25 ${SERIF};color:${INK}`, it);
        return { page, m, n, it, k };
      });
      const end = board(s, pending, { bg: "#14324A" });
      return (t) => {
        pages.forEach(({ page, m, n, it, k }) => {
          if (!show(page, t >= it.at && t < nextAt(k) + 0.4)) return;
          page.style.opacity = k ? out(seg(t, it.at, it.at + 0.4)) : 1;
          m.at(t - it.at); m.im.style.transform = `scale(${1 + 0.05 * seg(t, it.at, nextAt(k) + 0.4)})`;
          rise(n.e, t, it); n.say(t);
        });
        end(t);
      };
    } },

  { id: 2, name: "Bốn ô phóng to",
    build(s, pending) {
      s.style.background = "#2E2118";
      const slot = (k) => [92 + (k % 2) * 556, 14 + Math.floor(k / 2) * 313, 540, 301], full = [106, 0, 1068, 596];
      const cells = F.items.map((it, k) => {
        const c = el(s, "overflow:hidden;border-radius:14px;box-shadow:0 12px 26px rgba(0,0,0,.4);background:" + PAPER);
        const m = media(c, "left:0;top:0;width:100%;height:100%", it, pending);
        const tag = el(c, `left:0;bottom:0;width:100%;height:46px;text-align:center;font:800 27px/44px ${SERIF};color:${INK};background:rgba(255,250,240,.94);white-space:nowrap`, it.idiom);
        const n = nameLine(band(s, 600, 116), `position:static;font:800 60px/1.25 ${SERIF};color:${CREAM}`, it);
        return { c, m, tag, n, it, k };
      });
      const q = askLine(s, GOLD);
      const grown = (t, it, k) => io(seg(t, it.at + 0.15, it.at + 0.75)) * (1 - io(seg(t, nextAt(k) - 0.6, nextAt(k) - 0.02)));
      return (t) => {
        const most = Math.max(...cells.map(({ it, k }) => grown(t, it, k)));
        cells.forEach(({ c, m, tag, n, it, k }) => {
          const g = grown(t, it, k), r = slot(k).map((v, i) => lerp(v, full[i], g)), seen = seg(t, it.at, it.at + 0.5);
          Object.assign(c.style, { left: r[0] + "px", top: r[1] + "px", width: r[2] + "px", height: r[3] + "px", zIndex: g > 0 ? 5 : 1 });
          c.style.filter = `blur(${14 * (1 - seen)}px) grayscale(${1 - seen}) brightness(${0.62 + 0.38 * seen})`;
          c.style.opacity = g > 0 ? 1 : 1 - most;
          m.at(t - it.at);
          tag.style.opacity = t >= nextAt(k) - 0.15 ? seg(t, nextAt(k) - 0.15, nextAt(k) + 0.1) : 0;
          n.e.style.opacity = seg(g, 0.8, 1); n.e.parentNode.style.zIndex = 6; n.say(t, GOLD, INK);
        });
        q.style.opacity = out(seg(t, F.card + 0.5, F.card + 1.1));
      };
    } },

  { id: 3, name: "Sổ phác thảo",
    build(s, pending) {
      s.style.background = "radial-gradient(circle at 50% 40%, #8A6342, #4A3020)";
      const book = el(s, "left:40px;top:24px;width:1200px;height:600px;perspective:2400px;filter:drop-shadow(0 22px 30px rgba(0,0,0,.45))");
      const paper = (parent, css, side) => el(parent, `${css};width:600px;height:600px;overflow:hidden;border-radius:${side ? "0 14px 14px 0" : "14px 0 0 14px"};background:linear-gradient(${side ? 90 : 270}deg,#E2D5BC 0,#FBF5E8 9%,#FBF5E8 100%)`);
      const pair = (page, ks) => ks.map((k, i) => {                          // màn chốt: mỗi trang hai tranh, cao bằng nhau
        const m = media(page, `left:90px;top:${20 + i * 290}px;width:420px;height:234px`, F.items[k], pending);
        el(page, `left:0;top:${258 + i * 290}px;width:600px;text-align:center;font:800 31px/40px ${SERIF};color:${INK};white-space:nowrap`, F.items[k].idiom);
        return (t) => m.at(t - F.card);
      });
      const left = (parent, css, k) => {
        const page = paper(parent, css, false);
        if (k === N) { const f = pair(page, [0, 1]); return { page, draw: (t) => f.forEach((g) => g(t)) }; }
        const m = media(page, "left:20px;top:138px;width:560px;height:313px", F.items[k], pending);
        return { page, draw: (t) => { m.at(t - F.items[k].at); m.im.style.transform = `scale(${1 + 0.05 * seg(t, F.items[k].at, nextAt(k) + 0.7)})`; } };
      };
      const right = (parent, css, k) => {
        const page = paper(parent, css, true);
        if (k === N) { const f = pair(page, [2, 3]); return { page, draw: (t) => f.forEach((g) => g(t)) }; }
        const n = nameLine(el(page, "left:40px;top:0;width:520px;height:600px;display:flex;justify-content:center;align-items:center"), `position:static;white-space:normal;text-align:center;font:italic 800 76px/1.3 ${SERIF};color:${INK}`, F.items[k]);
        return { page, draw: (t) => { n.e.style.opacity = seg(t, F.items[k].say - 0.3, F.items[k].say); n.say(t); } };
      };
      const all = [...Array(N + 1).keys()];
      const L = all.map((k) => left(book, "left:0;top:0", k)), R = all.map((k) => right(book, "left:600px;top:0", k));
      const sheets = all.map((k) => {
        if (!k) return null;
        const sheet = el(book, "left:600px;top:0;width:600px;height:600px;transform-origin:0 50%;transform-style:preserve-3d;z-index:5");
        const a = right(sheet, "left:0;top:0;backface-visibility:hidden", k - 1), b = left(sheet, "left:0;top:0;backface-visibility:hidden", k);
        b.page.style.transform = "rotateY(180deg)";
        return { sheet, a, b };
      });
      const q = askLine(s, GOLD);
      return (t) => {
        const k = current(t), at = k === N ? F.card : F.items[k].at, p = k ? seg(t, at, at + 0.7) : 1, turning = p < 1;
        all.forEach((i) => { if (show(L[i].page, i === (turning ? k - 1 : k))) L[i].draw(t); if (show(R[i].page, i === k)) R[i].draw(t); });
        sheets.forEach((x, i) => { if (!x || !show(x.sheet, turning && i === k)) return; x.sheet.style.transform = `rotateY(${-180 * io(p)}deg)`; x.a.draw(t); x.b.draw(t); });
        q.style.opacity = out(seg(t, F.card + 0.9, F.card + 1.5));
      };
    } },

  { id: 4, name: "Dây phơi tranh",
    build(s, pending) {
      s.style.background = "radial-gradient(circle at 50% 30%, #E9DAB9, #BFA47A)";
      const rope = (top) => el(s, `left:0;top:${top}px;width:1280px;height:6px;background:#6B4A2B;box-shadow:0 5px 8px rgba(0,0,0,.25)`);
      const main = rope(66), two = [rope(24), rope(334)];
      const shots = F.items.map((it, k) => {
        const p = el(s, "left:0;top:0;width:780px;height:530px;background:#FFFDF6;box-shadow:0 20px 34px rgba(70,45,15,.35);transform-origin:50% 0");
        const m = media(p, "left:16px;top:16px;width:748px;height:417px", it, pending);
        const n = nameLine(el(p, "left:0;top:433px;width:780px;height:97px;display:flex;justify-content:center;align-items:center"), `position:static;font:italic 800 56px/1.25 ${SERIF};color:${INK}`, it);
        [90, 654].forEach((x) => el(p, `left:${x}px;top:-30px;width:36px;height:74px;border-radius:8px;background:linear-gradient(90deg,#B9814A,#E0AE74 45%,#9C6A38)`));
        return { p, m, n, it, k };
      });
      const q = askLine(s, "#4A2B0F");
      return (t) => {
        const k = Math.min(current(t), N - 1), it = F.items[k];
        const cam = k ? k - 1 + io(seg(t, it.at, it.at + 0.8)) : 0, g = io(seg(t, F.card, F.card + 0.9));
        main.style.opacity = 1 - g; two.forEach((r) => (r.style.opacity = g));
        shots.forEach(({ p, m, n, it, k }) => {
          const u = t - it.at, swing = u > 0 && t < F.card ? 4 * Math.exp(-2.6 * u) * Math.sin(8 * u) : 0;
          const x = lerp(250 + (k - cam) * 980, (k % 2 ? 880 : 400) - 390, g), y = lerp(84, 42 + Math.floor(k / 2) * 310, g);
          p.style.transform = `translate(${x}px, ${y}px) scale(${lerp(1, 0.5, g)}) rotate(${(k % 2 ? 1.2 : -1.2) + swing}deg)`;
          m.at(t - it.at); n.e.style.opacity = Math.max(g, seg(t, it.say - 0.3, it.say)); n.say(t);
        });
        q.style.opacity = out(seg(t, F.card + 1, F.card + 1.6));
      };
    } },

  { id: 5, name: "Cuộn phim",
    build(s, pending) {
      s.style.background = "#1C1613";
      const film = el(s, "left:0;top:46px;width:1280px;height:552px;background:#080605");
      const holes = [14, 504].map((y) => el(film, `left:0;top:${y}px;width:1280px;height:34px;background:repeating-linear-gradient(90deg,#E9DFC9 0 28px,transparent 28px 55px)`));
      const frames = F.items.map((it, k) => ({ m: media(film, "left:0;top:62px;width:766px;height:428px;border-radius:10px", it, pending), it, k }));
      const names = F.items.map((it) => ({ n: nameLine(band(s, 604, 112), `position:static;font:800 60px/1.25 ${SERIF};color:${PAPER}`, it), it }));
      const end = board(s, pending, { bg: "#1C1613", card: "#080605", ink: PAPER, radius: 6, border: "5px solid #080605" });
      return (t) => {
        const k = Math.min(current(t), N - 1), it = F.items[k], cam = k ? k - 1 + io(seg(t, it.at, it.at + 0.75)) : 0;
        const dx = cam * 830 + (t - it.at) * 4;
        holes.forEach((h) => (h.style.backgroundPositionX = `${-dx}px`));
        frames.forEach(({ m, it, k }) => { m.box.style.left = `${257 + (k - cam) * 830}px`; m.box.style.filter = `brightness(${1 - 0.65 * clamp(Math.abs(k - cam))})`; m.at(t - it.at); });
        names.forEach(({ n }, i) => { if (!show(n.e.parentNode, i === k)) return; n.e.parentNode.style.display = "flex"; rise(n.e, t, F.items[i], 30); n.say(t, GOLD, INK); });
        end(t);
      };
    } },

  { id: 6, name: "Sân khấu kéo màn",
    build(s, pending) {
      s.style.background = "radial-gradient(circle at 50% 38%, #4A2A22, #150A09)";
      const pics = F.items.map((it, k) => { const m = media(s, "left:160px;top:36px;width:960px;height:535px;border:8px solid #D8B25A;box-sizing:content-box;margin:-8px;background:" + PAPER, it, pending); return { m, it, k }; });
      el(s, "left:0;top:582px;width:1280px;height:138px;background:linear-gradient(#6E4527,#2E1B0F)");
      const velvet = "repeating-linear-gradient(90deg,#5E0E17 0,#B22A36 38px,#7E1620 62px,#5E0E17 92px)";
      const curtains = [0, 620].map((x) => el(s, `left:${x}px;top:0;width:660px;height:590px;background:${velvet};box-shadow:0 0 30px rgba(0,0,0,.6);border-bottom:8px solid #D8B25A`));
      el(s, `left:0;top:0;width:1280px;height:22px;background:#4A0A12;border-bottom:6px solid #D8B25A`);
      const names = F.items.map((it) => { const holder = band(s, 598, 108); return { n: nameLine(holder, `position:static;font:800 58px/1.2 ${SERIF};color:#F8E3A3;padding:6px 38px 12px;background:#231208;border:3px solid #D8B25A;border-radius:12px`, it), holder }; });
      const end = board(s, pending, { bg: "#2A0F10", ink: INK, radius: 4, border: "5px solid #D8B25A" });
      return (t) => {
        const k = Math.min(current(t), N - 1), it = F.items[k];
        const open = io(seg(t, it.at + 0.1, it.at + 0.8)) * (1 - io(seg(t, nextAt(k) - 0.45, nextAt(k))));
        curtains[0].style.transform = `translateX(${-565 * open}px)`; curtains[1].style.transform = `translateX(${565 * open}px)`;
        pics.forEach(({ m, it, k: i }) => { if (!show(m.box, i === k)) return; m.at(t - it.at); m.im.style.transform = `scale(${1 + 0.05 * seg(t, it.at, nextAt(i))})`; });
        names.forEach(({ n, holder }, i) => { holder.style.display = i === k ? "flex" : "none"; if (i !== k) return; n.e.style.opacity = seg(t, F.items[i].say - 0.3, F.items[i].say) * (open > 0.2 ? 1 : 0); n.say(t, GOLD, INK); });
        end(t);
      };
    } },

  { id: 7, name: "Áp phích điện ảnh",
    build(s, pending) {
      s.style.background = "#000";
      const pages = F.items.map((it, k) => {
        const page = el(s, "left:0;top:0;width:1280px;height:720px;background:#000");
        const far = media(page, "left:0;top:0;width:1280px;height:590px", it, pending);
        far.im.style.filter = "blur(24px) brightness(.34) saturate(1.3)"; far.im.style.transform = "scale(1.15)";
        const m = media(page, "left:165px;top:30px;width:950px;height:530px;box-shadow:0 24px 60px rgba(0,0,0,.7)", it, pending);
        const n = nameLine(band(page, 590, 130), `position:static;font:900 66px/1.25 ${SERIF};color:#fff`, it);
        return { page, far, m, n, it, k };
      });
      const end = board(s, pending, { bg: "#000", card: "#000", ink: "#F2C14E", ask: "#fff", radius: 0 });
      return (t) => {
        pages.forEach(({ page, far, m, n, it, k }) => {
          if (!show(page, t >= it.at && t < nextAt(k))) return;
          page.style.opacity = Math.min(seg(t, it.at, it.at + 0.45), 1 - seg(t, nextAt(k) - 0.3, nextAt(k)));
          far.at(t - it.at); m.at(t - it.at); m.box.style.transform = `scale(${1 + 0.055 * seg(t, it.at, nextAt(k))})`;
          rise(n.e, t, it, 24); n.say(t, "transparent", "#F2C14E");
        });
        end(t);
      };
    } },

  { id: 8, name: "Loang mực",
    build(s, pending, after) {
      s.style.background = PAPER;
      const spots = [[330, 270, 0, 330], [730, 220, 0.16, 300], [590, 470, 0.3, 290], [150, 450, 0.4, 250], [940, 420, 0.46, 260], [480, 80, 0.52, 220], [990, 100, 0.58, 220], [100, 90, 0.62, 220], [790, 580, 0.64, 200], [300, 590, 0.66, 200]];
      const blob = (c, x, y, r, seed) => {
        c.beginPath();
        for (let i = 0; i <= 90; i++) { const a = (i / 90) * Math.PI * 2, q = r * (1 + 0.15 * Math.sin(a * 3 + seed) + 0.09 * Math.sin(a * 7 + seed * 2.3) + 0.05 * Math.sin(a * 17 + seed * 4.1)); c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
        c.fill();
        for (let j = 0; j < 4; j++) { const a = seed * 1.7 + j * 1.9, d = r * (1.32 + 0.07 * j); c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.022 + 0.008 * j), 0, Math.PI * 2); c.fill(); }
      };
      const pages = F.items.map((it, k) => {
        const page = el(s, "left:0;top:0;width:1280px;height:720px");
        const m = media(page, "left:0;top:0;width:10px;height:10px;opacity:0", it, pending);
        const cv = el(page, "position:absolute;left:106px;top:0;width:1068px;height:596px", "", "canvas"); cv.width = 1602; cv.height = 894;
        const n = nameLine(band(page, 596, 118), `position:static;font:italic 800 62px/1.25 ${SERIF};color:${INK};padding:0 12px`, it);
        const draw = (t) => {
          const c = cv.getContext("2d"); c.setTransform(1.5, 0, 0, 1.5, 0, 0); c.clearRect(0, 0, 1068, 596);
          const radius = ([, , delay, max]) => max * out(seg(t, it.at + delay, it.at + delay + 1.1));
          c.globalCompositeOperation = "source-over"; c.fillStyle = "#000";
          spots.forEach((p, i) => { const r = radius(p); if (r > 1) blob(c, p[0], p[1], r, i * 1.3 + k * 2.1); });
          c.globalCompositeOperation = "source-in"; c.drawImage(m.im, 0, 0, 1068, 596);
          c.globalCompositeOperation = "destination-over"; c.fillStyle = "rgba(92,62,32,.13)";
          spots.forEach((p, i) => { const r = radius(p); if (r > 1) blob(c, p[0], p[1], r * 1.07, i * 1.3 + k * 2.1); });
        };
        return { page, m, n, cv, it, k, draw };
      });
      after.push((t) => pages.forEach((p) => { if (p.page.style.display !== "none") p.draw(t); }));
      const end = board(s, pending, { bg: PAPER, ask: "#8A3B12", radius: 4, tilt: 1.1 });
      return (t) => {
        pages.forEach(({ page, m, n, cv, it, k }) => {
          if (!show(page, t >= it.at && t < nextAt(k) + 0.6)) return;
          cv.style.opacity = 1 - seg(t, nextAt(k), nextAt(k) + 0.5);
          page.style.zIndex = k + 1; m.at(t - it.at);
          n.e.parentNode.style.opacity = 1 - seg(t, nextAt(k), nextAt(k) + 0.25);
          n.e.style.clipPath = `inset(-10px ${100 - 100 * seg(t, it.say - 0.25, it.say + it.dur * 0.8)}% -10px 0)`;
        });
        end(t);
      };
    } },

  { id: 9, name: "Lật bài",
    build(s, pending) {
      s.style.background = "radial-gradient(circle at 50% 42%, #2F6F63, #123A33)";
      const cards = F.items.map((it, k) => {
        const c = el(s, "left:0;top:0;width:880px;height:600px");
        const flip = el(c, "left:0;top:0;width:880px;height:600px;transform-style:preserve-3d");
        const face = (css) => el(flip, "left:0;top:0;width:880px;height:600px;border-radius:30px;overflow:hidden;backface-visibility:hidden;box-shadow:0 26px 44px rgba(0,0,0,.4);" + css);
        const front = face("background:" + CREAM);
        const m = media(front, "left:14px;top:14px;width:852px;height:475px;border-radius:18px", it, pending);
        const n = nameLine(el(front, "left:0;top:489px;width:880px;height:111px;display:flex;justify-content:center;align-items:center"), `position:static;font:800 58px/1.25 ${SERIF};color:${INK}`, it);
        const rear = face("background:#C8553D;transform:rotateY(180deg)");
        el(rear, "left:28px;top:28px;width:824px;height:544px;border-radius:18px;border:8px solid #F4ECDD;box-sizing:border-box;background:repeating-linear-gradient(45deg,#C8553D 0 26px,#B84A34 26px 52px)");
        return { c, flip, m, n, it, k };
      });
      const q = askLine(s, GOLD);
      const lift = (t, it, k) => io(seg(t, it.at + 0.1, it.at + 0.8)) * (1 - io(seg(t, nextAt(k) - 0.6, nextAt(k) - 0.02)));
      return (t) => {
        const most = Math.max(...cards.map(({ it, k }) => lift(t, it, k)));
        cards.forEach(({ c, flip, m, n, it, k }) => {
          const g = lift(t, it, k), f = io(seg(t, it.at + 0.2, it.at + 0.85));
          const x = lerp(k % 2 ? 872 : 408, 640, g), y = lerp(164 + Math.floor(k / 2) * 312, 360, g);
          c.style.transform = `translate(${x - 440}px, ${y - 300}px) scale(${lerp(0.5, 1.1, g)})`;
          c.style.zIndex = g > 0 ? 5 : 1; c.style.filter = `brightness(${g > 0 ? 1 : 1 - 0.5 * most})`;
          flip.style.transform = `perspective(2200px) rotateY(${180 * (1 - f)}deg)`;
          m.at(t - it.at); n.say(t);
        });
        q.style.opacity = out(seg(t, F.card + 0.4, F.card + 1));
      };
    } },

  { id: 10, name: "Bốn dải tranh",
    build(s, pending) {
      s.style.background = "#231A14";
      const strips = F.items.map((it, k) => {
        const strip = el(s, "top:28px;height:560px;overflow:hidden;border-radius:14px;background:" + PAPER);
        const m = media(strip, "top:0;width:1004px;height:560px", it, pending);
        const n = nameLine(band(s, 600, 112), `position:static;font:800 62px/1.25 ${SERIF};color:${CREAM}`, it);
        return { strip, m, n, it, k };
      });
      const end = board(s, pending, { bg: "#231A14" });
      const wide = (t, k) => io(seg(t, F.items[k].at + (k ? 0 : 0.35), F.items[k].at + (k ? 0.7 : 1.05))) * (k + 1 < N ? 1 - io(seg(t, nextAt(k), nextAt(k) + 0.7)) : 1);
      return (t) => {
        const e = strips.map(({ k }) => wide(t, k)), rest = 1 - e.reduce((a, b) => a + b, 0);
        let x = 24;
        strips.forEach(({ strip, m, n, it, k }) => {
          const w = 68 + 936 * e[k] + 234 * rest;
          strip.style.left = x + "px"; strip.style.width = w + "px"; x += w + 8;
          m.box.style.left = (w - 1004) / 2 + "px"; m.at(t - it.at);
          const lit = Math.max(e[k], rest);
          strip.style.filter = `grayscale(${1 - lit}) brightness(${0.55 + 0.45 * lit})`;
          n.e.style.opacity = seg(e[k], 0.7, 1) * seg(t, it.say - 0.3, it.say); n.say(t, GOLD, INK);
        });
        end(t);
      };
    } },
];
