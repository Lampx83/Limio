"""Video của từng thành ngữ Book 2 trở đi (thầy 15/12/2026: «Video 4 phim chưa có, nhưng nếu đã có cảnh phim, hoặc video tạo từ 4 ảnh phim
thì cũng đưa vào nhé»). Chạy mãi trên 232 như dịch vụ người dùng idiom-build-anh:

  python3 build_anh.py            # vòng lặp: thành ngữ nào đủ 4 khung đạt thì dựng video rồi gửi qua Vidgen
  python3 build_anh.py once       # một lượt rồi thoát
  python3 build_anh.py install    # cài và bật dịch vụ

Mỗi thành ngữ một video 4 cảnh (mã khung bai<600+bài><a-f>-<den|F|T|P>, clip -c1..c4):
  - cảnh nào đã có clip phim đạt đúng bản đang có thì dùng clip (tiếng nói của clip giữ nguyên), cắt sát quãng nói câu thoại;
  - cảnh chưa có clip thì dùng khung ảnh đã soát đạt, lia máy nhẹ, đọc câu thoại bằng giọng Vidgen của nhân vật
    (cùng bảng giọng với video dọc, short/anh.py) và dài bằng câu nói.
Phụ đề .vtt mỗi cảnh một dòng, lấy câu thoại `en` trong books/bNN.json. Khung chưa đạt thì bỏ qua cả thành ngữ (ghi lý do ở build-anh-skip.json).
Clip hoặc khung đổi thì dấu đổi: dựng lại và gửi lại, 224 (video/fetch_anh.py) thay video trong bài.

Gửi như build.py: việc `idiom-publish-anh` trên Vidgen, mỗi thành ngữ một tệp; 224 và 232 không gọi nhau.
Thư mục: ~/idiom-film/anh-video/<mã>-<dấu>/ (video, vtt), build-anh.json (trạng thái), build-anh-skip.json (thành ngữ bị bỏ qua và lý do).
"""
import concurrent.futures, contextlib, glob, hashlib, json, os, subprocess, sys, threading, time, urllib.error, urllib.request
try:
    from cpu_slot import cpu_slot, heavy, THREADS   # tối đa 4 việc nặng CPU cùng lúc trên 232, mỗi việc 8 luồng
except ImportError:                                 # chưa chép cpu_slot.py cạnh mã: chạy như cũ, không giới hạn
    cpu_slot, heavy, THREADS = (lambda *a, **k: contextlib.nullcontext()), (lambda c: False), 8
    print("CẢNH BÁO: không có cpu_slot.py cạnh mã, việc nặng CPU không bị giới hạn", flush=True)

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path += [HERE, os.path.dirname(HERE), os.path.join(HERE, "..", "media")]
from toi_luot import toi_luot   # admin chọn giáo trình cho máy làm; nhiều giáo trình cùng lúc

HOME = os.path.expanduser("~")
FILM = os.path.join(HOME, "idiom-film")
OUT = os.environ.get("FILM_OUT_B", os.path.join(FILM, "out-b"))                    # khung (khung-bai/), clip (clips/) và bản soát (soat.json) của Book 2+
BOOKS = os.environ.get("FILM_BOOKS", os.path.join(FILM, "code-b", "film", "books"))  # kịch bản trên 232 là bản đang chạy, bản trong git chỉ là bản chụp
WORK = os.path.join(FILM, "anh-video")
VOICE_CACHE = os.path.join(WORK, "giong")
HEARD = os.path.join(WORK, "nghe")                                                  # quãng nói câu của từng bản clip (theo md5), do loi.py nghe
STATE, SKIPS = os.path.join(FILM, "build-anh.json"), os.path.join(FILM, "build-anh-skip.json")
SHORTS_WORK = os.path.join(HOME, "idiom-shorts", "work")                            # tiếng đã đọc cho video dọc: dùng lại, khỏi đọc hai lần
KIND, WORKER = "idiom-publish-anh", "limio-idiom-build-anh"
VERSION = "a1"                                                                     # đổi khi đổi khuôn: mọi thành ngữ được dựng lại
FRAMES = ("den", "F", "T", "P")
FIRST_LESSON = 606                                                                  # Book 1 (601–605) đã có video nhà Rosie
LEAD, TAIL, MIN_SCENE = 0.6, 1.0, 4.0                                               # nghỉ trước câu nói, sau câu nói, và cảnh ngắn nhất (giây)
CUT, BEFORE, AFTER = "cat1", 1.0, 1.5                                               # cách cắt clip: chừa trước và sau câu thoại (giây)
TARGET_DB = -22.0                                                                   # mức trung bình của tiếng đọc Vidgen; tiếng clip được đưa về gần mức này
ZOOM = 0.07                                                                         # lia máy: phóng thêm tối đa 7% suốt cảnh
SIZE, FPS = "1920:1024", 24                                                         # cùng khuôn với clip LTX (khung 1920×1080 cắt 28 điểm trên và dưới)
LATER = 3 * 3600                                                                    # dựng hỏng ba lần liền thì 3 giờ thử một lần, đến khi được
PARALLEL = 3                                                                        # số thành ngữ dựng cùng lúc
SAY = threading.Semaphore(6)                                                        # số câu đọc chờ Vidgen cùng lúc

