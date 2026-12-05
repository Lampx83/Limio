// Khuôn bản phim: cảnh LTX chạy thật trong khung của mẫu; mốc thời gian F lấy từ assets/film/timeline.js (phim.py sinh).
// Lời phụ đề phải khớp tiếng của đúng clip đang dùng (cảnh 2 đổi câu khi clip quay lại «nói bằng lời thường» về).
const LINES = [
  { en: "Now why is it only raining on me?", vi: "Sao mưa chỉ rơi xuống mỗi mình ông thế này?" },
  { en: "I'm a bit under the weather today, Rosie.", vi: "Hôm nay ông thấy hơi mệt trong người, Rosie ạ." },
  { en: "Then I'll make you some nicer weather!", vi: "Vậy cháu sẽ làm cho ông một bầu trời đẹp hơn!" },
  { en: "Oh dear. Now you're under the weather too!", vi: "Ôi, giờ đến lượt cháu bị mệt rồi!" },
];

// Màn chiếu cảnh phim: gọi trả về với t, nó đổi khung (hai lớp để chồng mờ giữa hai cảnh) và gom lời hứa giải mã ảnh vào pending.
const screen = (parent, css, pending) => {
  const wrap = el(parent, css + ";overflow:hidden;background:#000");
  const layer = () => { const i = el(wrap, "left:0;top:0;width:100%;height:100%", "", "img"); i.dataset.src = ""; return i; };
  const under = layer(), over = layer();
  const put = (im, s, u) => {
    const ct = clamp(s.s0 - s.before + u, 0, (s.frames - 1) / F.fps);
    const src = s.dir + String(Math.min(s.frames, Math.floor(ct * F.fps + 1e-6) + 1)).padStart(4, "0") + ".jpg";
    if (im.dataset.src !== src) { im.dataset.src = src; im.src = src; pending.push(im.decode()); }
    im.style.transform = `scale(${1 + 0.035 * clamp(u / s.len)})`; // đẩy máy chậm để đoạn giữ khung không đứng hình
  };
  return (t) => {
    let i = 0; for (let k = 1; k < 4; k++) if (t >= F.scenes[k].at) i = k;
    const s = F.scenes[i], mixin = i >= 2 ? fade(t, s.at, 0.45) : 1;
    put(over, s, t - s.at); over.style.opacity = mixin;
    under.style.display = mixin < 1 ? "block" : "none";
    if (mixin < 1) put(under, F.scenes[i - 1], F.scenes[i - 1].len);
    return i;
  };
};

// Lúc câu thoại của cảnh i đang được nói (kèm một nhịp trước và sau để kịp đọc).
const speaking = (t, i) => { const s = F.scenes[i], a = s.at + s.before - 0.15; return between(t, a, a + (s.s1 - s.s0) + 0.95, 0.25); };

