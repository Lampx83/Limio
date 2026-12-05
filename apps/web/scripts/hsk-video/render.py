"""Video hội thoại HSK dựng từ ảnh cảnh + audio hội thoại có sẵn + phụ đề Hán / phiên âm / Việt.

python3 render.py manifest.json out --cache cache [--layout a|b] [--only lessonId,…] [--shard i/n] [--force]
Mỗi bài ra out/<lesson>.mp4, .vtt, .jpg (ảnh bìa), .json (thời lượng, tiêu đề). Bài đã có .json thì bỏ qua.
Zoom lấy mẫu lại với toạ độ lẻ (Pillow, tham số box) nên không rung.
"""
import argparse, array, json, os, re, subprocess, sys, time, traceback, urllib.request, wave
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

BASE = os.environ.get("MEDIA_BASE", "https://limio.vn")
W, H, FPS, SR = 1280, 720, 24, 48000
DEPTH = 1.16
LEAD, GAP, TAIL = 2.5, 1.2, 1.5
CJK = "/usr/share/fonts/opentype/noto/NotoSansCJK-%s.ttc"
LAT = "/usr/share/fonts/truetype/noto/NotoSans-%s.ttf"
PAPER, INK, MUTED = (247, 241, 229), (38, 33, 28), (112, 100, 86)
CHIPS = [(191, 88, 42), (23, 112, 106), (96, 74, 150), (150, 104, 20)]


def cjk(size, w="Regular"): return ImageFont.truetype(CJK % w, size, index=2)
def lat(size, w="Regular"): return ImageFont.truetype(LAT % w, size)


def fetch(url, cache):
    p = cache / url.rsplit("/", 1)[1]
    if p.exists() and p.stat().st_size: return p
    for k in range(5):
        try:
            req = urllib.request.Request(BASE + url, headers={"User-Agent": "curl/8"})
            data = urllib.request.urlopen(req, timeout=60).read()
            if not data: raise IOError("rỗng")
            tmp = p.with_suffix(p.suffix + f".{os.getpid()}.tmp"); tmp.write_bytes(data); tmp.rename(p)
            return p
        except Exception:
            if k == 4: raise
            time.sleep(3 * (k + 1))


def pcm(path):
    r = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(path), "-f", "s16le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True)
    return r.stdout


def silence(sec): return b"\0\0" * int(round(sec * SR))


NO_START = "，。！？、；：”’）》」』…"


def wrap(text, font, width, han):
    units = list(text) if han else text.split()
    lines, cur = [], ""
    for u in units:
        nxt = cur + u if han else (cur + " " + u if cur else u)
        if font.getlength(nxt) <= width or not cur or (han and u in NO_START):
            cur = nxt
        else:
            lines.append(cur); cur = u
    if cur: lines.append(cur)
    return lines


def fit(turn, width, sizes, max_h):
    """Chọn cỡ chữ lớn nhất mà ba khối chữ vừa chiều cao cho phép."""
    for han_s, py_s, vi_s in sizes:
        blocks = [(wrap(turn["text"], cjk(han_s), width, True), cjk(han_s), int(han_s * 1.32), "han"),
                  (wrap(turn.get("reading") or "", lat(py_s), width, False), lat(py_s), int(py_s * 1.38), "py"),
                  (wrap(turn.get("translation") or "", lat(vi_s), width, False), lat(vi_s), int(vi_s * 1.38), "vi")]
        total = sum(len(l) * lh for l, _, lh, _ in blocks) + 12
        if total <= max_h: break
    return blocks, total


def panel_a(turn, color):
    """Bố cục A: tranh toàn khung, chữ trên nền tối mờ ở đáy."""
    width = W - 2 * 56
    blocks, total = fit(turn, width, [(38, 21, 23), (34, 20, 22), (30, 18, 20), (27, 17, 18)], 232)
    ph = total + 58
    top = H - ph - 16
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    d.rounded_rectangle((28, top, W - 28, H - 16), 18, fill=(18, 15, 12, 205))
    chip(d, 56, top + 14, turn["speaker"], color)
    colors = {"han": (255, 255, 255), "py": (255, 205, 122), "vi": (224, 219, 210)}
    y = top + 54
    for lines, font, lh, kind in blocks:
        for line in lines:
            d.text((56, y), line, font=font, fill=colors[kind]); y += lh
        y += 4
    return img


