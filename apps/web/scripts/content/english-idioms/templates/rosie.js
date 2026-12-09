// Video nhà Rosie: bốn cảnh LTX chạy trong một khuôn. Phần diễn tiến giống nhau (nghĩa đen → đọc thành ngữ → đếm ngược →
// mở nghĩa → ba cảnh làm rõ → thẻ khép), mỗi "skin" chỉ đổi dáng vẻ. Dữ liệu D, LINES, F, SKIN lấy từ <phim>/timeline.js.
const P2 = (css, html) => P(css, html);
const colour = (text, c) => text.replace(new RegExp(D.hl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), (m) => `<span style="${c}">${m}</span>`);

// Nhịp chuyển giữa ba cảnh sau (cảnh đầu đã có đoạn đoán và mở nghĩa): hình dịu xuống, tan sang cảnh mới dưới tên
// thành ngữ cùng ba chấm đếm cảnh, rồi sáng lại. Nằm gọn trong quãng lặng trước câu thoại nên tiếng và phụ đề giữ nguyên.
const soft = (t, a, b, d) => Math.min(io(seg(t, a, a + d)), 1 - io(seg(t, b - d, b)));
// Nhân vật khép xong câu và cử chỉ rồi hình mới tối đi: đuôi cảnh 1,3 s (phim.AFTER_SHORT), hình chỉ bắt đầu tối ở 0,25 s cuối.
const bridge = (t, at) => ({ dim: 0.62 * soft(t, at - 0.25, at + 1.35, 0.55), mark: soft(t, at, at + 1.2, 0.45), mix: io(seg(t, at, at + 0.8)) });

// Màn chiếu cảnh phim (như film.js): gọi trả về với t, nó đổi khung và gom lời hứa giải mã ảnh vào pending.
const screen = (parent, css, pending) => {
  const wrap = el(parent, css + ";overflow:hidden;background:#000");
  const layer = () => { const i = el(wrap, "left:0;top:0;width:100%;height:100%", "", "img"); i.dataset.src = ""; return i; };
  const under = layer(), over = layer();
  const put = (im, s, u) => {
    const ct = clamp(s.s0 - s.before + u, 0, (s.frames - 1) / F.fps);
    const src = s.dir + String(Math.min(s.frames, Math.floor(ct * F.fps + 1e-6) + 1)).padStart(4, "0") + ".jpg";
    if (im.dataset.src !== src) { im.dataset.src = src; im.src = src; pending.push(im.decode()); }
    im.style.transform = `scale(${1 + 0.035 * clamp(u / s.len)})`;
  };
  const frame = (t) => {
    let i = 0; for (let k = 1; k < 4; k++) if (t >= F.scenes[k].at) i = k;
    const s = F.scenes[i], mixin = i >= 2 ? bridge(t, s.at).mix : 1;
    put(over, s, t - s.at); over.style.opacity = mixin;
    under.style.display = mixin < 1 ? "block" : "none";
    if (mixin < 1) put(under, F.scenes[i - 1], F.scenes[i - 1].len);
    return i;
  };
  frame.el = wrap;
  return frame;
};
const speaking = (t, i) => { const s = F.scenes[i], a = s.at + s.before - 0.15; return between(t, a, a + (s.s1 - s.s0) + 0.95, 0.25); };

