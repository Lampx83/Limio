"""Mảnh chèn thêm vào phim (thẻ chữ giới thiệu thành ngữ, ảnh hoặc video có sẵn) ở đầu, giữa các cảnh, cuối phim.
Làm hoàn toàn bằng CPU (PIL + ffmpeg): cảnh sinh bằng GPU giữ nguyên, không chữ, đổi lời giới thiệu thì chỉ ráp lại.

Cấu hình mỗi phim ở `<FILM_OUT>/chen/optNN.json` (không có tệp = phim không chèn gì). Khoá: "dau", "sau1", "sau2", "sau3", "cuoi".
  {"dau":  {"tieu_de": "under the weather", "dong": ["feeling a little sick", "trong người hơi mệt"], "giay": 3},
   "sau1": {"dem_nguoc": 3, "dong": ["Đoán nghĩa trước khi xem tiếp"]},
   "sau2": {"tep": "gioi-thieu.png", "giay": 2.5},
   "cuoi": {"tep": "loi-chao.mp4"}}
`dem_nguoc` = số giây đếm ngược (vòng tròn vơi dần, mỗi giây một tiếng «tích»), `dong` là chữ bên dưới.
`tep` là đường dẫn ảnh hoặc video (tương đối thì tính từ thư mục chen/); video giữ nguyên độ dài và tiếng của nó.
"""
import json, math, os, shutil, struct, subprocess, wave
try:
    from cpu_slot import cpu_slot, heavy, THREADS   # tối đa 4 việc nặng CPU cùng lúc trên 232, mỗi việc 8 luồng
except ImportError:                                 # chưa chép cpu_slot.py cạnh mã: chạy như cũ, không giới hạn
    import contextlib
    cpu_slot, heavy, THREADS = (lambda *a, **k: contextlib.nullcontext()), (lambda c: False), 8
    print("CẢNH BÁO: không có cpu_slot.py cạnh mã, việc nặng CPU không bị giới hạn", flush=True)
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

SLOTS = ("dau", "sau1", "sau2", "sau3", "cuoi")
BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
PLAIN = "/System/Library/Fonts/Supplemental/Arial.ttf"
W, H, FPS = 1920, 1080, 24
OUTENC = ["-c:v", "libx264", "-threads", str(THREADS), "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", str(FPS), "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2"]


def run(*a):
    with cpu_slot(os.path.basename(a[0])):
        r = subprocess.run(a, capture_output=True, text=True)
    if r.returncode: raise SystemExit(" ".join(a[:8]) + "\n" + r.stderr[-1500:])
    return r.stdout


def load(out_dir, n):
    p = os.path.join(out_dir, "chen", f"opt{n:02d}.json")
    if not os.path.exists(p): return {}
    cfg = json.load(open(p, encoding="utf-8"))
    bad = [k for k in cfg if k not in SLOTS]
    if bad: raise SystemExit(f"{p}: không có chỗ chèn {bad}; dùng {', '.join(SLOTS)}")
    for v in cfg.values():
        if "tep" in v and not os.path.isabs(v["tep"]): v["tep"] = os.path.join(out_dir, "chen", v["tep"])
    return cfg


def wrap(d, text, font, width):
    lines, cur = [], ""
    for w in text.split():
        t = (cur + " " + w).strip()
        if d.textlength(t, font=font) > width and cur: lines.append(cur); cur = w
        else: cur = t
    return lines + [cur] if cur else lines


