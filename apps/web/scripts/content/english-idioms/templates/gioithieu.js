// 10 phương án VIDEO GIỚI THIỆU BÀI (mở đầu bài học). Cùng một mạch: mở bài (số bài, chủ đề, 4 thành ngữ) → từng thành ngữ
// đánh số 1/4…4/4 (một tình huống lạ do nhân vật hỏi, rồi đọc tên, KHÔNG giải nghĩa) → khép: đủ bốn và ba việc sẽ làm trong bài.
// Chạy sau mobai.js (dùng chung el, seg, back, media, nameLine…). F do gioithieu.py ghi: {lesson, topic, vi, items[], card, end}.
const STEPS = ["Đoán nghĩa", "Xem 4 video", "Luyện tập"];
const TITLE = `Bài ${F.lesson}`, COUNT = `${N} thành ngữ`;
const abs = (parent, x, y, w, h, css = "", html = "") => el(parent, `left:${x}px;top:${y}px;width:${w}px;height:${h}px;${css}`, html);
const flex = (parent, x, y, w, h, css = "", html = "") => abs(parent, x, y, w, h, `display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;${css}`, html);
const line = (css, html) => `<p style="${css}">${html}</p>`;
const mv = (e, o) => Object.assign(e.style, o);
const vis = (e, p) => { e.style.opacity = p; e.style.visibility = p > 0.001 ? "visible" : "hidden"; };
const span = (t, a, b, d = 0.35) => Math.min(out(seg(t, a, a + d)), 1 - out(seg(t, b - d, b)));
const F0 = F.items[0].at;
const asking = (t, it, k) => span(t, it.qsay - 0.3, nextAt(k));
const named = (t, it) => seg(t, it.say - 0.3, it.say + 0.1);
const avatar = (parent, x, y, d, it, ring = CREAM) => {
  const a = abs(parent, x, y, d, d, `border-radius:50%;overflow:hidden;border:6px solid ${ring};box-shadow:0 10px 22px rgba(0,0,0,.3);background:#d9c7ad`);
  const im = el(a, "left:0;top:0;width:100%;height:100%", "", "img"); im.src = DIR + it.avatar; return a;
};
const question = (parent, x, y, w, h, it, { bg = CREAM, ink = INK, sub = "#6B5A49", size = 32, radius = 28, align = "center", extra = "" } = {}) =>
  flex(parent, x, y, w, h, `background:${bg};border-radius:${radius}px;padding:0 26px;text-align:${align};box-shadow:0 12px 26px rgba(0,0,0,.25);${extra}`,
    line(`font:800 ${size}px/1.32 ${SANS};color:${ink};text-wrap:balance`, it.q) + line(`font:500 ${Math.round(size * 0.66)}px/1.4 ${SANS};color:${sub};margin-top:6px;text-wrap:balance`, it.qvi));
const steps = (parent, y, { bg = CREAM, ink = INK, num = "#C2412D" } = {}) => {
  const row = abs(parent, 0, y, 1280, 66, "display:flex;justify-content:center;gap:22px");
  const chips = STEPS.map((s, i) => el(row, `position:static;display:flex;align-items:center;gap:12px;padding:0 28px 0 12px;height:62px;border-radius:31px;background:${bg};font:700 27px/1 ${SANS};color:${ink};box-shadow:0 8px 18px rgba(0,0,0,.22);white-space:nowrap`,
    `<b style="display:inline-block;width:42px;height:42px;border-radius:50%;background:${num};color:#fff;text-align:center;font:800 23px/42px ${SANS}">${i + 1}</b>${s}`));
  return (t) => chips.forEach((c, i) => { const a = F.card + 1.2 + i * 0.55, p = back(seg(t, a, a + 0.45)); c.style.opacity = seg(t, a, a + 0.2); c.style.transform = `translateY(${(1 - p) * 30}px)`; });
};
const titleBlock = (parent, x, y, w, h, { c1 = INK, c2 = INK, c3 = "#6B5A49", big = 132, align = "center" } = {}) =>
  flex(parent, x, y, w, h, `align-items:${align === "left" ? "flex-start" : "center"};text-align:${align}`,
    line(`font:700 ${Math.round(big * 0.3)}px/1.3 ${SANS};color:${c3}`, `${TITLE}, ${COUNT}`) +
    line(`font:900 ${big}px/1.12 ${SERIF};color:${c1};white-space:nowrap`, F.topic) +
    line(`font:700 ${Math.round(big * 0.29)}px/1.4 ${SANS};color:${c2};margin-top:8px;text-wrap:balance`, F.vi));
const dots = (parent, y, { on = GOLD, off = "rgba(255,255,255,.25)", ink = INK, offInk = "#fff", d = 62, gap = 26, x = 640 } = {}) => {
  const w = N * d + (N - 1) * gap;
  const list = F.items.map((_, k) => abs(parent, x - w / 2 + k * (d + gap), y, d, d, `border-radius:50%;text-align:center;font:800 ${d * 0.46}px/${d}px ${SANS}`, String(k + 1)));
  return (t) => list.forEach((e, k) => {
    const a = 0.9 + k * 0.28, hot = current(t) === k && t >= F0, done = t >= F.items[k].say;
    mv(e, { background: hot || done ? on : off, color: hot || done ? ink : offInk, opacity: seg(t, a, a + 0.25), transform: `scale(${back(seg(t, a, a + 0.4)) * (hot ? 1.16 : 1)})` });
  });
};
// Bốn hình cùng cỡ cho màn khép.
const cards = (parent, pending, spots, { card = CREAM, ink = INK, label = 52, font = 28, radius = 14, num = "#C2412D" } = {}) => F.items.map((it, k) => {
  const [x, y, w, h] = spots[k];
  const c = abs(parent, x, y, w, h, `border-radius:${radius}px;overflow:hidden;background:${card};box-shadow:0 14px 28px rgba(0,0,0,.3)`);
  const m = media(c, `left:0;top:0;width:${w}px;height:${h - label}px`, it, pending);
  if (label) abs(c, 0, h - label, w, label, `text-align:center;font:800 ${font}px/${label - 4}px ${SERIF};color:${ink};white-space:nowrap`, it.idiom);
  abs(c, 10, 10, 46, 46, `border-radius:50%;background:${num};color:#fff;text-align:center;font:800 24px/46px ${SANS}`, String(k + 1));
  return { c, m };
});
const deal = (list, t) => list.forEach(({ c, m }, k) => { const a = F.card + 0.15 + k * 0.17, p = back(seg(t, a, a + 0.5)); c.style.transform = `scale(${0.65 + 0.35 * p})`; c.style.opacity = seg(t, a, a + 0.2); m.at(Math.max(0, t - F.card)); });
const grid = [[170, 22, 460, 288], [650, 22, 460, 288], [170, 324, 460, 288], [650, 324, 460, 288]];
const endScreen = (s, pending, bg, opt = {}, stepOpt = {}) => {
  const b = abs(s, 0, 0, 1280, 720, `background:${bg};z-index:60`);
  const list = cards(b, pending, grid, opt), st = steps(b, 634, stepOpt);
  return (t) => { if (!show(b, t >= F.card)) return; b.style.opacity = out(seg(t, F.card, F.card + 0.35)); deal(list, t); st(t); };
};
const push = (m, u, len, z = 0.07) => (m.im.style.transform = `scale(${1 + z * clamp(u / len)})`);