// view = khung video (tỉ lệ 1920×804); head, foot = dải trên, dải dưới.
const SKINS = {
  // Áp phích điện ảnh: nền đen, chữ vàng, đếm ngược kiểu đầu cuộn phim.
  poster: {
    view: [0, 92, 1280, 536], head: [0, 92], foot: [628, 92],
    name: "font:900 44px/1.2 'Noto Serif Display';color:#fff", sense: "font:800 34px/1.2 'Be Vietnam Pro';color:#F2C14E",
    en: "font-size:30px;font-weight:700;color:#fff", vi: "font-size:21px;color:#C9C9C9", hl: "color:#F2C14E",
    ask: "font-size:28px;font-weight:600;color:#F2C14E", guess: "font-size:32px;font-weight:800;color:#F2C14E",
    card: "#000", cardName: "font:900 104px/1.25 'Noto Serif Display';color:#F2C14E", cardVi: "font:800 52px/1.4 'Be Vietnam Pro';color:#fff", cardEn: "font:italic 30px/1.5 'Noto Serif Display';color:#C9C9C9",
    paint(s) { s.style.background = "#000"; },
  },
  // Thẻ lật: nền xanh ngọc, cảnh phim nằm trên một tấm thẻ trắng; mở nghĩa bằng cú lật thẻ.
  flip: {
    view: [60, 112, 1160, 486], frame: "background:#FFFEF8;border-radius:22px;box-shadow:0 22px 38px rgba(0,0,0,.35)", pad: 14, radius: 12,
    head: [0, 98], foot: [616, 104], flips: true,
    name: "font:800 46px/1.2 'Be Vietnam Pro';color:#fff", sense: "font:800 34px/1.2 'Be Vietnam Pro';color:#FFE08A",
    en: "font-size:31px;font-weight:700;color:#fff", vi: "font-size:22px;color:#B5E3DA", hl: "color:#FFE08A",
    ask: "font-size:29px;font-weight:700;color:#FFE08A", guess: "font-size:33px;font-weight:800;color:#FFE08A",
    card: "radial-gradient(ellipse at 50% 38%, #16867B 0%, #0D625A 62%, #094A44 100%)", cardName: "font:900 104px/1.25 'Noto Serif Display';color:#fff", cardVi: "font:800 52px/1.4 'Be Vietnam Pro';color:#FFE08A", cardEn: "font-size:30px;line-height:1.5;color:#CBEDE6",
    paint(s) { s.style.background = this.card; },
    ring: ["#FFE08A", "rgba(255,255,255,.25)", "#FFE08A"],
  },
  // Sổ tay dán ảnh: giấy ô li, cảnh phim dán băng keo, bút dạ tô nghĩa.
  notebook: {
    view: [74, 114, 1132, 474], frame: "background:#fff;box-shadow:0 14px 30px rgba(31,45,80,.28)", pad: 14, radius: 0, tape: true,
    head: [0, 98], foot: [610, 110], marker: "#FFE45C",
    name: "font:900 46px/1.2 'Noto Serif Display';color:#1C2A4A", sense: "font:800 34px/1.3 'Be Vietnam Pro';color:#1C2A4A;background:#FFE45C;padding:2px 16px",
    en: "font-size:31px;font-weight:700;color:#1C2A4A", vi: "font-size:22px;color:#55637F", hl: "background:#FFE45C",
    ask: "font-size:29px;font-weight:700;color:#C2412D", guess: "font-size:33px;font-weight:800;color:#C2412D",
    card: "#F8FAFD", cardName: "font:900 104px/1.25 'Noto Serif Display';color:#1C2A4A", cardVi: "font:800 50px/1.5 'Be Vietnam Pro';color:#1C2A4A", cardEn: "font-size:30px;line-height:1.5;color:#55637F",
    paint(s) { s.style.background = "#F8FAFD"; s.style.backgroundImage = "linear-gradient(#D7E3F4 1px, transparent 1px), linear-gradient(90deg, #D7E3F4 1px, transparent 1px)"; s.style.backgroundSize = "32px 32px"; },
    ring: ["#C2412D", "#F6D9D3", "#fff"],
  },
  // Trang truyện tranh: khung viền mực đậm, hộp chữ vàng, bóng thoại trắng.
  comic: {
    view: [52, 108, 1176, 492], frame: "background:#141414", pad: 7, radius: 0,
    head: [0, 96], foot: [614, 98], bubble: true,
    name: "font:900 42px/1.35 'Noto Sans Display';color:#141414;background:#FFD23F;border:5px solid #141414;padding:0 20px", sense: "font:900 34px/1.45 'Noto Sans Display';color:#fff;background:#E4412F;border:5px solid #141414;padding:0 20px",
    en: "font-size:28px;font-weight:800;color:#141414", vi: "font-size:20px;color:#444", hl: "background:#FFD23F",
    ask: "font-size:28px;font-weight:800;color:#C32B1B", guess: "font-size:30px;font-weight:900;color:#C32B1B",
    card: "#2D6CDF", cardName: "font:900 100px/1.3 'Noto Sans Display';color:#FFD23F;text-shadow:6px 6px 0 #141414", cardVi: "font:900 52px/1.45 'Noto Sans Display';color:#fff", cardEn: "font-size:30px;line-height:1.5;color:#E4EDFF",
    paint(s) { s.style.background = "#FFFDF5"; s.style.backgroundImage = "radial-gradient(rgba(20,20,20,.09) 22%, transparent 24%)"; s.style.backgroundSize = "13px 13px"; },
    ring: ["#E4412F", "#141414", "#fff"],
  },
};