def panel_b(turn, color, band_top):
    """Bố cục B: tranh ở trên (không bị che), chữ trên nền giấy bên dưới."""
    width = W - 2 * 56
    blocks, total = fit(turn, width, [(35, 20, 22), (31, 19, 21), (28, 17, 19), (25, 16, 17)], H - band_top - 44)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    chip(d, 56, band_top + 8, turn["speaker"], color)
    colors = {"han": INK, "py": (168, 96, 26), "vi": MUTED}
    y = band_top + 44 + max(0, (H - band_top - 44 - total) // 3)
    for lines, font, lh, kind in blocks:
        for line in lines:
            d.text(((W - font.getlength(line)) / 2, y), line, font=font, fill=colors[kind]); y += lh
        y += 4
    return img


def chip(d, x, y, name, color):
    f = cjk(21, "Bold"); w = f.getlength(name)
    d.rounded_rectangle((x - 10, y, x + w + 10, y + 32), 8, fill=color + (255,))
    d.text((x, y + 2), name, font=f, fill=(255, 255, 255))


def title_card(base, les, ow, oh):
    zh = re.search(r"「(.+?)」", les["title"])
    zh = zh.group(1) if zh else les["title"].split("·")[-1].strip()
    bg = base.resize((W, H), Image.LANCZOS, box=zoombox(base.size, W, H, 1.06, .5, .5)).filter(ImageFilter.GaussianBlur(2))
    img = bg.convert("RGBA")
    shade = Image.new("RGBA", (W, H), (18, 15, 12, 175)); img.alpha_composite(shade)
    d = ImageDraw.Draw(img)
    def center(text, font, y, fill):
        d.text(((W - font.getlength(text)) / 2, y), text, font=font, fill=fill)
    center(f"HSK {les['level']} · Hội thoại", lat(30, "Bold"), 220, (255, 205, 122))
    size = 92
    while cjk(size, "Bold").getlength(zh) > W - 160 and size > 44: size -= 4
    center(zh, cjk(size, "Bold"), 285, (255, 255, 255))
    mod = les["module"].split("·", 1)[-1].strip()
    size = 30
    while cjk(size).getlength(mod) > W - 120 and size > 18: size -= 2
    center(mod, cjk(size), 440, (224, 219, 210))
    return img.convert("RGB"), zh


def zoombox(size, ow, oh, z, fx, fy):
    w, h = size
    bw = min(w, h * ow / oh); bh = bw * oh / ow
    cw, ch = bw / z, bh / z
    left = min(max(fx * w - cw / 2, 0), w - cw); top = min(max(fy * h - ch / 2, 0), h - ch)
    return (left, top, left + cw, top + ch)


FOCI = [(.50, .44), (.38, .44), (.62, .44), (.50, .38), (.42, .50), (.58, .50)]


def vtt_time(t):
    h, r = divmod(t, 3600); m, s = divmod(r, 60)
    return f"{int(h):02d}:{int(m):02d}:{s:06.3f}"


def render(les, out, cache, layout):
    base = Image.open(fetch(les["image"], cache)).convert("RGB")
    audio = bytearray(silence(LEAD)); shots = []; cues = []; speakers = []
    for di, dlg in enumerate(les["dialogues"]):
        if di: audio += silence(GAP)
        offset = len(audio) / 2 / SR
        data = pcm(fetch(dlg["audio"], cache)); length = len(data) / 2 / SR
        turns = dlg["turns"]
        starts = [float(t["startSec"]) for t in turns]
        if starts != sorted(starts) or starts[-1] >= length: raise ValueError(f"mốc lượt thoại sai: {starts} / {length:.1f}s")
        for i, t in enumerate(turns):
            a = offset + starts[i]; b = offset + (starts[i + 1] if i + 1 < len(turns) else length)
            if t["speaker"] not in speakers: speakers.append(t["speaker"])
            if i == len(turns) - 1 and di + 1 < len(les["dialogues"]): b += GAP
            shots.append((a, b, t, CHIPS[speakers.index(t["speaker"]) % len(CHIPS)]))
            cues.append((a, min(b, offset + length), t))
        audio += data
    audio += silence(TAIL)
    total = len(audio) / 2 / SR
    shots[-1] = (shots[-1][0], total) + shots[-1][2:]
    stem = out / les["lesson"]
    wav = f"{stem}.tmp.wav"
    with wave.open(wav, "wb") as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes(bytes(audio))
    card, zh = title_card(base, les, W, H)
    if layout == "b":
        ow, oh = 884, 497; ox, oy = (W - ow) // 2, 12
    else:
        ow, oh, ox, oy = W, H, 0, 0
    paper = Image.new("RGB", (W, H), PAPER)
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                           "-i", wav, "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "25", "-threads", "2", "-pix_fmt", "yuv420p",
                           "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", "-t", f"{total:.3f}", f"{stem}.tmp.mp4"], stdin=subprocess.PIPE)
    lead_end = shots[0][0]; frames = int(total * FPS)
    si, panel, last, prev = -1, None, card, card
    for k in range(frames):
        t = k / FPS
        if t < lead_end:
            frame = card
        else:
            while si + 1 < len(shots) and t >= shots[si + 1][0]:
                si += 1; prev = last
                a, b, turn, color = shots[si]
                panel = panel_a(turn, color) if layout == "a" else panel_b(turn, color, oy + oh)
            a, b, turn, color = shots[si]
            u = min(1.0, max(0.0, (t - a) / max(.1, b - a)))
            if si % 2: u = 1 - u
            fx, fy = FOCI[si % len(FOCI)]
            z = 1 + (DEPTH - 1) * u
            fx = .5 + (fx - .5) * u; fy = .5 + (fy - .5) * u
            pic = base.resize((ow, oh), Image.BICUBIC, box=zoombox(base.size, ow, oh, z, fx, fy))
            if layout == "b":
                frame = paper.copy(); frame.paste(pic, (ox, oy))
            else:
                frame = pic
            frame.paste(panel, (0, 0), panel)
            fade = (t - a) / .3
            if fade < 1: frame = Image.blend(prev, frame, max(0.0, fade))
        last = frame
        ff.stdin.write(frame.tobytes())
    ff.stdin.close()
    if ff.wait(): raise RuntimeError("ffmpeg lỗi")
    probe = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f"{stem}.tmp.mp4"], capture_output=True, text=True, check=True).stdout)
    if abs(probe - total) > .6: raise RuntimeError(f"thời lượng lệch: {probe} / {total}")
    with open(f"{stem}.vtt", "w") as f:
        f.write("WEBVTT\n\n")
        for a, b, turn in cues:
            f.write(f"{vtt_time(a)} --> {vtt_time(b)}\n{turn['speaker']}：{turn['text']}\n{turn.get('translation') or ''}\n\n")
    card.save(f"{stem}.jpg", quality=86)
    os.remove(wav); os.replace(f"{stem}.tmp.mp4", f"{stem}.mp4")
    meta = {"lesson": les["lesson"], "slug": les["slug"], "lessonTitle": les["title"], "zh": zh, "durationSec": round(probe), "turns": len(cues), "layout": layout}
    Path(f"{stem}.json").write_text(json.dumps(meta, ensure_ascii=False))
    return meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("manifest"); ap.add_argument("out"); ap.add_argument("--cache", default="cache")
    ap.add_argument("--layout", default="a"); ap.add_argument("--only"); ap.add_argument("--shard"); ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    out, cache = Path(a.out), Path(a.cache); out.mkdir(parents=True, exist_ok=True); cache.mkdir(parents=True, exist_ok=True)
    lessons = json.loads(Path(a.manifest).read_text())
    if a.only: lessons = [l for l in lessons if l["lesson"] in a.only.split(",")]
    if a.shard:
        i, n = map(int, a.shard.split("/")); lessons = lessons[i::n]
    todo = [l for l in lessons if a.force or not (out / f"{l['lesson']}.json").exists()]
    print(f"cần dựng {len(todo)}/{len(lessons)}", flush=True)
    errors = 0
    for n, les in enumerate(todo, 1):
        t0 = time.time()
        try:
            m = render(les, out, cache, a.layout)
            print(f"{time.strftime('%H:%M:%S')} {n}/{len(todo)} HSK{les['level']} {m['zh']} {m['durationSec']}s dựng {time.time() - t0:.0f}s", flush=True)
        except Exception as e:
            errors += 1
            print(f"LỖI {les['slug']} {les['lesson']} {les['title']}: {e}", flush=True); traceback.print_exc()
    print(f"XONG, lỗi {errors}", flush=True)


if __name__ == "__main__":
    main()
