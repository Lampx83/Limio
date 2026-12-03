// 10 phương án khuôn video riêng cho khoá English Idioms. Mỗi khuôn: build(stage) trả hàm frame(t); mọi khung là hàm thuần của t
// (không transition CSS, không Date.now, không ngẫu nhiên thật) để chuyển được sang bộ dựng motion của Vidgen sau khi thầy chọn.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, p) => a + (b - a) * p;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const out = (p) => 1 - Math.pow(1 - p, 3);
const io = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const back = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : 1 + 2.7 * Math.pow(p - 1, 3) + 1.7 * Math.pow(p - 1, 2));
const pop = (t, at, d = 0.45) => back(seg(t, at, at + d));
const fade = (t, at, d = 0.35) => out(seg(t, at, at + d));
const between = (t, a, b, d = 0.3) => Math.min(fade(t, a, d), 1 - fade(t, b - d, d));
// Đếm ngược: trả {n, p} (n = 3,2,1; p = phần đã trôi của giây hiện tại) hoặc null ngoài khoảng đếm.
const count = (t) => {
  const marks = [T.c3, T.c2, T.c1, T.reveal];
  for (let k = 0; k < 3; k++) if (t >= marks[k] && t < marks[k + 1]) return { n: 3 - k, p: (t - marks[k]) / (marks[k + 1] - marks[k]) };
  return null;
};
const el = (parent, css = "", html = "", tag = "div", cls = "") => {
  const e = document.createElement(tag);
  e.style.cssText = css; e.innerHTML = html; if (cls) e.className = cls; parent.appendChild(e); return e;
};
const img = (parent, src, css) => { const e = el(parent, css, "", "img"); e.decoding = "sync"; e.src = src; return e; };
// Hai hình chồng nhau trong cùng khung (nghĩa đen ở dưới, nghĩa bóng ở trên); gọi hàm trả về với p = 0…1.
const swap = (parent, a, b, css) => { img(parent, a, css); const top = img(parent, b, css); return (p) => { top.style.opacity = p; }; };
const set = (e, o) => Object.assign(e.style, o);
const mark = (open, close) => D.ex.replace(D.exKey, open + D.exKey + close);
// Chữ trong khối bình thường (không định vị tuyệt đối) để canh giữa dọc, ngang.
const box = (parent, css, html) => el(parent, "display:flex;flex-direction:column;justify-content:center;" + css, html, "div");
const P = (css, html) => `<p style="${css}">${html}</p>`;
const countdownRing = (parent, x, y, r, color, track, textColor, font = "inherit") => {
  const c = 2 * Math.PI * (r - 10);
  const w = el(parent, `left:${x - r}px;top:${y - r}px;width:${2 * r}px;height:${2 * r}px`,
    `<svg width="${2 * r}" height="${2 * r}" style="display:block"><circle cx="${r}" cy="${r}" r="${r - 10}" fill="none" stroke="${track}" stroke-width="14"/>` +
    `<circle class="arc" cx="${r}" cy="${r}" r="${r - 10}" fill="none" stroke="${color}" stroke-width="14" stroke-dasharray="${c}" transform="rotate(-90 ${r} ${r})"/>` +
    `<text x="${r}" y="${r}" text-anchor="middle" dominant-baseline="central" font-size="${r * 1.05}" font-weight="800" fill="${textColor}" font-family='${font}'></text></svg>`);
  const arc = w.querySelector(".arc"), num = w.querySelector("text");
  return (t) => {
    const k = count(t); w.style.display = k ? "block" : "none"; if (!k) return;
    arc.setAttribute("stroke-dashoffset", String(c * k.p)); num.textContent = k.n;
    w.style.transform = `scale(${1 + 0.18 * (1 - clamp(k.p / 0.18))})`;
  };
};