def card_png(path, title, rows, back=None):
    """Thẻ chữ: nền là một khung của cảnh bên cạnh làm nhoè và tối (không có thì nền màu), chữ ở giữa."""
    im = backdrop(back)
    d = ImageDraw.Draw(im)
    blocks = [(ln, ImageFont.truetype(BOLD, 112), (255, 214, 102), 138) for ln in wrap(d, title, ImageFont.truetype(BOLD, 112), W - 300)]
    for row in rows:
        blocks += [(ln, ImageFont.truetype(PLAIN, 56), (255, 255, 255), 82) for ln in wrap(d, row, ImageFont.truetype(PLAIN, 56), W - 360)]
    total = sum(b[3] for b in blocks)
    if total > H - 80: raise SystemExit(f"thẻ «{title}» quá nhiều chữ, không vừa khung hình")
    y = (H - total) // 2
    for text, font, colour, step in blocks:
        d.text(((W - d.textlength(text, font=font)) // 2, y), text, font=font, fill=colour); y += step
    im.save(path)


def has_audio(p):
    return bool(run("ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", p).strip())


def length_of(p):
    return float(run("ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p).strip())


def still(video, at_end, out):
    """Một khung đầu hoặc cuối của cảnh, dùng làm nền thẻ."""
    pos = ["-sseof", "-0.2"] if at_end else ["-ss", "0.1"]
    run("ffmpeg", "-y", "-loglevel", "error", *pos, "-i", video, "-frames:v", "1", "-update", "1", out)
    return out


def backdrop(back):
    """Nền thẻ: một khung của cảnh bên cạnh làm nhoè và tối (không có thì nền màu)."""
    if not back: return Image.new("RGB", (W, H), (22, 34, 40))
    return ImageEnhance.Brightness(Image.open(back).convert("RGB").resize((W, H)).filter(ImageFilter.GaussianBlur(28))).enhance(0.45)


def countdown_frames(folder, seconds, rows, back=None):
    """Từng khung của thẻ đếm ngược: số ở giữa vòng tròn vơi dần theo từng giây, chữ hướng dẫn bên dưới."""
    os.makedirs(folder, exist_ok=True)
    base = backdrop(back)
    d = ImageDraw.Draw(base)
    y = 760
    for row in rows:
        for ln in wrap(d, row, ImageFont.truetype(BOLD, 72), W - 300):
            d.text(((W - d.textlength(ln, font=ImageFont.truetype(BOLD, 72))) // 2, y), ln, font=ImageFont.truetype(BOLD, 72), fill=(255, 255, 255)); y += 100
    if y > H - 40: raise SystemExit("chữ dưới đồng hồ đếm ngược quá nhiều, không vừa khung hình")
    size, k = 460, 3                                       # vẽ lớn gấp k rồi thu lại cho nét tròn mịn
    for f in range(int(seconds * FPS)):
        t = f / FPS
        left = seconds - int(t)
        part = 1.0 - (t - int(t))                          # phần vòng còn lại trong giây hiện tại
        ring = Image.new("RGBA", (size * k, size * k), (0, 0, 0, 0))
        r = ImageDraw.Draw(ring)
        box = (20 * k, 20 * k, (size - 20) * k, (size - 20) * k)
        r.ellipse(box, fill=(0, 0, 0, 90), outline=(255, 255, 255, 70), width=22 * k)
        r.arc(box, start=-90, end=-90 + 360 * part, fill=(255, 214, 102, 255), width=22 * k)
        ring = ring.resize((size, size), Image.LANCZOS)
        im = base.copy(); im.paste(ring, ((W - size) // 2, 220), ring)
        grow = 1.0 + 0.25 * max(0.0, 1.0 - (t - int(t)) / 0.18)    # số nảy nhẹ khi vừa đổi
        ImageDraw.Draw(im).text((W // 2, 220 + size // 2), str(left), font=ImageFont.truetype(BOLD, int(230 * grow)), fill=(255, 214, 102), anchor="mm")
        im.save(os.path.join(folder, f"{f:04d}.png"), compress_level=1)


def ticks_wav(path, seconds):
    """Tiếng «tích» tự tổng hợp ở đầu mỗi giây (không dính bản quyền)."""
    sr, frames = 48000, bytearray()
    for n in range(int(sr * seconds)):
        t = (n / sr) % 1.0
        v = 0.0 if t > 0.12 else min(1.0, t / 0.003) * math.exp(-t * 45) * (0.30 * math.sin(2 * math.pi * 987.8 * t) + 0.10 * math.sin(2 * math.pi * 1975.5 * t))
        s = struct.pack("<h", int(v * 32767)); frames += s + s
    with wave.open(path, "wb") as f:
        f.setnchannels(2); f.setsampwidth(2); f.setframerate(sr); f.writeframes(bytes(frames))


def countdown(spec, out, back):
    seconds = int(spec["dem_nguoc"])
    if not 1 <= seconds <= 9: raise SystemExit("đếm ngược từ 1 đến 9 giây")
    folder, tick = out + ".dem", out + ".tich.wav"
    if os.path.isdir(folder): shutil.rmtree(folder)       # thư mục khung tạm do chính hàm này tạo
    countdown_frames(folder, seconds, spec.get("dong", []), back); ticks_wav(tick, seconds)
    run("ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", os.path.join(folder, "%04d.png"), "-i", tick,
        "-filter_complex", f"[0:v]setsar=1,tpad=stop_duration=0.5:stop_mode=clone,fade=t=in:d=0.2,fade=t=out:st={seconds - 0.15:.3f}:d=0.15[v];[1:a]apad[a]",
        "-map", "[v]", "-map", "[a]", "-t", f"{seconds:.4f}", *OUTENC, out)
    return float(seconds)


def segment(spec, out, back_video=None, back_at_end=False):
    """Dựng một mảnh chèn thành tệp trung gian cùng khuôn với các cảnh. Trả độ dài (giây)."""
    if spec.get("dem_nguoc"):
        return countdown(spec, out, still(back_video, back_at_end, out + ".nen.png") if back_video else None)
    src = spec.get("tep")
    video = bool(src) and os.path.splitext(src)[1].lower() in (".mp4", ".mov", ".mkv", ".webm")
    if not src:
        back = still(back_video, back_at_end, out + ".nen.png") if back_video else None
        src = out + ".the.png"; card_png(src, spec["tieu_de"], spec.get("dong", []), back)
    secs = round((length_of(src) if video else float(spec.get("giay", 3))) * FPS) / FPS
    inp = ["-i", src] if video else ["-loop", "1", "-framerate", str(FPS), "-i", src]
    inp += ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]
    v = (f"[0:v]scale={W}:{H}:force_original_aspect_ratio=decrease:flags=lanczos,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:black,setsar=1,fps={FPS},"
         f"tpad=stop_duration=0.5:stop_mode=clone,fade=t=in:d=0.3,fade=t=out:st={max(0.0, secs - 0.3):.3f}:d=0.3[v]")
    a = "[0:a]aresample=48000,aformat=channel_layouts=stereo,apad[a]" if video and has_audio(src) else "[1:a]anull[a]"
    run("ffmpeg", "-y", "-loglevel", "error", *inp, "-filter_complex", v + ";" + a, "-map", "[v]", "-map", "[a]", "-t", f"{secs:.4f}", *OUTENC, out)
    return secs
