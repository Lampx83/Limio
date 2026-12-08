"""Video karaoke «Leo's First Week»: lời chạy theo giọng hát, có quả bóng nảy qua từng chữ đang được hát.

Chạy trên 232, trong ảnh vidgen-render:1 (có Pillow, ffmpeg):
  docker run --rm --user $(id -u):$(id -g) -e HOME=/tmp -v ~/song:/song -v ~/idiom-film:/film:ro --entrypoint python3 vidgen-render:1 \
    /song/code/karaoke.py --words /song/out/leo-C.words.json --audio /song/in/leo-C.mp3 --bg stills --out /song/out/leo-C-cach1.mp4
  (cách 3: --bg video --bgfile /song/out/bg-clips.mp4)

Mốc từng chữ lấy từ align.py (chỉ gồm các dòng máy THỰC SỰ hát). Hình nền: `stills` = ảnh khung phim Rosie zoom chậm, chuyển cảnh mờ dần;
`video` = tệp nền dựng sẵn (bg_clips.py, clip LTX). Mọi thứ vẽ bằng Pillow, đẩy từng khung 1920×1080 30 fps vào ffmpeg.
"""
import argparse, json, math, os, random, re, subprocess, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

W, H, FPS = 1920, 1080, 30
FONTS = os.environ.get("SONG_FONTS", "/song/fonts")
BOLD, SEMI = os.path.join(FONTS, "Poppins-Bold.ttf"), os.path.join(FONTS, "Poppins-SemiBold.ttf")
FRAMES_DIR = os.environ.get("SONG_FRAMES", "/film/out/khung-bai")
NAVY = (10, 20, 46)
GOLD, CORAL = (255, 214, 79), (255, 122, 107)
CHIP = {"Monday": (255, 138, 101), "Tuesday": (255, 193, 7), "Wednesday": (102, 187, 106), "Thursday": (66, 165, 245),
        "Friday": (171, 117, 230), "Saturday": (240, 98, 146), "Chorus": (38, 198, 218)}
IDIOM_WHITE, IDIOM_A, IDIOM_B = (150, 240, 222), (96, 236, 255), (58, 160, 255)   # thành ngữ: xanh ngọc khi chưa hát, xanh dương sáng khi đã hát
MEANING = {  # cụm thành ngữ Book 1 có trong lời bài hát (đã đối chiếu với book1.json) → nghĩa ngắn, tiếng Anh đơn giản cho người học
    "practice makes perfect": "you get better by doing something again and again",
    "piece of cake": "something very easy to do",
    "get a move on": "hurry up",
    "easier said than done": "it sounds simple, but it is hard to do",
    "hits the nail on the head": "says exactly the right thing",
    "missed the point": "did not understand the main idea",
    "break the ice": "make people feel relaxed when they first meet",
    "none of his business": "private; he has no right to ask",
    "wait and see": "be patient and find out later",
    "sleep on it": "wait until tomorrow before you decide",
    "get your hopes up": "expect something good too soon",
    "scared to death": "very, very afraid",
    "green with envy": "jealous of what someone else has",
    "cry over spilled milk": "be upset about something that cannot be changed",
}
IDIOMS = list(MEANING)
TITLE, SUBTITLE = "Leo's First Week", "English Idioms · Book 1 · Everyday Favorites"


def use_config(path):
    """Bài hát từng Lesson (thầy 08/12/2026: mỗi Lesson một bài, đủ thành ngữ của bài): tên bài, dòng phụ, nhãn phần bài và các thành ngữ
    (cụm đúng như được hát → nghĩa ngắn) đọc từ tệp JSON (song/lessons/book1-lN.json) thay cho bộ mặc định của «Leo's First Week»."""
    global MEANING, IDIOMS, TITLE, SUBTITLE, CHIP
    cfg = json.load(open(path, encoding="utf-8"))
    MEANING = {i["sung"].lower(): i["meaning"] for i in cfg["idioms"]}
    IDIOMS = sorted(MEANING, key=len, reverse=True)
    TITLE, SUBTITLE = cfg["title"], cfg["subtitle"]
    CHIP = {k: tuple(v) for k, v in cfg.get("chips", {}).items()} or CHIP
    return cfg
