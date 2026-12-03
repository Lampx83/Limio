"""Dựng phim kiểu điện ảnh 1920×1080: khung 2.39 với hai dải đen, KHÔNG vẽ chữ nào lên hình. Phụ đề Anh, Việt, Anh–Việt ra tệp .srt riêng
(bật tắt được trên YouTube và trong bài học).

  python3 assemble.py [số phương án …]
Cắt bỏ mép trên và đáy clip (đáy là nơi LTX hay vẽ phụ đề cháy vào hình). Mỗi cảnh cắt theo năng lượng âm thanh.

Nối bốn cảnh, mỗi chỗ một nhiệm vụ (thầy duyệt 03/12/2026):
  1→2 nghĩa đen sang nghĩa bóng: màn mây phủ rồi tan 0,8 giây, tiếng cảnh 1 nhỏ dần, một tiếng «ting». DÙNG CHUNG cho mọi phim: nghe là biết nghĩa vừa đổi.
  2→3 lặng khoảng 0,7 giây sau câu thành ngữ rồi cắt thẳng, tiếng cảnh 3 vào trước hình 0,3 giây.
  3→4 cắt thẳng, nhịp gọn, tiếng cảnh 4 vào trước hình 0,35 giây.
  Cuối giữ khung 2 giây cho người học nói theo rồi tối dần.
"""
import array, math, os, random, re, struct, subprocess, sys, unicodedata, wave
from PIL import Image, ImageDraw, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from films import FILMS
from options import OPTIONS

OUT = os.environ.get("FILM_OUT", "/Users/mac/Documents/Code/Limio/idiom-film-mau")
TMP = os.path.join(OUT, "work"); FINAL = os.path.join(OUT, "final")
BAR = 138                      # chiều cao mỗi dải đen
PIC = 1080 - 2 * BAR           # 804
FPS = 24
ENC = ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", str(FPS), "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2"]

MIST = 0.8                     # thời lượng màn mây ở chỗ nối 1→2
LEAD = (0.4, 1.0, 0.2, 0.15)   # khoảng trước tiếng đầu tiên của từng cảnh
TAIL = (0.9, 0.8, 0.3, 0.7)    # khoảng sau tiếng cuối cùng
JCUT = (0.0, 0.0, 0.3, 0.35)   # tiếng vào trước hình bấy nhiêu giây
PAD_HEAD, PAD_TAIL = {1}, {0, 1}   # chỉ ở đây mới được giữ khung để thêm khoảng lặng (che dưới màn mây, hoặc nhịp lặng sau thành ngữ)
HOLD = 2.0
SYNC = "aresample=48000:async=1:first_pts=0"      # tiếng bắt đầu muộn hơn hình thì lấp lặng, không dồn tiếng lên đầu


def sh(*a):
    r = subprocess.run(a, capture_output=True, text=True)
    if r.returncode: raise SystemExit(" ".join(a[:8]) + "\n" + r.stderr[-1500:])
    return r


