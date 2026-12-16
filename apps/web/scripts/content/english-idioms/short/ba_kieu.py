"""Bốn kiểu video dọc đã chọn, bản 2 (góp ý ngày 10/12/2026): 01 phim ở giữa · 03 lia máy theo người nói · 05 bốn khung cuộn lên
· 07 đố ba đáp án (nhịp chậm).
Nội dung từng thành ngữ ở data/<mã>.json; chép thành idiom.json trong thư mục làm việc.

Chung: đủ 4 cảnh; đếm ngược 3-2-1 để đoán ngay sau cảnh 1; có khoảng nghỉ giữa các cảnh; trang cuối có phiên âm,
nghĩa và 3 ví dụ (không có địa chỉ web); chữ chạy theo lời, hạt sáng, pháo giấy và tiếng hiệu ứng.

Chạy trong ảnh Docker có Pillow, numpy, ffmpeg và phông (máy 232, ảnh vidgen-lesson:2):
    python3 ba_kieu.py <thư mục có idiom.json, bai<mã>-c1..4.mp4, doc.mp3, vidu3.wav>            → ra/v01.mp4, v03.mp4, v05.mp4, v07.mp4
    python3 ba_kieu.py <thư mục> --kieu=v03                                 → chỉ dựng kiểu đã chọn (từ 13/12/2026 mỗi thành ngữ một kiểu)
    python3 ba_kieu.py <thư mục> --thu-tieng                                → ra/chuyen-canh.mp4: nghe thử các tiếng chuyển cảnh
    python3 ba_kieu.py <thư mục> --chuyen=ting                              → dựng với tiếng chuyển cảnh khác (xem TRANSITIONS)
    python3 ba_kieu.py <thư mục> --thu                                      → thu/*.jpg: vài khung để soát trước
Chỉ dùng CPU.
"""
import json
import math
import os
import random
import subprocess
import sys
import wave
from functools import lru_cache
from multiprocessing import Process

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H, FPS, RATE = 1080, 1920, 24, 48000
FONTS = "/usr/share/fonts/truetype"
GOLD, CREAM, INK, PAPER = (242, 199, 92), (240, 233, 214), (18, 46, 42), (255, 249, 236)

COUNT_SECONDS = 3.8
BRAND_SECONDS = 4.0                                                # trang chốt: «English Idioms», tranh màu nước, limio.vn và vidgen.vn ở đáy
WORK = "."                                                         # thư mục có tranh.webp, logo-limio.png, logo-vidgen.png


def load_idiom(path):
    """Nội dung một thành ngữ, từ data/<mã>.json: lời thoại, mốc từng chữ (Whisper), vị trí người nói, ví dụ, câu đố.

    Mỗi cảnh: a, b = đoạn lấy trong clip gốc (b dừng trước chỗ máy sinh đọc thừa câu dặn, nếu có); hold = đứng thêm sau b;
    speaker / listener = tâm ngang của người nói / người nghe trong clip rộng 1920 (speaker: các mốc [giây, x]).
    Trang cuối: doc.mp3 (đọc tên thành ngữ và 2 ví dụ đầu) phát từ giây 0,75; vidu3.wav (ví dụ thứ ba) từ giây third_at;
    mỗi thẻ ví dụ hiện đúng lúc câu đó bắt đầu được đọc (example_at).
    """
    global CODE, IDIOM, IPA, MEANING, EXAMPLES, CHOICES, ANSWER, SHOTS, EXAMPLE_AT, THIRD_AT, END_SECONDS, WORK
    WORK = os.path.dirname(os.path.abspath(path))
    with open(path, encoding="utf-8") as f:
        d = json.load(f)
    CODE, IDIOM, IPA, MEANING = d["code"], d["idiom"], d["ipa"], d["meaning"]
    EXAMPLES, CHOICES, ANSWER, SHOTS = d["examples"], d["choices"], d["answer"], d["shots"]
    EXAMPLE_AT, THIRD_AT, END_SECONDS = d["example_at"], d["third_at"], d["end_seconds"]


# ---------------------------------------------------------------- tiện ích vẽ

@lru_cache(maxsize=None)
def font(name, size):
    return ImageFont.truetype(os.path.join(FONTS, name), size)


title = lambda s: font("google/PlayfairDisplay-800.ttf", s)
italic = lambda s: font("google/PlayfairDisplay-400i.ttf", s)
sans = lambda s: font("google/BeVietnamPro-700.ttf", s)
soft = lambda s: font("google/BeVietnamPro-500.ttf", s)
ipa_font = lambda s: font("dejavu/DejaVuSans.ttf", s)
thin = lambda s: font("google/Raleway-300.ttf", s)
SERIES = (178, 104, 34)                                            # nâu cam: tên bộ ở trang chốt, khác màu tên thành ngữ


def clamp(x, lo=0.0, hi=1.0):
    return max(lo, min(hi, x))


def ease(p):
    p = clamp(p)
    return p * p * p * (p * (p * 6 - 15) + 10)


def ease_out(p):
    return 1 - (1 - clamp(p)) ** 3


def back_out(p):
    p = clamp(p) - 1
    return 1 + 2.7 * p ** 3 + 1.7 * p ** 2


@lru_cache(maxsize=512)
def text_tile(text, kind, size, fill, stroke=0):
    f = {"title": title, "italic": italic, "sans": sans, "soft": soft, "ipa": ipa_font}[kind](size)
    box = f.getbbox(text, stroke_width=stroke)
    tile = Image.new("RGBA", (box[2] - box[0] + 16, box[3] - box[1] + 16), (0, 0, 0, 0))
    ImageDraw.Draw(tile).text((8 - box[0], 8 - box[1]), text, font=f, fill=fill, stroke_width=stroke, stroke_fill=(8, 20, 18))
    return tile