# mô tả giọng trong books/bNN.json → (giọng Vidgen, nâng hạ cao độ, tốc độ đọc): BẢN SAO bảng của short/anh.py (test_build_anh kiểm hai bản giống nhau)
VOICES = {
    "a cheerful little American girl, bright clear voice": ("af_sky", 1.24, 1.0),               # Rosie
    "a bold energetic eight-year-old American girl": ("af_jessica", 1.2, 1.05),                 # Tilly
    "a clever eleven-year-old American girl, precise confident voice": ("af_river", 1.14, 0.97),  # Ivy
    "a soft cheerful elderly American woman": ("af_sarah", 0.95, 0.9),                          # June
    "a shrill gossipy older American woman": ("af_alloy", 1.06, 1.05),
    "a calm authoritative older American woman": ("af_nicole", 0.94, 0.95),
    "a loud encouraging American woman, clipped sporty voice": ("af_bella", 1.0, 1.08),
    "a firm friendly American policewoman": ("af_kore", 0.98, 1.0),
    "a careful slightly anxious American woman": ("af_nova", 1.02, 0.95),
    "a calm kind American woman doctor": ("af_aoede", 1.0, 0.95),
    "a rapid eager American woman reporter": ("af_jessica", 1.0, 1.12),
    "a confident young American woman, lively voice": ("af_heart", 1.03, 1.02),
    "a brisk friendly American woman in her thirties": ("af_river", 1.0, 1.05),
    "a lively nine-year-old American boy, quick excited voice": ("am_puck", 1.3, 1.08),         # Oscar
    "a very small American boy, high sweet voice, simple words": ("am_liam", 1.45, 0.92),       # Alfie
    "a dry bored American teenage boy": ("am_echo", 1.12, 0.9),
    "a warm elderly American man, gentle gravelly voice": ("am_onyx", 0.93, 0.9),               # Arthur
    "a slow rumbling rural American man": ("am_eric", 0.88, 0.85),
    "a smooth boastful American man in his fifties": ("am_michael", 0.95, 0.97),
    "a laid-back low-voiced American man": ("am_adam", 0.94, 0.92),
    "a gentle deep-voiced American teacher": ("am_fenrir", 0.96, 0.95),
    "a hearty good-natured American man around forty": ("am_michael", 1.02, 1.03),
    "an eager young American man, quick slightly nervous voice": ("am_liam", 1.04, 1.12),
    "a booming cheerful American market trader": ("am_adam", 1.0, 1.08),
}


class Skip(Exception):
    """Dữ liệu chưa dùng được (chưa chọn giọng cho nhân vật…): thử lại ngay vô ích, để LATER giây sau."""


def voice_for(description):
    if description not in VOICES:
        raise Skip(f"chưa chọn giọng cho nhân vật «{description}»")
    return VOICES[description]


# ---- phần tính, không đụng máy chủ ----
def lesson_of(code):
    return int(code[:3])