const GT = [
  { id: 1, name: "Người dẫn chuyện",
    build(s, pending) {
      s.style.background = "radial-gradient(ellipse at 50% 35%, #1B8A7E 0%, #0C5A53 70%, #083F3A 100%)";
      const slots = F.items.map((it, k) => {
        const c = abs(s, 40 + k * 206, 18, 190, 107, "border-radius:12px;overflow:hidden;background:rgba(255,255,255,.14);border:4px solid rgba(255,255,255,.3)");
        const q = abs(c, 0, 0, 182, 99, `text-align:center;font:900 46px/99px ${SERIF};color:#fff`, String(k + 1));
        const m = media(c, "left:0;top:0;width:182px;height:99px", it, pending);
        return { c, q, m, it, k };
      });
      const corner = flex(s, 874, 18, 366, 107, "align-items:flex-end;text-align:right", line(`font:900 36px/1.2 ${SERIF};color:#fff`, `${TITLE}: ${F.topic}`) + line(`font:600 21px/1.4 ${SANS};color:#B8E6DD`, F.vi));
      const parts = F.items.map((it, k) => {
        const g = abs(s, 0, 0, 1280, 720);
        const frame = abs(g, 40, 146, 836, 482, "border-radius:20px;overflow:hidden;border:8px solid #FFFAF0;box-shadow:0 22px 36px rgba(0,0,0,.35)");
        const m = media(frame, "left:0;top:0;width:820px;height:466px", it, pending);
        const av = avatar(g, 968, 150, 184, it);
        const q = question(g, 896, 362, 344, 266, it, { size: 31 });
        const tail = abs(g, 1040, 340, 0, 0, `border-left:20px solid transparent;border-right:20px solid transparent;border-bottom:26px solid ${CREAM}`);
        const n = nameLine(band(g, 636, 82), `position:static;font:800 52px/1.3 ${SERIF};color:#fff`, it);
        const num = abs(g, 40, 650, 130, 54, `border-radius:27px;background:${GOLD};text-align:center;font:800 28px/54px ${SANS};color:${INK}`, `${k + 1}/${N}`);
        return { g, frame, m, av, q, tail, n, num, it, k };
      });
      const intro = abs(s, 0, 0, 1280, 720, "background:radial-gradient(ellipse at 50% 35%, #1B8A7E 0%, #0C5A53 70%, #083F3A 100%);z-index:20");
      const host = avatar(intro, 96, 150, 360, F.items[0]);
      const tb = titleBlock(intro, 500, 120, 720, 330, { c1: "#fff", c2: GOLD, c3: "#B8E6DD", big: 150, align: "left" });
      const dt = dots(intro, 530, { x: 860, d: 74, gap: 34 });
      const end = endScreen(s, pending, "#083F3A");
      return (t) => {
        if (show(intro, t < F0 + 0.45)) { intro.style.opacity = 1 - out(seg(t, F0, F0 + 0.45)); host.style.transform = `scale(${back(seg(t, 0.15, 0.75))})`; mv(tb, { opacity: seg(t, 0.35, 0.8), transform: `translateX(${(1 - out(seg(t, 0.35, 0.95))) * 60}px)` }); dt(t); }
        corner.style.opacity = seg(t, F0, F0 + 0.4);
        slots.forEach(({ c, q, m, it, k }) => { const on = t >= it.say; vis(m.box, out(seg(t, it.say, it.say + 0.4))); q.style.opacity = on ? 0 : 1; m.at(t - it.at); mv(c, { borderColor: current(t) === k ? GOLD : "rgba(255,255,255,.3)", transform: `scale(${current(t) === k ? 1.07 : 1})` }); });
        parts.forEach(({ g, frame, m, av, q, tail, n, num, it, k }) => {
          if (!show(g, t >= it.at - 0.05 && t < nextAt(k) + 0.4)) return;
          g.style.opacity = out(seg(t, it.at, it.at + 0.35));
          m.at(t - it.at); push(m, t - it.at, it.len); frame.style.transform = `translateX(${(1 - out(seg(t, it.at, it.at + 0.5))) * -50}px)`;
          av.style.transform = `scale(${back(seg(t, it.at + 0.25, it.at + 0.75))})`;
          const p = back(seg(t, it.qsay - 0.25, it.qsay + 0.2)); mv(q, { opacity: seg(t, it.qsay - 0.25, it.qsay), transform: `scale(${0.7 + 0.3 * p})`, transformOrigin: "50% 0" }); tail.style.opacity = q.style.opacity;
          rise(n.e, t, it, 40); n.say(t); num.style.opacity = named(t, it);
        });
        end(t);
      };
    } },

  { id: 2, name: "Ngôi nhà bốn phòng",
    build(s, pending) {
      s.style.background = "linear-gradient(#8FD0F5 0%, #D8F0FF 72%, #8CC56B 72%, #6FAE55 100%)";
      const world = abs(s, 0, 0, 1280, 720, "transform-origin:0 0");
      const tb = flex(world, 0, 4, 1280, 110, "flex-direction:row;gap:26px;align-items:center", line(`font:900 66px/1.2 ${SERIF};color:#17324A;white-space:nowrap`, `${TITLE}: ${F.topic}`) + line(`font:700 30px/1.3 ${SANS};color:#C2412D;white-space:nowrap`, COUNT));
      abs(world, 960, 138, 54, 90, "background:#8E4B35");
      abs(world, 186, 102, 908, 134, "background:#C2553D;clip-path:polygon(50% 0,100% 100%,0 100%)");
      abs(world, 206, 232, 868, 480, "background:#FBEBCB;box-shadow:0 18px 30px rgba(0,0,0,.25)");
      flex(world, 440, 168, 400, 50, "", line(`font:700 24px/1.4 ${SANS};color:#fff;white-space:nowrap`, F.vi));
      const spot = (k) => [226 + (k % 2) * 418, 248 + Math.floor(k / 2) * 230, 410, 218];
      const rooms = F.items.map((it, k) => {
        const [x, y, w, h] = spot(k);
        const c = abs(world, x, y, w, h, "overflow:hidden;background:#2C3350;border:6px solid #7A4B2A;border-radius:6px");
        const m = media(c, `left:0;top:0;width:${w - 12}px;height:${h - 12}px`, it, pending);
        const num = abs(c, 0, 0, w - 12, h - 12, `text-align:center;font:900 96px/${h - 12}px ${SERIF};color:#F5D58A`, String(k + 1));
        const tag = abs(c, 0, h - 52, w - 12, 40, `background:rgba(255,250,240,.95);text-align:center;font:800 24px/38px ${SERIF};color:${INK};white-space:nowrap`, it.idiom);
        return { c, m, num, tag, it, k, x, y, w, h };
      });
      const over = F.items.map((it, k) => {
        const g = abs(s, 0, 0, 1280, 720);
        const av = avatar(g, 44, 552, 132, it);
        const q = question(g, 200, 566, 1030, 122, it, { size: 33, radius: 34 });
        const n = nameLine(band(g, 14, 92), `position:static;font:800 50px/1.35 ${SERIF};color:#fff;background:#17324A;border-radius:46px;padding:0 40px`, it);
        const num = abs(g, 44, 34, 120, 54, `border-radius:27px;background:${GOLD};text-align:center;font:800 28px/54px ${SANS};color:${INK}`, `${k + 1}/${N}`);
        return { g, av, q, n, num, it, k };
      });
      const st = steps(s, 12, {});
      const cam = (k) => { if (k < 0) return [1, 0, 0]; const r = rooms[k], z = 2.5; return [z, 640 - (r.x + r.w / 2) * z, 326 - (r.y + r.h / 2) * z]; };
      return (t) => {
        const moves = [[0, -1], ...F.items.map((it, k) => [it.at, k]), [F.card, -1]];
        let i = 0; while (i + 1 < moves.length && t >= moves[i + 1][0]) i++;
        const a = cam(moves[Math.max(0, i - 1)][1]), b = cam(moves[i][1]), p = io(seg(t, moves[i][0], moves[i][0] + 0.95));
        world.style.transform = `translate(${lerp(a[1], b[1], p)}px, ${lerp(a[2], b[2], p)}px) scale(${lerp(a[0], b[0], p)})`;
        tb.style.opacity = Math.min(seg(t, 0.2, 0.7), 1 - seg(t, F.card + 0.7, F.card + 1.1));
        rooms.forEach(({ c, m, num, tag, it, k }) => {
          const lit = out(seg(t, it.at + 0.5, it.at + 1.0));
          vis(m.box, lit); num.style.opacity = 1 - lit; m.at(Math.max(0, t - it.at));
          tag.style.opacity = t >= F.card ? out(seg(t, F.card + 0.4 + k * 0.15, F.card + 0.8 + k * 0.15)) : 0;
          if (t < F0) c.style.transform = `scale(${back(seg(t, 0.8 + k * 0.28, 1.25 + k * 0.28))})`; else c.style.transform = "none";
        });
        over.forEach(({ g, av, q, n, num, it, k }) => {
          if (!show(g, t >= it.at + 0.4 && t < nextAt(k))) return;
          g.style.opacity = span(t, it.at + 0.5, nextAt(k), 0.3);
          const pa = back(seg(t, it.qsay - 0.3, it.qsay + 0.15)); av.style.transform = `scale(${pa})`; mv(q, { opacity: seg(t, it.qsay - 0.2, it.qsay + 0.05), transform: `translateX(${(1 - pa) * 40}px)` });
          rise(n.e, t, it, -40); n.say(t); num.style.opacity = named(t, it);
        });
        world.style.marginTop = t >= F.card ? `${out(seg(t, F.card, F.card + 0.8)) * 6}px` : "0";
        st(t);
      };
    } },

  { id: 3, name: "Lật mở bốn ô",
    build(s, pending) {
      s.style.background = "#151A2D";
      const colors = ["#E4572E", "#17BEBB", "#F2B134", "#7B5EA7"];
      const spot = (k) => [18 + (k % 2) * 628, 12 + Math.floor(k / 2) * 312, 616, 304];
      const tiles = F.items.map((it, k) => {
        const c = abs(s, ...spot(k), "overflow:hidden;border-radius:18px");
        const m = media(c, "left:0;top:0;width:100%;height:100%", it, pending);
        const back_ = flex(c, 0, 0, 0, 0, `background:${colors[k % 4]};width:100%;height:100%`, line(`font:900 190px/1.1 ${SERIF};color:#fff`, String(k + 1)));
        const tag = abs(c, 0, 0, 0, 0, `left:0;top:auto;bottom:0;width:100%;height:56px;background:rgba(255,250,240,.95);text-align:center;font:800 32px/52px ${SERIF};color:${INK};white-space:nowrap`, it.idiom);
        return { c, m, back_, tag, it, k };
      });
      const over = F.items.map((it, k) => {
        const g = abs(s, 0, 0, 1280, 720, "z-index:30");
        abs(g, 0, 420, 1280, 300, "background:linear-gradient(transparent, rgba(10,12,22,.86))");
        const av = avatar(g, 42, 500, 124, it);
        const q = question(g, 188, 506, 1050, 112, it, { size: 31, radius: 30 });
        const n = nameLine(band(g, 628, 86), `position:static;font:800 56px/1.3 ${SERIF};color:#fff`, it);
        const num = abs(g, 30, 28, 120, 54, `border-radius:27px;background:${colors[k % 4]};text-align:center;font:800 28px/54px ${SANS};color:#fff`, `${k + 1}/${N}`);
        return { g, av, q, n, num, it, k };
      });
      const intro = flex(s, 190, 168, 900, 384, `background:#FFFAF0;border-radius:30px;box-shadow:0 30px 60px rgba(0,0,0,.5);z-index:40`);
      titleBlock(intro, 0, 30, 900, 320, { big: 140, c2: "#C2412D" });
      const st = steps(s, 642, { bg: "#FFFAF0" });
      s.lastChild.style.zIndex = 50;
      return (t) => {
        vis(intro, span(t, 0.9, F0 + 0.1, 0.4)); intro.style.transform = `scale(${0.8 + 0.2 * back(seg(t, 0.9, 1.4))})`;
        tiles.forEach(({ c, m, back_, tag, it, k }) => {
          const flip = seg(t, it.at + 0.1, it.at + 0.65), grow = io(seg(t, it.at + 0.45, it.at + 1.2)) * (1 - io(seg(t, nextAt(k) - 0.55, nextAt(k) + 0.05)));
          const a = spot(k), z = [0, 0, 1280, 720];
          mv(c, { left: lerp(a[0], z[0], grow) + "px", top: lerp(a[1], z[1], grow) + "px", width: lerp(a[2], z[2], grow) + "px", height: lerp(a[3], z[3], grow) + "px", zIndex: grow > 0.01 ? 20 : 1, borderRadius: 18 * (1 - grow) + "px",
            transform: `scaleX(${flip > 0 && flip < 1 ? Math.abs(Math.cos(flip * Math.PI)) : 1}) scale(${back(seg(t, 0.1 + k * 0.17, 0.6 + k * 0.17))})` });
          vis(back_, flip < 0.5 ? 1 : 0); m.at(Math.max(0, t - it.at)); push(m, t - it.at, it.len, 0.05);
          tag.style.opacity = t >= nextAt(k) - 0.2 ? out(seg(t, nextAt(k) - 0.2, nextAt(k) + 0.2)) : 0;
        });
        over.forEach(({ g, av, q, n, num, it, k }) => {
          if (!show(g, t >= it.at + 0.9 && t < nextAt(k) - 0.4)) return;
          g.style.opacity = span(t, it.at + 0.9, nextAt(k) - 0.4, 0.28);
          const pa = back(seg(t, it.qsay - 0.2, it.qsay + 0.25)); av.style.transform = `scale(${pa})`; mv(q, { opacity: seg(t, it.qsay - 0.15, it.qsay + 0.1), transform: `translateY(${(1 - pa) * 30}px)` });
          rise(n.e, t, it, 40); n.say(t); num.style.opacity = named(t, it);
        });
        st(t);
      };
    } },

  { id: 4, name: "Mục lục tạp chí",
    build(s, pending) {
      s.style.background = "#F6F0E4";
      const left = abs(s, 0, 0, 440, 720);
      abs(left, 44, 34, 360, 76, `font:900 58px/76px ${SERIF};color:#B5331F`, TITLE);
      abs(left, 44, 110, 370, 96, `font:900 72px/96px ${SERIF};color:${INK};white-space:nowrap`, F.topic);
      abs(left, 46, 208, 360, 40, `font:600 22px/40px ${SANS};color:#6B5A49;white-space:nowrap`, F.vi);
      abs(left, 44, 262, 360, 4, `background:${INK}`);
      const rows = F.items.map((it, k) => {
        const r = abs(left, 28, 282 + k * 88, 392, 76, "border-radius:14px");
        abs(r, 14, 0, 50, 76, `font:900 44px/74px ${SERIF};color:#B5331F`, String(k + 1));
        const hid = abs(r, 72, 36, 270, 4, "background:repeating-linear-gradient(90deg,#B9A88E 0 14px,transparent 14px 24px)");
        const n = abs(r, 72, 0, 314, 76, `font:800 ${it.idiom.length > 18 ? 25 : 30}px/76px ${SERIF};color:${INK};white-space:nowrap`, it.idiom);
        return { r, hid, n, it, k };
      });
      abs(left, 44, 650, 360, 40, `font:700 22px/40px ${SANS};color:#6B5A49`, `${COUNT} trong bài này`);
      const intro = abs(s, 452, 0, 828, 720);
      const mosaic = cards(intro, pending, [[0, 30, 396, 320], [410, 30, 396, 320], [0, 368, 396, 320], [410, 368, 396, 320]], { label: 0 });
      const pages = F.items.map((it, k) => {
        const g = abs(s, 452, 0, 828, 720);
        const f = abs(g, 0, 30, 804, 660, "overflow:hidden;border-radius:6px;box-shadow:0 18px 34px rgba(60,40,20,.28)");
        const m = media(f, "left:0;top:0;width:804px;height:660px", it, pending);
        const av = avatar(g, 24, 420, 112, it, "#fff");
        const q = question(g, 24, 544, 756, 124, it, { size: 30, radius: 6, extra: "border-left:10px solid #B5331F" });
        return { g, f, m, av, q, it, k };
      });
      const fin = abs(s, 452, 0, 828, 720, "background:#F6F0E4;z-index:30");
      const list = cards(fin, pending, [[0, 30, 396, 290], [410, 30, 396, 290], [0, 336, 396, 290], [410, 336, 396, 290]], { label: 0 });
      const stp = steps(s, 642, { bg: "#fff" }); const row = s.lastChild; mv(row, { left: "452px", width: "828px", zIndex: 40, gap: "12px" });
      [...row.children].forEach((c) => mv(c, { fontSize: "22px", padding: "0 18px 0 8px" }));
      return (t) => {
        left.style.opacity = seg(t, 0.1, 0.6);
        if (show(intro, t < F0 + 0.4)) { intro.style.opacity = 1 - out(seg(t, F0, F0 + 0.4)); mosaic.forEach(({ c, m }, k) => { const a = 0.5 + k * 0.28; mv(c, { opacity: seg(t, a, a + 0.25), transform: `scale(${0.7 + 0.3 * back(seg(t, a, a + 0.45))})` }); m.at(0); }); }
        rows.forEach(({ r, hid, n, it, k }) => { const hot = current(t) === k && t >= F0; r.style.background = hot ? "#FFE3A3" : "transparent"; vis(n, named(t, it)); hid.style.opacity = t >= it.say - 0.3 ? 0 : 1; r.style.transform = `translateX(${hot ? 10 : 0}px)`; });
        pages.forEach(({ g, f, m, av, q, it, k }) => {
          if (!show(g, t >= it.at && t < nextAt(k) + 0.45)) return;
          const p = io(seg(t, it.at, it.at + 0.55)); g.style.opacity = 1; f.style.clipPath = `inset(0 ${(1 - p) * 100}% 0 0)`;
          m.at(t - it.at); push(m, t - it.at, it.len);
          const pa = back(seg(t, it.qsay - 0.25, it.qsay + 0.2)); av.style.transform = `scale(${pa})`; mv(q, { opacity: seg(t, it.qsay - 0.2, it.qsay + 0.05), transform: `translateY(${(1 - pa) * 30}px)` });
        });
        if (show(fin, t >= F.card)) { fin.style.opacity = out(seg(t, F.card, F.card + 0.35)); deal(list, t); }
        stp(t);
      };
    } },

  { id: 5, name: "Đoạn giới thiệu phim",
    build(s, pending) {
      s.style.background = "#000";
      const intro = abs(s, 0, 0, 1280, 720, "background:radial-gradient(ellipse at 50% 50%, #3A1E10 0%, #000 72%)");
      const tb = titleBlock(intro, 0, 130, 1280, 380, { c1: "#F2C14E", c2: "#fff", c3: "#E8DCC0", big: 190 });
      const dt = dots(intro, 560, { on: "#F2C14E", d: 66 });
      const shots = F.items.map((it, k) => {
        const g = abs(s, 0, 0, 1280, 720, "background:#000");
        const f = abs(g, 0, 76, 1280, 536, "overflow:hidden");
        const m = media(f, "left:0;top:0;width:1280px;height:536px", it, pending);
        const av = avatar(g, 34, 468, 124, it, "#F2C14E");
        const q = flex(g, 0, 616, 1280, 104, "", line(`font:700 31px/1.35 ${SANS};color:#fff`, it.q) + line(`font:500 21px/1.4 ${SANS};color:#C9C9C9`, it.qvi));
        const n = nameLine(band(g, 0, 78), `position:static;font:900 48px/1.3 ${SERIF};color:#F2C14E`, it);
        const numeral = flex(g, 0, 0, 1280, 720, "background:#000", line(`font:900 380px/1 ${SERIF};color:#F2C14E`, String(k + 1)) + line(`font:700 30px/1.4 ${SANS};color:#fff`, `trong ${COUNT}`));
        return { g, m, av, q, n, numeral, it, k };
      });
      const fin = abs(s, 0, 0, 1280, 720, "background:#000;z-index:30");
      const posters = F.items.map((it, k) => {
        const c = abs(fin, 30 + k * 310, 40, 290, 530, "overflow:hidden;border:3px solid #F2C14E;background:#111");
        const m = media(c, "left:0;top:0;width:284px;height:380px", it, pending);
        flex(c, 0, 380, 284, 144, "padding:0 12px", line(`font:900 62px/1 ${SERIF};color:#F2C14E`, String(k + 1)) + line(`font:800 27px/1.3 ${SERIF};color:#fff;margin-top:8px;text-wrap:balance`, it.idiom));
        return { c, m };
      });
      const st = steps(fin, 616, { bg: "#F2C14E", num: "#000" });
      return (t) => {
        if (show(intro, t < F0)) { mv(tb, { opacity: seg(t, 0.2, 0.9), transform: `scale(${1.18 - 0.18 * out(seg(t, 0.2, 2.2))})` }); dt(t); }
        shots.forEach(({ g, m, av, q, n, numeral, it, k }) => {
          if (!show(g, t >= it.at && t < nextAt(k))) return;
          vis(numeral, 1 - out(seg(t, it.at + 0.55, it.at + 0.85))); numeral.firstChild.style.transform = `scale(${1.5 - 0.5 * out(seg(t, it.at, it.at + 0.5))})`;
          m.at(t - it.at); push(m, t - it.at, it.len, 0.1);
          av.style.transform = `scale(${back(seg(t, it.qsay - 0.3, it.qsay + 0.15))})`; q.style.opacity = seg(t, it.qsay - 0.15, it.qsay + 0.1);
          const p = out(seg(t, it.say - 0.25, it.say + 0.1)); mv(n.e, { opacity: p, transform: `scale(${1.6 - 0.6 * p})` }); n.say(t, "#F2C14E", "#000");
        });
        if (show(fin, t >= F.card)) { posters.forEach(({ c, m }, k) => { const p = out(seg(t, F.card + k * 0.2, F.card + 0.6 + k * 0.2)); mv(c, { opacity: p, transform: `translateY(${(1 - p) * (k % 2 ? -120 : 120)}px)` }); m.at(t - F.card); }); st(t); }
      };
    } },

  { id: 6, name: "Ảnh thả lên bàn",
    build(s, pending) {
      s.style.background = "repeating-linear-gradient(0deg, rgba(0,0,0,.07) 0 3px, transparent 3px 96px), linear-gradient(100deg, #A9744A, #8B5A36 55%, #A06D45)";
      const note = abs(s, 330, 150, 620, 400, "background:#FFF3A8;box-shadow:0 22px 34px rgba(0,0,0,.35)");
      titleBlock(note, 0, 30, 620, 300, { big: 128, c2: "#B5331F" });
      const nd = dots(note, 316, { x: 310, d: 54, on: "#B5331F", ink: "#fff", off: "rgba(0,0,0,.14)", offInk: INK });
      const rest = [[34, 36, -5], [334, 62, 3], [650, 34, -3], [950, 66, 5]];
      const photos = F.items.map((it, k) => {
        const p = abs(s, 0, 0, 760, 536, "background:#fff;box-shadow:0 26px 40px rgba(0,0,0,.4);transform-origin:0 0");
        const m = media(p, "left:18px;top:18px;width:724px;height:420px", it, pending);
        const n = nameLine(abs(p, 0, 446, 760, 82, "display:flex;justify-content:center;align-items:center"), `position:static;font:800 50px/1.3 ${SERIF};color:${INK}`, it);
        abs(p, 300, -22, 160, 44, "background:rgba(255,226,130,.85);transform:rotate(-3deg)");
        return { p, m, n, it, k };
      });
      const side = F.items.map((it, k) => {
        const g = abs(s, 0, 0, 1280, 720, "z-index:20");
        const av = avatar(g, 1048, 120, 170, it, "#fff");
        const q = question(g, 868, 320, 380, 270, it, { bg: "#FFF3A8", radius: 4, size: 32, extra: "transform:rotate(2deg)" });
        const num = abs(g, 1000, 616, 130, 56, `border-radius:28px;background:#fff;text-align:center;font:800 28px/56px ${SANS};color:${INK}`, `${k + 1}/${N}`);
        return { g, av, q, num, it, k };
      });
      const st = steps(s, 596, { bg: "#FFF3A8", num: "#B5331F" });
      return (t) => {
        vis(note, 1 - out(seg(t, F0 - 0.1, F0 + 0.35))); note.style.transform = `rotate(-2deg) scale(${back(seg(t, 0.1, 0.7))})`; nd(t);
        const fin = io(seg(t, F.card, F.card + 0.8));
        photos.forEach(({ p, m, n, it, k }) => {
          if (!show(p, t >= it.at)) return;
          const drop = out(seg(t, it.at, it.at + 0.6)), away = io(seg(t, nextAt(k) - 0.15, nextAt(k) + 0.65));
          const big = [58, 92, 1, -1.5 + k], small = [rest[k][0], rest[k][1], 0.39, rest[k][2]];
          const mid = big.map((v, i) => lerp(v, small[i], away));
          // màn khép: bốn ảnh to dần thành lưới 2×2
          const g = [220 + (k % 2) * 456, 18 + Math.floor(k / 2) * 282, 0.505, k % 2 ? 1.5 : -1.5];
          const q = mid.map((v, i) => lerp(v, g[i], fin));
          mv(p, { left: q[0] + "px", top: lerp(-620, q[1], drop) + "px", transform: `rotate(${q[3] + (1 - drop) * 14}deg) scale(${q[2]})`, zIndex: current(t) === k ? 10 : 1 + k });
          m.at(t - it.at); n.say(t); n.e.style.opacity = named(t, it);
        });
        side.forEach(({ g, av, q, num, it, k }) => {
          if (!show(g, t >= it.at + 0.4 && t < nextAt(k) - 0.1)) return;
          g.style.opacity = span(t, it.at + 0.4, nextAt(k) - 0.1, 0.28);
          const pa = back(seg(t, it.qsay - 0.3, it.qsay + 0.15)); av.style.transform = `scale(${pa})`; mv(q, { opacity: seg(t, it.qsay - 0.2, it.qsay + 0.05), transform: `rotate(2deg) scale(${0.75 + 0.25 * pa})` }); num.style.opacity = named(t, it);
        });
        st(t);
      };
    } },

  { id: 7, name: "Danh sách phát",
    build(s, pending) {
      s.style.background = "#10141C";
      abs(s, 34, 18, 840, 62, `font:900 40px/62px ${SERIF};color:#fff;white-space:nowrap`, `${TITLE}: ${F.topic} <span style="font:600 23px ${SANS};color:#9DB0CC;margin-left:18px">${F.vi}</span>`);
      abs(s, 906, 18, 340, 62, `font:700 25px/62px ${SANS};color:#FFD166`, `Danh sách ${COUNT}`);
      const player = abs(s, 34, 92, 848, 477, "border-radius:16px;overflow:hidden;background:#000");
      const shots = F.items.map((it) => media(player, "left:0;top:0;width:848px;height:477px", it, pending));
      const intro = abs(player, 0, 0, 848, 477, "background:#1B2434");
      titleBlock(intro, 0, 50, 848, 380, { c1: "#fff", c2: "#FFD166", c3: "#9DB0CC", big: 140 });
      const track = abs(s, 34, 580, 848, 8, "border-radius:4px;background:#2B3446");
      const fill = abs(track, 0, 0, 0, 8, "border-radius:4px;background:#FF5C5C");
      F.items.forEach((it) => abs(track, (it.at / F.end) * 848 - 1, -3, 3, 14, "background:#fff"));
      const rows = F.items.map((it, k) => {
        const r = abs(s, 906, 92 + k * 126, 344, 112, "border-radius:14px;background:#1B2434;border:3px solid transparent");
        const th = abs(r, 10, 11, 138, 84, "border-radius:8px;overflow:hidden;background:#2B3446");
        const m = media(th, "left:0;top:0;width:138px;height:84px", it, pending);
        const num = abs(th, 0, 0, 138, 84, `text-align:center;font:900 42px/84px ${SERIF};color:#FFD166`, String(k + 1));
        const n = flex(r, 156, 0, 176, 106, "align-items:flex-start;text-align:left", line(`font:700 ${it.idiom.length > 14 ? 21 : 24}px/1.3 ${SANS};color:#fff`, it.idiom));
        return { r, m, num, n, it, k };
      });
      const qs = F.items.map((it) => {
        const g = abs(s, 0, 600, 1280, 120);
        const av = avatar(g, 34, 4, 100, it, "#FFD166");
        const q = flex(g, 154, 0, 728, 112, "align-items:flex-start;text-align:left", line(`font:700 28px/1.35 ${SANS};color:#fff`, it.q) + line(`font:500 20px/1.4 ${SANS};color:#9DB0CC`, it.qvi));
        const n = nameLine(abs(g, 906, 0, 344, 112, "display:flex;justify-content:center;align-items:center"), `position:static;font:900 ${it.idiom.length > 14 ? 28 : 38}px/1.3 ${SERIF};color:#FFD166`, it);
        return { g, av, q, n, it };
      });
      const st = steps(s, 628, { bg: "#fff", num: "#FF5C5C" }); mv(s.lastChild, { left: "-182px" });
      const fin = abs(player, 0, 0, 848, 477, "background:#1B2434");
      const list = cards(fin, pending, [[20, 18, 394, 212], [434, 18, 394, 212], [20, 246, 394, 212], [434, 246, 394, 212]], { label: 46, font: 24 });
      return (t) => {
        vis(intro, 1 - out(seg(t, F0 - 0.1, F0 + 0.3)));
        fill.style.width = clamp(t / F.end) * 848 + "px";
        shots.forEach((m, k) => { const it = F.items[k]; if (show(m.box, t >= it.at - 0.1 && t < nextAt(k) + 0.35)) { m.box.style.opacity = out(seg(t, it.at, it.at + 0.35)); m.box.style.zIndex = k; m.at(t - it.at); push(m, t - it.at, it.len); } });
        intro.style.zIndex = 9; fin.style.zIndex = 10;
        rows.forEach(({ r, m, num, n, it, k }) => { const hot = current(t) === k && t >= F0, p = seg(t, 0.7 + k * 0.25, 1.1 + k * 0.25); mv(r, { opacity: p, transform: `translateX(${(1 - out(p)) * 70 - (hot ? 14 : 0)}px)`, borderColor: hot ? "#FF5C5C" : "transparent", background: hot ? "#2A3650" : "#1B2434" }); vis(m.box, t >= it.say ? 1 : 0); m.at(0); num.style.opacity = t >= it.say ? 0 : 1; n.style.opacity = named(t, it); });
        qs.forEach(({ g, av, q, n, it }, k) => { if (!show(g, t >= it.at && t < nextAt(k))) return; g.style.opacity = span(t, it.at, nextAt(k), 0.25); av.style.transform = `scale(${back(seg(t, it.qsay - 0.3, it.qsay + 0.15))})`; q.style.opacity = seg(t, it.qsay - 0.2, it.qsay + 0.05); rise(n.e, t, it, 30); n.say(t, "#FFD166", INK); });
        if (show(fin, t >= F.card)) { fin.style.opacity = out(seg(t, F.card, F.card + 0.35)); deal(list, t); }
        st(t);
      };
    } },

  { id: 8, name: "Bốn cánh cửa",
    build(s, pending) {
      s.style.background = "linear-gradient(#5B3F6E 0%, #7A5A86 78%, #4A2F25 78%, #6B4636 100%)";
      const head = flex(s, 0, 8, 1280, 128, "", line(`font:900 56px/1.25 ${SERIF};color:#fff`, `${TITLE}: ${F.topic}`) + line(`font:600 25px/1.4 ${SANS};color:#F5D9A8`, `${F.vi}. Sau bốn cánh cửa là ${COUNT}.`));
      const spot = (k) => [58 + k * 302, 154, 258, 438];
      const doors = F.items.map((it, k) => {
        const [x, y, w, h] = spot(k);
        const room = abs(s, x, y, w, h, "overflow:hidden;background:#1d1420;border:10px solid #F2E3C2;border-bottom:none;border-radius:120px 120px 0 0");
        const m = media(room, "left:0;top:0;width:100%;height:100%", it, pending);
        const door = abs(room, 0, 0, w - 20, h - 10, "background:linear-gradient(90deg,#8A4B2A,#A55E36 50%,#8A4B2A);border-radius:110px 110px 0 0;transform-origin:0 50%");
        abs(door, 34, 70, 170, 150, "border:5px solid #6F3A1F;border-radius:80px 80px 6px 6px"); abs(door, 34, 244, 170, 150, "border:5px solid #6F3A1F;border-radius:6px");
        abs(door, 196, 232, 24, 24, "border-radius:50%;background:#F2C14E");
        flex(door, 0, 78, w - 20, 130, "", line(`font:900 96px/1 ${SERIF};color:#F2E3C2`, String(k + 1)));
        const tag = abs(s, x - 14, 596, 286, 0, "");
        const tl = flex(tag, 0, 0, 286, 54, `background:${CREAM};border-radius:12px`, line(`font:800 ${it.idiom.length > 15 ? 23 : 28}px/1.2 ${SERIF};color:${INK};white-space:nowrap`, it.idiom));
        return { room, m, door, tl, it, k, x, y, w, h };
      });
      const over = F.items.map((it, k) => {
        const g = abs(s, 0, 0, 1280, 720, "z-index:30");
        const av = avatar(g, 42, 540, 136, it);
        const q = question(g, 200, 558, 1038, 118, it, { size: 32, radius: 32 });
        const n = nameLine(band(g, 20, 96), `position:static;font:800 52px/1.35 ${SERIF};color:#fff;background:#5B3F6E;border-radius:48px;padding:0 42px`, it);
        const num = abs(g, 40, 40, 120, 54, `border-radius:27px;background:${GOLD};text-align:center;font:800 28px/54px ${SANS};color:${INK}`, `${k + 1}/${N}`);
        return { g, av, q, n, num, it, k };
      });
      const st = steps(s, 654, {});
      return (t) => {
        head.style.opacity = seg(t, 0.2, 0.8);
        doors.forEach(({ room, m, door, tl, it, k, x, y, w, h }) => {
          const open = io(seg(t, it.at + 0.1, it.at + 0.75)), grow = io(seg(t, it.at + 0.6, it.at + 1.35)) * (1 - io(seg(t, nextAt(k) - 0.6, nextAt(k) + 0.05)));
          mv(room, { left: lerp(x, -10, grow) + "px", top: lerp(y, -10, grow) + "px", width: lerp(w, 1300, grow) + "px", height: lerp(h, 740, grow) + "px", borderRadius: `${120 * (1 - grow)}px ${120 * (1 - grow)}px 0 0`, zIndex: grow > 0.01 ? 20 : 1,
            transform: `translateY(${(1 - back(seg(t, 0.7 + k * 0.25, 1.3 + k * 0.25))) * 560}px)` });
          mv(door, { transform: `perspective(1200px) rotateY(${-104 * open}deg)`, opacity: open > 0.96 ? 0 : 1 });
          m.at(Math.max(0, t - it.at)); push(m, t - it.at, it.len, 0.06); m.im.style.objectPosition = "50% 50%";
          tl.style.opacity = t >= nextAt(k) - 0.15 ? out(seg(t, nextAt(k) - 0.15, nextAt(k) + 0.25)) : 0;
        });
        over.forEach(({ g, av, q, n, num, it, k }) => {
          if (!show(g, t >= it.at + 1.0 && t < nextAt(k) - 0.45)) return;
          g.style.opacity = span(t, it.at + 1.0, nextAt(k) - 0.45, 0.28);
          const pa = back(seg(t, it.qsay - 0.2, it.qsay + 0.25)); av.style.transform = `scale(${pa})`; mv(q, { opacity: seg(t, it.qsay - 0.15, it.qsay + 0.1), transform: `translateY(${(1 - pa) * 30}px)` });
          rise(n.e, t, it, -40); n.say(t); num.style.opacity = named(t, it);
        });
        st(t);
      };
    } },

  { id: 9, name: "Vòng xoay thẻ",
    build(s, pending) {
      s.style.background = "radial-gradient(ellipse at 50% 55%, #35407A 0%, #1B2149 62%, #0F1330 100%)";
      const head = flex(s, 0, 6, 1280, 104, "", line(`font:900 46px/1.25 ${SERIF};color:#fff`, `${TITLE}: ${F.topic}`) + line(`font:600 22px/1.4 ${SANS};color:#B8C2F5`, F.vi));
      abs(s, 190, 520, 900, 150, "border-radius:50%;background:radial-gradient(ellipse, rgba(120,140,255,.35), transparent 68%)");
      const spinCards = F.items.map((it, k) => {
        const c = abs(s, 0, 0, 720, 408, "overflow:hidden;border-radius:20px;border:7px solid #FFFAF0;background:#222;box-shadow:0 30px 44px rgba(0,0,0,.45)");
        const m = media(c, "left:0;top:0;width:706px;height:394px", it, pending);
        const num = abs(c, 16, 16, 66, 66, `border-radius:50%;background:${GOLD};text-align:center;font:900 36px/66px ${SERIF};color:${INK}`, String(k + 1));
        return { c, m, num, it, k };
      });
      const over = F.items.map((it, k) => {
        const g = abs(s, 0, 0, 1280, 720, "z-index:30");
        const av = avatar(g, 84, 568, 122, it);
        const q = question(g, 228, 576, 968, 112, it, { size: 31, radius: 30 });
        const n = nameLine(band(g, 112, 78), `position:static;font:800 52px/1.35 ${SERIF};color:${GOLD}`, it);
        return { g, av, q, n, it, k };
      });
      const intro = flex(s, 0, 0, 1280, 720, "background:rgba(12,15,38,.72);z-index:40");
      titleBlock(intro, 0, 150, 1280, 340, { c1: "#fff", c2: GOLD, c3: "#B8C2F5", big: 170 });
      const dt = dots(intro, 536, { d: 68 });
      const end = endScreen(s, pending, "#141A3E");
      return (t) => {
        vis(intro, 1 - out(seg(t, F0 - 0.2, F0 + 0.3))); dt(t); head.style.opacity = seg(t, F0, F0 + 0.4);
        let pos = 0; F.items.forEach((it, k) => { if (k) pos += io(seg(t, it.at - 0.1, it.at + 0.85)); });
        if (t < F0) pos = -2 + 2 * io(seg(t, 0, F0));
        spinCards.forEach(({ c, m, num, it, k }) => {
          const a = ((k - pos) / N) * Math.PI * 2, depth = (Math.cos(a) + 1) / 2, sc = 0.36 + 0.64 * Math.pow(depth, 2.2);
          const cx = 640 + Math.sin(a) * 470, cy = 390 - (1 - depth) * 100;
          mv(c, { left: cx - 360 + "px", top: cy - 204 + "px", transform: `scale(${sc})`, zIndex: Math.round(depth * 10), filter: `brightness(${0.4 + 0.6 * Math.pow(depth, 2)})` });
          m.at(Math.max(0, t - it.at)); num.style.opacity = 1;
        });
        over.forEach(({ g, av, q, n, it, k }) => {
          if (!show(g, t >= it.at + 0.6 && t < nextAt(k))) return;
          g.style.opacity = span(t, it.at + 0.6, nextAt(k), 0.28);
          const pa = back(seg(t, it.qsay - 0.2, it.qsay + 0.25)); av.style.transform = `scale(${pa})`; mv(q, { opacity: seg(t, it.qsay - 0.15, it.qsay + 0.1), transform: `translateY(${(1 - pa) * 30}px)` });
          rise(n.e, t, it, -30); n.say(t, GOLD, INK);
        });
        end(t);
      };
    } },

  { id: 10, name: "Bảng lớp học",
    build(s, pending) {
      s.style.background = "#8A5A33";
      const bd = abs(s, 18, 18, 1244, 684, "background:radial-gradient(ellipse at 40% 30%, #35604A, #234536 75%);border-radius:10px;box-shadow:inset 0 0 40px rgba(0,0,0,.45)");
      const title = abs(bd, 40, 20, 700, 92, `font:900 62px/92px ${SERIF};color:#F4F7EC;white-space:nowrap`, `${TITLE}: ${F.topic}`);
      const sub = abs(bd, 42, 110, 700, 40, `font:600 23px/40px ${SANS};color:#C9DEC9`, F.vi);
      const under = abs(bd, 42, 158, 0, 5, "background:#F4D35E;border-radius:3px");
      abs(bd, 42, 186, 360, 46, `font:700 28px/46px ${SANS};color:#F4D35E`, COUNT);
      const rows = F.items.map((it, k) => {
        const r = abs(bd, 42, 250 + k * 96, 400, 80);
        abs(r, 0, 8, 60, 60, `border-radius:50%;border:4px solid #F4F7EC;text-align:center;font:800 30px/60px ${SANS};color:#F4F7EC`, String(k + 1));
        const blank = abs(r, 78, 54, 290, 3, "background:rgba(244,247,236,.45)");
        const w = abs(r, 76, 0, 330, 72, "overflow:hidden");
        const n = abs(w, 2, 0, 330, 72, `font:800 ${it.idiom.length > 18 ? 25 : 31}px/72px ${SERIF};color:#fff;white-space:nowrap`, it.idiom);
        const mark = abs(r, 76, 64, 0, 5, "background:#F4D35E;border-radius:3px");
        return { r, blank, w, n, mark, it, k };
      });
      const host = avatar(bd, 800, 150, 340, F.items[0], "#F4F7EC");
      const pins = F.items.map((it, k) => {
        const g = abs(bd, 462, 36, 750, 630);
        const photo = abs(g, 0, 0, 750, 446, "background:#fff;box-shadow:0 20px 30px rgba(0,0,0,.4)");
        const m = media(photo, "left:14px;top:14px;width:722px;height:418px", it, pending);
        abs(photo, 354, -16, 40, 40, "border-radius:50%;background:radial-gradient(circle at 35% 35%,#FF8A7A,#B5331F)");
        const av = avatar(g, 0, 482, 124, it, "#F4F7EC");
        const q = question(g, 146, 486, 604, 130, it, { size: 28, radius: 24 });
        return { g, photo, m, av, q, it, k };
      });
      const fin = abs(bd, 462, 0, 782, 684);
      const list = cards(fin, pending, [[0, 30, 366, 268], [386, 30, 366, 268], [0, 316, 366, 268], [386, 316, 366, 268]], { label: 0 });
      const st = steps(s, 620, { bg: "#F4F7EC", num: "#B5331F" }); mv(s.lastChild, { left: "215px" });
      [...s.lastChild.children].forEach((c) => mv(c, { fontSize: "23px", height: "56px" }));
      return (t) => {
        title.style.clipPath = `inset(0 ${(1 - seg(t, 0.2, 1.3)) * 100}% 0 0)`; sub.style.opacity = seg(t, 1.2, 1.7); under.style.width = out(seg(t, 1.0, 1.8)) * 520 + "px";
        vis(host, span(t, 0.6, F0 + 0.15, 0.4)); host.style.transform = `scale(${0.7 + 0.3 * back(seg(t, 0.6, 1.2))})`;
        rows.forEach(({ r, blank, w, mark, it, k }) => { r.style.opacity = seg(t, 1.6 + k * 0.25, 1.9 + k * 0.25); w.style.width = out(seg(t, it.say - 0.2, it.say + it.dur * 0.8)) * 330 + "px"; blank.style.opacity = t >= it.say ? 0 : 1; mark.style.width = current(t) === k && t >= it.say ? out(seg(t, it.say, it.say + 0.6)) * 280 + "px" : "0px"; });
        pins.forEach(({ g, photo, m, av, q, it, k }) => {
          if (!show(g, t >= it.at && t < nextAt(k) + 0.3)) return;
          g.style.opacity = span(t, it.at, nextAt(k) + 0.3, 0.3);
          const d = back(seg(t, it.at, it.at + 0.55)); photo.style.transform = `translateY(${(1 - d) * -90}px) rotate(${(k % 2 ? 1 : -1) * (1.2 + (1 - d) * 7)}deg)`;
          m.at(t - it.at); push(m, t - it.at, it.len);
          const pa = back(seg(t, it.qsay - 0.3, it.qsay + 0.15)); av.style.transform = `scale(${pa})`; mv(q, { opacity: seg(t, it.qsay - 0.2, it.qsay + 0.05), transform: `translateX(${(1 - pa) * 30}px)` });
        });
        if (show(fin, t >= F.card)) deal(list, t);
        st(t);
      };
    } },
];