def duration(p):
    return float(sh("ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p).stdout.strip())


def levels(p, step=0.05):
    """Độ to (dB) từng 50 ms trong dải giọng nói."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-vn", "-af", SYNC + ",highpass=f=150,lowpass=f=3500", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], capture_output=True).stdout
    x = array.array("h", raw); n = int(8000 * step)
    return [20 * math.log10(max(1.0, math.sqrt(sum(v * v for v in c) / len(c))) / 32768) for c in (x[i:i + n] for i in range(0, len(x), n)) if c]


def sound_window(p, spoken):
    """(tiếng đầu, tiếng cuối, độ dài). Ngưỡng tính theo nền của chính clip (mưa, tiếng phòng) nên nền đều không bị coi là lời.
    Cảnh không thoại, hoặc lời không nổi lên khỏi nền, thì lấy nguyên clip."""
    d = duration(p)
    if not spoken: return 0.0, d, d
    db = levels(p); srt = sorted(db)
    if not db: return 0.0, d, d
    floor, peak = srt[len(srt) // 10], srt[int(len(srt) * .95)]
    if peak - floor < 10: return 0.0, d, d
    thr = max(floor + 0.4 * (peak - floor), -45.0)
    runs, start = [], None
    for i, v in enumerate(db + [-120.0]):
        if v > thr and start is None: start = i
        elif v <= thr and start is not None:
            if i - start >= 3: runs.append((start * .05, i * .05))     # bỏ tiếng lách tách ngắn hơn 0,15 s
            start = None
    if not runs: return 0.0, d, d
    s0, s1 = runs[0][0], min(d, runs[-1][1])
    return (s0, s1, d) if s1 - s0 >= 0.8 else (0.0, d, d)


def segment(clip, i, spoken, out):
    """Cắt một cảnh theo vị trí trong phim. Trả (độ dài, khoảng trước tiếng, khoảng sau tiếng)."""
    s0, s1, d = sound_window(clip, spoken)
    if spoken:
        a, b = max(0.0, s0 - LEAD[i]), min(d, s1 + TAIL[i])
        found = (s0, s1) != (0.0, d)                      # dò không ra lời thì chỉ giữ khung ở đầu cảnh 2 (che dưới màn mây)
        head = max(0.0, LEAD[i] - s0) if i in PAD_HEAD else 0.0
        tail = max(0.0, s1 + TAIL[i] - d) if i in PAD_TAIL and (found or i == 0) else 0.0
    else:
        a, b, head, tail = 0.0, d, 0.0, 0.0
    length = round((head + b - a + tail) * FPS) / FPS
    v = (f"[0:v]trim={a:.3f}:{b:.3f},setpts=PTS-STARTPTS,scale=1920:-2:flags=lanczos,crop=1920:{PIC}:0:40,pad=1920:1080:0:{BAR}:black,setsar=1,fps={FPS},"
         f"tpad=start_duration={head:.3f}:start_mode=clone:stop_duration={tail + 0.5:.3f}:stop_mode=clone[v]")
    au = (f"[0:a]{SYNC},atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS,loudnorm=I=-16:TP=-1.5,aresample=48000,aformat=channel_layouts=stereo,"
          f"adelay={int(head * 1000)}:all=1,apad[a]")
    sh("ffmpeg", "-y", "-loglevel", "error", "-i", clip, "-filter_complex", v + ";" + au, "-map", "[v]", "-map", "[a]", "-t", f"{length:.4f}", *ENC[:10], "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", out)
    lead = (s0 - a + head) if spoken else 0.0
    rest = length - (head + s1 - a) if spoken else 0.0
    return length, lead, max(0.0, rest)


def mist_png(path):
    """Màn mây trắng đục có cụm, rộng hơn khung hình một chút để trôi ngang."""
    rng = random.Random(5); w, h = 2000, PIC
    alpha = Image.new("L", (w, h), 205); d = ImageDraw.Draw(alpha)
    for _ in range(90):
        x, y, r = rng.randint(-100, w + 100), rng.randint(-80, h + 80), rng.randint(60, 230)
        d.ellipse((x - r, y - int(r * .65), x + r, y + int(r * .65)), fill=rng.choice((170, 235, 255, 255)))
    img = Image.new("RGBA", (w, h), (241, 245, 251, 0)); img.putalpha(alpha.filter(ImageFilter.GaussianBlur(38))); img.save(path)


def chime_wav(path):
    """Tiếng «ting» tự tổng hợp (không dính bản quyền): hai hoạ âm tắt dần."""
    sr, dur = 48000, 0.9
    frames = bytearray()
    for k in range(int(sr * dur)):
        t = k / sr; env = min(1.0, t / 0.006) * math.exp(-t * 5.5)
        v = env * (0.16 * math.sin(2 * math.pi * 1318.5 * t) + 0.09 * math.sin(2 * math.pi * 1975.5 * t) + 0.03 * math.sin(2 * math.pi * 2637 * t))
        s = struct.pack("<h", int(v * 32767)); frames += s + s
    with wave.open(path, "wb") as f:
        f.setnchannels(2); f.setsampwidth(2); f.setframerate(sr); f.writeframes(bytes(frames))


def join(parts, info, out):
    """Ghép bốn cảnh đã cắt. Trả (mốc bắt đầu tiếng của từng cảnh trên phim, tổng độ dài)."""
    L = [x[0] for x in info]
    s2 = L[0] - MIST; e2 = s2 + L[1]; a3 = e2 - JCUT[2]; e3 = e2 + L[2] - JCUT[2]; a4 = e3 - JCUT[3]; e4 = e3 + L[3] - JCUT[3]
    at, total = [0.0, s2, a3, a4], e4 + HOLD
    mist, chime = os.path.join(TMP, "mist.png"), os.path.join(TMP, "ting.wav")
    mist_png(mist); chime_wav(chime)
    inp = []
    for p in parts: inp += ["-i", p]
    inp += ["-loop", "1", "-framerate", str(FPS), "-t", f"{MIST:.3f}", "-i", mist, "-i", chime]
    norm = f"settb=AVTB,fps={FPS},format=yuv420p"
    f = [f"[{i}:v]trim=0:{L[i]:.4f},setpts=PTS-STARTPTS,{norm}[s{i}]" for i in (0, 1)]
    f += [f"[{i}:v]trim={JCUT[i]:.3f}:{L[i]:.4f},setpts=PTS-STARTPTS,{norm}[s{i}]" for i in (2, 3)]
    f.append(f"[s0][s1]xfade=transition=fade:duration={MIST}:offset={s2:.4f}[x]")
    f.append(f"[x][s2][s3]concat=n=3:v=1:a=0,tpad=stop_duration={HOLD}:stop_mode=clone[c]")
    f.append(f"[4:v]format=rgba,fade=t=in:st=0:d=0.36:alpha=1,fade=t=out:st={MIST - 0.36:.2f}:d=0.36:alpha=1,setpts=PTS+{s2:.4f}/TB[m]")
    f.append(f"[c][m]overlay=x='-80+80*(t-{s2:.4f})/{MIST}':y={BAR}:eof_action=pass:enable='between(t,{s2:.4f},{s2 + MIST:.4f})',"
             f"fade=t=out:st={total - 0.5:.4f}:d=0.5,format=yuv420p[v]")
    fades = [f"afade=t=out:st={L[0] - MIST:.4f}:d={MIST}",
             f"afade=t=in:d={MIST * 0.6:.2f},afade=t=out:st={L[1] - JCUT[2]:.4f}:d={JCUT[2]}",
             f"afade=t=in:d=0.05,afade=t=out:st={L[2] - JCUT[3]:.4f}:d={JCUT[3]}",
             f"afade=t=in:d=0.05,afade=t=out:st={L[3] - 0.25:.4f}:d=0.25"]
    for i in range(4):
        f.append(f"[{i}:a]atrim=0:{L[i]:.4f},asetpts=PTS-STARTPTS,{fades[i]},adelay={int(at[i] * 1000)}:all=1[a{i}]")
    f.append(f"[5:a]adelay={int((s2 + 0.22) * 1000)}:all=1[t]")
    f.append(f"anullsrc=r=48000:cl=stereo:d={total:.4f}[z]")       # nền lặng dài đúng bằng phim: tiếng không bị hụt ở đoạn giữ khung cuối
    f.append(f"[z][a0][a1][a2][a3][t]amix=inputs=6:duration=first:normalize=0:dropout_transition=0,alimiter=limit=0.9:level=false[a]")
    sh("ffmpeg", "-y", "-loglevel", "error", *inp, "-filter_complex", ";".join(f), "-map", "[v]", "-map", "[a]", "-t", f"{total:.4f}", *ENC, "-movflags", "+faststart", out)
    return at, total


def stamp(t):
    ms = int(round(t * 1000)); return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def write_srt(path, cues, lang):
    """cues = [(bắt đầu, kết thúc, en, vi)]; lang: «en», «vi» hoặc «en-vi» (hai dòng)."""
    out = []
    for i, (a, b, en, vi) in enumerate(cues, 1):
        text = {"en": en, "vi": vi, "en-vi": en + "\n" + vi}[lang]
        out.append(f"{i}\n{stamp(a)} --> {stamp(b)}\n{text}\n")
    open(path, "w").write("\n".join(out))


def build(n):
    o = OPTIONS[n - 1]; os.makedirs(TMP, exist_ok=True); os.makedirs(FINAL, exist_ok=True)
    shots = FILMS[n]
    if len(shots) != 4: raise SystemExit(f"phương án {n} chưa đủ bốn cảnh")
    parts, info = [], []
    for i, c in enumerate(shots):
        clip = os.path.join(OUT, "clips", f"opt{n:02d}-c{i + 1}.mp4")
        p = os.path.join(TMP, f"opt{n:02d}-c{i + 1}.mkv"); info.append(segment(clip, i, bool(c["en"]), p)); parts.append(p)
    safe = re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", o["name"].replace("đ", "d").replace("Đ", "D")).encode("ascii", "ignore").decode().lower()).strip("-")
    base = os.path.join(FINAL, f"{n:02d}-{safe}")
    at, total = join(parts, info, base + ".part.mp4"); os.replace(base + ".part.mp4", base + ".mp4")
    cues = [(max(0.0, at[i] + info[i][1] - 0.1), min(total, at[i] + info[i][0] - info[i][2] + 0.35), c["en"], c["vi"]) for i, c in enumerate(shots) if c["en"]]
    cues = [(a, min(b, cues[k + 1][0] - 0.05) if k + 1 < len(cues) else b, en, vi) for k, (a, b, en, vi) in enumerate(cues)]
    for lang in ("en", "vi", "en-vi"): write_srt(f"{base}.{lang}.srt", cues, lang)
    print(base + ".mp4", f"{duration(base + '.mp4'):.1f}s", len(cues), "câu phụ đề", "| mốc tiếng:", " ".join(f"{x:.2f}" for x in at), flush=True)


if __name__ == "__main__":
    for n in ([int(x) for x in sys.argv[1:]] or [m for m in FILMS if len(FILMS[m]) == 4]): build(n)