_md5 = {}


def file_md5(path):
    info = os.stat(path)
    stamp = (info.st_mtime_ns, info.st_size)
    if path not in _md5 or _md5[path][0] != stamp:
        with open(path, "rb") as f: _md5[path] = (stamp, hashlib.md5(f.read()).hexdigest())
    return _md5[path][1]


def passed(key, verdicts, path):
    """Mục đạt đúng bản đang có (máy soát hay người duyệt); ảnh vẽ lại hay clip sinh lại thì dấu đổi, bản soát cũ hết giá trị."""
    entry = verdicts.get(key) or {}
    return bool(entry.get("ok")) and os.path.exists(path) and entry.get("md5") == file_md5(path)


def kept_take(out, code, n, frame_md5):
    """Bản cũ của clip đang quay lại (thầy 25/12/2026: giữ bản cũ đến khi bản mới đạt). Tên mang dấu của khung: khung vẽ lại thì bản cũ hết dùng."""
    return os.path.join(out, "giu-ban-cu", f"bai{code}-c{n}.{frame_md5[:10]}.mp4")


def scenes_of(code, film, verdicts, out):
    """(các cảnh, None) khi cả bốn khung đạt; không thì (None, lý do). Cảnh có clip đạt thì dùng clip, rồi tới bản cũ được giữ, không thì dùng khung."""
    shots = film["shots"]
    if len(shots) != len(FRAMES):
        return None, f"kịch bản có {len(shots)} cảnh, cần {len(FRAMES)}"
    scenes = []
    for n, (part, shot) in enumerate(zip(FRAMES, shots), 1):
        frame = os.path.join(out, "khung-bai", f"bai{code}-{part}.png")
        if not passed(f"bai{code}-{part}", verdicts, frame):
            return None, f"khung {part} chưa đạt"
        clip = os.path.join(out, "clips", f"bai{code}-c{n}.mp4")
        if not passed(f"bai{code}-c{n}", verdicts, clip): clip = kept_take(out, code, n, file_md5(frame))
        use_clip = os.path.exists(clip)
        path = clip if use_clip else frame
        scenes.append({"kind": "clip" if use_clip else "image", "path": path, "md5": file_md5(path), "en": shot["en"], "voice": shot["voice"]})
    return scenes, None


def fingerprint(film, scenes):
    text = json.dumps([VERSION, film["idiom"], [[s["kind"], s["md5"], s["en"], s["voice"], *([CUT] if s["kind"] == "clip" else [])] for s in scenes]], ensure_ascii=False)
    return hashlib.md5(text.encode()).hexdigest()[:10]


def order_of(codes, verdicts):
    """Thành ngữ có khung người duyệt làm trước (thầy 15/12: ưu tiên khung người đã duyệt), rồi theo bài."""
    humans = lambda code: sum(bool((verdicts.get(f"bai{code}-{p}") or {}).get("human")) for p in FRAMES)
    return sorted(codes, key=lambda code: (-humans(code), code))


def scene_seconds(speech):
    return max(MIN_SCENE, LEAD + speech + TAIL)


def cue_times(durations):
    times, at = [], 0.0
    for d in durations:
        times.append((round(at, 3), round(at + d, 3))); at += d
    return times


