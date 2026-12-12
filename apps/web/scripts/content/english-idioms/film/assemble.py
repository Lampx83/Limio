"""Dựng phim kiểu điện ảnh 1920×1080: khung 2.39 với hai dải đen, KHÔNG vẽ chữ nào lên hình. Phụ đề Anh, Việt, Anh–Việt ra tệp .srt riêng
(bật tắt được trên YouTube và trong bài học).

  python3 assemble.py [số phương án …]
Cắt bỏ mép trên và đáy clip (đáy là nơi LTX hay vẽ phụ đề cháy vào hình). Mỗi cảnh cắt theo năng lượng âm thanh.

Nhịp mỗi cảnh (thầy, 03/12/2026): khoảng 2 giây cho người xem hiểu bối cảnh → câu thoại → thêm 1 giây rồi mới hết cảnh. Clip sinh 8 giây
để còn dư; ráp chỉ cắt bớt, không giữ khung đứng để độn. Cảnh nào clip không đủ nhịp thì in cảnh báo để sinh lại với hạt giống khác.
`FILM_SCENE=7.5 python3 assemble.py …` ráp bản dài (mỗi cảnh 7,5 giây, bốn cảnh khoảng 30 giây).

Cảnh sinh bằng GPU độc lập, không chữ; thẻ giới thiệu thành ngữ ở đầu, giữa cảnh, cuối phim ghép sau bằng CPU (chen.py, thầy 03/12/2026).

Nối bốn cảnh (thầy duyệt 03/12/2026):
  1→2 nghĩa đen sang nghĩa bóng: màn mây phủ rồi tan 0,8 giây, tiếng cảnh 1 nhỏ dần, một tiếng «ting». DÙNG CHUNG cho mọi phim: nghe là biết nghĩa vừa đổi.
  2→3, 3→4 cắt thẳng, hình và tiếng cùng chuyển.
  Cuối giữ khung 1 giây rồi tối dần.
"""
import array, math, os, random, re, struct, subprocess, sys, unicodedata, wave
from PIL import Image, ImageDraw, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import chen
try:
    from cpu_slot import cpu_slot, heavy, THREADS   # tối đa 4 việc nặng CPU cùng lúc trên 232, mỗi việc 8 luồng
except ImportError:                                 # chưa chép cpu_slot.py cạnh mã: chạy như cũ, không giới hạn
    import contextlib
    cpu_slot, heavy, THREADS = (lambda *a, **k: contextlib.nullcontext()), (lambda c: False), 8
    print("CẢNH BÁO: không có cpu_slot.py cạnh mã, việc nặng CPU không bị giới hạn", flush=True)
from films import FILMS
from options import OPTIONS

OUT = os.environ.get("FILM_OUT", "/Users/mac/Documents/Code/Limio/idiom-film-mau")
TMP = os.path.join(OUT, "work"); FINAL = os.path.join(OUT, "final")
BAR = 138                      # chiều cao mỗi dải đen
PIC = 1080 - 2 * BAR           # 804
FPS = 24
ENC = ["-c:v", "libx264", "-threads", str(THREADS), "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", str(FPS), "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2"]

MIST = 0.8                     # thời lượng màn mây ở chỗ nối 1→2
BEFORE, AFTER = 2.0, 1.0       # khoảng trước câu thoại và sau khi nói xong
SCENE = float(os.environ.get("FILM_SCENE", 0))     # > 0: ép mỗi cảnh dài chừng này (bản dài) thay vì cắt sát nhịp trên
HOLD = 1.0
# Mốc lời (giây trong clip gốc) đặt tay khi tiếng mưa, tiếng hắt xì… làm dò theo độ to bị lệch: {"opt21-c1": (3.1, 5.4)}
SPEECH = {}
SYNC = "aresample=48000:async=1:first_pts=0"      # tiếng bắt đầu muộn hơn hình thì lấp lặng, không dồn tiếng lên đầu