@lru_cache(maxsize=None)
def idiom_tile(size, colour, limit=1000):
    """Tên thành ngữ; dài quá thì thu cỡ chữ cho vừa bề ngang màn hình."""
    tile = text_tile(IDIOM, "title", size, colour)
    return tile if tile.width <= limit else text_tile(IDIOM, "title", size * limit // tile.width, colour)


def put(canvas, tile, cx, cy, scale=1.0, alpha=1.0):
    """Dán tile (RGBA) vào canvas, tâm (cx, cy)."""
    if alpha <= 0.01 or scale <= 0.02:
        return
    if abs(scale - 1) > 0.004:
        tile = tile.resize((max(1, round(tile.width * scale)), max(1, round(tile.height * scale))), Image.BICUBIC)
    mask = tile.getchannel("A")
    if alpha < 0.99:
        mask = mask.point(lambda v: int(v * alpha))
    canvas.paste(tile, (round(cx - tile.width / 2), round(cy - tile.height / 2)), mask)


def gradient():
    top, bottom = np.array([30, 78, 70]), np.array([7, 24, 22])
    column = top + (bottom - top) * np.linspace(0, 1, H)[:, None]
    return Image.fromarray(np.repeat(column[:, None, :], W, axis=1).astype(np.uint8))


@lru_cache(maxsize=None)
def glow(radius):
    tile = Image.new("L", (radius * 4, radius * 4), 0)
    ImageDraw.Draw(tile).ellipse((radius, radius, radius * 3, radius * 3), fill=255)
    return tile.filter(ImageFilter.GaussianBlur(radius * 0.45))


class Sparks:
    """Hạt sáng bay chậm lên trên nền."""

    def __init__(self, seed=7, count=26):
        r = random.Random(seed)
        self.items = [(r.uniform(0, W), r.uniform(0, H), r.choice([8, 12, 18, 28, 44]), r.uniform(18, 55), r.uniform(0.10, 0.34), r.uniform(0, 6.3)) for _ in range(count)]

    def draw(self, canvas, t, strength=1.0):
        for x, y, radius, speed, alpha, phase in self.items:
            yy = (y - speed * t) % (H + 200) - 100
            xx = x + 24 * math.sin(t * 0.8 + phase)
            tile = glow(radius)
            level = alpha * strength * (0.75 + 0.25 * math.sin(t * 2 + phase))
            canvas.paste(GOLD, (round(xx - tile.width / 2), round(yy - tile.height / 2)), tile.point(lambda v: int(v * level)))


BACKGROUND = None
SPARKS = Sparks()


def background(t):
    global BACKGROUND
    if BACKGROUND is None:
        BACKGROUND = gradient()
    canvas = BACKGROUND.copy()
    SPARKS.draw(canvas, t)
    return canvas


@lru_cache(maxsize=None)
def rounded_mask(w, h, radius):
    big = Image.new("L", (w * 2, h * 2), 0)
    ImageDraw.Draw(big).rounded_rectangle((0, 0, w * 2 - 1, h * 2 - 1), radius * 2, fill=255)
    return big.resize((w, h), Image.LANCZOS)


@lru_cache(maxsize=None)
def frame_art(w, h, radius, colour, width, blur):
    """Viền bo góc, kèm quầng sáng khi blur > 0."""
    pad = blur * 3 + width
    tile = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(tile)
    if blur:
        d.rounded_rectangle((pad - 6, pad - 6, pad + w + 6, pad + h + 6), radius + 6, outline=colour + (255,), width=width + 10)
        tile = tile.filter(ImageFilter.GaussianBlur(blur))
        d = ImageDraw.Draw(tile)
    d.rounded_rectangle((pad - width // 2, pad - width // 2, pad + w + width // 2, pad + h + width // 2), radius + width // 2, outline=colour + (255,), width=width)
    inner = Image.new("L", tile.size, 255)
    inner.paste(0, (pad, pad), rounded_mask(w, h, radius))
    alpha = Image.composite(tile.getchannel("A"), Image.new("L", tile.size, 0), inner)
    tile.putalpha(alpha)
    return tile


# ---------------------------------------------------------------- phụ đề chạy theo lời

def idiom_indices(words):
    clean = [w.strip(",.!?;").lower() for w in words]
    key = IDIOM.split()
    found = set()
    for i in range(len(clean) - len(key) + 1):
        if clean[i:i + len(key)] == key:
            found.update(range(i, i + len(key)))
    return found


@lru_cache(maxsize=256)
def subtitle_tile(shot, current, size, width):
    words = SHOTS[shot]["text"].split()
    f = sans(size)
    space = f.getlength(" ") + size * 0.2
    lines, line, used = [], [], 0
    for i, word in enumerate(words):
        length = f.getlength(word)
        if line and used + space + length > width:
            lines.append((line, used))
            line, used = [], 0
        used += (space if line else 0) + length
        line.append(i)
    lines.append((line, used))
    step = int(size * 1.55)
    widest = max(u for _, u in lines)
    tile = Image.new("RGBA", (int(widest) + 76, step * len(lines) + 36), (0, 0, 0, 0))
    d = ImageDraw.Draw(tile)
    d.rounded_rectangle((0, 0, tile.width - 1, tile.height - 1), 34, fill=(6, 18, 16, 196))
    gold = idiom_indices(words)
    for row, (line, used) in enumerate(lines):
        x = (tile.width - used) / 2
        y = 18 + row * step + step / 2
        for i in line:
            length = f.getlength(words[i])
            if i == current:
                d.rounded_rectangle((x - size * 0.13, y - step / 2 + 5, x + length + size * 0.13, y + step / 2 - 5), 18, fill=GOLD)
            d.text((x, y), words[i], font=f, fill=INK if i == current else (GOLD if i in gold else (255, 255, 255)), anchor="lm")
            x += length + space
    return tile


def subtitle(canvas, shot, clip_time, speaking, cx, cy, size, width):
    words = SHOTS[shot]["words"]
    appear = clamp((clip_time - (words[0] - 0.35)) / 0.2)
    if appear <= 0:
        return
    current = sum(1 for w in words if w <= clip_time + 0.06) - 1 if speaking else -1
    put(canvas, subtitle_tile(shot, current, size, width), cx, cy + 24 * (1 - ease_out(appear)), alpha=appear)


def dots(canvas, shot, y):
    d = ImageDraw.Draw(canvas)
    x = W / 2 - 87
    for i in range(4):
        w = 66 if i == shot else 22
        d.rounded_rectangle((x, y - 11, x + w, y + 11), 11, fill=GOLD if i <= shot else (92, 122, 114))
        x += w + 18


# ---------------------------------------------------------------- clip gốc

class Clips:
    def __init__(self, work):
        self.frames = []
        for i, s in enumerate(SHOTS, 1):
            raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(s["a"]), "-t", f"{s['b'] - s['a']:.3f}", "-i", f"{work}/bai{CODE}-c{i}.mp4",
                                  "-vf", f"fps={FPS},scale=1920:1024", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
            self.frames.append(np.frombuffer(raw, np.uint8).reshape(-1, 1024, 1920, 3))

    def frame(self, shot, t):
        stack = self.frames[shot]
        return Image.fromarray(stack[min(len(stack) - 1, max(0, int(t * FPS)))])


def scene_seconds(shot):
    s = SHOTS[shot]
    return s["b"] - s["a"] + s["hold"]


def timing(shot, t):
    """(giờ trong clip, còn đang nói không)."""
    s = SHOTS[shot]
    return s["a"] + t, s["a"] + t < min(s["b"], s["words"][-1] + 0.55)


def track(points, x):
    if x <= points[0][0]:
        return points[0][1]
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * ease((x - x0) / (x1 - x0))
    return points[-1][1]


# ---------------------------------------------------------------- kiểu 01: phim ở giữa

def film_01(clips, shot, t):
    """Ảnh phim 4:3 trong khung, đẩy máy vào chậm."""
    s = SHOTS[shot]
    p = clamp(t / scene_seconds(shot))
    zoom = 1.0 + 0.07 * p
    height, width = 1024 / zoom, 1365 / zoom
    centre = 960 + (track(s["speaker"], s["a"] + t) - 960) * 0.16 * ease(p)
    x = clamp(centre - width / 2, 0, 1920 - width)
    y = (1024 - height) * 0.4
    return clips.frame(shot, t).resize((1040, 780), Image.BICUBIC, box=(x, y, x + width, y + height))


def header_01(canvas, clock):
    put(canvas, text_tile("Can you guess what it means?", "italic", 52, CREAM), W / 2, 190)
    name = idiom_tile(112, GOLD)
    put(canvas, name, W / 2, 325)
    sweep = (clock % 3.4) / 1.1                                    # vệt sáng quét qua tên thành ngữ
    if sweep < 1:
        band = Image.new("L", name.size, 0)
        x = -160 + (name.width + 320) * sweep
        ImageDraw.Draw(band).polygon([(x, 0), (x + 70, 0), (x - 10, name.height), (x - 80, name.height)], fill=200)
        mask = Image.fromarray((np.asarray(band.filter(ImageFilter.GaussianBlur(14)), np.uint16) * np.asarray(name.getchannel("A"), np.uint16) // 255).astype(np.uint8))
        canvas.paste((255, 255, 255), (round(W / 2 - name.width / 2), round(325 - name.height / 2)), mask)
    ImageDraw.Draw(canvas).rounded_rectangle((W / 2 - 80, 424, W / 2 + 80, 431), 4, fill=GOLD)


def scene_01(clips, shot, t, clock):
    canvas = background(clock)
    header_01(canvas, clock)
    film = film_01(clips, shot, t)
    if shot > 0 and t < 0.6:                                       # cảnh mới đẩy cảnh cũ sang trái
        old = film_01(clips, shot - 1, scene_seconds(shot - 1))
        p = ease(t / 0.6)
        strip = Image.new("RGB", (1040, 780))
        strip.paste(old, (round(-1040 * p), 0))
        strip.paste(film, (round(1040 * (1 - p)), 0))
        film = strip
    canvas.paste(film, (20, 505), rounded_mask(1040, 780, 38))
    art = frame_art(1040, 780, 38, GOLD, 6, 18)
    put(canvas, art, W / 2, 505 + 390)
    clip_time, speaking = timing(shot, t)
    subtitle(canvas, shot, clip_time, speaking, W / 2, 1505, 62, 880)
    dots(canvas, shot, 1765)
    return canvas


# ---------------------------------------------------------------- kiểu 03: phủ kín, lia máy tới người nói

PAN_START, PAN_SECONDS = 0.15, 1.35                                # cảnh mở đầu: lia xong trước khi nhân vật mở miệng
SLIDE = 0.8                                                        # cảnh 2→3, 3→4: cảnh mới trượt vào, đẩy cảnh cũ ra


def framed(clips, shot, t, pan):
    """Khung dọc cắt từ clip ngang, đẩy máy vào chậm. pan=True: lia từ người nghe sang người nói; không thì đứng sẵn ở người nói."""
    s = SHOTS[shot]
    speaker = track(s["speaker"], s["a"] + t)
    centre = s["listener"] + (speaker - s["listener"]) * ease((t - PAN_START) / PAN_SECONDS) if pan else speaker
    zoom = 1.0 + 0.07 * ease(t / scene_seconds(shot))
    width, height = 576 / zoom, 1024 / zoom
    x = clamp(centre - width / 2, 0, 1920 - width)
    y = (1024 - height) * 0.35
    picture = clips.frame(shot, t).resize((W, H), Image.LANCZOS, box=(x, y, x + width, y + height))
    return picture.filter(ImageFilter.UnsharpMask(radius=2, percent=55, threshold=2))


def follow(clips, shot, t, clock, pan):
    canvas = framed(clips, shot, t, pan)
    if shot >= 2 and t < SLIDE:                                    # một chuyển động duy nhất, không chồng mờ hai hình
        old = framed(clips, shot - 1, scene_seconds(shot - 1), False)
        subtitle(old, shot - 1, 99, False, W / 2, 1450, 64, 840)
        x = round(W * ease(t / SLIDE))
        both = Image.new("RGB", (W, H))
        both.paste(old, (-x, 0))
        both.paste(canvas, (W - x, 0))
        if 0 < x < W:
            ImageDraw.Draw(both).rectangle((W - x - 5, 0, W - x + 4, H), fill=GOLD)
        canvas = both
    SPARKS.draw(canvas, clock, 0.45)
    badge(canvas, 190)
    clip_time, speaking = timing(shot, t)
    subtitle(canvas, shot, clip_time, speaking, W / 2, 1450, 64, 840)
    dots(canvas, shot, 80)
    return canvas


def scene_03(clips, shot, t, clock):
    return follow(clips, shot, t, clock, pan=shot == 0)


@lru_cache(maxsize=None)
def badge_tile():
    name = idiom_tile(74, GOLD)
    tile = Image.new("RGBA", (name.width + 80, 136), (0, 0, 0, 0))
    ImageDraw.Draw(tile).rounded_rectangle((0, 0, tile.width - 1, 135), 68, fill=(16, 48, 43, 228), outline=GOLD + (255,), width=4)
    tile.alpha_composite(name, (40 - 0, (136 - name.height) // 2))
    return tile


def badge(canvas, y):
    put(canvas, badge_tile(), W / 2, y)


# ---------------------------------------------------------------- kiểu 05: bốn khung, cảnh đã nói cuộn lên

PANEL_W, PANEL_H, PANEL_STEP, PANEL_TOP = 1032, 550, 566, 230


def scroll_05(shot, t):
    """Màn hình chứa được 3 khung; từ khung thứ 4 thì cả dải cuộn lên."""
    target = max(0, shot - 2) * PANEL_STEP
    before = max(0, shot - 3) * PANEL_STEP
    return before + (target - before) * ease(t / 0.9)


def scene_05(clips, shot, t, clock):
    canvas = background(clock)
    offset = scroll_05(shot, t)
    waiting = ImageDraw.Draw(canvas)
    for k in range(shot + 1, 4):                                   # ô chờ cho cảnh chưa tới
        top = PANEL_TOP + k * PANEL_STEP - offset
        if top < H:
            waiting.rounded_rectangle(((W - PANEL_W) // 2, top, (W + PANEL_W) // 2, top + PANEL_H), 30, outline=(58, 96, 86), width=4)
            put(canvas, text_tile(str(k + 1), "title", 150, (66, 108, 96)), W / 2, top + PANEL_H / 2)
    for k in range(shot + 1):
        current = k == shot
        local = t if current else scene_seconds(k)
        picture = clips.frame(k, local)
        if current:
            z = 1.0 + 0.05 * clamp(t / scene_seconds(k))
            w, h = 1920 / z, 1024 / z
            picture = picture.resize((PANEL_W, PANEL_H), Image.BICUBIC, box=((1920 - w) / 2, (1024 - h) / 2, (1920 + w) / 2, (1024 + h) / 2))
        else:
            picture = picture.resize((PANEL_W, PANEL_H), Image.BICUBIC).point(lambda v: int(v * 0.72))
        top = PANEL_TOP + k * PANEL_STEP - offset
        left = (W - PANEL_W) // 2
        if current:                                                # khung mới trượt vào từ bên phải
            arrive = ease_out((t - (0.35 if shot >= 3 else 0.0)) / 0.6)
            if arrive <= 0:
                continue
            left += round((1 - arrive) * W)
        canvas.paste(picture, (left, round(top)), rounded_mask(PANEL_W, PANEL_H, 30))
        art = frame_art(PANEL_W, PANEL_H, 30, GOLD, 7, 16) if current else frame_art(PANEL_W, PANEL_H, 30, (86, 120, 110), 4, 0)
        put(canvas, art, left + PANEL_W / 2, top + PANEL_H / 2)
        clip_time, speaking = timing(k, local)
        subtitle(canvas, k, clip_time if current else 99, speaking and current, left + PANEL_W / 2, top + PANEL_H - 78, 40, 900)
    head = BACKGROUND.crop((0, 0, W, 215))                         # đầu trang che phần khung cuộn lên
    fade = Image.new("L", (W, 215), 255)
    for row in range(180, 215):
        ImageDraw.Draw(fade).line((0, row, W, row), fill=int(255 * (215 - row) / 35))
    canvas.paste(head, (0, 0), fade)
    put(canvas, idiom_tile(92, GOLD), W / 2, 112)
    return canvas


# ---------------------------------------------------------------- kiểu 07: đố ba đáp án, nhịp chậm

def scene_07(clips, shot, t, clock):
    return follow(clips, shot, t, clock, pan=False)


CHOICE_AT, TICKS, REVEAL = (1.0, 2.1, 3.2), (4.8, 6.0, 7.2), 8.4


@lru_cache(maxsize=None)
def choice_card(i, right):
    tile = Image.new("RGBA", (960, 170), (0, 0, 0, 0))
    d = ImageDraw.Draw(tile)
    d.rounded_rectangle((0, 0, 959, 169), 44, fill=(38, 128, 82) if right else PAPER, outline=GOLD, width=7 if right else 4)
    d.ellipse((36, 41, 124, 129), fill=GOLD if right else INK)
    d.text((80, 85), "ABC"[i], font=sans(46), fill=INK if right else CREAM, anchor="mm")
    d.text((160, 85), CHOICES[i], font=sans(48) if right else soft(48), fill=(255, 255, 255) if right else INK, anchor="lm")
    return tile


def quiz(base, t, clock):
    canvas = base.copy()
    SPARKS.draw(canvas, clock, 0.8)
    enter = ease_out(t / 0.6)
    put(canvas, text_tile("What does", "italic", 62, CREAM), W / 2, 270 - 50 * (1 - enter), alpha=enter)
    put(canvas, idiom_tile(108, GOLD), W / 2, 395, scale=0.7 + 0.3 * back_out(t / 0.7), alpha=enter)
    put(canvas, text_tile("mean?", "italic", 62, CREAM), W / 2, 520 + 50 * (1 - enter), alpha=enter)
    shown = ease_out((t - REVEAL) / 0.4)
    for i in range(3):
        p = ease_out((t - CHOICE_AT[i]) / 0.6)
        if p <= 0:
            continue
        y = 745 + i * 215
        if shown > 0 and i == ANSWER:
            put(canvas, choice_card(i, True), W / 2, y, scale=1 + 0.07 * math.sin(math.pi * clamp((t - REVEAL) / 0.5)))
        else:
            put(canvas, choice_card(i, False), W / 2 + (1 - p) * 700, y, alpha=p * (1 - 0.65 * shown))
    if TICKS[0] <= t < REVEAL:
        n = sum(1 for x in TICKS if x <= t) - 1
        within = (t - TICKS[n]) / 1.2
        cx, cy, radius = W / 2, 1550, 135
        d = ImageDraw.Draw(canvas)
        d.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=(12, 36, 32), outline=(70, 104, 96), width=16)
        d.arc((cx - radius, cy - radius, cx + radius, cy + radius), -90, -90 + 360 * (1 - clamp(within)), fill=GOLD, width=16)
        put(canvas, text_tile(str(3 - n), "title", 150, (255, 255, 255)), cx, cy - 2, scale=1 + 0.5 * (1 - ease_out(within / 0.25)))
    if shown > 0:
        put(canvas, text_tile(f"{'ABC'[ANSWER]} is right!", "title", 96, GOLD), W / 2, 1540, scale=0.6 + 0.4 * back_out((t - REVEAL) / 0.55), alpha=shown)
    return canvas


SCENES = {"v01": scene_01, "v03": scene_03, "v05": scene_05, "v07": scene_07}
QUIZ_SECONDS = 10.6


# ---------------------------------------------------------------- đếm ngược và trang cuối

def blurred(image):
    small = image.resize((W // 6, H // 6), Image.BILINEAR).filter(ImageFilter.GaussianBlur(5))
    return small.resize((W, H), Image.BILINEAR).point(lambda v: int(v * 0.34))


def countdown(base, t, clock):
    canvas = base.copy()
    SPARKS.draw(canvas, clock, 0.8)
    enter = ease_out(t / 0.45)
    put(canvas, text_tile("What does", "italic", 70, CREAM), W / 2, 430 - 60 * (1 - enter), alpha=enter)
    put(canvas, idiom_tile(116, GOLD), W / 2, 570, scale=0.7 + 0.3 * back_out(t / 0.55), alpha=enter)
    put(canvas, text_tile("mean?", "italic", 70, CREAM), W / 2, 710 + 60 * (1 - enter), alpha=enter)
    start = 0.6
    if t >= start:
        n = min(2, int(t - start))
        within = t - start - n
        cx, cy, radius = W / 2, 1180, 210
        d = ImageDraw.Draw(canvas)
        ripple = ease_out(within / 0.7)
        if within < 0.7:
            grow = radius + 150 * ripple
            level = int(200 * (1 - ripple))
            ring = Image.new("L", (W, H), 0)
            ImageDraw.Draw(ring).ellipse((cx - grow, cy - grow, cx + grow, cy + grow), outline=level, width=8)
            canvas.paste(GOLD, (0, 0), ring)
        d.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=(12, 36, 32), outline=(70, 104, 96), width=22)
        d.arc((cx - radius, cy - radius, cx + radius, cy + radius), -90, -90 + 360 * (1 - clamp(within)), fill=GOLD, width=22)
        put(canvas, text_tile(str(3 - n), "title", 230, (255, 255, 255)), cx, cy - 4, scale=1 + 0.55 * (1 - ease_out(within / 0.3)), alpha=clamp(within / 0.12))
    put(canvas, text_tile("Guess before it hits zero!", "soft", 46, CREAM), W / 2, 1570, alpha=ease_out((t - 0.5) / 0.4))
    return canvas


@lru_cache(maxsize=None)
def example_card(i):
    words = EXAMPLES[i].split()
    f = soft(46)
    gold = idiom_indices(words)
    lines, line, used = [], [], 0
    for k, word in enumerate(words):
        length = f.getlength(word + " ")
        if line and used + length > 760:
            lines.append(line)
            line, used = [], 0
        line.append(k)
        used += length
    lines.append(line)
    tile = Image.new("RGBA", (980, 216), (0, 0, 0, 0))
    d = ImageDraw.Draw(tile)
    d.rounded_rectangle((0, 0, 979, 215), 38, fill=PAPER, outline=GOLD, width=4)
    d.ellipse((34, 74, 102, 142), fill=INK)
    d.text((68, 108), str(i + 1), font=sans(36), fill=CREAM, anchor="mm")
    for row, line in enumerate(lines):
        x, y = 134, 108 + (row - (len(lines) - 1) / 2) * 66
        for k in line:
            strong = k in gold
            used_font = sans(46) if strong else f
            d.text((x, y), words[k], font=used_font, fill=(176, 112, 10) if strong else (52, 48, 40), anchor="lm")
            x += used_font.getlength(words[k] + " ")
    return tile


CONFETTI = [(random.Random(k).uniform(0, W), random.Random(k + 500).uniform(-900, -20), random.Random(k + 900).uniform(260, 520),
             random.Random(k + 1300).uniform(0, 6.3), [(242, 199, 92), (238, 112, 98), (112, 196, 160), (255, 249, 236)][k % 4]) for k in range(90)]


def ending(t, clock):
    canvas = background(clock)
    d = ImageDraw.Draw(canvas)
    if t < 4.2:                                                    # pháo giấy lúc mở trang
        for x, y, speed, phase, colour in CONFETTI:
            yy = y + speed * t * 1.25
            if -20 < yy < H:
                xx = x + 40 * math.sin(t * 3 + phase)
                w, h = 16 * abs(math.cos(t * 5 + phase)) + 4, 24
                d.rectangle((xx - w / 2, yy - h / 2, xx + w / 2, yy + h / 2), fill=colour)
    put(canvas, idiom_tile(118, GOLD), W / 2, 300, scale=0.5 + 0.5 * back_out(t / 0.6), alpha=clamp(t / 0.25))
    put(canvas, text_tile(IPA, "ipa", 52, CREAM), W / 2, 430, alpha=ease_out((t - 0.5) / 0.4))
    grow = ease_out((t - 0.8) / 0.5)
    if grow > 0:
        d.rounded_rectangle((W / 2 - 110 * grow, 512, W / 2 + 110 * grow, 520), 4, fill=GOLD)
    shown = ease_out((t - 1.1) / 0.45)
    lines = [MEANING]
    if sans(60).getlength(MEANING) > 980:                          # nghĩa dài thì xuống hai dòng
        words = MEANING.split()
        cut = min(range(1, len(words)), key=lambda k: abs(len(" ".join(words[:k])) - len(" ".join(words[k:]))))
        lines = [" ".join(words[:cut]), " ".join(words[cut:])]
    for k, line in enumerate(lines):
        put(canvas, text_tile(line, "sans", 60, (255, 255, 255)), W / 2, 620 + (k - (len(lines) - 1) / 2) * 82 + 40 * (1 - shown), alpha=shown)
    for i in range(3):
        p = ease_out((t - EXAMPLE_AT[i]) / 0.55)
        if p > 0:
            put(canvas, example_card(i), W / 2 + (1 - p) * 700, 870 + i * 262, alpha=p)
    return canvas


@lru_cache(maxsize=None)
def watercolour():
    """Tranh màu nước của thành ngữ, mép hoà vào nền giấy. Trả (tranh RGBA rộng 1060, màu giấy của tranh)."""
    art = Image.open(f"{WORK}/tranh.webp").convert("RGB")
    paper = art.getpixel((8, 8))
    width = 1060
    height = round(width * art.height / art.width)
    soft_edge = Image.new("L", (width, height), 0)
    ImageDraw.Draw(soft_edge).rectangle((34, 24, width - 34, height - 24), fill=255)
    tile = art.resize((width, height), Image.LANCZOS).convert("RGBA")
    tile.putalpha(soft_edge.filter(ImageFilter.GaussianBlur(11)))
    return tile, paper


@lru_cache(maxsize=None)
def brand_line(logo, domain, size):
    """Logo và tên miền trên một hàng."""
    mark = Image.open(f"{WORK}/{logo}").convert("RGBA").resize((size, size), Image.LANCZOS)
    if "limio" in logo:                                            # tệp logo có nền trắng: cắt theo viền tròn của lát chanh
        circle = Image.new("L", (size * 4, size * 4), 0)
        ImageDraw.Draw(circle).ellipse((size * 0.128, size * 0.128, size * 3.872, size * 3.872), fill=255)
        mark.putalpha(circle.resize((size, size), Image.LANCZOS))
    f = title(round(size * 0.62))
    gap = round(size * 0.22)
    tile = Image.new("RGBA", (size + gap + math.ceil(f.getlength(domain)) + 4, size + 20), (0, 0, 0, 0))
    tile.alpha_composite(mark, (0, 10))
    ImageDraw.Draw(tile).text((size + gap, 10 + size / 2), domain, font=f, fill=INK, anchor="lm")
    return tile


@lru_cache(maxsize=None)
def spaced(text, size, spacing, fill):
    """Chữ nét mảnh, giãn đều các con chữ."""
    f = thin(size)
    width = sum(f.getlength(c) for c in text) + spacing * (len(text) - 1)
    tile = Image.new("RGBA", (math.ceil(width) + 16, round(size * 1.45)), (0, 0, 0, 0))
    d = ImageDraw.Draw(tile)
    x = 8.0
    for c in text:
        d.text((x, tile.height / 2), c, font=f, fill=fill, anchor="lm")
        x += f.getlength(c) + spacing
    return tile


def outro(t):
    art, paper = watercolour()
    canvas = Image.new("RGB", (W, H), paper)
    top = ease_out((t - 0.15) / 0.5)
    put(canvas, spaced("English Idioms", 62, 5, SERIES), W / 2, 310 - 40 * (1 - top), alpha=top)
    ImageDraw.Draw(canvas).rectangle((W / 2 - 60 * top, 372, W / 2 + 60 * top, 374), fill=SERIES)
    put(canvas, art, W / 2, 790, scale=0.96 + 0.05 * clamp(t / BRAND_SECONDS), alpha=ease_out(t / 0.6))
    name = ease_out((t - 0.5) / 0.5)
    put(canvas, idiom_tile(112, INK), W / 2, 1285 + 40 * (1 - name), alpha=name)
    bottom = ease_out((t - 0.9) / 0.5)
    left, right = brand_line("logo-limio.png", "limio.vn", 68), brand_line("logo-vidgen.png", "vidgen.vn", 68)
    gap = 96                                                       # hai tên miền cùng một hàng ở đáy, cỡ nhỏ
    x = (W - left.width - gap - right.width) / 2
    for tile, centre in ((left, x + left.width / 2), (right, x + left.width + gap + right.width / 2)):
        put(canvas, tile, centre, 1680 + 40 * (1 - bottom), alpha=bottom)
    return canvas


# ---------------------------------------------------------------- dựng

def segments(style):
    slow = style == "v07"                                          # bản đố: nghỉ lâu hơn giữa các cảnh
    extra = 0.7 if slow else 0.0
    pause = ("quiz", None, QUIZ_SECONDS) if slow else ("count", None, COUNT_SECONDS)
    # video phủ kín: cảnh 2 đứng hình ngắn hơn, vì cú trượt sang cảnh 3 đã tạo khoảng nghỉ
    trim = {1: 0.5} if style in ("v03", "v07") else {}
    return ([("scene", 0, scene_seconds(0) + extra), pause] + [("scene", i, scene_seconds(i) + extra - trim.get(i, 0)) for i in (1, 2, 3)]
            + [("end", None, END_SECONDS + (1.0 if slow else 0.0)), ("brand", None, BRAND_SECONDS)])


def picture(style, clips, seg, t, clock, previous):
    kind, shot, _ = seg
    if kind == "scene":
        return SCENES[style](clips, shot, t, clock)
    if kind == "count":
        return countdown(blurred(previous), t, clock)
    if kind == "quiz":
        return quiz(blurred(previous), t, clock)
    if kind == "brand":
        return outro(t)
    return ending(t, clock)


def frames(style, clips):
    """Sinh lần lượt mọi khung hình; chỗ đổi đoạn thì hoà hình."""
    clock, previous, before = 0.0, None, None
    fade = 0.85 if style == "v07" else 0.55
    for seg in segments(style):
        kind, shot, seconds = seg
        # giữa hai cảnh phim, mỗi kiểu tự chuyển (đẩy khung, trượt, cuộn); chỉ hoà hình khi vào/ra đếm ngược, đố, trang cuối
        mix = previous is not None and (kind != "scene" or before in ("count", "quiz"))
        image = None
        for n in range(round(seconds * FPS)):
            t = n / FPS
            image = picture(style, clips, seg, t, clock, previous)
            if mix and t < fade:
                image = Image.blend(previous, image, ease(t / fade))
            yield image
            clock += 1 / FPS
        previous, before = image, kind


def load(path, a=None, seconds=None):
    """Tiếng của một tệp (hoặc một đoạn), đưa về cùng độ to, mép vào ra mềm."""
    cut = ["-ss", str(a), "-t", f"{seconds:.3f}"] if a is not None else []
    raw = subprocess.run(["ffmpeg", "-v", "error", *cut, "-i", path, "-vn", "-f", "f32le", "-ac", "2", "-ar", str(RATE), "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
    loud = np.abs(x).max(axis=1)
    voiced = x[loud > 0.02]
    if len(voiced):
        x *= min(0.89 / max(1e-4, loud.max()), 0.11 / max(1e-4, float(np.sqrt((voiced ** 2).mean()))))
    ramp = min(len(x) // 2, int(0.05 * RATE))
    x[:ramp] *= np.linspace(0, 1, ramp)[:, None]
    x[-ramp:] *= np.linspace(1, 0, ramp)[:, None]
    return x


def stereo(mono):
    return np.repeat(mono.astype(np.float32)[:, None], 2, axis=1)


def save_wav(path, mix):
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((np.clip(mix, -1, 1) * 32767).astype(np.int16).tobytes())


# ---------------------------------------------------------------- tiếng chuyển cảnh (mỗi hàm trả (mẫu một kênh, độ to))

def tone(freq, seconds, decay, partials, attack=0.004):
    x = np.arange(int(seconds * RATE)) / RATE
    y = sum(a * np.sin(2 * math.pi * freq * m * x) * np.exp(-x * decay * (1 + 0.6 * (m - 1))) for m, a in partials)
    return y * np.clip(x / attack, 0, 1) / sum(a for _, a in partials)


def layered(seconds, parts):
    out = np.zeros(int(seconds * RATE))
    for at, y in parts:
        i = int(at * RATE)
        j = min(len(out), i + len(y))
        out[i:j] += y[: j - i]
    return out


def sound_whoosh():
    n = int(0.5 * RATE)
    noise = np.random.default_rng(3).standard_normal(n + 200)
    low = np.convolve(noise, np.ones(40) / 40, mode="same")[:n]
    return low * np.sin(np.linspace(0, math.pi, n)) ** 3 * 1.6, 0.22


def sound_wood():
    bar = ((1, 1.0), (3.9, 0.22), (9.2, 0.05))
    return layered(0.65, [(0.0, tone(659.3, 0.5, 10, bar)), (0.12, tone(987.8, 0.5, 10, bar))]), 0.34


def sound_bell():
    return tone(1318.5, 1.0, 5.5, ((1, 1.0), (2.76, 0.3), (5.4, 0.1))), 0.22


def sound_bubble():
    def drop(f0, f1, seconds):
        x = np.arange(int(seconds * RATE)) / RATE
        return np.sin(2 * math.pi * (f0 * x + (f1 - f0) * x * x / (2 * seconds))) * np.sin(np.linspace(0, math.pi, len(x))) ** 1.5

    return layered(0.35, [(0.0, drop(330, 720, 0.11)), (0.13, drop(480, 1050, 0.09) * 0.7)]), 0.3


def sound_page():
    rng = np.random.default_rng(11)
    n = int(0.45 * RATE)
    noise = rng.standard_normal(n)
    paper = np.convolve(noise, np.ones(5) / 5, "same") - np.convolve(noise, np.ones(40) / 40, "same")
    x = np.arange(n) / RATE
    shape = np.exp(-((x - 0.10) / 0.045) ** 2) + 0.55 * np.exp(-((x - 0.27) / 0.065) ** 2)
    grain = np.abs(np.convolve(rng.standard_normal(n), np.ones(260) / 260, "same"))
    y = paper * shape * (0.45 + 0.55 * grain / grain.max())
    return y / np.abs(y).max(), 0.2


def sound_harp():
    pluck = ((1, 1.0), (2, 0.3), (3, 0.12))
    return layered(0.95, [(i * 0.06, tone(f, 0.65, 6.5, pluck)) for i, f in enumerate((523.3, 659.3, 784.0, 1046.5, 1318.5))]), 0.45


TRANSITIONS = {
    "go": ("A · Đàn gỗ hai nốt", sound_wood),
    "ting": ("B · Chuông «ting»", sound_bell),
    "bong": ("C · Giọt nước", sound_bubble),
    "sach": ("D · Lật trang sách", sound_page),
    "dan": ("E · Đàn hạc lấp lánh", sound_harp),
    "xoet": ("Cũ · Tiếng xoẹt", sound_whoosh),
}
CHUYEN = "go"                                                      # đổi bằng --chuyen=<tên>


def sound(work, style):
    total = sum(round(s[2] * FPS) for s in segments(style)) / FPS
    mix = np.zeros((int(total * RATE) + RATE, 2), np.float32)

    def add(samples, at, gain=1.0):
        i = int(at * RATE)
        j = min(len(mix), i + len(samples))
        mix[i:j] += samples[: j - i] * gain

    def tick(freq):
        x = np.arange(int(0.16 * RATE)) / RATE
        return stereo(np.sin(2 * math.pi * freq * x) * np.exp(-x * 32))

    def chime():
        x = np.arange(int(1.3 * RATE)) / RATE
        return stereo((np.sin(2 * math.pi * 1318.5 * x) + 0.7 * np.sin(2 * math.pi * 1760 * x) + 0.35 * np.sin(2 * math.pi * 2637 * x)) * np.exp(-x * 3.6) / 2)

    def pop():
        x = np.arange(int(0.09 * RATE)) / RATE
        return stereo(np.sin(2 * math.pi * (520 * x + 2600 * x * x)) * np.sin(np.linspace(0, math.pi, len(x))))

    clock = 0.0
    for kind, shot, seconds in segments(style):
        seconds = round(seconds * FPS) / FPS
        if clock > 0:
            effect, gain = TRANSITIONS[CHUYEN][1]()
            add(stereo(effect), max(0, clock - 0.12), gain)
        if kind == "scene":
            s = SHOTS[shot]
            add(load(f"{work}/bai{CODE}-c{shot + 1}.mp4", s["a"], s["b"] - s["a"]), clock)
        elif kind == "count":
            for n, freq in enumerate((880, 880, 880)):
                add(tick(freq), clock + 0.6 + n, 0.45)
            add(tick(1320), clock + 3.6, 0.4)
        elif kind == "quiz":
            for at in CHOICE_AT:
                add(pop(), clock + at, 0.25)
            for at in TICKS:
                add(tick(880), clock + at, 0.45)
            add(chime(), clock + REVEAL, 0.32)
        elif kind == "brand":
            add(chime(), clock + 0.5, 0.22)
        else:
            add(chime(), clock + 0.15, 0.3)
            add(load(f"{work}/doc.mp3"), clock + 0.75)
            third = load(f"{work}/vidu3.wav")
            voiced = np.nonzero(np.abs(third).max(axis=1) > 0.01)[0]       # cắt khoảng lặng đầu và cuối
            add(third[max(0, voiced[0] - 2400): voiced[-1] + 4800], clock + THIRD_AT)
            for at in EXAMPLE_AT:
                add(pop(), clock + at, 0.2)
        clock += seconds
    mix = mix[: int(total * RATE)]
    mix *= min(1.0, 0.9 / max(1e-4, np.abs(mix).max()))
    path = f"{work}/ra/tieng-{style}.wav"
    save_wav(path, mix)
    return path


def render(style, work):
    audio = sound(work, style)
    clips = Clips(work)
    out = f"{work}/ra/{style}.mp4"
    encoder = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", audio,
                                "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k",
                                "-movflags", "+faststart", "-shortest", out], stdin=subprocess.PIPE)
    for image in frames(style, clips):
        encoder.stdin.write(image.tobytes())
    encoder.stdin.close()
    if encoder.wait():
        raise SystemExit(f"ffmpeg lỗi khi dựng {style}")
    print("xong", out, flush=True)


def preview(work):
    """Vài khung của mỗi kiểu, xếp một hàng, để soát nhanh."""
    clips = Clips(work)
    os.makedirs(f"{work}/thu", exist_ok=True)
    outro(2.5).save(f"{work}/thu/cuoi.jpg", quality=92)
    s = [scene_seconds(i) for i in range(4)]
    base = blurred(scene_07(clips, 0, s[0] - 0.05, s[0]))
    row = Image.new("RGB", (4 * 380 - 10, 658), "white")
    for k, at in enumerate((2.6, 5.2, 7.8, 9.5)):
        row.paste(quiz(base, at, 8.0).resize((370, 658), Image.LANCZOS), (k * 380, 0))
    row.save(f"{work}/thu/do.jpg", quality=90)
    for style, scene in SCENES.items():
        first = scene(clips, 0, 3.9, 3.9)
        shots = [scene(clips, 0, 0.5, 0.5), first, countdown(blurred(scene(clips, 0, s[0] - 0.05, s[0])), 2.8, 8.0),
                 scene(clips, 1, 2.9, 12.0), scene(clips, 2, 3.2, 17.0), scene(clips, 3, 0.45, 20.0), scene(clips, 3, 3.0, 23.0), ending(6.5, 30.0)]
        sheet = Image.new("RGB", (4 * 380 - 10, 2 * 672 - 10), "white")
        for k, image in enumerate(shots):
            sheet.paste(image.resize((370, 658), Image.LANCZOS), ((k % 4) * 380, (k // 4) * 672))
        sheet.save(f"{work}/thu/{style}.jpg", quality=90)
    print("xong khung thử")


def demo_transitions(work):
    """Một video nghe thử: cùng một chỗ chuyển cảnh (cảnh 2 sang cảnh 3), lần lượt từng tiếng, có ghi tên trên màn hình."""
    clips = Clips(work)
    head, tail = 2.0, 2.8
    parts = []
    for name, (label, make) in TRANSITIONS.items():
        mix = np.zeros((int((head + tail) * RATE), 2), np.float32)

        def add(samples, at, gain=1.0):
            i = int(at * RATE)
            j = min(len(mix), i + len(samples))
            mix[i:j] += samples[: j - i] * gain

        before = SHOTS[1]["a"] + scene_seconds(1) - head
        add(load(f"{work}/bai{CODE}-c2.mp4", before, SHOTS[1]["b"] - before), 0)
        add(load(f"{work}/bai{CODE}-c3.mp4", SHOTS[2]["a"], tail), head)
        effect, gain = make()
        add(stereo(effect), head - 0.12, gain)
        audio, out = f"{work}/ra/chuyen-{name}.wav", f"{work}/ra/chuyen-{name}.mp4"
        save_wav(audio, mix)
        tag = text_tile(label, "sans", 52, INK)
        pill = Image.new("RGBA", (tag.width + 70, 104), (0, 0, 0, 0))
        ImageDraw.Draw(pill).rounded_rectangle((0, 0, pill.width - 1, 103), 52, fill=GOLD)
        pill.alpha_composite(tag, (35, (104 - tag.height) // 2))
        encoder = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", audio,
                                    "-vf", "scale=540:960", "-c:v", "libx264", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", out],
                                   stdin=subprocess.PIPE)
        for n in range(int((head + tail) * FPS)):
            t = n / FPS
            image = scene_01(clips, 1, scene_seconds(1) - head + t, t) if t < head else scene_01(clips, 2, t - head, t)
            put(image, pill, W / 2, 80)
            encoder.stdin.write(image.tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise SystemExit(f"ffmpeg lỗi ở {name}")
        parts.append(out)
    with open(f"{work}/ra/chuyen.txt", "w") as f:
        f.write("".join(f"file '{os.path.basename(p)}'\n" for p in parts))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", f"{work}/ra/chuyen.txt", "-c", "copy", "-movflags", "+faststart",
                    f"{work}/ra/chuyen-canh.mp4"], check=True)
    print("xong tiếng thử")


def chosen(argv):
    """Các kiểu cần dựng: --kieu=v03 hoặc --kieu=v01,v05; không ghi thì cả bốn."""
    named = next((a.split("=", 1)[1].split(",") for a in argv if a.startswith("--kieu=")), list(SCENES))
    unknown = [k for k in named if k not in SCENES]
    if unknown:
        raise SystemExit(f"không có kiểu {unknown[0]}")
    return named


def main():
    global CHUYEN
    work = sys.argv[1].rstrip("/")
    os.makedirs(f"{work}/ra", exist_ok=True)
    load_idiom(f"{work}/idiom.json")
    CHUYEN = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--chuyen=")), CHUYEN)
    if "--thu-tieng" in sys.argv:
        demo_transitions(work)
        return
    if "--thu" in sys.argv:
        preview(work)
        return
    jobs = [Process(target=render, args=(style, work)) for style in chosen(sys.argv)]
    for job in jobs:
        job.start()
    for job in jobs:
        job.join()
    if any(job.exitcode for job in jobs):
        raise SystemExit("có kiểu dựng lỗi")


if __name__ == "__main__":
    main()