def clock(seconds):
    ms = int(round(seconds * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d}.{ms % 1000:03d}"


def vtt(texts, times):
    return "WEBVTT\n\n" + "\n".join(f"{i}\n{clock(a)} --> {clock(z)}\n{t}\n" for i, (t, (a, z)) in enumerate(zip(texts, times), 1))


def may_build(entry, now):
    return entry.get("tries", 0) < 3 or now - entry.get("failed_at", 0) >= LATER


def cut_of(heard, seconds):
    """Quãng (từ, đến) lấy trong clip: sát câu thoại, bỏ lời vô nghĩa hay khoảng im dài ở hai đầu (28/12/2026: người học nghe «about two seconds…»).
    Câu ngắn thì lấy thêm phía sau rồi phía trước cho đủ MIN_SCENE; nghe không ra câu thì dùng cả clip."""
    if not heard.get("ok") or not heard.get("at"): return 0.0, seconds
    start, end = max(0.0, heard["at"][0] - BEFORE), min(seconds, heard["at"][1] + AFTER)
    end = min(seconds, max(end, start + MIN_SCENE))
    return round(max(0.0, min(start, end - MIN_SCENE)), 3), round(end, 3)


def render_command(scenes, wavs, durations, out):
    """Một lệnh ffmpeg dựng cả video: mỗi cảnh một nhánh hình và tiếng rồi nối bằng concat, mã hoá một lần.
    `wavs[i]`: tệp tiếng đọc của cảnh ảnh (None với cảnh clip); `durations[i]`: giây của cảnh."""
    command, graph = ["ffmpeg", "-v", "error", "-y"], []
    inputs = 0
    for i, (scene, wav, seconds) in enumerate(zip(scenes, wavs, durations)):
        frames = int(round(seconds * FPS))
        if scene["kind"] == "clip":
            command += ["-i", scene["path"]]
            start, end = scene.get("cut") or (0, seconds)
            silent = "".join(f"volume=0:enable='between(t,{x},{y})'," for x, y in scene.get("mute") or [])      # lời thừa còn lọt trong quãng chừa
            graph.append(f"[{inputs}:v]trim={start:.3f}:{end:.3f},setpts=PTS-STARTPTS,scale={SIZE}:force_original_aspect_ratio=increase,crop={SIZE},fps={FPS},setsar=1,format=yuv420p[v{i}]")
            gain = f"volume={scene.get('gain', 0):.1f}dB,alimiter=limit=0.9," if abs(scene.get("gain", 0)) >= 0.1 else ""
            graph.append(f"[{inputs}:a]{silent}atrim={start:.3f}:{end:.3f},asetpts=PTS-STARTPTS,{gain}aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=0:{seconds:.3f}[a{i}]")
            inputs += 1
        else:
            command += ["-i", scene["path"], "-i", wav]
            zoom = f"1+{ZOOM}*on/{frames}" if i % 2 == 0 else f"{1 + ZOOM}-{ZOOM}*on/{frames}"        # cảnh chẵn phóng vào, cảnh lẻ lùi ra
            pitch = voice_for(scene["voice"])[1]
            higher = f"rubberband=pitch={pitch}," if abs(pitch - 1) > 0.001 else ""
            graph.append(f"[{inputs}:v]scale=3840:2160:flags=lanczos,zoompan=z='{zoom}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s=1920x1080:fps={FPS},"
                         f"crop={SIZE},setsar=1,format=yuv420p[v{i}]")
            graph.append(f"[{inputs + 1}:a]{higher}aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
                         f"adelay={int(LEAD * 1000)}:all=1,apad,atrim=0:{seconds:.3f}[a{i}]")
            inputs += 2
    joined = "".join(f"[v{i}][a{i}]" for i in range(len(scenes)))
    graph.append(f"{joined}concat=n={len(scenes)}:v=1:a=1[v][a]")
    return command + ["-filter_complex", ";".join(graph), "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium", "-crf", "22", "-r", str(FPS),
                      "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-threads", str(THREADS), out]


# ---- dựng trên 232 ----
def run(*command, timeout=3600):
    with cpu_slot(command[0]) if heavy(command) else contextlib.nullcontext():
        return subprocess.run(command, check=True, timeout=timeout, capture_output=True, text=True).stdout


def seconds_of(path):
    return float(run("ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path).strip())


def heard_in(key, path):
    """Whisper nghe clip `path` của mục `key` (loi.py --check trong ảnh vidgen-lesson:2); mỗi bản clip chỉ nghe một lần."""
    kept = os.path.join(HEARD, file_md5(path) + ".json")
    if os.path.exists(kept): return read(kept)
    real = os.path.realpath(path)
    with cpu_slot("nghe"):
        said = run("docker", "run", "--rm", "--network", "none", "--cpus", str(THREADS), "--user", f"{os.getuid()}:{os.getgid()}", "-e", "HOME=/tmp", "-e", "HF_HUB_OFFLINE=1",
                   "-e", "FILM_OUT=/nghe", "-v", f"{real}:/nghe/clips/{key}.mp4:ro", "-v", f"{FILM}:/film:ro",
                   "-v", f"{HOME}/vidgen-render/voiceclone/hf:/hf:ro", "--entrypoint", "python3", "vidgen-lesson:2", "/film/code-b/film/loi.py", "--check", key, timeout=1800)
    heard = json.loads(said.strip().splitlines()[-1])
    os.makedirs(HEARD, exist_ok=True); write(kept, heard)
    return heard


def mean_volume(path):
    """Âm lượng trung bình (dB) của tiếng trong tệp; loudnorm không dùng được vì câu ngắn nó hạ tiếng gần như tắt hẳn (đo 15/12/2026: -49 dB)."""
    for line in subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-vn", "-af", "volumedetect", "-f", "null", "/dev/null"], capture_output=True, text=True).stderr.splitlines():
        if "mean_volume" in line: return float(line.split(":")[1].split()[0])
    return TARGET_DB


def gain_for(mean):
    """Khuếch đại đưa tiếng clip về mức tiếng đọc (khoảng -22 dB trung bình), không quá ±10 dB."""
    return round(max(-10.0, min(10.0, TARGET_DB - mean)), 1)


def has_audio(path):
    return "audio" in run("ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", path).split()


def stamp_of(text, voice, speed):
    return f"{voice}|{speed}|{text}"       # cùng khuôn với build.tts và short/anh.py: tiếng đã đọc cho video dọc dùng lại được


def cached(stamp):
    return os.path.join(VOICE_CACHE, hashlib.sha1(stamp.encode()).hexdigest()[:24] + ".wav")


def seed_voices():
    """Chép tiếng video dọc đã đọc (line-N.wav kèm .txt) vào kho chung: đỡ gọi Vidgen đọc lại."""
    os.makedirs(VOICE_CACHE, exist_ok=True)
    found = 0
    for stamp_file in sorted(glob.glob(os.path.join(SHORTS_WORK, "anh-*", "line-*.wav.txt"))):
        try:
            with open(stamp_file, encoding="utf-8") as f: stamp = f.read()
            target, source = cached(stamp), stamp_file[:-4]
            if not os.path.exists(target) and os.path.exists(source) and os.path.getsize(source) > 1000:
                with open(source, "rb") as a, open(target + ".part", "wb") as b: b.write(a.read())
                os.replace(target + ".part", target); found += 1
        except OSError:
            continue
    if found: print("dùng lại", found, "câu đã đọc của video dọc", flush=True)


def line_wav(text, voice, speed):
    """Đọc một câu qua Vidgen (đã đọc đúng câu, giọng, tốc độ thì dùng lại)."""
    path = cached(stamp_of(text, voice, speed))
    if os.path.exists(path): return path
    from vidgen import call
    os.makedirs(VOICE_CACHE, exist_ok=True)
    with SAY:
        r = call("POST", "/audio", {"text": text, "voice": voice, "speed": speed, "language": "en"})
        for _ in range(600):
            a = call("GET", f"/audio/{r['id']}")
            if a.get("state") not in ("queued", "running", "processing", "pending"): break
            time.sleep(3)
        if a.get("state") != "done": raise RuntimeError(f"đọc «{text}» không xong: {a.get('state')}")
        data = call("GET", f"/audio/{r['id']}/file", raw=True)
    with open(path + ".part", "wb") as f: f.write(data)
    os.replace(path + ".part", path)
    return path


def sound(path, seconds):
    out = json.loads(run("ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type", "-of", "json", path))
    if float(out["format"]["duration"]) < seconds - 1.5 or sorted(s["codec_type"] for s in out["streams"]) != ["audio", "video"]:
        raise RuntimeError(f"video dựng ra bị hỏng: {os.path.basename(path)}")


def build_film(code, film, scenes, fp):
    """Dựng video một thành ngữ, ra WORK/<mã>-<dấu>/<mã>.mp4. Trả {path, vtt, seconds, clips}."""
    folder = os.path.join(WORK, f"{code}-{fp}")
    os.makedirs(folder, exist_ok=True)
    wavs, durations = [], []
    with concurrent.futures.ThreadPoolExecutor(len(scenes)) as pool:
        jobs = [None if s["kind"] == "clip" else pool.submit(line_wav, s["en"], *[voice_for(s["voice"])[i] for i in (0, 2)]) for s in scenes]
        for scene, job in zip(scenes, jobs):
            wav = job.result() if job else None
            wavs.append(wav)
            durations.append(seconds_of(scene["path"]) if scene["kind"] == "clip" else scene_seconds(seconds_of(wav)))
    for i, scene in enumerate(scenes):
        if scene["kind"] != "clip": continue
        if not has_audio(scene["path"]): raise Skip(f"clip không có tiếng: {os.path.basename(scene['path'])}")
        heard = heard_in(f"bai{code}-c{i + 1}", scene["path"])
        scene["cut"], scene["mute"] = cut_of(heard, durations[i]), heard.get("mute")
        durations[i] = round(scene["cut"][1] - scene["cut"][0], 3)
        scene["gain"] = gain_for(mean_volume(scene["path"]))
    out, text = os.path.join(folder, f"{code}.mp4"), vtt([s["en"] for s in scenes], cue_times(durations))
    run(*render_command(scenes, wavs, durations, out), timeout=3600)
    sound(out, sum(durations))
    return {"path": out, "vtt": text, "seconds": round(sum(durations), 2), "clips": sum(s["kind"] == "clip" for s in scenes)}


# ---- gửi qua Vidgen ----
def put(url, path):
    with open(path, "rb") as f: body = f.read()
    request = urllib.request.Request(url, data=body, method="PUT", headers={"Content-Length": str(len(body)), "Content-Type": "video/mp4"})
    with urllib.request.urlopen(request, timeout=1800) as r: r.read()


def group_of(code):
    """Nhóm việc theo Book: Vidgen chỉ trả 500 việc cũ nhất mỗi nhóm, chung một nhóm thì video dựng sau không ai thấy (23/12/2026)."""
    return f"{KIND}-b{(lesson_of(code) - 601) // 5 + 1:02d}"


def name_of(code, fp):
    return f"anh-{code}-{fp}.mp4"        # tên có dấu: bản dựng mới là tệp mới, 224 không dùng nhầm tệp cũ


def digest(path):
    with open(path, "rb") as f: return hashlib.sha256(f.read()).hexdigest()


LOCK = threading.RLock()          # trạng thái do nhiều luồng cùng ghi: lúc gửi song song
DEAD = ("failed", "cancelled", "canceled", "gone")
SENDERS = 4                       # số luồng gửi tệp cùng lúc (một luồng chỉ được ~3 tệp mỗi phút, đo 15/12/2026)


def queue_jobs(state, save):
    """Tạo việc Vidgen cho những video đã dựng mà chưa có việc."""
    from vidgen import call
    left = {c: e for c, e in list(state.items()) if e.get("file") and not e.get("done")}
    for c, e in left.items():                             # việc đã hỏng hoặc bị huỷ trên Vidgen thì không bao giờ được giao lại: bỏ mã cũ, tạo việc mới
        if not e.get("job"): continue
        try: job = call("GET", f"/jobs/{e['job']}")
        except urllib.error.HTTPError as err:
            if err.code != 404: raise
            job = {"state": "gone"}
        job = job.get("job") or job
        if job.get("state") in DEAD:
            print("gửi lại", c, job.get("state"), job.get("error") or "", flush=True)
            with LOCK: e.pop("job"); e["resend"] = e.get("resend", 0) + 1
    new = [c for c in sorted(left) if not left[c].get("job")]
    for at in range(0, len(new), 20):
        batch = new[at:at + 20]
        r = call("POST", "/jobs", {"jobs": [{"kind": KIND, "label": f"Idioms gửi video · {c}", "group": group_of(c), "group_label": f"English Idioms: video thành ngữ Book {int(group_of(c)[-2:])}",
                                              "media": "video", "params": {"code": c, "fp": left[c]["fp"], "name": name_of(c, left[c]["fp"])}, "est_seconds": 60, "gpu_plan": "none",
                                              "dedupe_key": f"{KIND}:{VERSION}:{c}:{left[c]['fp']}" + (f":r{left[c]['resend']}" if left[c].get("resend") else "")} for c in batch]})
        for c, job in zip(batch, r.get("jobs") or [r.get("job") or r]):
            with LOCK: left[c]["job"] = (job.get("job") or job)["id"]
        with LOCK: save()


def send_some(state, save, worker):
    """Một luồng gửi: nhận việc, tải tệp lên, báo xong, đến khi hết việc. True khi không còn gì chờ.
    Mỗi luồng một tên máy: chung tên thì luồng xin việc sau làm Vidgen tưởng luồng trước đã chết, lấy lại việc, ba lần là hỏng (24/12/2026, 39 video kẹt)."""
    from vidgen import call
    while True:
        with LOCK:
            if not any(e.get("file") and not e.get("done") for e in state.values()): return True
        job = call("POST", "/jobs/claim", {"worker": worker, "kinds": [KIND]}).get("job")
        if not job: return False
        params = job.get("params") or {}
        entry = state.get(params.get("code"))
        if not entry or entry.get("fp") != params.get("fp") or not entry.get("file"):     # bản dựng cũ
            call("POST", f"/jobs/{job['id']}/fail", {"worker": worker, "error": "đã có bản dựng mới", "retry": False}); continue
        if entry.get("done"):
            call("POST", f"/jobs/{job['id']}/fail", {"worker": worker, "error": "đã gửi rồi", "retry": False}); continue
        name, path = params["name"], entry["file"]["path"]
        try:
            if not job.get("file"):
                link = call("POST", f"/jobs/{job['id']}/upload", {"file": name, "size": os.path.getsize(path), "worker": worker})
                put(link["url"], path)
                call("POST", f"/jobs/{job['id']}/uploaded", {"file": name, "worker": worker})
            call("POST", f"/jobs/{job['id']}/done", {"worker": worker, "result": {
                "code": params["code"], "lesson": lesson_of(params["code"]), "fp": entry["fp"], "built": entry["built"], "name": name, "idiom": entry["idiom"],
                "size": os.path.getsize(path), "sha256": digest(path), "vtt": entry["file"]["vtt"], "seconds": entry["file"]["seconds"], "clips": entry["file"]["clips"]}})
        except OSError as e:                                                              # gồm HTTPError: Vidgen chưa nhận tệp, NAS không tới được
            print("chưa gửi được", name, e, flush=True)
            try: call("POST", f"/jobs/{job['id']}/release", {"worker": worker, "note": f"chưa gửi được tệp: {e}"[:120]})
            except OSError as e2: print("trả việc không được", e2, flush=True)
            return False
        with LOCK:
            entry["done"] = True; save()
        print("đã gửi", name, flush=True)


def ship(state, save):
    """Gửi những video chưa gửi, SENDERS luồng cùng lúc. True khi không còn gì chờ."""
    queue_jobs(state, save)
    with concurrent.futures.ThreadPoolExecutor(SENDERS) as pool:
        list(pool.map(lambda n: send_some(state, save, f"{WORKER}-{n}"), range(1, SENDERS + 1)))
    return not any(e.get("file") and not e.get("done") for e in state.values())


# ---- vòng lặp ----
def read(path, default=None):
    if not os.path.exists(path): return {} if default is None else default
    with open(path) as f: return json.load(f)


def write(path, data):
    with open(path + ".tmp", "w") as f: json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(path + ".tmp", path)


def films_of_books():
    """{mã: phim} của Book 2 trở đi, từ kịch bản đang chạy (books/bNN.json)."""
    found = {}
    for name in sorted(os.listdir(BOOKS)):
        if not (name.startswith("b") and name.endswith(".json")): continue
        for key, film in read(os.path.join(BOOKS, name))["films"].items():
            if key.startswith("bai") and lesson_of(key[3:]) >= FIRST_LESSON: found[key[3:]] = film
    return found


BATCH = 24                                                  # dựng bấy nhiêu thành ngữ rồi gửi, để bài lên web dần chứ không chờ cả khoá


def once(state, go=lambda: True):
    """Một lượt: dựng tối đa BATCH thành ngữ còn thiếu hoặc đã đổi, rồi gửi. Trả số thành ngữ đã dựng xong."""
    verdicts, films = read(os.path.join(OUT, "soat.json")), films_of_books()
    def save():
        with LOCK: write(STATE, state)
    todo, skips = [], {}
    for code in order_of(list(films), verdicts):
        scenes, why = scenes_of(code, films[code], verdicts, OUT)
        if scenes is None:
            skips[code] = why; continue
        fp = fingerprint(films[code], scenes)
        entry = state.get(code)
        if not entry or entry.get("fp") != fp: entry = state[code] = {"fp": fp, "tries": 0, "idiom": films[code]["idiom"]}
        if entry.get("file"): continue
        if may_build(entry, time.time()): todo.append((code, scenes, entry))
        else: skips[code] = entry.get("skip") or "dựng lỗi, chờ thử lại"
    clips = sum(s["kind"] == "clip" for code, scenes, _ in todo for s in scenes)
    write(SKIPS, {"at": int(time.time()), "films": len(films), "waiting_to_build": len(todo), "skipped": dict(sorted(skips.items()))})
    done = 0
    if todo and go():
        def make(item):
            code, scenes, entry = item
            try:
                file = build_film(code, films[code], scenes, entry["fp"])
                with LOCK: entry["file"] = file; entry["built"] = int(time.time()); entry.pop("skip", None); save()
                print("dựng xong", code, f"{entry['file']['seconds']} giây, {entry['file']['clips']} cảnh clip", flush=True); return 1
            except Skip as e:
                with LOCK: entry["tries"] = 3; entry["failed_at"] = int(time.time()); entry["skip"] = str(e)[:200]; save()
                print("bỏ qua", code, e, flush=True)
            except Exception as e:
                with LOCK: entry["tries"] += 1; entry["failed_at"] = int(time.time()); save()
                print("dựng", code, "lỗi:", f"{type(e).__name__}: {e}"[:300], flush=True)
            return 0
        with concurrent.futures.ThreadPoolExecutor(PARALLEL) as pool:
            done = sum(pool.map(make, todo[:BATCH]))
    try: ship(state, save)
    except OSError as e: print("gửi lỗi:", e, flush=True)
    print(time.strftime("%H:%M"), f"lượt xong: dựng {done}, còn chờ dựng {max(len(todo) - done, 0)}, bỏ qua {len(skips)}, khung có clip {clips}", flush=True)
    return done


def install():
    unit = os.path.expanduser("~/.config/systemd/user/idiom-build-anh.service")
    os.makedirs(os.path.dirname(unit), exist_ok=True)
    log = os.path.join(FILM, "build-anh.log")
    with open(unit, "w") as f:
        f.write(f"""[Unit]
Description=Dung va gui video thanh ngu Book 2+ (clip da dat hoac 4 anh phim) cua khoa English Idioms

[Service]
ExecStart=/usr/bin/python3 -u {os.path.abspath(__file__)}
Restart=on-failure
RestartSec=120
StandardOutput=append:{log}
StandardError=append:{log}

[Install]
WantedBy=default.target
""")
    subprocess.run(["systemctl", "--user", "daemon-reload"], check=True)
    subprocess.run(["systemctl", "--user", "enable", "--now", "idiom-build-anh"], check=True)


def main():
    if sys.argv[1:] == ["install"]: return install()
    os.makedirs(WORK, exist_ok=True)
    seed_voices()
    state = read(STATE)
    while True:
        try: built = once(state, lambda: toi_luot("english-idioms", "film"))
        except Exception as e:
            built = 0; print("lượt này lỗi:", f"{type(e).__name__}: {e}"[:300], flush=True)
        if sys.argv[1:] == ["once"]: return
        time.sleep(5 if built else 600)


if __name__ == "__main__":
    main()