def sh(*a):
    with cpu_slot(os.path.basename(a[0])):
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
    key = os.path.splitext(os.path.basename(clip))[0]
    if spoken and key in SPEECH: s0, s1 = SPEECH[key]
    a, b = 0.0, d
    if spoken:
        if SCENE:
            keep = min(d, SCENE)
            a = min(d - keep, max(0.0, s0 - BEFORE))   # phần thừa cắt ở đầu nếu đầu còn dư, không thì cắt ở đuôi
            b = a + keep
        else:
            a, b = max(0.0, s0 - BEFORE), min(d, s1 + AFTER)
        if s0 - a < BEFORE - 0.3 or b - s1 < AFTER - 0.2: print(f"  ! {key}: chỉ có {s0 - a:.1f}s trước lời, {b - s1:.1f}s sau lời", flush=True)
    length = round((b - a) * FPS) / FPS
    v = (f"[0:v]trim={a:.3f}:{b:.3f},setpts=PTS-STARTPTS,scale=1920:-2:flags=lanczos,crop=1920:{PIC}:0:40,pad=1920:1080:0:{BAR}:black,setsar=1,fps={FPS},"
         f"tpad=stop_duration=0.5:stop_mode=clone[v]")
    au = f"[0:a]{SYNC},atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS,loudnorm=I=-16:TP=-1.5,aresample=48000,aformat=channel_layouts=stereo,apad[a]"
    sh("ffmpeg", "-y", "-loglevel", "error", "-i", clip, "-filter_complex", v + ";" + au, "-map", "[v]", "-map", "[a]", "-t", f"{length:.4f}", *ENC[:10], "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", out)
    lead = max(0.0, s0 - a) if spoken else 0.0
    rest = length - (min(s1, b) - a) if spoken else 0.0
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