const TEMPLATES = [
  // 1 ─────────────────────────────────────────────────────────────────────
  { id: 1, name: "Thẻ lật", mechanic: "Mặt trước là hình nghĩa đen; đếm ngược; lật thẻ ra nghĩa bóng và câu ví dụ.",
    build(s) {
      s.style.background = "radial-gradient(ellipse at 50% 38%, #16867B 0%, #0D625A 62%, #094A44 100%)";
      const title = el(s, "left:0;top:28px;width:1280px;text-align:center;color:#fff;font-size:46px;font-weight:800", D.idiom);
      const deck = el(s, "left:290px;top:118px;width:700px;height:470px;perspective:1800px");
      const under = [2, 1].map((k) => el(deck, `left:${k * 12}px;top:${k * 12}px;width:700px;height:470px;border-radius:22px;background:#F4F1E4;opacity:${0.55 - k * 0.12}`));
      const card = el(deck, "left:0;top:0;width:700px;height:470px;transform-style:preserve-3d");
      const face = "left:0;top:0;width:700px;height:470px;border-radius:22px;overflow:hidden;backface-visibility:hidden;box-shadow:0 26px 40px rgba(0,0,0,.35);background:#FFFEF8;";
      const front = el(card, face);
      img(front, D.lit, "left:18px;top:18px;width:664px;height:370px;border-radius:12px");
      el(front, "left:0;top:402px;width:700px;text-align:center;font-size:30px;font-weight:600;color:#1C2A4A", D.literalVi + "?");
      const rear = el(card, face + "transform:rotateY(180deg)");
      img(rear, D.fig, "left:18px;top:88px;width:664px;height:264px;border-radius:12px;object-position:50% 22%");
      el(rear, "left:0;top:76px;width:700px;height:3px;background:#E0524A");
      el(rear, "left:44px;top:18px;font-size:36px;font-weight:800;color:#1C2A4A", D.idiom);
      const m1 = el(rear, "left:0;top:362px;width:700px;text-align:center;font-size:46px;font-weight:800;color:#0D625A;line-height:1.25", D.vi);
      const m2 = el(rear, "left:0;top:424px;width:700px;text-align:center;font-size:24px;color:#1C2A4A", D.en);
      const guess = el(s, "left:0;top:620px;width:1280px;text-align:center;font-size:36px;font-weight:700;color:#FFE08A", "Đoán nghĩa trước khi xem tiếp");
      const ring = countdownRing(s, 1130, 355, 78, "#FFE08A", "rgba(255,255,255,.18)", "#FFE08A");
      const strip = el(s, "left:90px;top:604px;width:1100px;height:96px;border-radius:14px;background:#073A35");
      box(strip, "left:0;top:0;width:1100px;height:96px;padding:0 28px;text-align:center", P("font-size:27px;color:#fff;font-weight:600", mark('<b style="color:#FFE08A">', "</b>")) + P("font-size:21px;color:#9FD6CB", D.exVi));
      return (t) => {
        const e = pop(t, 0.1, 0.7);
        set(title, { opacity: fade(t, 0.5) });
        const k = count(t), shake = k ? Math.sin(t * 38) * 1.4 * (1 - clamp(k.p / 0.35)) : 0;
        const flip = io(seg(t, T.reveal, T.reveal + 0.8));
        set(deck, { transform: `translateY(${(1 - e) * 560}px) scale(${1 + 0.03 * io(seg(t, T.close, T.close + 0.8))}) rotate(${shake}deg)` });
        set(card, { transform: `rotateY(${flip * 180}deg)` });
        under.forEach((u) => (u.style.opacity = 0.4));
        set(m1, { opacity: fade(t, T.reveal + 0.7), transform: `translateY(${(1 - fade(t, T.reveal + 0.7)) * 18}px)` });
        set(m2, { opacity: fade(t, T.reveal + 1.3) });
        set(guess, { opacity: between(t, T.guess, T.reveal) });
        set(strip, { opacity: fade(t, T.example), transform: `translateY(${(1 - fade(t, T.example)) * 40}px)` });
        ring(t);
      };
    } },

  // 2 ─────────────────────────────────────────────────────────────────────
  { id: 2, name: "Trang truyện tranh", mechanic: "Bốn khung truyện lần lượt hiện: mặt chữ, đoán, nghĩa thật, ví dụ; cuối phim lùi ra thấy cả trang.",
    build(s) {
      s.style.background = "#1B1B1F";
      const page = el(s, "left:0;top:0;width:1280px;height:720px;transform-origin:0 0");
      el(page, "left:0;top:0;width:1280px;height:720px;background:#FFFDF5");
      const dots = (c) => `background-image:radial-gradient(${c} 22%, transparent 24%);background-size:13px 13px;`;
      const panel = (x, y, bg, extra = "") => el(page, `left:${x}px;top:${y}px;width:618px;height:342px;border:6px solid #141414;overflow:hidden;background:${bg};${extra}`);
      const cap = (p, css, html) => el(p, "background:#FFD23F;border:4px solid #141414;padding:8px 16px;font-weight:700;font-size:25px;color:#141414;" + css, html);
      const a = panel(16, 14, "#fff"); img(a, D.lit, "left:0;top:0;width:606px;height:330px");
      cap(a, "left:14px;top:14px", D.literalVi); cap(a, "left:14px;bottom:14px;background:#fff;font-size:30px;font-weight:800", D.idiom);
      const b = panel(646, 14, "#2D6CDF", dots("rgba(255,255,255,.28)"));
      const burst = el(b, "left:170px;top:22px;width:270px;height:270px;background:#FFD23F;clip-path:polygon(50% 0,60% 18%,79% 7%,78% 28%,100% 28%,86% 45%,100% 62%,79% 65%,84% 90%,62% 82%,50% 100%,39% 82%,16% 91%,21% 66%,0 62%,15% 46%,0 28%,22% 28%,20% 8%,41% 18%)");
      const big = el(b, "left:170px;top:62px;width:270px;text-align:center;font:900 150px/190px 'Noto Sans Display';color:#141414", "?");
      el(b, "left:0;bottom:10px;width:606px;text-align:center;color:#fff;font-size:27px;font-weight:800", "Đoán nghĩa trước khi xem tiếp");
      const c = panel(16, 364, "#E4412F");
      img(c, D.fig, "left:0;top:0;width:606px;height:330px;object-position:50% 25%");
      const bubble = el(c, "left:20px;bottom:12px;width:566px;height:104px;background:#fff;border:5px solid #141414;border-radius:34px");
      box(bubble, "left:0;top:0;width:556px;height:94px;text-align:center;padding:0 18px", P("font:900 40px/1.2 'Noto Sans Display';color:#141414", D.vi + "!") + P("font-size:19px;line-height:1.3;color:#333", D.en));
      const tail = el(c, "left:150px;bottom:114px;width:0;height:0;border-left:18px solid transparent;border-right:26px solid transparent;border-bottom:32px solid #fff");
      const d = panel(646, 364, "#FFD23F");
      img(d, D.fun, "left:0;top:0;width:606px;height:330px;object-position:50% 25%");
      const say = el(d, "left:12px;bottom:10px;width:582px;height:116px;background:#fff;border:5px solid #141414;border-radius:30px");
      box(say, "left:0;top:0;width:572px;height:106px;text-align:center;padding:0 14px", P("text-wrap:balance;font-size:22px;line-height:1.35;font-weight:700;color:#141414", mark('<span style="background:#FFD23F">', "</span>")) + P("font-size:17px;line-height:1.35;color:#444;margin-top:4px", D.exVi));
      const vn = say.querySelectorAll("p")[1];
      el(d, "left:150px;bottom:122px;width:0;height:0;border-left:16px solid transparent;border-right:24px solid transparent;border-bottom:30px solid #fff");
      const ring = countdownRing(b, 305, 157, 82, "#E4412F", "#141414", "#141414", "Noto Sans Display");
      const focus = [[0, 0], [0, 0]];
      return (t) => {
        [[a, 0.15], [b, T.guess], [c, T.reveal], [d, T.example]].forEach(([p, at]) => { const k = pop(t, at, 0.4); set(p, { opacity: t >= at ? 1 : 0, transform: `scale(${lerp(0.6, 1, k)}) rotate(${(1 - k) * -5}deg)` }); });
        // Máy quay: phóng vào khung đang kể, cuối cùng lùi ra cả trang.
        const stops = [[0, 2, 325, 185], [T.guess, 2, 955, 185], [T.reveal, 2, 325, 535], [T.example, 2, 955, 535], [T.close, 1, 640, 360]];
        let cur = stops[0], prev = stops[0];
        for (const st of stops) if (t >= st[0]) { prev = cur; cur = st; }
        const q = io(seg(t, cur[0], cur[0] + 0.7));
        const tx = (st) => clamp(640 - st[2] * st[1], -1280 * (st[1] - 1), 0), ty = (st) => clamp(360 - st[3] * st[1], -720 * (st[1] - 1), 0);
        set(page, { transform: `translate(${lerp(tx(prev), tx(cur), q)}px, ${lerp(ty(prev), ty(cur), q)}px) scale(${lerp(prev[1], cur[1], q)})` });
        const k = count(t); big.style.display = burst.style.display = "block";
        big.style.opacity = k || t >= T.reveal + 0.2 ? 0 : 1; if (t >= T.reveal) { big.textContent = "!"; big.style.opacity = 1; }
        set(burst, { transform: `rotate(${t * 14}deg) scale(${k ? 1.05 : 1})` });
        set(tail, { opacity: fade(t, T.reveal + 0.3) }); set(vn, { opacity: fade(t, T.example + 1.6) });
        ring(t); void focus;
      };
    } },

  // 3 ─────────────────────────────────────────────────────────────────────
  { id: 3, name: "Cào thẻ", mechanic: "Tấm thẻ cào phủ hình nghĩa đen; đếm ngược; đồng xu cào đi lớp phủ để lộ hình nghĩa thật.",
    build(s) {
      s.style.background = "radial-gradient(ellipse at 50% 40%, #93283A 0%, #6A1826 100%)";
      el(s, "left:30px;top:22px;width:1220px;height:676px;border-radius:26px;background:#FFF4DC;box-shadow:0 26px 40px rgba(0,0,0,.35)");
      for (const x of [8, 1228]) el(s, `left:${x}px;top:526px;width:44px;height:44px;border-radius:50%;background:#7C1F2F`);
      el(s, "left:60px;top:547px;width:1160px;height:0;border-top:3px dashed #D9BE86");
      const win = el(s, "left:70px;top:44px;width:1140px;height:488px;border:6px solid #E9B949;border-radius:18px;overflow:hidden;background:#3B1F12");
      img(win, D.fig, "left:0;top:0;width:1128px;height:476px;object-position:50% 20%");
      const source = img(win, D.lit, "display:none");
      const cv = el(win, "position:absolute;left:0;top:0;width:1128px;height:476px", "", "canvas");
      cv.width = 1692; cv.height = 714;
      const g = cv.getContext("2d");
      const path = [[-60, 60], [1180, 40], [-40, 190], [1170, 180], [-40, 320], [1170, 310], [-40, 440], [1180, 440]];
      const lens = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
      const total = lens.reduce((a, b) => a + b, 0);
      const coin = el(s, "width:104px;height:104px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#FFF0B8,#E9B949 55%,#A9781F);border:5px solid #8A5E14;box-shadow:0 12px 18px rgba(0,0,0,.4);text-align:center;font:800 52px/92px 'Noto Sans Display';color:#7A5210", "★");
      const idiom = el(s, "left:80px;top:564px;white-space:nowrap;font:900 60px/76px 'Noto Sans Display';color:#3B1F12", D.idiom);
      const ask = el(s, "left:82px;top:644px;font-size:28px;color:#7B5A3A", D.literalVi + "?");
      const guess = el(s, "left:82px;top:644px;font-size:28px;font-weight:800;color:#C2412D", "Đoán nghĩa trước khi xem tiếp");
      const mean = el(s, "left:80px;top:562px;white-space:nowrap;font:800 56px/76px 'Be Vietnam Pro';color:#8E2436", D.vi);
      const en = el(s, "left:82px;top:642px;font-size:28px;color:#3B1F12", D.en);
      const tag = el(s, "left:700px;top:582px;width:500px;text-align:right;font:800 32px 'Noto Sans Display';color:#B98B45", D.idiom);
      const ex = box(s, "left:70px;top:556px;width:1140px;height:134px;text-align:center", P("font-size:34px;font-weight:700;color:#3B1F12;line-height:1.35", mark('<span style="color:#C2412D">', "</span>")) + P("font-size:23px;color:#7B5A3A;margin-top:6px", D.exVi));
      const ring = countdownRing(s, 1130, 622, 58, "#C2412D", "#EBD9AE", "#3B1F12");
      return (t) => {
        const p = io(seg(t, T.reveal, T.reveal + 1.9));
        g.setTransform(1.5, 0, 0, 1.5, 0, 0); g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, 1128, 476);
        if (source.naturalWidth) { const k = Math.max(1128 / source.naturalWidth, 476 / source.naturalHeight), w = source.naturalWidth * k, h = source.naturalHeight * k; g.drawImage(source, (1128 - w) / 2, (476 - h) * 0.15, w, h); }
        let left = p * total, tip = path[0];
        if (p > 0) {
          g.globalCompositeOperation = "destination-out"; g.lineWidth = 150; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); g.moveTo(...path[0]);
          for (let i = 0; i < lens.length && left > 0; i++) { const q = Math.min(1, left / lens[i]); tip = [lerp(path[i][0], path[i + 1][0], q), lerp(path[i][1], path[i + 1][1], q)]; g.lineTo(...tip); left -= lens[i]; }
          g.stroke();
        }
        cv.style.opacity = 1 - fade(t, T.reveal + 1.8, 0.3);
        const k = count(t), moving = t >= T.reveal && t < T.reveal + 1.9;
        const cx = moving ? 76 + clamp(tip[0], 20, 1108) : 1100, cy = moving ? 50 + clamp(tip[1], 20, 456) : 440;
        set(coin, { opacity: t >= T.guess && t < T.reveal + 2.0 ? 1 : 0, left: cx - 52 + "px", top: cy - 52 + "px", transform: `scale(${moving ? 1 : pop(t, T.guess)}) rotate(${k ? Math.sin(t * 22) * 16 : moving ? t * 320 : 0}deg)` });
        set(idiom, { opacity: Math.min(fade(t, T.idiom), 1 - fade(t, T.reveal + 1.0, 0.2)) });
        set(ask, { opacity: between(t, 1.8, T.guess) }); set(guess, { opacity: between(t, T.guess, T.reveal) });
        const m = Math.min(fade(t, T.reveal + 1.2), 1 - fade(t, T.example - 0.2, 0.2));
        set(mean, { opacity: m, transform: `translateY(${(1 - fade(t, T.reveal + 1.2)) * 26}px)` }); set(en, { opacity: m }); set(tag, { opacity: m });
        set(ex, { opacity: fade(t, T.example) });
        set(win, { transform: `scale(${pop(t, 0.1, 0.6)})` });
        ring(t);
      };
    } },

  // 4 ─────────────────────────────────────────────────────────────────────
  { id: 4, name: "Chia đôi màn hình", mechanic: "Màn hình chia đôi: bên trái diễn đúng mặt chữ, bên phải che kín; đếm ngược trên đường chia rồi quét mở nghĩa thật.",
    build(s) {
      s.style.background = "#14213D";
      const right = el(s, "left:0;top:0;width:1280px;height:720px;background:#14213D");
      const hidden = el(right, "left:760px;top:170px;width:400px;text-align:center;color:#FCA311;font:900 280px/320px 'Noto Sans Display'", "?");
      const mean = el(right, "left:600px;top:36px;width:640px;height:590px");
      const fp = img(mean, D.fig, "left:0;top:24px;width:640px;height:340px;border:8px solid #FCA311;object-position:50% 25%");
      const m1 = el(mean, "left:0;top:382px;width:640px;font:800 50px/1.3 'Be Vietnam Pro';color:#fff", D.vi);
      const m2 = el(mean, "left:0;top:450px;width:640px;font-size:25px;line-height:1.4;color:#C9D6F2", D.en);
      const exb = el(mean, "left:0;top:500px;width:640px;border-top:3px solid #FCA311;padding-top:10px");
      exb.innerHTML = `<div class="flow"><p style="font-size:21px;font-weight:600;color:#fff;line-height:1.4">${mark('<span style="color:#FCA311;text-decoration:underline">', "</span>")}</p><p style="font-size:17px;color:#9FB0D6;margin-top:4px">${D.exVi}</p></div>`;
      const left = el(s, "left:0;top:0;height:720px;overflow:hidden;background:#FFC93C");
      const pic = el(left, "left:46px;top:60px;width:548px;height:400px;border:10px solid #14213D;overflow:hidden");
      const im = img(pic, D.lit, "left:-90px;top:0;width:682px;height:380px");
      const lit = el(left, "left:56px;top:492px;width:540px;font-size:36px;font-weight:800;line-height:1.3;color:#14213D", D.literalVi);
      const bar = el(s, "top:0;width:12px;height:720px;background:#fff");
      const name = el(s, "left:0;top:630px;width:1280px;height:90px;background:#fff;text-align:center;font:800 46px/90px 'Be Vietnam Pro';color:#14213D", D.idiom);
      const guess = el(s, "left:420px;top:556px;width:440px;height:62px;border-radius:31px;background:#fff;text-align:center;font:700 25px/62px 'Be Vietnam Pro';color:#14213D", "Đoán nghĩa trước khi xem tiếp");
      const disc = el(s, "left:540px;top:230px;width:200px;height:200px;border-radius:50%;background:#fff;box-shadow:0 0 0 10px #14213D");
      const ring = countdownRing(s, 640, 330, 100, "#FCA311", "#E9EDF6", "#14213D");
      return (t) => {
        const intro = out(seg(t, 0, 0.7)), open = io(seg(t, T.reveal, T.reveal + 0.9));
        const split = lerp(lerp(1280, 640, io(seg(t, 2.4, 3.4))), 540, open);
        left.style.width = split + "px"; bar.style.left = split - 6 + "px";
        set(im, { transform: `scale(${1 + 0.07 * seg(t, 0, T.reveal)})` });
        set(pic, { left: lerp(366, 46, io(seg(t, 2.4, 3.4))) - 0 + "px", transform: `scale(${lerp(0.9, 1, intro)}) translateX(${-open * 50}px)`, transformOrigin: "left center" });
        set(lit, { opacity: fade(t, 1.0), transform: `translateX(${-open * 28}px)`, width: lerp(540, 470, open) + "px" });
        set(hidden, { opacity: between(t, 2.8, T.reveal + 0.2), transform: `scale(${1 + 0.04 * Math.sin(t * 5)})` });
        set(m1, { opacity: fade(t, T.reveal + 0.6), transform: `translateX(${(1 - fade(t, T.reveal + 0.6)) * 60}px)` });
        set(m2, { opacity: fade(t, T.reveal + 1.3) });
        set(fp, { opacity: fade(t, T.reveal + 0.35, 0.5) });
        set(exb, { opacity: fade(t, T.example), transform: `translateY(${(1 - fade(t, T.example)) * 30}px)` });
        set(name, { transform: `translateY(${(1 - pop(t, 0.7)) * 100}px)` });
        set(guess, { opacity: between(t, T.guess, T.reveal) });
        disc.style.display = count(t) ? "block" : "none";
        ring(t);
      };
    } },

  // 5 ─────────────────────────────────────────────────────────────────────
  { id: 5, name: "Sổ tay dán ảnh", mechanic: "Ảnh dán băng keo vào sổ ô li, giấy nhớ đếm ngược, bút dạ tô nghĩa, cuối là câu ví dụ.",
    build(s) {
      s.style.background = "#F8FAFD";
      s.style.backgroundImage = "linear-gradient(#D7E3F4 1px, transparent 1px), linear-gradient(90deg, #D7E3F4 1px, transparent 1px)";
      s.style.backgroundSize = "32px 32px";
      for (let k = 0; k < 14; k++) el(s, `left:18px;top:${28 + k * 50}px;width:26px;height:26px;border-radius:50%;background:#33415C;box-shadow:inset 0 3px 4px rgba(0,0,0,.5)`);
      el(s, "left:66px;top:0;width:3px;height:720px;background:#F29BA5");
      const photo = el(s, "left:100px;top:100px;width:590px;height:420px;background:#fff;box-shadow:0 14px 26px rgba(30,50,90,.22)");
      img(photo, D.lit, "left:18px;top:18px;width:554px;height:316px");
      el(photo, "left:0;top:350px;width:590px;text-align:center;font:italic 600 31px 'Spectral';color:#33415C", D.literalVi + "…?");
      const real = el(s, "left:106px;top:108px;width:590px;height:420px;background:#fff;box-shadow:0 18px 30px rgba(30,50,90,.3)");
      img(real, D.fig, "left:18px;top:18px;width:554px;height:316px;object-position:50% 25%");
      el(real, "left:0;top:350px;width:590px;text-align:center;font:italic 600 31px 'Spectral';color:#33415C", "Ông thấy trong người không khoẻ");
      const tape = (x, y, c, r) => el(s, `left:${x}px;top:${y}px;width:170px;height:42px;background:${c};opacity:.82;transform:rotate(${r}deg)`);
      const t1 = tape(60, 96, "#8FD9C4", -32), t2 = tape(548, 92, "#F7A8B8", 30);
      const head = el(s, "left:736px;top:70px;width:500px;font:800 italic 62px/1.18 'Spectral';color:#1D3557", D.idiom);
      const note = el(s, "left:782px;top:270px;width:360px;height:330px;background:#FFE66D;box-shadow:0 16px 24px rgba(80,70,0,.2)");
      el(note, "left:0;top:22px;width:360px;text-align:center;font:italic 600 29px/1.35 'Spectral';color:#4A3F00", "Đoán nghĩa<br>trước khi xem tiếp");
      const ring = countdownRing(note, 180, 210, 82, "#E63946", "rgba(0,0,0,.1)", "#4A3F00", "Spectral");
      const q = el(note, "left:0;top:130px;width:360px;text-align:center;font:italic 800 140px 'Spectral';color:#4A3F00", "?");
      const area = el(s, "left:736px;top:236px;width:500px;height:260px");
      const hl = el(area, "left:-10px;top:30px;height:66px;background:#B8F2A6;border-radius:30px 8px 26px 10px");
      const m1 = el(area, "left:0;top:18px;font:800 66px/90px 'Be Vietnam Pro';color:#1D3557;white-space:nowrap", D.vi);
      const m2 = el(area, "left:0;top:130px;width:480px;font:italic 400 30px/1.45 'Spectral';color:#33415C", D.en);
      const lines = el(s, "left:100px;top:548px;width:1080px;height:140px;background:#fff;border-left:10px solid #8FD9C4;box-shadow:0 10px 20px rgba(30,50,90,.16)");
      const l1 = el(lines, "left:28px;top:22px;white-space:nowrap;overflow:hidden;font:600 italic 31px 'Spectral';color:#1D3557", mark('<span style="background:#FFE66D">', "</span>"));
      const l2 = el(lines, "left:28px;top:84px;font-size:22px;color:#5A6785", D.exVi);
      return (t) => {
        const p = pop(t, 0.15, 0.6);
        set(photo, { transform: `translateY(${(1 - p) * -560}px) rotate(${lerp(9, -2.5, p)}deg)` });
        set(t1, { opacity: 0.82 * fade(t, 0.8, 0.15) }); set(t2, { opacity: 0.82 * fade(t, 1.0, 0.15) });
        set(head, { opacity: fade(t, 1.1) });
        const drop = pop(t, T.reveal + 0.35, 0.6);
        set(real, { opacity: t >= T.reveal + 0.35 ? 1 : 0, transform: `translateY(${(1 - drop) * -420}px) rotate(${lerp(-12, 1.5, drop)}deg)` });
        const gone = io(seg(t, T.reveal, T.reveal + 0.6));
        set(note, { opacity: t < T.guess ? 0 : 1 - gone, transform: `translate(${gone * 520}px, ${gone * 200}px) rotate(${3 + gone * 40}deg) scale(${pop(t, T.guess)})` });
        q.style.display = count(t) || t >= T.reveal ? "none" : "block";
        set(m1, { clipPath: `inset(0 ${100 - seg(t, T.reveal + 0.35, T.reveal + 1.1) * 100}% 0 0)` });
        hl.style.width = io(seg(t, T.reveal + 1.2, T.reveal + 1.9)) * 440 + "px";
        set(m2, { opacity: fade(t, T.reveal + 1.8) });
        set(lines, { transform: `translateY(${(1 - fade(t, T.example, 0.5)) * 200}px)` });
        l1.style.width = seg(t, T.say, T.say + 3.8) * 1030 + "px";
        set(l2, { opacity: fade(t, T.say + 3.4) });
        ring(t);
      };
    } },

  // 6 ─────────────────────────────────────────────────────────────────────
  { id: 6, name: "Sách lật trang", mechanic: "Cuốn sách tranh mở đôi: trang tranh nghĩa đen; đếm ngược; lật trang ra tranh nghĩa thật và lời giải; lật tiếp ra trang kết.",
    build(s) {
      s.style.background = "radial-gradient(ellipse at 50% 45%, #6B4630 0%, #2E1C12 100%)";
      const book = el(s, "left:0;top:0;width:1280px;height:720px");
      el(book, "left:48px;top:34px;width:1184px;height:652px;border-radius:20px;background:#9C3B2E;box-shadow:0 30px 50px rgba(0,0,0,.5)");
      const page = (side) => el(book, `left:${side ? 640 : 70}px;top:52px;width:570px;height:616px;overflow:hidden;background:linear-gradient(${side ? 90 : 270}deg, #E4D9BE 0%, #FBF5E6 9%, #FBF5E6 100%)`);
      const picture = (p, src, caption) => { img(p, src, "left:30px;top:30px;width:510px;height:470px;border-radius:8px;object-position:52% 40%"); box(p, "left:20px;top:510px;width:530px;height:90px;text-align:center", P("font:italic 600 29px/1.3 'Spectral';color:#4A3222", caption)); };
      const base = page(0); picture(base, D.lit, D.literalVi + "…");
      const last = page(1);
      D.others.forEach((o, i) => el(last, `left:60px;top:${126 + i * 92}px;width:460px;height:72px;border-bottom:2px solid #E4D9BE;font:italic 600 36px/72px 'Spectral';color:${i < 3 ? "#2F5D50" : "#9C3B2E"}`, `${i < 3 ? "✓" : "→"}&nbsp;&nbsp;${o.i}`));
      const f2 = page(1);
      box(f2, "left:40px;top:50px;width:490px;height:250px;text-align:center", P("font:800 58px/1.25 'Spectral';color:#2F5D50", D.vi) + P("font:italic 400 29px/1.45 'Spectral';color:#4A3222;margin-top:18px", D.en));
      el(f2, "left:220px;top:316px;width:130px;height:4px;background:#C99A4B");
      const f2x = box(f2, "left:44px;top:340px;width:482px;height:230px;text-align:center", P("font:600 32px/1.5 'Spectral';color:#2B1B10", mark('<span style="background:#FFE39A">', "</span>")) + P("font-size:21px;line-height:1.5;color:#7A5C45;margin-top:14px", D.exVi));
      const f1 = page(1);
      box(f1, "left:30px;top:80px;width:510px;height:190px;text-align:center", P("font:800 italic 68px/1.2 'Spectral';color:#2B1B10", D.idiom));
      const ask = el(f1, "left:30px;top:300px;width:510px;text-align:center;font:italic 400 31px 'Spectral';color:#7A5C45", D.literalVi + "?");
      const guess = el(f1, "left:30px;top:370px;width:510px;text-align:center;font-size:27px;font-weight:800;color:#9C3B2E", "Đoán nghĩa trước khi xem tiếp");
      const ring = countdownRing(f1, 285, 498, 70, "#9C3B2E", "#EADFC4", "#2B1B10", "Spectral");
      const b1 = page(0); picture(b1, D.fig, "Ông thấy trong người không khoẻ.");
      const b2 = page(0); picture(b2, D.fun, "Rosie làm cho ông một góc trời nắng.");
      el(book, "left:626px;top:52px;width:28px;height:616px;background:linear-gradient(90deg, transparent, rgba(70,40,15,.28), transparent)");
      // Lật một tờ: nửa đầu mặt trước (trang phải) dựng đứng lên, nửa sau mặt sau hạ xuống trang trái.
      const turn = (front, rear, p) => {
        set(front, { display: p < 0.5 ? "block" : "none", transformOrigin: "0% 50%", transform: p > 0 ? `perspective(2400px) rotateY(${-p * 180}deg)` : "none", filter: p > 0 ? `brightness(${1 - p * 0.55})` : "none" });
        set(rear, { display: p >= 0.5 ? "block" : "none", transformOrigin: "100% 50%", transform: p < 1 ? `perspective(2400px) rotateY(${(1 - p) * 180}deg)` : "none", filter: p < 1 ? `brightness(${0.45 + p * 0.55})` : "none" });
      };
      return (t) => {
        set(book, { transform: `translateY(${(1 - pop(t, 0.05, 0.7)) * 760}px)` });
        turn(f1, b1, io(seg(t, T.reveal, T.reveal + 0.9)));
        turn(f2, b2, io(seg(t, T.close, T.close + 0.9)));
        set(ask, { opacity: fade(t, 1.8) }); set(guess, { opacity: between(t, T.guess, T.reveal) });
        set(f2x, { opacity: fade(t, T.example), transform: `translateY(${(1 - fade(t, T.example)) * 22}px)` });
        ring(t);
      };
    } },

  // 7 ─────────────────────────────────────────────────────────────────────
  { id: 7, name: "Áp phích điện ảnh", mechanic: "Ảnh tràn khung, máy quay đẩy chậm; đếm ngược kiểu đầu cuộn phim; nghĩa hiện như tên phim, cuối hé thành ngữ kế tiếp.",
    build(s) {
      s.style.background = "#000";
      const view = el(s, "left:0;top:0;width:1280px;height:720px;overflow:hidden");
      const im = el(view, "left:0;top:0;width:1280px;height:720px");
      const poster = swap(im, D.lit, D.fig, "left:0;top:0;width:1280px;height:720px");
      const dim = el(view, "left:0;top:0;width:1280px;height:720px;background:linear-gradient(180deg,rgba(0,0,0,.05) 40%,rgba(0,0,0,.85))");
      const dark = el(view, "left:0;top:0;width:1280px;height:720px;background:#0A0A0A");
      const top = el(s, "left:0;top:0;width:1280px;height:76px;background:#000"), bot = el(s, "left:0;top:644px;width:1280px;height:76px;background:#000");
      const name = el(s, "left:0;top:470px;width:1280px;text-align:center;font:900 82px/1.1 'Noto Sans Display';color:#fff;text-shadow:0 4px 18px rgba(0,0,0,.8)", D.idiom);
      const sub = el(s, "left:0;top:662px;width:1280px;text-align:center;font-size:28px;color:#F2C14E;font-weight:600", D.literalVi + "?");
      const leader = el(s, "left:0;top:0;width:1280px;height:720px");
      el(leader, "left:0;top:359px;width:1280px;height:2px;background:#F2EBDD;opacity:.6"); el(leader, "left:639px;top:0;width:2px;height:720px;background:#F2EBDD;opacity:.6");
      el(leader, "left:390px;top:110px;width:500px;height:500px;border-radius:50%;border:4px solid #F2EBDD;opacity:.7");
      const sweep = el(leader, "left:390px;top:110px;width:500px;height:500px;border-radius:50%");
      const num = el(leader, "left:390px;top:110px;width:500px;height:500px;text-align:center;font:900 300px/490px 'Noto Serif Display';color:#fff");
      el(leader, "left:0;top:628px;width:1280px;text-align:center;font-size:32px;font-weight:700;color:#F2C14E", "Đoán nghĩa trước khi xem tiếp");
      const title = el(s, "left:0;top:372px;width:1280px;text-align:center;font:900 124px/1.1 'Noto Serif Display';color:#F2C14E;text-shadow:0 6px 30px rgba(0,0,0,.9)", D.vi);
      const tag = el(s, "left:190px;top:540px;width:900px;text-align:center;font:italic 36px/1.45 'Noto Serif Display';color:#fff;text-shadow:0 3px 14px rgba(0,0,0,.95)", D.en);
      const cc = box(s, "left:100px;top:490px;width:1080px;height:150px;text-align:center", P("font-size:36px;font-weight:700;color:#fff;line-height:1.35;text-shadow:0 2px 10px #000", mark('<span style="color:#F2C14E">', "</span>")) + P("font-size:25px;color:#E6E6E6;margin-top:8px;text-shadow:0 2px 10px #000", D.exVi));
      const nx = el(s, "left:0;top:76px;width:1280px;height:568px;background:#000");
      el(nx, "left:0;top:206px;width:1280px;text-align:center;font-size:32px;color:#bbb", "Hồi sau");
      el(nx, "left:0;top:262px;width:1280px;text-align:center;font:900 82px 'Noto Sans Display';color:#fff", D.others[3].i);
      return (t) => {
        const z = t < T.reveal ? 1.02 + 0.09 * seg(t, 0, T.guess) : 1.16 - 0.12 * seg(t, T.reveal, T.close);
        set(im, { transform: `scale(${z})`, opacity: fade(t, 0, 0.8) }); poster(t >= T.reveal ? 1 : 0);
        const bars = 1 - out(seg(t, 0, 0.9)) * 0; top.style.opacity = bot.style.opacity = bars;
        set(name, { opacity: Math.min(fade(t, T.idiom), 1 - fade(t, T.guess - 0.3)), letterSpacing: lerp(6, 0, out(seg(t, T.idiom, 3))) + "px" });
        set(sub, { opacity: between(t, 1.7, T.guess) });
        const k = count(t); const on = t >= T.guess && t < T.reveal;
        leader.style.display = on ? "block" : "none"; dark.style.opacity = on ? 0.82 : 0.18 * fade(t, T.reveal + 0.5) * (1 - fade(t, T.close));
        if (on) { num.textContent = k ? k.n : ""; sweep.style.background = k ? `conic-gradient(rgba(242,193,78,.38) ${k.p * 360}deg, transparent 0)` : "none"; }
        set(dim, { opacity: t >= T.reveal ? 1 : 0.7 });
        const lift = io(seg(t, T.example - 0.2, T.example + 0.5));
        set(title, { opacity: t >= T.reveal ? 1 : 0, transform: `translateY(${-lift * 24}px) scale(${lerp(1.5, 1, out(seg(t, T.reveal, T.reveal + 0.35))) * lerp(1, 0.68, lift)})` });
        set(tag, { opacity: between(t, T.reveal + 0.8, T.example) });
        set(cc, { opacity: fade(t, T.example + 0.2) });
        set(nx, { opacity: fade(t, T.close + 0.5, 0.5) });
        if (t > T.close + 0.5) { title.style.opacity = cc.style.opacity = 1 - fade(t, T.close + 0.5, 0.3); }
      };
    } },

  // 8 ─────────────────────────────────────────────────────────────────────
  { id: 8, name: "Ghép mảnh", mechanic: "Mảnh ghép bay vào thành hình nghĩa đen; mỗi giây đếm ngược lật hé một mảnh của hình nghĩa thật; hết giờ lật cả bức.",
    build(s) {
      s.style.background = "#0F1A2A";
      const W = 256, H = 560 / 3, tiles = [];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
        const tile = el(s, `left:${c * W}px;top:${r * H}px;width:${W}px;height:${H}px;overflow:hidden`);
        const shots = [D.lit, D.fig, D.fun].map((src) => img(tile, src, `left:${-c * W}px;top:${-r * H}px;width:1280px;height:560px;object-position:50% 20%`));
        tiles.push({ tile, shots, r, c, n: r * 5 + c });
      }
      const hints = { 10: T.c3, 4: T.c2, 12: T.c1 };
      const idiom = el(s, "left:48px;top:574px;white-space:nowrap;font:900 60px/78px 'Noto Sans Display';color:#fff", D.idiom);
      const ask = el(s, "left:50px;top:660px;font-size:27px;color:#5EEAD4", D.literalVi + "?");
      const guess = el(s, "left:50px;top:660px;font-size:27px;font-weight:800;color:#FDE68A", "Đoán nghĩa trước khi xem tiếp");
      const mean = el(s, "left:48px;top:570px;white-space:nowrap;font:800 56px/78px 'Be Vietnam Pro';color:#5EEAD4", D.vi);
      const en = el(s, "left:50px;top:660px;font-size:27px;color:#fff", D.en);
      const tag = el(s, "left:730px;top:592px;width:500px;text-align:right;font:800 34px 'Noto Sans Display';color:#7C8DAA", D.idiom);
      const ex = box(s, "left:0;top:560px;width:1280px;height:160px;text-align:center;background:#0F1A2A", P("font-size:36px;font-weight:700;color:#fff;line-height:1.35", mark('<span style="color:#5EEAD4">', "</span>")) + P("font-size:24px;color:#9FB0C9;margin-top:8px", D.exVi));
      const ring = countdownRing(s, 1180, 640, 66, "#FDE68A", "rgba(255,255,255,.15)", "#fff");
      return (t) => {
        const joined = fade(t, T.reveal + 1.2, 0.4);
        tiles.forEach((q) => {
          const inn = out(seg(t, 0.1 + ((q.n * 7) % 15) * 0.05, 0.75 + ((q.n * 7) % 15) * 0.05));
          const first = hints[q.n] ?? T.reveal + (q.c + q.r) * 0.11, second = T.close + (q.c + q.r) * 0.09;
          const a = seg(t, first, first + 0.45), b = seg(t, second, second + 0.45), flip = b > 0 ? b : a;
          const shot = b > 0.5 ? 2 : a > 0.5 ? 1 : 0;
          q.shots.forEach((im, i) => (im.style.opacity = i === shot ? 1 : 0));
          const gap = b > 0 ? 1 - 0.025 * Math.sin(b * Math.PI) : lerp(0.968, 1, joined);
          set(q.tile, { opacity: inn, transform: `translate(${(1 - inn) * ((q.c - 2) * 260)}px, ${(1 - inn) * ((q.r - 1) * 420 + (q.c % 2 ? 160 : -160))}px) rotate(${(1 - inn) * ((q.n % 5) - 2) * 24}deg) scale(${gap}) scaleX(${Math.max(0.02, Math.abs(Math.cos(flip * Math.PI)))})` });
        });
        set(idiom, { opacity: Math.min(fade(t, T.idiom), 1 - fade(t, T.reveal + 0.8, 0.2)) });
        set(ask, { opacity: between(t, 1.8, T.guess) }); set(guess, { opacity: between(t, T.guess, T.reveal) });
        const m = fade(t, T.reveal + 1.0);
        set(mean, { opacity: m, transform: `translateY(${(1 - m) * 26}px)` }); set(en, { opacity: m }); set(tag, { opacity: m });
        set(ex, { opacity: fade(t, T.example) });
        ring(t);
      };
    } },

  // 9 ─────────────────────────────────────────────────────────────────────
  { id: 9, name: "Máy ảnh hẹn giờ", mechanic: "Khung ngắm máy ảnh bắt nét cảnh nghĩa đen; đếm ngược như hẹn giờ chụp; loé đèn, tấm ảnh in ra hiện dần cảnh nghĩa thật.",
    build(s) {
      s.style.background = "#B9875A";
      s.style.backgroundImage = "radial-gradient(rgba(90,55,25,.35) 12%, transparent 14%), radial-gradient(rgba(255,230,190,.25) 10%, transparent 12%)";
      s.style.backgroundSize = "23px 23px, 31px 31px";
      const live = el(s, "left:0;top:0;width:1280px;height:720px;overflow:hidden;background:#000");
      const im = img(live, D.lit, "left:0;top:0;width:1280px;height:720px");
      el(live, "left:0;top:440px;width:1280px;height:280px;background:linear-gradient(transparent, rgba(0,0,0,.85))");
      for (const [x, y, a, b] of [[36, 36, "top", "left"], [1164, 36, "top", "right"], [36, 604, "bottom", "left"], [1164, 604, "bottom", "right"]]) el(live, `left:${x}px;top:${y}px;width:80px;height:80px;border-${a}:7px solid #fff;border-${b}:7px solid #fff`);
      const focus = el(live, "width:230px;height:230px;border:4px solid #FFD84D;border-radius:10px");
      el(live, "left:66px;top:62px;width:18px;height:18px;border-radius:50%;background:#FF4D4D");
      el(live, "left:96px;top:56px;font-size:24px;font-weight:700;color:#fff;text-shadow:0 2px 8px #000", "Hẹn giờ 3 giây");
      const name = el(live, "left:0;top:520px;width:1280px;text-align:center;font:900 74px/1.2 'Noto Sans Display';color:#fff;text-shadow:0 4px 14px #000", D.idiom);
      const ask = el(live, "left:0;top:630px;width:1280px;text-align:center;font-size:29px;color:#FFE9A8", D.literalVi + "?");
      const guess = el(live, "left:0;top:630px;width:1280px;text-align:center;font-size:32px;font-weight:800;color:#FFD84D", "Đoán nghĩa trước khi xem tiếp");
      const ring = countdownRing(live, 1090, 190, 92, "#FFD84D", "rgba(0,0,0,.45)", "#fff");
      const print = (src, caption) => {
        const w = el(s, "left:56px;top:44px;width:724px;height:624px;background:#FFFDF8;box-shadow:0 26px 40px rgba(40,20,5,.45)");
        const shot = img(w, src, "left:26px;top:26px;width:672px;height:466px");
        box(w, "left:20px;top:502px;width:684px;height:108px;text-align:center", P("font:italic 800 44px/1.25 'Spectral';color:#22302A", caption));
        el(w, "left:344px;top:-16px;width:36px;height:36px;border-radius:50%;background:#D6453D;box-shadow:0 6px 8px rgba(0,0,0,.35)");
        return { w, shot };
      };
      const one = print(D.fig, D.vi), two = print(D.fun, "Rosie làm trời nắng cho ông");
      const note = (top, h, html) => { const n = el(s, `left:826px;top:${top}px;width:410px;height:${h}px;background:#FFFDF8;box-shadow:0 16px 24px rgba(40,20,5,.35)`); box(n, `left:0;top:0;width:410px;height:${h}px;padding:0 28px;text-align:center`, html); return n; };
      const n1 = note(70, 220, P("font:900 38px/1.25 'Noto Sans Display';color:#22302A", D.idiom) + P("font-size:25px;line-height:1.45;color:#5A4A3A;margin-top:14px", D.en));
      const n2 = note(320, 320, P("font-size:31px;font-weight:700;line-height:1.45;color:#22302A", mark('<span style="background:#FFE39A">', "</span>")) + P("font-size:21px;line-height:1.5;color:#6B5A48;margin-top:16px", D.exVi));
      const flash = el(s, "left:0;top:0;width:1280px;height:720px;background:#fff");
      return (t) => {
        set(im, { transform: `scale(${1.02 + 0.06 * seg(t, 0, T.reveal)})` });
        const m = io(seg(t, 1.1, 2.2)), k = count(t);
        set(focus, { left: lerp(780, 400, m) + "px", top: lerp(250, 150, m) + "px", transform: `scale(${1 + (k ? 0.12 * (1 - clamp(k.p / 0.25)) : 0.03 * Math.sin(t * 6))})`, opacity: t < 0.6 || (k && k.p > 0.8) ? 0.25 : 1 });
        live.style.display = t < T.reveal ? "block" : "none";
        set(name, { opacity: fade(t, T.idiom) }); set(ask, { opacity: between(t, 1.8, T.guess) }); set(guess, { opacity: between(t, T.guess, T.reveal) });
        const p = out(seg(t, T.reveal + 0.1, T.reveal + 0.8)), dev = seg(t, T.reveal + 0.2, T.reveal + 1.7);
        set(one.w, { display: t >= T.reveal ? "block" : "none", transform: `translateY(${(1 - p) * 700}px) rotate(${lerp(9, -2.2, p)}deg)` });
        one.shot.style.filter = `brightness(${lerp(2.6, 1, dev)}) saturate(${dev})`;
        const q = pop(t, T.close + 0.15, 0.5);
        set(two.w, { display: t >= T.close + 0.15 ? "block" : "none", transform: `rotate(${lerp(-14, 2.4, q)}deg) scale(${lerp(1.35, 1, q)})` });
        set(n1, { opacity: fade(t, T.reveal + 1.2), transform: `translateX(${(1 - fade(t, T.reveal + 1.2)) * 60}px) rotate(1.4deg)` });
        set(n2, { opacity: fade(t, T.example), transform: `translateY(${(1 - fade(t, T.example)) * 60}px) rotate(-1.2deg)` });
        flash.style.opacity = Math.max(t >= T.reveal ? 1 - seg(t, T.reveal, T.reveal + 0.5) : 0, t >= T.close ? 0.85 * (1 - seg(t, T.close, T.close + 0.4)) : 0);
        ring(t);
      };
    } },

  // 10 ────────────────────────────────────────────────────────────────────
  { id: 10, name: "Nghe và nhắc lại", mechanic: "Hình lớn phía trên; chữ sáng theo giọng đọc; đếm ngược đoán nghĩa; sau câu ví dụ có lượt đọc theo chậm cho người học.",
    build(s) {
      s.style.background = "#12162A";
      const stagePic = el(s, "left:0;top:0;width:1280px;height:456px;overflow:hidden");
      const pics = el(stagePic, "left:0;top:0;width:1280px;height:456px;transform-origin:50% 30%");
      const [, sick, sun] = [D.lit, D.fig, D.fun].map((src) => img(pics, src, "left:0;top:0;width:1280px;height:456px;object-position:50% 22%"));
      const words = D.idiom.split(" ");
      const head = box(s, "left:0;top:482px;width:1280px;height:130px;text-align:center", P("font:900 86px/1.2 'Noto Sans Display';color:#fff", words.map((w) => `<span class="w" style="padding:0 12px;border-radius:14px">${w}</span>`).join(" ")));
      const spans = [...head.querySelectorAll(".w")];
      const ask = el(s, "left:0;top:630px;width:1280px;text-align:center;font-size:30px;color:#AEB6DA", D.literalVi + "?");
      const guess = el(s, "left:0;top:630px;width:1280px;text-align:center;font-size:32px;font-weight:800;color:#FFD166", "Đoán nghĩa trước khi xem tiếp");
      const mean = box(s, "left:0;top:470px;width:1280px;height:240px;text-align:center", P("font:800 34px 'Noto Sans Display';color:#AEB6DA", D.idiom) + P("font:800 70px/1.3 'Be Vietnam Pro';color:#FF7A5C", D.vi) + P("font-size:28px;color:#fff", D.en));
      const from = D.ex.indexOf(D.exKey), to = from + D.exKey.length; let at = 0;
      const parts = D.ex.split(" ").map((w) => { const i = D.ex.indexOf(w, at); at = i + w.length; return { w, key: i >= from && i < to, weight: w.length + 2 + (/[,.;]$/.test(w) ? 4 : 0) }; });
      const sum = parts.reduce((a, p) => a + p.weight, 0); let acc = 0;
      parts.forEach((p) => { p.start = acc / sum; acc += p.weight; });
      const line = box(s, "left:50px;top:474px;width:1180px;height:170px;text-align:center", P("text-wrap:balance;font-size:48px;font-weight:800;line-height:1.5", parts.map((p) => `<span class="x" style="padding:0 5px;border-radius:10px">${p.w}</span>`).join(" ")));
      const xs = [...line.querySelectorAll(".x")];
      const vi = el(s, "left:0;top:652px;width:1280px;text-align:center;font-size:26px;color:#AEB6DA", D.exVi);
      const ringBack = el(s, "left:1048px;top:44px;width:184px;height:184px;border-radius:50%;background:rgba(18,22,42,.82)");
      const ring = countdownRing(s, 1140, 136, 86, "#FFD166", "rgba(255,255,255,.18)", "#fff");
      const turnPill = el(s, "left:40px;top:36px;height:76px;padding:0 30px 0 84px;border-radius:38px;background:#FF7A5C;white-space:nowrap;font:800 32px/76px 'Be Vietnam Pro';color:#fff", 'Đến lượt bạn: đọc theo<svg width="40" height="52" style="position:absolute;left:30px;top:12px"><rect x="11" y="2" width="18" height="30" rx="9" fill="#fff"/><path d="M3 22a17 17 0 0 0 34 0M20 40v9M10 49h20" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>');
      const bar = el(s, "left:0;top:706px;height:14px;background:#FF7A5C");
      const YOU = 15.4, GO = 15.9, STOP = 19.5;
      return (t) => {
        set(pics, { transform: `scale(${1.03 + 0.05 * seg(t, 0, T.reveal) - 0.05 * seg(t, T.reveal, T.close)})`, opacity: fade(t, 0, 0.6) });
        sick.style.opacity = fade(t, T.reveal, 0.35); sun.style.opacity = fade(t, T.close, 0.6);
        spans.forEach((w, i) => { const on = T.idiom + i * 0.42, hot = t >= on && t < on + 0.5; set(w, { opacity: t >= on ? 1 : 0.12, background: hot ? "#FF7A5C" : "transparent" }); });
        set(head, { opacity: 1 - fade(t, T.reveal, 0.2) });
        set(ask, { opacity: between(t, 2.2, T.guess) }); set(guess, { opacity: between(t, T.guess, T.reveal) });
        set(mean, { opacity: between(t, T.reveal + 0.2, T.example, 0.3), transform: `translateY(${(1 - fade(t, T.reveal + 0.2)) * 30}px)` });
        set(line, { opacity: fade(t, T.example) }); set(vi, { opacity: fade(t, T.example + 0.4) });
        const yours = t >= YOU, prog = yours ? seg(t, GO, STOP) : seg(t, T.say, T.say + 3.4), started = yours ? t >= GO : t >= T.say;
        parts.forEach((p, i) => {
          const lit = started && prog >= p.start;
          set(xs[i], { color: lit ? "#fff" : "#59618C", background: lit && p.key ? "#FF7A5C" : "transparent", textDecoration: yours && lit && !p.key ? "underline" : "none", textDecorationColor: "#FF7A5C", textDecorationThickness: "5px", textUnderlineOffset: "10px" });
        });
        set(turnPill, { opacity: yours ? 1 : 0, transform: `scale(${pop(t, YOU) * (1 + (yours && t < STOP ? 0.025 * Math.sin(t * 9) : 0))})` });
        bar.style.width = (yours ? seg(t, GO, STOP) * 1280 : 0) + "px";
        ringBack.style.display = count(t) ? "block" : "none";
        ring(t);
      };
    } },

];
