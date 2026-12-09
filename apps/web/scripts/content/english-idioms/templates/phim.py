"""Bản khuôn phát cảnh phim LTX: tách khung, dò lời, tính mốc thời gian và trộn tiếng (render.py --film gọi, chạy trên server).

Cảnh phim để ở assets/film/canh-1.mp4 … canh-4.mp4: 1 nghĩa đen · 2 nói nghĩa bằng lời thường · 3 và 4 dùng thành ngữ.
Nhịp mỗi cảnh: 2 s trước câu thoại, 1 s sau câu thoại; thiếu thì giữ khung đầu / khung cuối.
"""
import array, hashlib, json, math, os, subprocess, wave

HERE = os.path.dirname(os.path.abspath(__file__))
FILM = os.path.join(HERE, "assets", "film")
FPS = 24
BEFORE, AFTER = 2.0, 1.0
# Video Rosie (short=True): clip LTX đọc xong câu rồi còn «lẩm bẩm» thêm một câu rơi từ lời nhắc ("After that, nobody speaks again."), bắt đầu
# ~0,15 s sau chữ cuối nhưng nhỏ tiếng nên dò theo độ to không thấy. Để đuôi 1 s thì khán giả nghe nhân vật mở sang câu mới rồi bị cắt
# (thầy 07/12). Nên tiếng tắt ngay sau câu thật (0,15 s), còn hình chạy thêm 1,3 s để nhân vật khép xong cử chỉ: cắt hình sớm (0,55 s) thì thầy
# vẫn thấy nhân vật đang diễn dở. Phần hình sau tiếng là im lặng, miệng nhép nhẹ là hạn chế của clip đã sinh (sửa ở lời nhắc cho clip mới).
AFTER_SHORT, AUDIO_TAIL_SHORT = 1.3, 0.15
SYNC = "aresample=48000:async=1:first_pts=0"   # tiếng bắt đầu muộn hơn hình thì lấp lặng
SPEECH = {}                                    # {số cảnh: (đầu, cuối)} đặt tay khi dò theo độ to bị lệch


def duration(p):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p], capture_output=True, text=True, check=True).stdout)


def sound_window(p, d):
    """(tiếng đầu, tiếng cuối) theo độ to từng 50 ms trong dải giọng nói; cùng cách dò với film/assemble.py."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-vn", "-af", SYNC + ",highpass=f=150,lowpass=f=3500", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], capture_output=True, check=True).stdout
    x = array.array("h", raw)
    db = [20 * math.log10(max(1.0, math.sqrt(sum(v * v for v in c) / len(c))) / 32768) for c in (x[i:i + 400] for i in range(0, len(x), 400)) if c]
    srt = sorted(db); floor, peak = srt[len(srt) // 10], srt[int(len(srt) * .95)]
    thr = max(floor + 0.4 * (peak - floor), -45.0)
    runs, start = [], None
    for i, v in enumerate(db + [-120.0]):
        if v > thr and start is None: start = i
        elif v <= thr and start is not None:
            if i - start >= 3: runs.append((start * .05, i * .05))
            start = None
    if peak - floor < 10 or not runs: return 0.0, d
    s0, s1 = runs[0][0], min(d, runs[-1][1])
    return (s0, s1) if s1 - s0 >= 0.8 else (0.0, d)


VOICE_DB = -18.0                               # độ to giọng nói trong các clip LTX sau loudnorm


def speech_db(samples, step=800):
    """Độ to (dB) của phần có tiếng: các khúc 50 ms (16 kHz) trong vòng 20 dB so với khúc to nhất, bỏ khoảng lặng."""
    energy = [sum(v * v for v in c) / len(c) for c in (samples[i:i + step] for i in range(0, len(samples), step)) if c]
    loudest = max(energy, default=0)
    if not loudest: return float("-inf")
    voiced = [v for v in energy if v > loudest / 100]
    return 10 * math.log10(sum(voiced) / len(voiced) / 32768 ** 2)


def voice_gain(samples, target=VOICE_DB):
    level = speech_db(samples)
    return 0.0 if level == float("-inf") else max(-20.0, min(24.0, target - level))


def voice_chain(path):
    """Chỉnh độ to cho một tiếng đọc ngắn. Không dùng loudnorm: với tiếng dưới 3 s nó đo sai, có tệp bị dìm tới -45 dB."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vn", "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], capture_output=True, check=True).stdout
    # tiếng đọc là mono: chép nguyên sang hai kênh, để ffmpeg tự đổi thì mỗi kênh mất 3 dB
    return f"pan=stereo|c0=c0|c1=c0,volume={voice_gain(array.array('h', raw)):.2f}dB,alimiter=limit=0.84:level=false,"


def wav_len(path):
    with wave.open(path) as w:
        return w.getnframes() / w.getframerate()