SCENES = {  # phần bài hát → ảnh khung phim (đã soát; không dùng khung đang sinh lại)
    "Verse 1": ["bai601a-den", "bai601e-den"], "Verse 2": ["bai602a-den", "bai602b-den"], "Verse 3": ["bai603b-den", "bai603d-T"],
    "Verse 4": ["bai604a-P", "bai604c-den"], "Verse 5": ["bai605b-den", "bai605e-den"], "Outro": ["bai604e-P", "bai603a-P"],
    "Chorus": [["bai601d-den", "bai603a-den"], ["bai604a-den", "bai602f-den"], ["bai605c-den", "bai604e-den"]],
    "Title": ["bai602f-den"],
}


def font(path, size):
    return ImageFont.truetype(path, size)


def tok(w):
    return re.sub(r"[^a-z0-9']", "", w.lower().replace("\u2019", "'"))


def idiom_runs(words):
    """[(j0, j1, cụm)]: các đoạn chữ liền nhau trong dòng thuộc một thành ngữ (so theo chữ đã bỏ dấu câu, không phân biệt hoa thường)."""
    toks, runs = [tok(w["w"]) for w in words], []
    for phrase in IDIOMS:
        ph = [tok(x) for x in phrase.split()]
        for i in range(len(toks) - len(ph) + 1):
            if toks[i:i + len(ph)] == ph:
                runs.append((i, i + len(ph) - 1, phrase))
    return runs


def ease(u):
    u = min(1.0, max(0.0, u))
    return u * u * (3 - 2 * u)


# ——— dòng chữ ——————————————————————————————————————————————————————————————————————————————————————————————
def vgrad(w, h, c0, c1, mask):
    """Ảnh RGBA tô gradient dọc c0→c1, chỉ ở chỗ mask."""
    grad = Image.new("RGB", (1, h))
    for yy in range(h):
        k = yy / h
        grad.putpixel((0, yy), tuple(int(c0[i] * (1 - k) + c1[i] * k) for i in range(3)))
    out = grad.resize((w, h)).convert("RGBA")
    out.putalpha(mask)
    return out


