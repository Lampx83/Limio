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
  { id: 1, name: "Thẻ lật", mechanic: "Mặt trước là hình nghĩa đen; đếm ngược; lật thẻ ra nghĩa bóng; cất vào hộp «đã thuộc».",
    build(s) {
      s.style.background = "radial-gradient(ellipse at 50% 38%, #16867B 0%, #0D625A 62%, #094A44 100%)";
      el(s, "left:56px;top:34px;color:#CDEDE6;font-size:24px;font-weight:600", `${D.course}, bài ${D.lesson}`);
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
      const tray = el(s, "left:1056px;top:430px;width:180px;height:120px;border:5px solid #FFE08A;border-top:0;border-radius:0 0 18px 18px");
      el(tray, "left:-5px;top:126px;width:180px;text-align:center;color:#FFE08A;font-weight:700;font-size:24px", "Đã thuộc");
      return (t) => {
        const e = pop(t, 0.1, 0.7);
        set(title, { opacity: fade(t, 0.5) });
        const k = count(t), shake = k ? Math.sin(t * 38) * 1.4 * (1 - clamp(k.p / 0.35)) : 0;
        const flip = io(seg(t, T.reveal, T.reveal + 0.8)), go = io(seg(t, T.close + 0.4, T.close + 1.6));
        set(deck, { transform: `translate(${lerp(0, 440, go)}px, ${(1 - e) * 560 + lerp(0, 112, go)}px) scale(${lerp(1, 0.2, go)}) rotate(${shake}deg)` });
        set(card, { transform: `rotateY(${flip * 180}deg)` });
        under.forEach((u) => (u.style.opacity = go > 0 ? 1 - go : 0.4));
        set(m1, { opacity: fade(t, T.reveal + 0.7), transform: `translateY(${(1 - fade(t, T.reveal + 0.7)) * 18}px)` });
        set(m2, { opacity: fade(t, T.reveal + 1.3) });
        set(guess, { opacity: between(t, T.guess, T.reveal) });
        set(strip, { opacity: between(t, T.example, T.close + 0.5), transform: `translateY(${(1 - fade(t, T.example)) * 40}px)` });
        set(tray, { opacity: fade(t, T.close) });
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
      cap(a, "left:14px;top:14px", "Nghĩa đen: " + D.literalVi.toLowerCase()); cap(a, "left:14px;bottom:14px;background:#fff;font-size:30px;font-weight:800", D.idiom);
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
  { id: 3, name: "Đố vui sân khấu", mechanic: "Bốn đáp án A–D, người học chọn trong lúc đếm ngược; đáp án sai rơi xuống, đáp án đúng phóng to.",
    build(s) {
      s.style.background = "linear-gradient(180deg,#2B1560 0%,#4A1F8F 70%,#1D0E45 70%,#120834 100%)";
      for (let k = 0; k < 22; k++) el(s, `left:${14 + k * 58}px;top:10px;width:16px;height:16px;border-radius:50%;background:#FFE27A`);
      const lamps = [...s.children];
      const frame = el(s, "left:358px;top:46px;width:564px;height:322px;border-radius:20px;background:#FFC53D;padding:0");
      const pic = swap(frame, D.lit, D.fig, "left:10px;top:10px;width:544px;height:302px;border-radius:12px");
      const q = el(s, "left:0;top:382px;width:1280px;text-align:center;color:#fff;font-size:34px;font-weight:700", `«${D.idiom}» nghĩa là gì?`);
      const cols = ["#E8455B", "#1F9E89", "#E68A00", "#2F7BEA"];
      const opts = D.options.map((o, i) => {
        const x = 80 + (i % 2) * 570, y = 450 + Math.floor(i / 2) * 118;
        const b = el(s, `left:${x}px;top:${y}px;width:550px;height:100px;border-radius:50px;background:${cols[i]};border:5px solid #fff`);
        el(b, "left:12px;top:13px;width:64px;height:64px;border-radius:50%;background:#fff;text-align:center;font:800 32px/64px 'Be Vietnam Pro';color:#2B1560", "ABCD"[i]);
        box(b, "left:90px;top:0;width:440px;height:90px;color:#fff;font-size:27px;font-weight:700;line-height:1.25", o);
        return { b, x, y };
      });
      const ring = countdownRing(s, 1110, 205, 92, "#FFE27A", "rgba(255,255,255,.15)", "#fff");
      const think = el(s, "left:40px;top:150px;width:290px;text-align:center;color:#FFE27A;font-size:30px;font-weight:800;line-height:1.35", "Đoán nghĩa<br>trước khi xem tiếp");
      const win = el(s, "left:140px;top:400px;width:1000px;height:150px;border-radius:24px;background:#1F9E89;border:6px solid #FFE27A");
      box(win, "left:0;top:0;width:988px;height:138px;text-align:center;color:#fff", P("font-size:52px;font-weight:800", D.vi) + P("font-size:24px;color:#E4FFF9", D.en));
      const rib = el(s, "left:70px;top:578px;width:1140px;height:112px;border-radius:16px;background:#fff");
      box(rib, "left:0;top:0;width:1140px;height:112px;text-align:center;padding:0 24px", P("font-size:29px;font-weight:700;color:#2B1560", mark('<span style="color:#E8455B">', "</span>")) + P("font-size:21px;color:#5B4B86", D.exVi));
      const score = el(s, "left:1000px;top:130px;width:230px;height:150px;border-radius:50%;background:#FFE27A;text-align:center;font:800 64px/150px 'Be Vietnam Pro';color:#2B1560", "+10");
      const bits = Array.from({ length: 70 }, (_, k) => el(s, `width:12px;height:20px;background:${cols[k % 4]};left:${(k * 197) % 1280}px;top:-30px`));
      return (t) => {
        lamps.slice(0, 22).forEach((l, k) => (l.style.opacity = (Math.floor(t * 4) + k) % 3 ? 0.4 : 1));
        set(frame, { transform: `scale(${pop(t, 0.1, 0.6)})` }); pic(fade(t, T.reveal + 1.1, 0.5)); set(q, { opacity: fade(t, 1.6) });
        opts.forEach((o, i) => {
          const inn = pop(t, 2.2 + i * 0.22), win_ = i === D.answer;
          const fall = io(seg(t, T.reveal + 0.15 + i * 0.12, T.reveal + 0.9 + i * 0.12));
          const flash = win_ && t > T.reveal && t < T.reveal + 1.1 ? (Math.floor(t * 8) % 2 ? 1.07 : 1) : 1;
          set(o.b, { opacity: t < 2.2 ? 0 : win_ ? 1 - fade(t, T.reveal + 1.1) : 1, transform: `translateY(${win_ ? 0 : fall * 420}px) rotate(${win_ ? 0 : fall * (i % 2 ? 24 : -24)}deg) scale(${inn * flash})` });
        });
        set(think, { opacity: between(t, T.guess, T.reveal) });
        set(win, { opacity: fade(t, T.reveal + 1.1), transform: `scale(${pop(t, T.reveal + 1.1)})` });
        set(q, { opacity: between(t, 1.6, T.reveal + 1.2) });
        set(rib, { opacity: fade(t, T.example), transform: `translateY(${(1 - pop(t, T.example)) * 140}px)` });
        set(score, { opacity: t > T.close ? 1 : 0, transform: `rotate(-10deg) scale(${pop(t, T.close)})` });
        bits.forEach((c, k) => { const u = t - T.close - (k % 10) * 0.05; set(c, { opacity: u > 0 ? 1 : 0, transform: `translateY(${u * (230 + (k % 7) * 55)}px) rotate(${u * (180 + k * 9)}deg)` }); });
        ring(t);
      };
    } },

  // 4 ─────────────────────────────────────────────────────────────────────
  { id: 4, name: "Mặt chữ và nghĩa thật", mechanic: "Màn hình chia đôi: bên trái diễn đúng mặt chữ, bên phải che kín; đếm ngược trên đường chia rồi quét mở nghĩa thật.",
    build(s) {
      s.style.background = "#14213D";
      const right = el(s, "left:0;top:0;width:1280px;height:720px;background:#14213D");
      const hidden = el(right, "left:760px;top:170px;width:400px;text-align:center;color:#FCA311;font:900 280px/320px 'Noto Sans Display'", "?");
      const mean = el(right, "left:600px;top:36px;width:640px;height:590px");
      el(mean, "left:0;top:0;font-size:28px;font-weight:700;color:#FCA311", "Nghĩa thật");
      const fp = img(mean, D.fig, "left:0;top:60px;width:640px;height:330px;border:8px solid #FCA311;object-position:50% 25%");
      const m1 = el(mean, "left:0;top:402px;width:640px;font:800 50px/1.3 'Be Vietnam Pro';color:#fff", D.vi);
      const m2 = el(mean, "left:0;top:470px;width:640px;font-size:25px;line-height:1.4;color:#C9D6F2", D.en);
      const exb = el(mean, "left:0;top:514px;width:640px;border-top:3px solid #FCA311;padding-top:10px");
      exb.innerHTML = `<div class="flow"><p style="font-size:21px;font-weight:600;color:#fff;line-height:1.4">${mark('<span style="color:#FCA311;text-decoration:underline">', "</span>")}</p><p style="font-size:17px;color:#9FB0D6;margin-top:4px">${D.exVi}</p></div>`;
      const left = el(s, "left:0;top:0;height:720px;overflow:hidden;background:#FFC93C");
      el(left, "left:56px;top:36px;font-size:28px;font-weight:700;color:#14213D", "Mặt chữ");
      const pic = el(left, "left:46px;top:96px;width:548px;height:400px;border:10px solid #14213D;overflow:hidden");
      const im = img(pic, D.lit, "left:-90px;top:0;width:682px;height:380px");
      const lit = el(left, "left:56px;top:520px;width:540px;font-size:36px;font-weight:800;line-height:1.3;color:#14213D", D.literalVi);
      const bar = el(s, "top:0;width:12px;height:720px;background:#fff");
      const name = el(s, "left:0;top:630px;width:1280px;height:90px;background:#fff;text-align:center;font:800 46px/90px 'Be Vietnam Pro';color:#14213D", D.idiom);
      const guess = el(s, "left:420px;top:452px;width:440px;height:62px;border-radius:31px;background:#fff;text-align:center;font:700 25px/62px 'Be Vietnam Pro';color:#14213D", "Đoán nghĩa trước khi xem tiếp");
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
        set(m2, { opacity: fade(t, T.reveal + 1.3) }); set(mean.firstChild, { opacity: fade(t, T.reveal + 0.5) });
        set(fp, { opacity: fade(t, T.reveal + 0.35, 0.5) });
        set(exb, { opacity: fade(t, T.example), transform: `translateY(${(1 - fade(t, T.example)) * 30}px)` });
        set(name, { transform: `translateY(${(1 - pop(t, 0.7)) * 100}px)` });
        set(guess, { opacity: between(t, T.guess, T.reveal) });
        disc.style.display = count(t) ? "block" : "none";
        ring(t);
      };
    } },

  // 5 ─────────────────────────────────────────────────────────────────────
  { id: 5, name: "Sổ tay dán ảnh", mechanic: "Ảnh dán băng keo vào sổ ô li, giấy nhớ đếm ngược, bút dạ tô nghĩa, cuối đóng dấu «đã nhớ».",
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
      el(real, "left:0;top:350px;width:590px;text-align:center;font:italic 600 31px 'Spectral';color:#33415C", "Thật ra: ông thấy trong người không khoẻ");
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
      const stamp = el(s, "left:946px;top:452px;width:270px;height:112px;border:8px double #E63946;border-radius:16px;text-align:center;font:800 44px/96px 'Be Vietnam Pro';color:#E63946;background:rgba(255,255,255,.9)", "Đã nhớ");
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
        set(stamp, { opacity: t > T.close ? 0.92 : 0, transform: `rotate(-13deg) scale(${lerp(2.6, 1, out(seg(t, T.close, T.close + 0.25)))})` });
        ring(t);
      };
    } },

  // 6 ─────────────────────────────────────────────────────────────────────
  { id: 6, name: "Tin nhắn bạn bè", mechanic: "Mẹ Claire và bé Rosie trong dàn phim nhắn tin: mẹ dùng thành ngữ, con hiểu theo mặt chữ; bình chọn đếm ngược rồi giải thích.",
    build(s) {
      s.style.background = "#E7ECF5";
      const side = el(s, "left:0;top:0;width:520px;height:720px;background:#3A2E8C");
      el(side, "left:48px;top:52px;width:430px;color:#fff;font:800 56px/1.2 'Be Vietnam Pro'", D.idiom);
      const sv = el(side, "left:48px;top:292px;width:430px;color:#FFD166;font:800 52px/1.2 'Be Vietnam Pro'", D.vi);
      const se = el(side, "left:48px;top:374px;width:420px;color:#D9D4FF;font-size:26px;line-height:1.55", D.en);
      el(side, "left:48px;top:640px;color:#B9B2F0;font-size:22px", `${D.course}, bài ${D.lesson}: ${D.topic}`);
      const view = el(s, "left:560px;top:0;width:680px;height:720px;overflow:hidden");
      const list = el(view, "left:0;top:0;width:680px");
      let y = 24; const msgs = [];
      const add = (who, at, h, html, w = 520) => {
        const me = who === "Rosie";
        const row = el(list, `left:0;top:${y}px;width:680px;height:${h}px`);
        const av = el(row, `${me ? "right:0" : "left:0"};bottom:0;width:62px;height:62px;border-radius:50%;overflow:hidden;background:#fff`);
        img(av, me ? D.rosie : D.claire, me ? "left:-99px;top:-42px;width:260px;height:146px" : "left:-60px;top:-10px;width:182px;height:102px");
        const b = el(row, `${me ? "right:76px" : "left:76px"};top:0;width:${w}px;height:${h}px;border-radius:26px;overflow:hidden;background:${me ? "#4C6FFF" : "#fff"};color:${me ? "#fff" : "#1E2340"}`, html);
        msgs.push({ row, b, at, bottom: y + h, me }); y += h + 18;
        return b;
      };
      const text = (h, v) => `<div class="flow" style="display:flex!important;flex-direction:column;justify-content:center;height:${h}px;padding:0 26px">${v}</div>`;
      add("Claire", 0.5, 86, text(86, `<p style="font-size:27px;font-weight:600">Grandpa's ${D.idiom} today.</p>`), 560);
      const photo = add("Claire", 1.4, 250, "", 450); img(photo, D.lit, "left:0;top:0;width:450px;height:250px");
      add("Rosie", 2.7, 86, text(86, `<p style="font-size:28px">Ông đang đứng dưới mưa ạ??</p>`), 460);
      const poll = add("Claire", T.guess, 150, "", 560);
      el(poll, "left:26px;top:20px;font-size:26px;font-weight:700", "Đoán nghĩa trước khi xem tiếp");
      const bars = [["Ông hơi ốm, trong người không khoẻ", 82], ["Ông đang đứng ngoài trời mưa", 90]].map(([n, v], i) => {
        const r = el(poll, `left:26px;top:${64 + i * 38}px;width:508px;height:32px;border-radius:16px;background:#EDEFF8;overflow:hidden`);
        const f = el(r, "left:0;top:0;height:32px;background:#CBD3FF"); el(r, "left:14px;top:2px;font-size:19px;line-height:28px;white-space:nowrap;color:#1E2340", n); return { r, f, v, i };
      });
      add("Claire", T.reveal + 0.4, 124, text(124, `<p style="font-size:30px;font-weight:700">Nghĩa là: ${D.vi.toLowerCase()}.</p><p style="font-size:20px;color:#5A6080">Mệt trong người, không liên quan đến thời tiết.</p>`), 560);
      const sick = add("Claire", T.reveal + 1.8, 250, "", 450); img(sick, D.fig, "left:0;top:0;width:450px;height:250px;object-position:50% 25%");
      add("Claire", T.example, 150, text(150, `<p style="font-size:16px;color:#8E5BD9;font-weight:700;margin-bottom:4px">Ông vừa nhắn mẹ:</p><p style="font-size:26px;font-weight:600;line-height:1.35">${mark('<span style="background:#FFE59A">', "</span>")}</p><p style="font-size:19px;color:#5A6080;margin-top:6px">${D.exVi}</p>`), 580);
      add("Rosie", T.close, 86, text(86, `<p style="font-size:28px;font-weight:600">Con làm trời nắng cho ông đây!</p>`), 480);
      const sun = add("Rosie", T.close + 0.9, 250, "", 450); img(sun, D.fun, "left:0;top:0;width:450px;height:250px;object-position:50% 25%");
      const typing = el(view, "left:76px;top:636px;width:120px;height:56px;border-radius:28px;background:#fff");
      const tdots = [0, 1, 2].map((k) => el(typing, `left:${28 + k * 26}px;top:22px;width:13px;height:13px;border-radius:50%;background:#8A90B0`));
      const ring = countdownRing(side, 260, 480, 92, "#FFD166", "rgba(255,255,255,.18)", "#fff");
      return (t) => {
        let bottom = 0, prevBottom = 0, at = 0;
        msgs.forEach((m) => { const k = pop(t, m.at, 0.4); set(m.row, { opacity: t >= m.at ? 1 : 0, transform: `translateY(${(1 - k) * 40}px)` }); if (t >= m.at) { prevBottom = bottom; bottom = m.bottom; at = m.at; } });
        const scroll = lerp(Math.max(0, prevBottom - 690), Math.max(0, bottom - 690), io(seg(t, at, at + 0.45)));
        list.style.top = -scroll + "px";
        bars.forEach((b) => { const grow = out(seg(t, T.c3, T.reveal)); b.f.style.width = grow * (b.i === 0 ? 46 : 54) + "%"; if (t >= T.reveal) { b.f.style.width = b.i === 0 ? "100%" : "0%"; b.f.style.background = "#9BE7B0"; b.r.style.opacity = b.i === 0 ? 1 : 0.45; } });
        const next = msgs.find((m) => m.at > t && m.at - t < 0.8 && !m.me);
        typing.style.display = next ? "block" : "none"; tdots.forEach((d, k) => (d.style.transform = `translateY(${Math.sin(t * 12 - k) * 6}px)`));
        set(sv, { opacity: fade(t, T.reveal + 0.4) }); set(se, { opacity: fade(t, T.reveal + 1.1) });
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
  { id: 8, name: "Bản đồ phiêu lưu", mechanic: "Mỗi bài là một chặng đường bốn trạm (bốn thành ngữ); quân cờ đi tới trạm, mở cảnh, đoán, đóng dấu và thấy tiến độ.",
    build(s) {
      s.style.background = "#8FCB5B";
      const sky = el(s, "left:0;top:0;width:1280px;height:720px", `<svg width="1280" height="720"><path d="M-20 590 C200 520 330 700 560 640 S 920 520 1300 620 L1300 740 L-20 740Z" fill="#4DB8E8"/><path d="M-20 130 C160 190 260 60 470 100 S 760 20 900 -20 L-20 -20Z" fill="#A9DB75"/><path id="road" d="M110 520 C230 520 200 330 330 320 S 470 520 590 480 S 720 230 860 270 S 1010 470 1170 330" fill="none" stroke="#F4DFA6" stroke-width="42" stroke-linecap="round"/><path d="M110 520 C230 520 200 330 330 320 S 470 520 590 480 S 720 230 860 270 S 1010 470 1170 330" fill="none" stroke="#B98B45" stroke-width="5" stroke-dasharray="4 18" stroke-linecap="round"/></svg>`);
      for (const [x, y] of [[60, 250], [105, 285], [470, 215], [510, 190], [690, 560], [740, 585], [1000, 120], [1055, 150], [1180, 500]]) el(s, `left:${x}px;top:${y}px;width:0;height:0;border-left:24px solid transparent;border-right:24px solid transparent;border-bottom:58px solid #3F8F4A`);
      el(s, "left:36px;top:24px;font:800 40px 'Be Vietnam Pro';color:#23431F", `Chặng bài ${D.lesson}: ${D.topic}`);
      const road = sky.querySelector("#road"), len = road.getTotalLength();
      const pts = [[330, 320], [590, 480], [860, 270], [1170, 330]];
      const fr = pts.map(([x, y]) => { let best = 0, bd = 1e9; for (let k = 0; k <= 600; k++) { const p = road.getPointAtLength((len * k) / 600); const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = k / 600; } } return best; });
      const stops = pts.map(([x, y], i) => {
        const c = el(s, `left:${x - 62}px;top:${y - 150}px;width:124px;height:124px;border-radius:50%;overflow:hidden;border:7px solid #fff;box-shadow:0 8px 0 rgba(0,0,0,.18)`);
        if (i === 2) img(c, D.fig, "left:-41px;top:0;width:330px;height:182px");
        const q = el(c, `left:0;top:0;width:110px;height:110px;background:${i < 2 ? "#3F8F4A" : "#F6A93B"};text-align:center;font:800 66px/110px 'Be Vietnam Pro';color:#fff`, i < 2 ? "✓" : "?");
        const name = el(s, `left:${x - 120}px;top:${y - 190}px;width:240px;text-align:center;font:700 19px/30px 'Be Vietnam Pro';color:#23431F`, `<span style="background:#FFFDF3;border-radius:12px;padding:4px 11px">${D.others[i].i}</span>`);
        return { c, q, name };
      });
      const pawn = el(s, "width:56px;height:84px", '<svg width="56" height="84"><path d="M8 82 Q28 34 28 34 Q28 34 48 82Z" fill="#E0443E" stroke="#fff" stroke-width="4"/><circle cx="28" cy="24" r="19" fill="#E0443E" stroke="#fff" stroke-width="4"/></svg>');
      const card = el(s, "left:170px;top:84px;width:940px;height:600px;border-radius:30px;background:#FFFDF3;border:10px solid #B98B45;box-shadow:0 30px 50px rgba(0,0,0,.35)");
      const pic = el(card, "left:200px;top:20px;width:520px;height:290px;border-radius:16px;overflow:hidden");
      const scene = swap(pic, D.lit, D.fig, "left:0;top:0;width:520px;height:290px");
      el(card, "left:0;top:322px;width:920px;text-align:center;font:800 40px 'Be Vietnam Pro';color:#23431F", D.idiom);
      const g = el(card, "left:0;top:400px;width:920px;text-align:center;font-size:28px;font-weight:700;color:#A8611B", "Đoán nghĩa trước khi xem tiếp");
      const ring = countdownRing(card, 460, 506, 62, "#E0443E", "#F0E3C0", "#23431F");
      const mm = box(card, "left:40px;top:384px;width:840px;height:100px;text-align:center", P("font:800 50px/1.2 'Be Vietnam Pro';color:#E0443E", D.vi) + P("font-size:21px;color:#5C5536", D.en));
      const ex = box(card, "left:40px;top:490px;width:840px;height:90px;text-align:center;border-radius:14px;background:#E7F3D8;padding:0 18px", P("font-size:24px;font-weight:700;color:#23431F;line-height:1.35", mark('<span style="color:#E0443E">', "</span>")) + P("font-size:18px;color:#4C6A44", D.exVi));
      const done = el(s, "left:420px;top:620px;width:440px;height:70px;border-radius:35px;background:#fff;text-align:center;font:800 30px/70px 'Be Vietnam Pro';color:#23431F", "Đã qua 3 / 4 trạm");
      return (t) => {
        const walk = io(seg(t, 0.2, 2.2)), on = lerp(fr[1], fr[2], walk), end = io(seg(t, T.close + 0.7, T.close + 2.2));
        const p = road.getPointAtLength(len * lerp(on, fr[3], end));
        set(pawn, { left: p.x - 28 + "px", top: p.y - 78 - Math.abs(Math.sin(t * 11)) * 22 * ((t > 0.2 && t < 2.2) || (end > 0 && end < 1) ? 1 : 0) + "px" });
        stops.forEach((st, i) => { const passed = i < 2 || (i === 2 && t > T.close); st.q.style.display = i === 2 && passed ? "none" : "block"; st.c.style.borderColor = passed ? "#FFD23F" : "#fff"; st.name.style.display = passed ? "block" : "none"; });
        const openC = pop(t, 2.3, 0.55), shut = io(seg(t, T.close, T.close + 0.6));
        set(card, { opacity: t < 2.3 ? 0 : 1 - shut, transform: `translate(${shut * 220}px, ${shut * -60}px) scale(${openC * lerp(1, 0.15, shut)})` });
        set(g, { opacity: between(t, T.guess, T.reveal) }); set(mm, { opacity: fade(t, T.reveal + 0.2), transform: `scale(${pop(t, T.reveal + 0.2)})` });
        set(ex, { opacity: fade(t, T.example) }); set(pic, { transform: `scale(${1 + 0.03 * seg(t, T.reveal, T.close)})` }); scene(fade(t, T.reveal, 0.5));
        set(done, { opacity: fade(t, T.close + 0.6), transform: `scale(${pop(t, T.close + 0.6)})` });
        ring(t);
      };
    } },

  // 9 ─────────────────────────────────────────────────────────────────────
  { id: 9, name: "Bản tin thành ngữ", mechanic: "Trường quay đưa tin: ảnh là hình hiện trường, đồng hồ cho khán giả đoán, dòng tít nêu nghĩa, nhân chứng nói câu ví dụ.",
    build(s) {
      s.style.background = "linear-gradient(160deg,#0B1F4B,#123A7A)";
      for (let k = 0; k < 9; k++) el(s, `left:${-60 + k * 170}px;top:0;width:60px;height:720px;background:rgba(255,255,255,.04);transform:skewX(-18deg)`);
      const bug = el(s, "left:40px;top:26px;height:54px;padding:0 20px;background:#fff;color:#C8102E;font:900 30px/54px 'Noto Sans Display'", "Đài Thành Ngữ");
      el(s, "left:1096px;top:30px;width:150px;height:46px;background:#C8102E;color:#fff;text-align:center;font:800 24px/46px 'Be Vietnam Pro'", "Trực tiếp");
      const screen = el(s, "left:250px;top:100px;width:780px;height:420px;border:6px solid #fff;overflow:hidden");
      const im = el(screen, "left:0;top:0;width:768px;height:408px");
      const [, sickShot, sunShot] = [D.lit, D.fig, D.fun].map((src) => img(im, src, "left:0;top:0;width:768px;height:408px;object-position:50% 20%"));
      const poll = el(s, "left:250px;top:100px;width:780px;height:420px;background:rgba(11,31,75,.92);border:6px solid #fff");
      el(poll, "left:0;top:46px;width:768px;text-align:center;color:#fff;font:800 40px 'Be Vietnam Pro'", "Đoán nghĩa trước khi xem tiếp");
      const ring = countdownRing(poll, 384, 250, 106, "#FFD400", "rgba(255,255,255,.15)", "#fff");
      const strap = el(s, "left:60px;top:500px;width:1160px;height:150px");
      const kick = el(strap, "left:0;top:0;height:46px;padding:0 22px;background:#C8102E;color:#fff;font:800 26px/46px 'Be Vietnam Pro';white-space:nowrap");
      const body = el(strap, "left:0;top:46px;width:1160px;height:104px;background:#fff");
      const txt = box(body, "left:26px;top:0;width:1110px;height:104px;color:#0B1F4B", "");
      const wipe = el(body, "left:0;top:0;height:104px;background:#FFD400");
      const tick = el(s, "left:0;top:668px;width:1280px;height:52px;background:#FFD400;overflow:hidden");
      const line = el(tick, "left:0;top:0;white-space:nowrap;font:700 25px/52px 'Be Vietnam Pro';color:#0B1F4B", (D.others.map((o) => `${o.i}: ${o.vi}`).join("&nbsp;&nbsp;&nbsp;◆&nbsp;&nbsp;&nbsp;") + "&nbsp;&nbsp;&nbsp;◆&nbsp;&nbsp;&nbsp;").repeat(3));
      const states = [
        [0, "Tin nóng", `<p style="font:900 46px 'Noto Sans Display'">Mưa chỉ rơi trúng một mình ông!</p>`],
        [T.guess, "Bình chọn", `<p style="font:800 38px 'Be Vietnam Pro'">«${D.idiom}» nghĩa là gì?</p>`],
        [T.reveal, "Giải nghĩa", `<p style="font:900 44px/1.15 'Be Vietnam Pro'">${D.vi}</p><p style="font-size:23px">${D.en}</p>`],
        [T.example, "Nhân chứng kể", `<p style="font-size:28px;font-weight:700">${mark('<span style="color:#C8102E">', "</span>")}</p><p style="font-size:21px;color:#46577E">${D.exVi}</p>`],
        [T.close, "Dự báo thành ngữ", `<p style="font:800 38px 'Be Vietnam Pro'">Tiếp theo: ${D.others[3].i}</p>`],
      ];
      return (t) => {
        let cur = states[0]; for (const st of states) if (t >= st[0]) cur = st;
        if (kick.textContent !== cur[1]) { kick.textContent = cur[1]; txt.innerHTML = cur[2]; }
        const w = seg(t, cur[0], cur[0] + 0.55); set(wipe, { width: w < 0.5 ? w * 2 * 1160 + "px" : (1 - w) * 2 * 1160 + "px", left: w < 0.5 ? "0px" : 1160 - (1 - w) * 2 * 1160 + "px" });
        txt.style.opacity = w < 0.5 ? 0 : 1;
        set(strap, { transform: `translateX(${(1 - out(seg(t, 0.4, 1.0))) * -1300}px)` });
        set(screen, { transform: `scale(${pop(t, 0.1, 0.6)})` }); set(bug, { opacity: fade(t, 0.2) });
        set(im, { transform: `scale(${1.02 + 0.05 * Math.abs(Math.sin(t * 0.17))})` });
        sickShot.style.opacity = fade(t, T.reveal, 0.3); sunShot.style.opacity = fade(t, T.close, 0.5);
        poll.style.display = t >= T.guess && t < T.reveal ? "block" : "none";
        line.style.left = -((t * 120) % 1400) + "px";
        ring(t);
      };
    } },

  // 10 ────────────────────────────────────────────────────────────────────
  { id: 10, name: "Ghép chữ", mechanic: "Mảnh chữ gỗ bay vào ghép thành ngữ, từ cuối để trống; đoán từ thiếu và nghĩa; mảnh lật lại — luyện nhớ đúng nguyên dạng.",
    build(s) {
      s.style.background = "#1E5B47";
      s.style.backgroundImage = "repeating-linear-gradient(45deg, rgba(255,255,255,.025) 0 3px, transparent 3px 9px)";
      el(s, "left:0;top:0;width:1280px;height:720px;border:26px solid #B77F4E;box-shadow:inset 0 0 40px rgba(0,0,0,.45)");
      const pic = el(s, "left:405px;top:50px;width:470px;height:268px;background:#FBF3DC;border-radius:14px;box-shadow:0 14px 0 rgba(0,0,0,.25)");
      img(pic, D.lit, "left:10px;top:10px;width:450px;height:248px;border-radius:8px");
      const row = (word, y, startAt, hidden) => {
        const n = word.length, w = 62, gap = 8, x0 = 640 - (n * (w + gap) - gap) / 2;
        return [...word].map((ch, i) => {
          const x = x0 + i * (w + gap);
          const tile = el(s, `left:${x}px;top:${y}px;width:${w}px;height:74px`);
          const f = el(tile, `left:0;top:0;width:${w}px;height:74px;border-radius:12px;background:#FBF3DC;box-shadow:0 8px 0 #C6A877;text-align:center;font:800 44px/72px 'Be Vietnam Pro';color:#33261A`, ch);
          return { tile, f, ch, i, at: startAt + i * 0.06, hidden, x, y };
        });
      };
      const tiles = [...row("UNDER", 350, 0.5), ...row("THE", 446, 1.0), ...row("WEATHER", 542, 1.4, true)].filter((q) => (q.ch === " " ? (q.tile.remove(), false) : true));
      const guess = el(s, "left:0;top:638px;width:1280px;text-align:center;font-size:31px;font-weight:700;color:#FFE29A", "Đoán nghĩa và từ còn thiếu trước khi xem tiếp");
      const ring = countdownRing(s, 1090, 184, 88, "#FFE29A", "rgba(255,255,255,.14)", "#fff");
      const panel = el(s, "left:150px;top:56px;width:980px;height:262px;border-radius:20px;background:#FBF3DC;box-shadow:0 14px 0 rgba(0,0,0,.25)");
      img(panel, D.fig, "left:16px;top:16px;width:330px;height:230px;border-radius:12px;object-position:30% 30%");
      const pm = box(panel, "left:372px;top:16px;width:584px;height:230px", "");
      const a = P("font:800 58px/1.2 'Be Vietnam Pro';color:#1E5B47", D.vi) + P("font-size:26px;line-height:1.45;color:#5B4630;margin-top:10px", D.en);
      const b = P("font-size:29px;font-weight:700;line-height:1.4;color:#33261A", mark('<span style="color:#B3401F">', "</span>")) + P("font-size:21px;color:#6B5740;margin-top:10px", D.exVi);
      let shown = "";
      return (t) => {
        tiles.forEach((q) => {
          const k = out(seg(t, q.at, q.at + 0.55)), r = q.i * 97;
          const dx = (1 - k) * (((r % 11) - 5) * 150), dy = (1 - k) * ((r % 2 ? -1 : 1) * 520);
          let sx = 1, ch = q.ch, bg = "#FBF3DC";
          if (q.hidden) {
            const flip = seg(t, T.reveal + q.i * 0.09, T.reveal + 0.35 + q.i * 0.09);
            sx = Math.abs(1 - 2 * flip) || 0.02; if (flip < 0.5) { ch = ""; bg = "#E8A33D"; } else bg = "#FFD770";
          }
          const wave = t > T.close ? Math.sin((t - T.close) * 9 - q.i * 0.6) * 9 : 0;
          if (q.f.textContent !== ch) q.f.textContent = ch;
          q.f.style.background = bg;
          set(q.tile, { opacity: t >= q.at ? 1 : 0, transform: `translate(${dx}px, ${dy + wave}px) rotate(${(1 - k) * ((r % 7) - 3) * 50}deg) scaleX(${sx})` });
        });
        const up = t >= T.reveal + 0.9;
        set(pic, { opacity: up ? 1 - fade(t, T.reveal + 0.9) : pop(t, 0.1) });
        set(panel, { opacity: fade(t, T.reveal + 1.0), transform: `translateY(${(1 - fade(t, T.reveal + 1.0)) * -30}px)` });
        const want = t >= T.example ? b : a; if (shown !== want) { shown = want; pm.innerHTML = want; }
        set(pm, { opacity: t >= T.example ? fade(t, T.example) : 1 });
        set(guess, { opacity: between(t, T.guess, T.reveal) });
        ring(t);
      };
    } },
];