// Dáng «tràn khung» cho video nằm trong sách lật và bài học: cảnh phim chiếm trọn 16:9, bỏ dải tên thành ngữ ở trên (sách đã có),
// chữ thoại/câu hỏi nằm ngay trên hình, trên một dải tối ở đáy. Chỉ đổi cách đặt; diễn tiến, tiếng và thẻ khép không đổi.
const FULL_ON = typeof FULL !== "undefined" && FULL;
const shade = "text-shadow:0 2px 12px #000,0 0 5px #000";
// Kiểu phụ đề (FULLSTYLE trong timeline.js, rosie.py --sub): strip = dải tối ở đáy · outline = chữ viền đen, không dải · box = hộp mờ bo góc.
const FS = typeof FULLSTYLE !== "undefined" ? FULLSTYLE : "strip";
const outline = "paint-order:stroke fill;-webkit-text-stroke:9px rgba(0,0,0,.92);text-shadow:0 2px 8px rgba(0,0,0,.6)";
const fullOf = (b) => { const sh = FS === "outline" ? outline : shade; return ({ ...b, view: [0, 0, 1280, 720], frame: "", pad: 0, radius: 0, tape: false, bubble: false, head: [0, 0], foot: FS === "strip" ? [552, 160] : [560, 134], box: FS === "box",
  en: `font-size:36px;font-weight:700;color:#fff;${sh}`, vi: `font-size:25px;color:#E8E8E8;${sh}`, hl: "color:#FFE08A;background:none",
  ask: `font-size:34px;font-weight:700;color:#FFE08A;${sh}`, guess: `font-size:36px;font-weight:800;color:#FFE08A;${sh}` }); };