def prepare(folder=FILM, short=False, speech=SPEECH, extra=None, crop=True):
    """short: bản Video nhà Rosie (rosie.py): bỏ câu ví dụ, khép bằng thẻ thành ngữ + nghĩa; tiếng tên thành ngữ ở <folder>/idiom.wav."""
    voices = folder if short else os.path.join(HERE, "assets")
    rel = os.path.relpath(folder, HERE)
    scenes = []
    for n in (1, 2, 3, 4):
        p = os.path.join(folder, f"canh-{n}.mp4")
        tag = hashlib.md5(open(p, "rb").read()).hexdigest()[:8]
        frames = os.path.join(folder, f"{'khung' if crop else 'tron'}-{n}-{tag}")   # thư mục theo mã tệp: đổi clip thì tách chỗ mới; «tron» = giữ nguyên cả khung hình
        if not os.path.isdir(frames):
            os.makedirs(frames)
            # crop=True: cắt như film/assemble.py để bỏ phụ đề LTX tự chèn dính vào hình (clip cũ). crop=False: giữ nguyên cả khung 1920×1024 (clip mới sinh không chữ, thầy 09/12/2026: phim 16:9 không cắt trên dưới)
            vf = f"scale=1920:-2:flags=lanczos,crop=1920:804:0:40,fps={FPS}" if crop else f"scale=1920:-2:flags=lanczos,fps={FPS}"
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", p, "-vf", vf, "-q:v", "3", os.path.join(frames, "%04d.jpg")], check=True)
        d = duration(p)
        s0, s1 = speech.get(n) or sound_window(p, d)
        after = AFTER_SHORT if short else AFTER
        scenes.append({"clip": p, "dir": f"{rel}/{os.path.basename(frames)}/", "frames": len(os.listdir(frames)), "d": d, "s0": s0, "s1": s1,
                       "len": BEFORE + (s1 - s0) + after, "before": BEFORE, "after": after, "audioTail": AUDIO_TAIL_SHORT if short else AFTER})
    F = {"fps": FPS, "scenes": scenes}
    scenes[0]["at"] = 0.0
    F["idiom"] = scenes[0]["len"] + 0.35
    F["c3"] = F["idiom"] + wav_len(os.path.join(voices, "idiom.wav")) + 0.3
    F["c2"], F["c1"], F["reveal"] = F["c3"] + 1, F["c3"] + 2, F["c3"] + 3
    at = F["reveal"]
    for s in scenes[1:]:
        s["at"] = at; at += s["len"]
    F["example"] = at
    F["say"] = at + (0.5 if short else 0.6)
    last = os.path.join(voices, "idiom.wav" if short else "ex.wav")
    F["end"] = round((F["say"] + wav_len(last) + (1.7 if short else 1.8)) * FPS) / FPS
    with open(os.path.join(folder, "timeline.js"), "w") as f:
        f.write("".join(f"window.{k} = {json.dumps(v, ensure_ascii=False)};\n" for k, v in {"F": F, **(extra or {})}.items()))
    for n, s in enumerate(scenes, 1):
        print(f"cảnh {n}: lời {s['s0']:.2f}–{s['s1']:.2f}/{s['d']:.2f}s, vào lúc {s['at']:.2f}s, dài {s['len']:.2f}s", flush=True)
    print(f"đếm ngược {F['c3']:.2f}, mở nghĩa {F['reveal']:.2f}, câu ví dụ {F['say']:.2f}, hết {F['end']:.2f}s", flush=True)
    return F


def soundtrack(out, F, tick, ting, folder=None, name="phim"):
    mix = os.path.join(out, f"tieng-{name}.m4a")
    inp, filt = [], []

    def add(path, at, chain=""):
        i = len(filt)
        inp.extend(["-i", path])
        filt.append(f"[{i}:a]{chain}aresample=48000,aformat=channel_layouts=stereo,adelay={int(at * 1000)}:all=1[a{i}]")

    for s in F["scenes"]:
        a, b = max(0.0, s["s0"] - BEFORE), min(s["d"], s["s1"] + s.get("audioTail", AFTER))
        fade = 0.12 if s.get("audioTail", AFTER) < AFTER else 0.25
        add(s["clip"], s["at"] + max(0.0, BEFORE - s["s0"]),
            f"{SYNC},atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS,loudnorm=I=-16:TP=-1.5,afade=t=in:d=0.12,afade=t=out:st={b - a - fade:.3f}:d={fade},")
    idiom = os.path.join(folder or os.path.join(HERE, "assets"), "idiom.wav")
    add(idiom, F["idiom"], voice_chain(idiom))
    for m in ("c3", "c2", "c1"): add(tick, F[m])
    add(ting, F["reveal"])
    last = idiom if folder else os.path.join(HERE, "assets", "ex.wav")
    add(last, F["say"], voice_chain(last))
    n = len(filt)
    filt.append(f"anullsrc=r=48000:cl=stereo:d={F['end']}[z]")
    filt.append("[z]" + "".join(f"[a{i}]" for i in range(n)) + f"amix=inputs={n + 1}:duration=first:normalize=0,alimiter=limit=0.9:level=false[a]")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *inp, "-filter_complex", ";".join(filt), "-map", "[a]", "-t", str(F["end"]), "-c:a", "aac", "-b:a", "160k", mix], check=True)
    return mix