class Line:
    """Một dòng lời: đo chữ, vẽ sẵn lớp trắng và lớp màu (cho hiệu ứng tô chữ theo giọng hát)."""
    def __init__(self, data, max_w=1560, size=82):
        self.d, self.words = data, data["words"]
        self.start, self.end = self.words[0]["start"], self.words[-1]["end"]
        probe = font(BOLD, size)
        text = " ".join(w["w"] for w in self.words)
        while probe.getlength(text) > max_w and size > 44:
            size -= 2
            probe = font(BOLD, size)
        self.size, self.f = size, probe
        space = self.f.getlength(" ")
        x, self.pos = 0.0, []
        for w in self.words:
            wl = self.f.getlength(w["w"])
            self.pos.append((x, x + wl))
            x += wl + space
        self.w = int(x - space) + 40
        self.h = int(size * 1.55)
        pad = 20
        self.runs = idiom_runs(self.words)
        hit = {j for a, b, _ in self.runs for j in range(a, b + 1)}
        mask = Image.new("L", (self.w, self.h), 0)          # mọi chữ (cho bóng đổ)
        plain = Image.new("L", (self.w, self.h), 0)         # chữ thường
        mark = Image.new("L", (self.w, self.h), 0)          # chữ thuộc thành ngữ + gạch chân
        d, dp, dm = ImageDraw.Draw(mask), ImageDraw.Draw(plain), ImageDraw.Draw(mark)
        for j, (w, (x0, x1)) in enumerate(zip(self.words, self.pos)):
            d.text((pad + x0, size * 0.18), w["w"], font=self.f, fill=255)
            (dm if j in hit else dp).text((pad + x0, size * 0.18), w["w"], font=self.f, fill=255)
        asc, _desc = self.f.getmetrics()
        yy0 = int(size * 0.18 + asc + size * 0.10)
        for a, b, _ in self.runs:                           # gạch chân cả cụm, kể cả khoảng trắng giữa các chữ
            dm.rounded_rectangle((pad + self.pos[a][0], yy0, pad + self.pos[b][1], yy0 + max(5, size // 13)), 3, fill=255)
        mask = ImageChops.lighter(mask, mark)
        shadow = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        sh = Image.new("L", (self.w, self.h), 0)
        sh.paste(mask.point(lambda v: v * 0.7), (0, 5))
        shadow.putalpha(sh.filter(ImageFilter.GaussianBlur(6)))
        shadow_col = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 255))
        shadow = Image.composite(shadow_col, shadow, shadow.split()[3])
        self.shadow = shadow
        white = Image.new("RGBA", (self.w, self.h), (255, 255, 255, 255)); white.putalpha(plain)
        mint = Image.new("RGBA", (self.w, self.h), IDIOM_WHITE + (255,)); mint.putalpha(mark)
        white.alpha_composite(mint)
        fill = vgrad(self.w, self.h, GOLD, CORAL, plain)
        fill.alpha_composite(vgrad(self.w, self.h, IDIOM_A, IDIOM_B, mark))
        self.white, self.fill, self.pad = white, fill, pad

    def reveal_x(self, t):
        """Toạ độ x (trong ảnh dòng) đã tô tới thời điểm t: chữ đang hát tô dần theo thời gian của chữ đó."""
        x = 0
        for w, (x0, x1) in zip(self.words, self.pos):
            if t >= w["end"]:
                x = self.pad + x1
            elif t >= w["start"]:
                return self.pad + x0 + (x1 - x0) * (t - w["start"]) / max(0.05, w["end"] - w["start"])
            else:
                break
        return x

    def render(self, t, alpha=1.0, dim=False):
        base = self.white.copy()
        if dim:
            base.putalpha(base.split()[3].point(lambda v: int(v * 0.55 * alpha)))
            return base
        rx = int(self.reveal_x(t))
        out = Image.alpha_composite(self.shadow, base)
        if rx > 0:
            part = self.fill.crop((0, 0, min(rx, self.w), self.h))
            out.alpha_composite(part, (0, 0))
        if alpha < 1.0:
            out.putalpha(out.split()[3].point(lambda v: int(v * alpha)))
        return out

    def anchor(self, j, cx=W // 2, top=0):
        """Toạ độ màn hình của tâm đỉnh chữ thứ j khi dòng đặt giữa màn hình."""
        x0, x1 = self.pos[j]
        return cx - self.w / 2 + self.pad + (x0 + x1) / 2, top


# ——— quả bóng ————————————————————————————————————————————————————————————————————————————————————————————
def make_ball():
    R = 38
    s = Image.new("RGBA", (R * 6, R * 6), (0, 0, 0, 0))
    glow = Image.new("RGBA", s.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for i in range(10, 0, -1):
        r = R * (1 + i * 0.22)
        gd.ellipse((R * 3 - r, R * 3 - r, R * 3 + r, R * 3 + r), fill=(255, 190, 90, int(14 + 4 * (10 - i))))
    glow = glow.filter(ImageFilter.GaussianBlur(10))
    s.alpha_composite(glow)
    ball = Image.new("RGBA", (R * 2, R * 2), (0, 0, 0, 0))
    bd = ImageDraw.Draw(ball)
    for i in range(R, 0, -1):                                   # tô radial: mép đỏ cam → tâm vàng
        k = 1 - i / R
        col = (255, int(120 + 130 * k), int(80 + 90 * k * k), 255)
        bd.ellipse((R - i, R - i, R + i, R + i), fill=col)
    bd.ellipse((1, 1, R * 2 - 2, R * 2 - 2), outline=(255, 255, 255, 255), width=4)   # viền trắng để nổi trên mọi nền
    hl = Image.new("RGBA", ball.size, (0, 0, 0, 0))
    hd = ImageDraw.Draw(hl)
    hd.ellipse((R * 0.45, R * 0.3, R * 0.95, R * 0.7), fill=(255, 255, 255, 190))
    ball.alpha_composite(hl.filter(ImageFilter.GaussianBlur(3)))
    s.alpha_composite(ball, (R * 2, R * 2))
    return s


class Ball:
    def __init__(self, lines):
        self.lines, self.sprite = lines, make_ball()
        # đường đi: các mốc hạ cánh (t, x, y_rest, line, word) theo thứ tự hát
        self.stops = []
        for li, ln in enumerate(lines):
            for j, w in enumerate(ln.words):
                self.stops.append((w["start"], li, j))
        self.rest_y = 0

    def pos(self, t, anchors, rest_y):
        """(x, y, squash, alpha) của quả bóng tại t; anchors[(li,j)] = x tâm chữ."""
        stops = self.stops
        if not stops or t < stops[0][0] - 0.7:
            return None
        i = max((k for k, s in enumerate(stops) if s[0] <= t), default=-1)
        nxt = stops[i + 1] if i + 1 < len(stops) else None
        if i == -1:                                              # trước chữ đầu: thả từ trên xuống
            u = ease((t - (stops[0][0] - 0.7)) / 0.7)
            x = anchors[(stops[0][1], stops[0][2])]
            return x, rest_y - 260 * (1 - u * u), 1.0, u
        cur = stops[i]
        x0 = anchors[(cur[1], cur[2])]
        last_end = self.lines[cur[1]].words[cur[2]]["end"]
        if nxt is None:
            if t > last_end + 0.8:
                return None
            return x0, rest_y + math.sin((t - cur[0]) * 5) * 3, 1.0, 1.0
        gap = nxt[0] - last_end if nxt[1] != cur[1] else 0
        x1 = anchors[(nxt[1], nxt[2])]
        if nxt[1] != cur[1] and nxt[0] - last_end > 1.6:        # nghỉ dài giữa hai dòng: bóng biến mất rồi rơi xuống chữ đầu dòng sau
            if t < last_end + 0.4:
                return x0, rest_y, 1.0, 1.0 - ease((t - last_end) / 0.4)
            drop = nxt[0] - 0.7
            if t < drop:
                return None
            u = ease((t - drop) / 0.7)
            return x1, rest_y - 260 * (1 - u * u), 1.0, u
        hop = min(nxt[0] - cur[0], 0.55 if nxt[1] == cur[1] else 0.7)
        hop_start = nxt[0] - hop
        if t < hop_start:                                        # nghỉ trên chữ đang hát: nảy nhẹ theo nhịp
            u = (t - cur[0]) / max(0.2, hop_start - cur[0])
            return x0, rest_y - 6 * abs(math.sin(u * math.pi * 1.5)), self.squash(t - cur[0]), 1.0
        u = (t - hop_start) / hop
        dist = abs(x1 - x0)
        height = min(150, 46 + dist * 0.10 + hop * 90)
        return x0 + (x1 - x0) * u, rest_y - height * 4 * u * (1 - u), 1.0 + 0.18 * math.sin(u * math.pi) - 0.0, 1.0

    @staticmethod
    def squash(dt):
        """Vừa chạm chữ thì bóng bẹp xuống rồi bật lại (80 ms)."""
        if dt < 0.09:
            return 0.72 + 0.28 * ease(dt / 0.09)
        return 1.0

    def draw(self, frame, t, anchors, rest_y):
        p = self.pos(t, anchors, rest_y)
        if not p:
            return
        x, y, sq, a = p
        for k in range(6, -1, -1):                               # vệt mờ phía sau
            if k:
                q = self.pos(t - 0.022 * k, anchors, rest_y)
                if not q:
                    continue
                gx, gy, gs, ga = q
                al = int(110 * (1 - k / 7) * a * ga)
            else:
                gx, gy, gs, ga, al = x, y, sq, a, int(255 * a)
            sx, sy = 1 / math.sqrt(max(0.3, gs)) * 1.0, gs
            w, h = int(self.sprite.width * (0.5 if k else 1) * sx), int(self.sprite.height * (0.5 if k else 1) * sy)
            sp = self.sprite.resize((max(2, w), max(2, h)), Image.BILINEAR)
            if al < 255:
                sp.putalpha(sp.split()[3].point(lambda v, al=al: v * al // 255))
            frame.paste(sp, (int(gx - sp.width / 2), int(gy - sp.height * (0.5 if gs >= 1 else 0.5 + (1 - gs) * 0.3))), sp)


def sparkles(frame, t, ball_stops, anchors, rest_y):
    """Tia lấp lánh bung ra mỗi lần bóng chạm chữ (0,4 s)."""
    d = ImageDraw.Draw(frame, "RGBA")
    for (ts, li, j) in ball_stops:
        age = t - ts
        if age < 0:
            break
        if age > 0.4:
            continue
        cx, cy = anchors[(li, j)], rest_y + 20
        rng = random.Random(li * 100 + j)
        for _ in range(7):
            ang, sp = rng.uniform(-math.pi, 0), rng.uniform(60, 150)
            k = age / 0.4
            px, py = cx + math.cos(ang) * sp * k, cy + math.sin(ang) * sp * k + 120 * k * k * 0.3
            r = 7 * (1 - k)
            d.ellipse((px - r, py - r, px + r, py + r), fill=(255, 236, 160, int(220 * (1 - k))))


# ——— nền ————————————————————————————————————————————————————————————————————————————————————————————————
# chuyển động ảnh: (zoom đầu, zoom cuối, vị trí đầu, vị trí cuối); vị trí -1..1 trong phần dư của ảnh phóng to
MOTIONS = [(1.0, 1.15, (-0.2, 0.1), (0.2, -0.1)),     # tiến vào
           (1.17, 1.17, (-1, 0.2), (1, -0.2)),         # lia trái sang phải
           (1.16, 1.0, (0.5, 0.4), (0, 0)),             # lùi ra
           (1.17, 1.17, (0, 1), (0, -1)),               # lia từ dưới lên
           (1.17, 1.17, (1, -0.2), (-1, 0.2)),          # lia phải sang trái
           (1.0, 1.2, (-0.9, -0.7), (0.6, 0.5)),        # tiến vào chéo
           (1.17, 1.17, (0, -1), (0, 1)),               # lia từ trên xuống
           (1.03, 1.17, (0.9, 0.3), (0.1, 0))]          # tiến vào từ bên phải
TRANSITIONS = ["fade", "pushleft", "iris", "wipeup", "pushright", "fade"]


class StillsBg:
    """Ảnh khung phim zoom chậm (Ken Burns), chuyển cảnh mờ dần. scenes = [(t0, t1, đường dẫn ảnh)]."""
    def __init__(self, scenes, fade=1.1):
        self.scenes, self.fade, self.cache = scenes, fade, {}

    def img(self, path):
        if path not in self.cache:
            self.cache[path] = Image.open(path).convert("RGB")
            if len(self.cache) > 4:
                self.cache.pop(next(iter(self.cache)))
        return self.cache[path]

    def kb(self, idx, t):
        t0, t1, path = self.scenes[idx]
        im = self.img(path)
        u = min(1.12, (t - t0) / max(0.1, t1 - t0))
        z0, z1, p0, p1 = MOTIONS[(idx * 3) % len(MOTIONS)]   # 3 nguyên tố cùng 8: duyệt đủ mọi kiểu, hai cảnh kề nhau luôn khác kiểu
        z = z0 + (z1 - z0) * u
        sw, sh = im.size
        bw = min(sw, sh * 16 / 9) / z
        bh = bw * 9 / 16
        ox, oy = p0[0] + (p1[0] - p0[0]) * u, p0[1] + (p1[1] - p0[1]) * u     # -1..1: vị trí trong phần dư của ảnh
        x0 = min(max(0, (sw - bw) / 2 * (1 + ox)), sw - bw)
        y0 = min(max(0, (sh - bh) / 2 * (1 + oy)), sh - bh)
        return im.resize((W, H), Image.LANCZOS if z <= 1.01 else Image.BICUBIC, box=(x0, y0, x0 + bw, y0 + bh))

    @staticmethod
    def mix(kind, a, b, p):
        """Chuyển từ ảnh a sang b theo kiểu `kind`, p = 0..1."""
        p = ease(p)
        if kind in ("pushleft", "pushright"):
            sgn = 1 if kind == "pushleft" else -1
            dx = int(W * p) * sgn
            out = Image.new("RGB", (W, H))
            out.paste(a, (-dx, 0)); out.paste(b, (W * sgn - dx, 0))
            return out
        if kind == "wipeup":
            y = int(H * (1 - p))
            out = a.copy()
            out.paste(b.crop((0, y, W, H)), (0, y))
            return out
        if kind == "iris":
            r = int(math.hypot(W, H) / 2 * p)
            m = Image.new("L", (W, H), 0)
            ImageDraw.Draw(m).ellipse((W / 2 - r, H / 2 - r, W / 2 + r, H / 2 + r), fill=255)
            return Image.composite(b, a, m.filter(ImageFilter.GaussianBlur(10)))
        return Image.blend(a, b, p)

    def frame(self, t):
        idx = max((i for i, s in enumerate(self.scenes) if s[0] <= t), default=0)
        idx = min(idx, len(self.scenes) - 1)
        fr = self.kb(idx, min(t, self.scenes[idx][1] + self.fade))
        if idx + 1 < len(self.scenes) and t > self.scenes[idx][1] - self.fade:
            b = self.kb(idx + 1, max(t, self.scenes[idx + 1][0]))
            fr = self.mix(TRANSITIONS[idx % len(TRANSITIONS)], fr, b, (t - (self.scenes[idx][1] - self.fade)) / self.fade)
        return fr


class VideoBg:
    """Nền là tệp video dựng sẵn 1920×1080 30 fps, đọc tuần tự (t phải tăng dần)."""
    def __init__(self, path):
        self.p = subprocess.Popen(["ffmpeg", "-v", "error", "-i", path, "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-"],
                                  stdout=subprocess.PIPE, bufsize=W * H * 3 * 2)
        self.last = Image.new("RGB", (W, H), NAVY)

    def frame(self, t):
        raw = self.p.stdout.read(W * H * 3)
        if len(raw) == W * H * 3:
            self.last = Image.frombytes("RGB", (W, H), raw)
        return self.last.copy()


# ——— lớp phủ ————————————————————————————————————————————————————————————————————————————————————————————
def rounded_mask(w, h, r, blur=0):
    m = Image.new("L", (w, h), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), r, fill=255)
    return m.filter(ImageFilter.GaussianBlur(blur)) if blur else m


def gradient_mask(w, h, top=0, bottom=190):
    m = Image.new("L", (1, h))
    for y in range(h):
        m.putpixel((0, y), int(top + (bottom - top) * ease(y / h)))
    return m.resize((w, h))


def gloss(line, max_w=1500):
    """Dòng giải nghĩa thành ngữ đứng dưới lời đang hát: «cụm» = nghĩa (cụm tô màu như trên lời)."""
    size = 44
    parts = [(f"\u201c{ph}\u201d", f" = {MEANING[ph]}") for _, _, ph in line.runs]
    while True:
        f = font(SEMI, size)
        total = sum(f.getlength(a) + f.getlength(b) for a, b in parts) + 60 * (len(parts) - 1)
        if total <= max_w or size <= 30:
            break
        size -= 2
    img = Image.new("RGBA", (int(total) + 40, int(size * 1.6)), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    x = 20
    for a, b in parts:
        d.text((x + 2, size * 0.18 + 2), a + b, font=f, fill=(0, 0, 0, 150))
        d.text((x, size * 0.18), a, font=f, fill=IDIOM_A + (255,))
        x += f.getlength(a)
        d.text((x, size * 0.18), b, font=f, fill=(255, 255, 255, 240))
        x += f.getlength(b) + 60
    return img


def pill(text, color, size=40, pad=(34, 14)):
    f = font(BOLD, size)
    w = int(f.getlength(text)) + pad[0] * 2
    h = int(size * 1.0) + pad[1] * 2
    img = Image.new("RGBA", (w + 8, h + 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((4, 8, w + 4, h + 8), h // 2, fill=(0, 0, 0, 90))
    img = img.filter(ImageFilter.GaussianBlur(4))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((4, 4, w + 4, h + 4), h // 2, fill=color + (255,))
    d.text((4 + pad[0], 4 + pad[1] - 2), text, font=f, fill=(255, 255, 255, 255))
    return img


def section_name(label):
    m = re.search(r":\s*(\w+)$", label)
    return m.group(1) if m else label.strip()


def gradient_text(text, size, colors=(GOLD, CORAL), path=BOLD):
    f = font(path, size)
    w, h = int(f.getlength(text)) + 40, int(size * 1.6)
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).text((20, size * 0.15), text, font=f, fill=255)
    sh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sh.putalpha(mask.point(lambda v: int(v * 0.6)).filter(ImageFilter.GaussianBlur(8)))
    sh = ImageChops.offset(sh, 0, 6)
    grad = Image.new("RGB", (1, h))
    for yy in range(h):
        k = yy / h
        grad.putpixel((0, yy), tuple(int(colors[0][i] * (1 - k) + colors[1][i] * k) for i in range(3)))
    fill = grad.resize((w, h)).convert("RGBA"); fill.putalpha(mask)
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    out.alpha_composite(sh); out.alpha_composite(fill)
    return out


def fade(img, a):
    if a >= 0.999:
        return img
    out = img.copy()
    out.putalpha(out.split()[3].point(lambda v: int(v * max(0.0, a))))
    return out


def eq_bars(frame, t, cx, y, n=5, color=(255, 214, 79, 230), scale=1.0):
    d = ImageDraw.Draw(frame, "RGBA")
    for i in range(n):
        hh = (14 + 34 * abs(math.sin(t * 5.3 + i * 1.3))) * scale
        x = cx + (i - n / 2) * 22 * scale
        d.rounded_rectangle((x, y - hh, x + 12 * scale, y), 6, fill=color)


# ——— dựng ————————————————————————————————————————————————————————————————————————————————————————————————
def build_scenes(lines, duration, with_key=False):
    """Chia thời gian thành các cảnh nền: mở đầu, rồi mỗi phần bài hát vài ảnh (đổi ảnh ≤ 9 giây)."""
    segs, choruses = [], 0
    cur = None
    for ln in lines:
        name = section_name(ln.d["section"])
        key = "Chorus" if name == "Chorus" else ("Outro" if ln.d["section"].startswith("Outro") else re.sub(r":.*", "", ln.d["section"]).strip())
        if cur is None or key != cur["key"] or ln.start - cur["end"] > 6:
            if cur is not None and key == "Chorus" and cur["key"] != "Chorus":
                pass
            cur = {"key": key, "start": ln.start, "end": ln.end}
            if key == "Chorus":
                cur["i"] = choruses
                choruses += 1
            segs.append(cur)
        cur["end"] = ln.end
    scenes = [(0.0, max(2.0, segs[0]["start"] - 0.5), SCENES["Title"][0], ("Title", 0))]
    for i, s in enumerate(segs):
        t0 = scenes[-1][1]
        t1 = segs[i + 1]["start"] - 0.5 if i + 1 < len(segs) else duration + 1.2
        frames = SCENES["Chorus"][s["i"] % 3] if s["key"] == "Chorus" else SCENES.get(s["key"], SCENES["Verse 1"])
        n = max(1, math.ceil((t1 - t0) / 8.5))
        for k in range(n):
            scenes.append((t0 + (t1 - t0) * k / n, t0 + (t1 - t0) * (k + 1) / n, frames[k % len(frames)], (s["key"], s.get("i", 0))))
    return [(a, b, os.path.join(FRAMES_DIR, f"{p}.png")) + ((key,) if with_key else ()) for a, b, p, key in scenes]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--words"), ap.add_argument("--audio"), ap.add_argument("--out"), ap.add_argument("--bg", default="stills")
    ap.add_argument("--bgfile"), ap.add_argument("--seconds", type=float, default=0), ap.add_argument("--preview", type=float, default=0)
    ap.add_argument("--config", help="song/lessons/book1-lN.json: bài hát của một Lesson")
    a = ap.parse_args()
    if a.config:
        use_config(a.config)
    data = json.load(open(a.words, encoding="utf-8"))
    lines = [Line(l) for l in data["lines"]]
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", a.audio]).decode().strip())
    if a.seconds:
        dur = min(dur, a.seconds)
    bg = StillsBg(build_scenes(lines, dur)) if a.bg == "stills" else VideoBg(a.bgfile)
    ball = Ball(lines)
    dim_mask = gradient_mask(W, 520)
    panel_mask = rounded_mask(1640, 250, 44)
    panel = Image.new("RGB", (1640, 250), NAVY)
    rim = Image.new("RGBA", (1640, 250), (0, 0, 0, 0))
    ImageDraw.Draw(rim).rounded_rectangle((0, 0, 1639, 249), 44, outline=(255, 255, 255, 60), width=2)
    title = gradient_text(TITLE, 168 if len(TITLE) <= 18 else 132)
    sub = Image.new("RGBA", (1400, 90), (0, 0, 0, 0))
    sf = font(SEMI, 44)
    ImageDraw.Draw(sub).text((700 - sf.getlength(SUBTITLE) / 2, 10), SUBTITLE, font=sf, fill=(255, 255, 255, 235))
    thanks = gradient_text("Thank you!", 140)
    chips = {k: pill(k, c) for k, c in CHIP.items()}
    PANEL_X, PANEL_Y = (W - 1640) // 2, 780
    LINE_Y = PANEL_Y + 52
    REST_Y = LINE_Y - 22
    first, last = lines[0].start, lines[-1].end
    off = max(0, first - 3) if a.preview else 0
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-ss", f"{off:.2f}", "-i", a.audio,
           "-shortest", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", a.out]
    enc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    n = int(dur * FPS) if not a.preview else int(a.preview * FPS)
    start_frame = int(off * FPS)
    small = {}
    anchors = {(li, j): ln.anchor(j)[0] for li, ln in enumerate(lines) for j in range(len(ln.words))}
    for fi in range(n):
        t = fi / FPS + start_frame / FPS
        fr = bg.frame(t)
        fr.paste((6, 12, 30), (0, H - 520), dim_mask)
        # dòng hiện tại và dòng kế
        cur = max((i for i, ln in enumerate(lines) if ln.start - 0.6 <= t), default=-1)
        show = cur >= 0 and not (t > lines[cur].end + 1.4 and (cur + 1 >= len(lines) or lines[cur + 1].start - t > 3.2))
        if show:
            p_ = min(1.0, max(0.0, (t - (lines[cur].start - 0.6)) / 0.45))
            u = ease(max(0.0, (p_ - 0.45) / 0.55))              # dòng mới chỉ hiện sau khi dòng cũ đã mờ hẳn: hai dòng không bao giờ chồng lên nhau
            old_a = 1 - ease(min(1.0, p_ / 0.45))
            fr.paste(panel, (PANEL_X, PANEL_Y), panel_mask.point(lambda v: int(v * 0.62)))
            fr.paste(rim, (PANEL_X, PANEL_Y), rim)
            if cur > 0 and old_a > 0.02:
                old = lines[cur - 1].render(t, alpha=old_a)
                fr.paste(old, (int(W / 2 - old.width / 2), int(LINE_Y - 24 * (1 - old_a))), old)
            if u > 0.02:
                curimg = lines[cur].render(t, alpha=u)
                fr.paste(curimg, (int(W / 2 - curimg.width / 2), int(LINE_Y + 24 * (1 - u))), curimg)
            if lines[cur].runs:                                  # dòng có thành ngữ: dưới lời là nghĩa của nó
                if ("g", cur) not in small:
                    small[("g", cur)] = gloss(lines[cur])
                gimg = fade(small[("g", cur)], u)
                fr.paste(gimg, (int(W / 2 - gimg.width / 2), int(PANEL_Y + 168)), gimg)
            elif cur + 1 < len(lines) and lines[cur + 1].start - t < 9 and lines[cur + 1].start - lines[cur].end < 6 and lines[cur + 1].d["text"] != lines[cur].d["text"]:
                if cur + 1 not in small:
                    small[cur + 1] = Line(lines[cur + 1].d, size=44)
                nimg = small[cur + 1].render(t, alpha=1.0, dim=True)
                fr.paste(nimg, (int(W / 2 - nimg.width / 2), int(PANEL_Y + 170)), nimg)
        # bóng và tia sáng chỉ khi đang có lời trên màn hình
        if show or (cur >= 0 and t < lines[cur].end + 1.4):
            ball.draw(fr, t, anchors, REST_Y)
            sparkles(fr, t, ball.stops, anchors, REST_Y)
        elif first - 1.0 < t < first + 0.1:
            pass
        # nhãn phần bài hát
        if cur >= 0:
            sec = section_name(lines[cur].d["section"])
            s0 = min(ln.start for ln in lines if ln.d["section"] == lines[cur].d["section"] and ln.start <= lines[cur].start)
            ch = chips.get(sec) or chips["Chorus"]
            age = t - (s0 - 0.6)
            if age < 0:
                pass
            elif age < 5:
                a_ = min(ease(age / 0.5), ease((5 - age) / 0.5))
                chp = fade(ch, a_)
                fr.paste(chp, (90, int(70 - 16 * (1 - ease(age / 0.5)))), chp)
        # tên bài mở đầu và kết thúc
        if t < first - 0.9:
            veil = min(ease(t / 1.0), ease((first - 0.9 - t) / 1.0))
            fr.paste((6, 12, 30), (0, 0), Image.new("L", (W, H), int(120 * veil)))
            a_ = min(ease(t / 1.2), ease((first - 1.2 - t) / 1.2) if first - 1.2 - t < 1.2 else 1.0)
            ti = fade(title, a_)
            fr.paste(ti, (int(W / 2 - ti.width / 2), 300), ti)
            su = fade(sub, a_)
            fr.paste(su, (int(W / 2 - su.width / 2), 520), su)
            eq_bars(fr, t, W // 2, 900, scale=1.3)
        elif t > last + 1.5:
            a_ = ease((t - last - 1.5) / 1.0)
            th = fade(thanks, a_)
            fr.paste(th, (int(W / 2 - th.width / 2), 360), th)
            su = fade(sub, a_)
            fr.paste(su, (int(W / 2 - su.width / 2), 560), su)
            eq_bars(fr, t, W // 2, 900, scale=1.3)
        elif cur >= 0 and not show:
            eq_bars(fr, t, W // 2, 960, scale=1.0)
        enc.stdin.write(fr.tobytes())
    enc.stdin.close()
    enc.wait()
    print("xong", a.out, f"{n / FPS:.1f}s")


if __name__ == "__main__":
    main()