const FILM_TEMPLATES = [
  { id: 7, name: "Áp phích điện ảnh (bản phim)",
    build(s, pending) {
      s.style.background = "#000";
      const show = screen(s, "left:0;top:92px;width:1280px;height:536px", pending);
      const dim = el(s, "left:0;top:92px;width:1280px;height:536px;background:#000");
      const head = box(s, "left:0;top:0;width:1280px;height:92px;flex-direction:row;align-items:center;gap:34px", "");
      head.style.flexDirection = "row"; head.style.alignItems = "center";
      const name = el(head, "position:static;font:900 44px/1.2 'Noto Serif Display';color:#fff;white-space:nowrap", D.idiom);
      const sense = el(head, "position:static;font:800 36px/1.2 'Be Vietnam Pro';color:#F2C14E;white-space:nowrap", D.vi);
      const caps = LINES.map((l) => box(s, "left:0;top:628px;width:1280px;height:92px;text-align:center",
        P("font-size:30px;font-weight:700;color:#fff;line-height:1.35", l.en.replace(D.idiom, `<span style="color:#F2C14E">${D.idiom}</span>`)) +
        P("font-size:21px;color:#C9C9C9;line-height:1.35", l.vi)));
      const literal = box(s, "left:0;top:628px;width:1280px;height:92px;text-align:center", P("font-size:28px;font-weight:600;color:#F2C14E", D.literalVi + "?"));
      const big = box(s, "left:0;top:260px;width:1280px;height:200px;text-align:center", P("font:900 108px/1.2 'Noto Serif Display';color:#fff;text-shadow:0 6px 30px #000", D.idiom));
      const leader = el(s, "left:0;top:92px;width:1280px;height:536px");
      el(leader, "left:0;top:267px;width:1280px;height:2px;background:#F2EBDD;opacity:.5"); el(leader, "left:639px;top:0;width:2px;height:536px;background:#F2EBDD;opacity:.5");
      el(leader, "left:430px;top:58px;width:420px;height:420px;border-radius:50%;border:4px solid #F2EBDD;opacity:.7");
      const sweep = el(leader, "left:430px;top:58px;width:420px;height:420px;border-radius:50%");
      const num = el(leader, "left:430px;top:58px;width:420px;height:420px;text-align:center;font:900 240px/405px 'Noto Serif Display';color:#fff;text-shadow:0 4px 24px #000");
      const guess = box(s, "left:0;top:628px;width:1280px;height:92px;text-align:center", P("font-size:32px;font-weight:800;color:#F2C14E", "Đoán nghĩa trước khi xem tiếp"));
      const title = el(s, "left:0;top:330px;width:1280px;text-align:center;font:900 112px/1.2 'Noto Serif Display';color:#F2C14E;text-shadow:0 6px 30px #000,0 0 10px #000", D.vi);
      const tag = el(s, "left:140px;top:486px;width:1000px;text-align:center;font:italic 34px/1.4 'Noto Serif Display';color:#fff;text-shadow:0 3px 14px #000,0 0 6px #000", D.en);
      const flash = el(s, "left:0;top:92px;width:1280px;height:536px;background:#fff");
      const ex = box(s, "left:100px;top:92px;width:1080px;height:536px;text-align:center",
        P("text-wrap:balance;font-size:50px;font-weight:800;color:#fff;line-height:1.45;text-shadow:0 3px 14px #000", mark('<span style="color:#F2C14E;white-space:nowrap">', "</span>")) +
        P("font-size:30px;color:#E6E6E6;margin-top:22px;text-shadow:0 3px 14px #000", D.exVi));
      return (t) => {
        const i = show(t), s1 = F.scenes[0], pause = t >= s1.len && t < F.reveal;
        const lead = F.scenes[1].at + F.scenes[1].before - 0.2;         // nghĩa hiện to trước khi ông nói
        const shut = fade(t, F.example, 0.5);
        dim.style.opacity = Math.max(pause ? 0.62 * fade(t, s1.len, 0.4) : 0, 0.34 * between(t, F.reveal, lead, 0.3), 0.68 * shut);
        set(name, { opacity: pause ? 1 - fade(t, s1.len, 0.3) : fade(t, 0.2, 0.5) });
        sense.style.display = t >= lead ? "block" : "none"; sense.style.opacity = fade(t, lead, 0.4);
        literal.style.opacity = between(t, 0.5, s1.before - 0.15, 0.3);
        caps.forEach((c, k) => (c.style.opacity = k === i && !pause && t < F.example ? speaking(t, k) : 0));
        big.style.opacity = between(t, F.idiom - 0.1, F.c3, 0.25);
        const on = t >= F.c3 && t < F.reveal;
        leader.style.display = on ? "block" : "none";
        if (on) { const k = Math.min(2, Math.floor(t - F.c3)), p = t - F.c3 - k; num.textContent = 3 - k; sweep.style.background = `conic-gradient(rgba(242,193,78,.38) ${p * 360}deg, transparent 0)`; }
        guess.style.opacity = between(t, F.idiom + 0.3, F.reveal, 0.2);
        set(title, { opacity: between(t, F.reveal, lead, 0.25), transform: `scale(${lerp(1.45, 1, out(seg(t, F.reveal, F.reveal + 0.35)))})` });
        tag.style.opacity = between(t, F.reveal + 0.6, lead, 0.25);
        flash.style.opacity = t >= F.reveal ? 0.9 * (1 - seg(t, F.reveal, F.reveal + 0.35)) : 0;
        ex.style.opacity = fade(t, F.example + 0.25, 0.45);
      };
    } },
];