function buildRosie(s, pending) {
  const k = FULL_ON ? fullOf(SKINS[SKIN]) : SKINS[SKIN]; k.paint(s);
  const [x, y, w, h] = k.view, pad = k.pad || 0;
  const holder = el(s, `left:${x - pad}px;top:${y - pad}px;width:${w + 2 * pad}px;height:${h + 2 * pad}px;${k.frame || ""}`);
  const show = screen(holder, `left:${pad}px;top:${pad}px;width:${w}px;height:${h}px;border-radius:${k.radius || 0}px`, pending);
  const dim = el(holder, `left:${pad}px;top:${pad}px;width:${w}px;height:${h}px;background:#000;border-radius:${k.radius || 0}px`);
  if (k.tape) for (const [tx, ty, r] of [[x - 52, y - 24, -34], [x + w - 88, y - 24, 34]]) el(s, `left:${tx}px;top:${ty}px;width:140px;height:38px;background:rgba(245,214,120,.82);transform:rotate(${r}deg)`);

  const head = box(s, `left:0;top:${k.head[0]}px;width:1280px;height:${k.head[1]}px;gap:30px`, "");
  if (FULL_ON) head.style.display = "none";                                  // tên thành ngữ và nghĩa đã có ở trang sách
  Object.assign(head.style, { flexDirection: "row", alignItems: "center", justifyContent: "center" });
  const name = el(head, `position:static;white-space:nowrap;${k.name}`, D.idiom);
  const sense = el(head, `position:static;white-space:nowrap;${k.sense}`, D.vi);
  const wide = D.idiom.length * 22 + D.vi.length * 19 + 30;                  // ước bề ngang (px); thành ngữ tiếng Việt dài thì thu nhỏ cho vừa, không cắt hai đầu
  if (wide > 1240) head.style.transform = `scale(${(1240 / wide).toFixed(3)})`;

  const bar = FULL_ON && FS === "strip" ? el(s, "left:0;top:470px;width:1280px;height:250px;background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.7))") : null;   // dải tối cho chữ dễ đọc
  const foot = `left:0;top:${k.foot[0]}px;width:1280px;height:${k.foot[1]}px;text-align:center;align-items:center`;
  const line = (inner) => (k.bubble ? `<div style="position:static;display:inline-block;background:#fff;border:5px solid #141414;border-radius:34px;padding:2px 34px 5px">${inner}</div>` : k.box ? `<div style="position:static;display:inline-block;background:rgba(8,8,12,.6);border-radius:20px;padding:4px 30px 9px">${inner}</div>` : inner);
  const caps = LINES.map((l) => box(s, foot, line(P2(`${k.en};line-height:1.35`, colour(l.en, k.hl)) + (l.vi ? P2(`${k.vi};line-height:1.35`, l.vi) : ""))));
  const literal = box(s, foot, line(P2(k.ask, D.literalVi + "?")));
  const guess = box(s, foot, line(P2(k.guess, D.guess || "Đoán nghĩa trước khi xem tiếp")));

  const mid = y + h / 2;
  const big = box(s, `left:0;top:${mid - 100}px;width:1280px;height:200px;text-align:center`, P2("font:900 100px/1.3 'Noto Serif Display';color:#fff;text-shadow:0 6px 30px #000,0 0 12px #000", D.idiom));
  const title = box(s, `left:60px;top:${mid - 120}px;width:1160px;height:170px;text-align:center`, P2("font:900 78px/1.35 'Be Vietnam Pro';color:#FFE08A;text-shadow:0 5px 26px #000,0 0 10px #000", D.vi));
  const tag = el(s, `left:140px;top:${mid + 66}px;width:1000px;text-align:center;font:italic 32px/1.4 'Noto Serif Display';color:#fff;text-shadow:0 3px 14px #000,0 0 6px #000`, D.en);

  let count3;
  if (k.ring) {
    const ring = countdownRing(s, 640, mid + 150, 70, k.ring[0], k.ring[1], k.ring[2]);
    const disc = el(s, `left:566px;top:${mid + 76}px;width:148px;height:148px;border-radius:50%;background:rgba(10,10,14,.72)`);
    s.appendChild(s.children[s.children.length - 2]);                       // vòng đếm nằm trên đĩa nền
    count3 = (t) => { disc.style.display = t >= F.c3 && t < F.reveal ? "block" : "none"; ring(t); };
  } else {
    const leader = el(s, `left:0;top:${y}px;width:1280px;height:${h}px`);
    el(leader, `left:0;top:${h / 2}px;width:1280px;height:2px;background:#F2EBDD;opacity:.4`);
    const sweep = el(leader, `left:505px;top:${h / 2 + 15}px;width:270px;height:270px;border-radius:50%;box-shadow:0 0 0 4px rgba(242,235,221,.7)`);
    const num = el(leader, `left:505px;top:${h / 2 + 15}px;width:270px;height:270px;text-align:center;font:900 160px/265px 'Noto Serif Display';color:#fff;text-shadow:0 4px 24px #000`);
    count3 = (t) => {
      const on = t >= F.c3 && t < F.reveal; leader.style.display = on ? "block" : "none";
      if (on) { const n = Math.min(2, Math.floor(t - F.c3)), p = t - F.c3 - n; num.textContent = 3 - n; sweep.style.background = `conic-gradient(rgba(242,193,78,.45) ${p * 360}deg, rgba(0,0,0,.35) 0)`; }
    };
  }

  const rest = "display:inline-block;width:11px;height:11px;margin:0 7px;border-radius:99px;background:rgba(255,255,255,.45)";
  const pause2 = box(s, `left:0;top:${mid - 95}px;width:1280px;height:190px;text-align:center;align-items:center`,
    P2("font:600 60px/1.35 'Noto Serif Display';color:#fff;text-shadow:0 3px 18px rgba(0,0,0,.7)", D.idiom) +
    `<div style="position:static;width:150px;height:2px;margin:12px auto 18px;background:linear-gradient(90deg,transparent,#F2C14E,transparent)"></div>` +
    `<div style="position:static;line-height:0">${`<i style="${rest}"></i>`.repeat(3)}</div>`);
  const dots = [...pause2.querySelectorAll("i")];

  const flash = el(s, `left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:#fff`);
  const card = el(s, "left:0;top:0;width:1280px;height:720px");
  k.paint(card);
  card.style.backgroundColor = k.card;                 // paint() của truyện tranh tô giấy kem cả thẻ khép làm chữ trắng mất hút (thẻ nền chuyển màu thì dòng này bị bỏ qua)
  const stack = box(card, "left:90px;top:0;width:1100px;height:720px;text-align:center;gap:14px",
    P2(k.cardName, D.idiom) + (k.marker ? `<p style="${k.cardVi}"><span style="background:${k.marker};padding:0 18px">${D.vi}</span></p>` : P2(k.cardVi, D.vi)) + P2(k.cardEn, D.en));

  return (t) => {
    const s1 = F.scenes[0], pause = t >= s1.len && t < F.reveal;
    const i = show(t);
    const [turn, next] = [2, 3].map((n) => [bridge(t, F.scenes[n].at), n]).reduce((a, b) => (b[0].dim > a[0].dim ? b : a));
    pause2.style.opacity = turn.mark;
    pause2.style.display = turn.mark > 0 ? "flex" : "none";
    pause2.style.transform = `translateY(${(1 - turn.mark) * 10}px)`;
    dots.forEach((d, k) => Object.assign(d.style, k === next - 1 ? { width: "34px", background: "#F2C14E" } : { width: "11px", background: "rgba(255,255,255,.45)" }));
    const lead = F.scenes[1].at + F.scenes[1].before - 0.2;                 // nghĩa hiện to trước khi nhân vật nói
    dim.style.opacity = Math.max(pause ? 0.6 * fade(t, s1.len, 0.4) : 0, 0.36 * between(t, F.reveal, lead, 0.3), turn.dim);
    name.style.opacity = pause ? 1 - fade(t, s1.len, 0.3) : fade(t, 0.2, 0.5);
    sense.style.display = t >= lead ? "block" : "none"; sense.style.opacity = fade(t, lead, 0.4);
    literal.style.opacity = between(t, 0.4, s1.before - 0.15, 0.3);
    caps.forEach((c, n) => (c.style.opacity = n === i && !pause && t < F.example ? speaking(t, n) : 0));
    if (bar) bar.style.opacity = Math.max(+literal.style.opacity, ...caps.map((c) => +c.style.opacity), between(t, F.idiom + 0.3, F.reveal, 0.2));
    big.style.opacity = between(t, F.idiom - 0.1, F.c3, 0.25);
    guess.style.opacity = between(t, F.idiom + 0.3, F.reveal, 0.2);
    count3(t);
    set(title, { opacity: between(t, F.reveal, lead, 0.25), transform: `scale(${lerp(1.4, 1, out(seg(t, F.reveal, F.reveal + 0.35)))})` });
    tag.style.opacity = between(t, F.reveal + 0.6, lead, 0.25);
    if (k.flips) {
      const p = seg(t, F.reveal - 0.28, F.reveal + 0.32);
      holder.style.transform = p > 0 && p < 1 ? `perspective(1700px) rotateY(${p < 0.5 ? p * 180 : (p - 1) * 180}deg)` : "none";
      flash.style.opacity = 0;
    } else flash.style.opacity = t >= F.reveal ? 0.9 * (1 - seg(t, F.reveal, F.reveal + 0.35)) : 0;
    card.style.opacity = fade(t, F.example, 0.45);
    card.style.display = t >= F.example ? "block" : "none";
    stack.style.transform = `translateY(${(1 - fade(t, F.example + 0.15, 0.6)) * 34}px)`;
  };
}