def join(parts, info, out, inserts=None):
    """Ghép bốn cảnh đã cắt cùng các mảnh chèn (xem chen.py). Trả (mốc bắt đầu của từng cảnh trên phim, tổng độ dài).
    Màn mây 1→2 chỉ dùng khi hai cảnh đứng liền nhau; có mảnh chèn ở giữa thì cắt qua mảnh đó."""
    inserts = inserts or {}
    items = []                                              # (tệp, độ dài, số cảnh 0–3 hoặc None nếu là mảnh chèn)
    for slot in ("dau", 0, "sau1", 1, "sau2", 2, "sau3", 3, "cuoi"):
        if isinstance(slot, int): items.append((parts[slot], info[slot][0], slot)); continue
        if slot not in inserts: continue
        near, at_end = {"dau": (0, False), "sau1": (1, False), "sau2": (2, False), "sau3": (3, False), "cuoi": (3, True)}[slot]
        p = os.path.join(TMP, os.path.basename(parts[0]).split("-")[0] + f"-chen-{slot}.mkv")
        items.append((p, chen.segment(inserts[slot], p, parts[near], at_end), None))
    mix = next((k for k in range(len(items) - 1) if items[k][2] == 0 and items[k + 1][2] == 1), None)   # chỗ dùng màn mây
    start, t = [], 0.0
    for k, (_, length, _) in enumerate(items):
        if mix is not None and k == mix + 1: t -= MIST
        start.append(t); t += length
    hold = HOLD if items[-1][2] is not None else 0.0        # cuối là cảnh thì giữ khung rồi tối dần; cuối là mảnh chèn thì nó tự tối dần
    total = t + hold
    at = [start[k] for k, it in enumerate(items) if it[2] is not None]
    N = len(items)
    inp = []
    for p, _, _ in items: inp += ["-i", p]
    norm = f"settb=AVTB,fps={FPS},format=yuv420p"
    f = [f"[{k}:v]trim=0:{items[k][1]:.4f},setpts=PTS-STARTPTS,{norm}[s{k}]" for k in range(N)]
    streams, k = [], 0
    while k < N:
        if k == mix: f.append(f"[s{k}][s{k + 1}]xfade=transition=fade:duration={MIST}:offset={start[k + 1] - start[k]:.4f}[x]"); streams.append("[x]"); k += 2
        else: streams.append(f"[s{k}]"); k += 1
    tail = f",tpad=stop_duration={hold}:stop_mode=clone" if hold else ""
    f.append("".join(streams) + f"concat=n={len(streams)}:v=1:a=0{tail}[c]")
    end = f"fade=t=out:st={total - hold:.4f}:d={hold}," if hold else ""
    for k, (_, length, scene) in enumerate(items):
        fades = []
        if scene is not None:
            fades.append(f"afade=t=in:d={MIST * 0.6:.2f}" if mix is not None and k == mix + 1 else f"afade=t=in:d={0.01 if k == 0 else 0.15}")
            d = MIST if k == mix else (0.6 if k == N - 1 else 0.3)
            fades.append(f"afade=t=out:st={length - d:.4f}:d={d}")
        f.append(f"[{k}:a]" + ",".join([f"atrim=0:{length:.4f}", "asetpts=PTS-STARTPTS", *fades, f"adelay={int(start[k] * 1000)}:all=1"]) + f"[a{k}]")
    extra = []
    if mix is not None:
        s2 = start[mix + 1]
        mist, chime = os.path.join(TMP, "mist.png"), os.path.join(TMP, "ting.wav")
        mist_png(mist); chime_wav(chime)
        inp += ["-loop", "1", "-framerate", str(FPS), "-t", f"{MIST:.3f}", "-i", mist, "-i", chime]
        f.append(f"[{N}:v]format=rgba,fade=t=in:st=0:d=0.36:alpha=1,fade=t=out:st={MIST - 0.36:.2f}:d=0.36:alpha=1,setpts=PTS+{s2:.4f}/TB[m]")
        f.append(f"[c][m]overlay=x='-80+80*(t-{s2:.4f})/{MIST}':y={BAR}:eof_action=pass:enable='between(t,{s2:.4f},{s2 + MIST:.4f})',{end}format=yuv420p[v]")
        f.append(f"[{N + 1}:a]adelay={int((s2 + 0.22) * 1000)}:all=1[t]"); extra = ["[t]"]
    else:
        f.append(f"[c]{end}format=yuv420p[v]")
    f.append(f"anullsrc=r=48000:cl=stereo:d={total:.4f}[z]")       # nền lặng dài đúng bằng phim: tiếng không bị hụt ở đoạn giữ khung cuối
    mixin = ["[z]", *[f"[a{k}]" for k in range(N)], *extra]
    f.append("".join(mixin) + f"amix=inputs={len(mixin)}:duration=first:normalize=0:dropout_transition=0,alimiter=limit=0.9:level=false[a]")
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
    scenes = os.path.join(FINAL, "canh", f"{n:02d}-{safe}"); os.makedirs(scenes, exist_ok=True)    # từng cảnh rời, để ghép kiểu khác về sau
    for i, p in enumerate(parts): sh("ffmpeg", "-y", "-loglevel", "error", "-i", p, *ENC, "-movflags", "+faststart", os.path.join(scenes, f"canh-{i + 1}.mp4"))
    at, total = join(parts, info, base + ".part.mp4", chen.load(OUT, n)); os.replace(base + ".part.mp4", base + ".mp4")
    cues = [(max(0.0, at[i] + info[i][1] - 0.1), min(total, at[i] + info[i][0] - info[i][2] + 0.35), c["en"], c["vi"]) for i, c in enumerate(shots) if c["en"]]
    cues = [(a, min(b, cues[k + 1][0] - 0.05) if k + 1 < len(cues) else b, en, vi) for k, (a, b, en, vi) in enumerate(cues)]
    for lang in ("en", "vi", "en-vi"): write_srt(f"{base}.{lang}.srt", cues, lang)
    print(base + ".mp4", f"{duration(base + '.mp4'):.1f}s", len(cues), "câu phụ đề", "| mốc tiếng:", " ".join(f"{x:.2f}" for x in at), flush=True)


if __name__ == "__main__":
    for n in ([int(x) for x in sys.argv[1:]] or [m for m in FILMS if len(FILMS[m]) == 4]): build(n)
