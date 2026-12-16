"""Ráp video tiếng Anh của một bài (mỗi thành ngữ một Video nhà Rosie + video mở bài) khi mọi khung, clip đã soát đạt, rồi gửi sang 224
qua hàng đợi Vidgen (05/12/2026). Chạy mãi trên 232 như dịch vụ người dùng idiom-build:

  python3 build.py            # vòng lặp: bài nào đủ thì ráp, tệp nào chưa gửi thì gửi
  python3 build.py install    # cài và bật dịch vụ

224 và 232 không gọi được nhau, nên mỗi tệp là một việc `idiom-publish`: tải tệp lên NAS của Vidgen rồi báo xong kèm phụ đề;
fetch.py trên 224 đọc các việc đã xong, tải về và thay video trong bài. Vidgen chưa nhận được tệp thì trả việc, thử lại sau.
"""
import contextlib, hashlib, json, os, shutil, subprocess, sys, time, urllib.error, urllib.request
try:
    from cpu_slot import cpu_slot, heavy, THREADS   # tối đa 4 việc nặng CPU cùng lúc trên 232, mỗi việc 8 luồng
except ImportError:                                 # chưa chép cpu_slot.py cạnh mã: chạy như cũ, không giới hạn
    import contextlib
    cpu_slot, heavy, THREADS = (lambda *a, **k: contextlib.nullcontext()), (lambda c: False), 8
    print("CẢNH BÁO: không có cpu_slot.py cạnh mã, việc nặng CPU không bị giới hạn", flush=True)

sys.path += [os.path.dirname(os.path.abspath(__file__)), os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
from toi_luot import toi_luot   # admin chọn giáo trình cho máy làm; nhiều giáo trình cùng lúc

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, "..", "film"), os.path.join(HERE, "..", "media")]
from vidgen import call
import soat
from lessons import LESSON_FILMS, BEN, CLAIRE, DALTON, GRACE, GRANDPA, HARPER, IVY, JUNE, LEO, NINA, ROSIE
from worker import OUT, md5 as source_md5, path_of

TEMPLATES = os.environ.get("TEMPLATES", os.path.expanduser("~/idiom-templates"))
STATE = os.path.join(OUT, "..", "build.json")
KIND, WORKER = "idiom-publish", "limio-idiom-build"
VERSION = "v4"                                             # đổi khi đổi khuôn: bài đã gửi sẽ được ráp và gửi lại
# mã bài → (chữ to trên video mở bài, câu chủ đề); mã 600+n là Lesson n của khoá sau lần xếp bài dễ lên trước
LESSON_TOPICS = {2: ("Numbers", "Idioms with numbers"), 3: ("Animals", "Idioms with animals"), 501: ("Gossip", "When gossip spreads fast"),
                 601: ("Effort", "Working hard and taking it easy"), 602: ("Learning", "When learning gets tough"),
                 603: ("Love", "When love feels new"), 604: ("Choices", "How to decide what to do"), 605: ("Feelings", "When worry makes you angry")}
FIRST = 600                       # bài dưới số này thuộc cách xếp cũ, không còn bài để nhận video
WORDS = {4: "four", 6: "six"}
# lời mở đầu mỗi cảnh 1 do ai nói và đọc bằng giọng nào (bốn người đầu theo Bài 1 đã duyệt)
SPEAKERS = {ROSIE: ("rosie", "af_bella"), GRANDPA: ("arthur", "bm_george"), LEO: ("leo", "am_michael"), CLAIRE: ("claire", "bf_emma"),
            BEN: ("ben", "am_adam"), NINA: ("nina", "af_sarah"), HARPER: ("harper", "bf_emma"), JUNE: ("june", "bf_emma"),
            IVY: ("ivy", "af_bella"), DALTON: ("dalton", "bm_george"), GRACE: ("grace", "af_nicole")}
NARRATOR = "af_heart"
FACE = ('Find the head of the character in this picture, including all of the hair and any hat. '
        'Answer with JSON only: {"box": [left, top, right, bottom]} using coordinates from 0 to 1000.')


def lessons():
    """Chỉ ráp bài của khoá đang chạy (mã từ 600): bài 4 thành ngữ đã ẩn, số bài 5xx đã đổi chỗ."""
    return sorted({int(k[3:6]) for k in LESSON_FILMS if int(k[3:6]) >= FIRST})


def films_of(lesson):
    return [(k, f) for k, f in LESSON_FILMS.items() if k.startswith(f"bai{lesson:03d}")]


def speaker(shot):
    return SPEAKERS[shot["voice"]]


def clip_keys(lesson):
    return [f"{key}-c{i}" for key, film in films_of(lesson) for i in range(1, len(film["shots"]) + 1)]


def intro_data(lesson):
    topic, about = LESSON_TOPICS[lesson]
    items = []
    for n, (_, film) in enumerate(films_of(lesson), 1):
        shot = film["shots"][0]; who = speaker(shot)[0]
        items.append({"idiom": film["idiom"], "image": f"phim-{n}.jpg", "avatar": f"mat-{who}.jpg", "who": who, "q": shot["en"], "qvi": "",
                      "qaudio": f"q{n}-cau.wav", "audio": f"{n}.wav", "focus": "50% 50%"})
    n = len(items)
    return {"topic": topic, "vi": about, "intro": {"audio": "intro.wav", "en": f"{about}. Here are {WORDS[n]} idioms for you."},
            "outro": {"audio": "outro.wav", "en": f"What do they mean? Watch the {WORDS[n]} videos, then try the practice."},
            "items": items, "count": f"{n} idioms", "steps": ["Guess", f"Watch {n} videos", "Practise"]}


def face_square(box, width, height):
    """Ô vuông (cạnh, trái, trên) quanh đầu từ khung máy chỉ (toạ độ 0–1000); máy trả sai thì cắt phần trên chính giữa."""
    try:
        left, top, right, bottom = (float(v) for v in box)
        left, right, top, bottom = left * width / 1000, right * width / 1000, top * height / 1000, bottom * height / 1000
        if not (0.05 * width <= right - left <= width and 0.05 * height <= bottom - top <= height): raise ValueError
    except (TypeError, ValueError):
        side = int(0.62 * height)
        return side, (width - side) // 2, 0
    side = int(min(width, height, max(right - left, bottom - top) * 1.08))
    clamp = lambda v, limit: int(max(0, min(v, limit - side)))
    return side, clamp((left + right) / 2 - side / 2, width), clamp((top + bottom) / 2 - side / 2, height)


def fingerprint(lesson, md5):
    # tên thành ngữ được đọc và viết vào video mở bài, và web đối chiếu theo tên: đổi tên thì phải ráp lại
    names = "|".join(film["idiom"] for _, film in films_of(lesson))
    return hashlib.md5((VERSION + names + "|".join(str(md5(k)) for k in soat.lesson_keys(lesson))).encode()).hexdigest()[:10]


# ---- ráp trên 232 ----
def run(*command, timeout=3600):
    print("chạy:", " ".join(command[-6:]), flush=True)
    with cpu_slot(command[0]) if heavy(command) else contextlib.nullcontext():
        subprocess.run(command, check=True, timeout=timeout)


def tts(text, voice, speed, path):
    """Đọc một câu qua Vidgen; đã có đúng câu, đúng giọng thì dùng lại."""
    stamp = f"{voice}|{speed}|{text}"
    if os.path.exists(path) and os.path.exists(path + ".txt") and open(path + ".txt").read() == stamp: return
    r = call("POST", "/audio", {"text": text, "voice": voice, "speed": speed, "language": "en"})
    for _ in range(600):
        a = call("GET", f"/audio/{r['id']}")
        if a.get("state") not in ("queued", "running", "processing", "pending"): break
        time.sleep(3)
    if a.get("state") != "done": raise RuntimeError(f"đọc «{text}» không xong: {a.get('state')}")
    data = call("GET", f"/audio/{r['id']}/file", raw=True)
    with open(path, "wb") as f: f.write(data)
    with open(path + ".txt", "w") as f: f.write(stamp)


def size_of(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", path],
                         capture_output=True, text=True, check=True).stdout.strip().split(",")
    return int(out[0]), int(out[1])


def face(who, path):
    approved = os.path.join(TEMPLATES, "assets", "gt", "l001en", f"mat-{who}.jpg")
    if os.path.exists(approved): shutil.copyfile(approved, path); return
    portrait = path_of("nv_" + who)
    side, x, y = face_square(soat.look(soat._jpeg(portrait), FACE).get("box"), *size_of(portrait))
    run("ffmpeg", "-y", "-loglevel", "error", "-i", portrait, "-vf", f"crop={side}:{side}:{x}:{y},scale=420:420:flags=lanczos", "-q:v", "3", path)


def sound(path):
    """Video ráp ra phải đủ dài và có tiếng."""
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type", "-of", "json", path],
                         capture_output=True, text=True, check=True).stdout
    info = json.loads(out)
    if float(info["format"]["duration"]) < 20 or "audio" not in [s["codec_type"] for s in info["streams"]]:
        raise RuntimeError(f"video ráp ra bị hỏng: {os.path.basename(path)}")


def assemble(lesson):
    code, prefix = f"l{lesson:03d}", f"bai{lesson:03d}"
    names, intro, out = (os.path.join(TEMPLATES, *p) for p in (("assets", "mobai", code), ("assets", "gt", code + "en"), ("out-auto", code)))
    for folder in (names, intro, out): os.makedirs(folder, exist_ok=True)
    data = intro_data(lesson)
    for n, (_, film) in enumerate(films_of(lesson), 1):
        tts(film["idiom"] + ".", NARRATOR, 0.95, os.path.join(names, f"{n}.wav"))
        shutil.copyfile(os.path.join(names, f"{n}.wav"), os.path.join(intro, f"{n}.wav"))
        shot = film["shots"][0]
        tts(shot["en"], speaker(shot)[1], 0.92, os.path.join(intro, f"q{n}-cau.wav"))
    for part in ("intro", "outro"):
        tts(data[part]["en"], NARRATOR, 0.95, os.path.join(intro, data[part]["audio"]))
    home = os.path.expanduser("~")
    run("docker", "run", "--rm", "--network", "none", "--user", f"{os.getuid()}:{os.getgid()}", "-e", "HOME=/tmp", "-e", "HF_HUB_OFFLINE=1",
        "-v", f"{home}/idiom-film:/film", "-v", f"{TEMPLATES}:/templates", "-v", f"{home}/vidgen-render/voiceclone/hf:/hf:ro",
        "--entrypoint", "python3", "vidgen-lesson:2", "/film/code/film/loi.py", prefix, f"rosie/{code}en", f"mobai/{code}", "--lang", "en")
    runner = os.path.join(TEMPLATES, "run.sh")
    run("sh", runner, "rosie", f"assets/rosie/{code}en", f"out-auto/{code}", "--full", timeout=7200)   # thầy 09/12/2026: tràn khung 16:9, phụ đề ngay trên hình, dải tối ở đáy
    for n, (key, _) in enumerate(films_of(lesson), 1):
        run("ffmpeg", "-y", "-loglevel", "error", "-i", path_of(f"{key}-den"), "-q:v", "3", os.path.join(intro, f"phim-{n}.jpg"))
    for item in data["items"]:
        face(item["who"], os.path.join(intro, item["avatar"]))
    with open(os.path.join(intro, "gioithieu.json"), "w") as f: json.dump(data, f, ensure_ascii=False, indent=1)
    run("sh", runner, "gioithieu", f"assets/gt/{code}en", f"out-auto/{code}", "--ids", "1")
    wanted = [(f"rosie-{key}.mp4", f"rosie-{key}.vtt", film["idiom"]) for key, film in films_of(lesson)]
    wanted.append((f"gioithieu-{code}en-01.mp4", f"gioithieu-{code}en.vtt", ""))
    files = {}
    for name, captions, idiom in wanted:
        path = os.path.join(out, name)
        sound(path)
        with open(os.path.join(out, captions), encoding="utf-8") as f: files[name] = {"path": path, "vtt": f.read(), "idiom": idiom}
    return files


# ---- gửi qua Vidgen ----
def put(url, path):
    with open(path, "rb") as f: body = f.read()
    request = urllib.request.Request(url, data=body, method="PUT", headers={"Content-Length": str(len(body)), "Content-Type": "video/mp4"})
    with urllib.request.urlopen(request, timeout=1800) as r: r.read()


def digest(path):
    with open(path, "rb") as f: return hashlib.sha256(f.read()).hexdigest()


def ship(lesson, entry, save):
    """Gửi những tệp chưa gửi của bài. True khi cả bài đã gửi xong."""
    files, fp = entry["files"], entry["fp"]
    left = [n for n, f in files.items() if not f.get("done")]
    if not left: return True
    new = [n for n in left if not files[n].get("job")]
    if new:
        r = call("POST", "/jobs", {"jobs": [{"kind": KIND, "label": f"Idioms gửi video · {n}", "group": KIND, "group_label": "English Idioms: gửi video bài",
                                              "media": "video", "params": {"lesson": lesson, "fp": fp, "name": n}, "est_seconds": 60, "gpu_plan": "none",
                                              "dedupe_key": f"{KIND}:{VERSION}:{n}:{digest(files[n]['path'])[:10]}"} for n in new]})
        for n, job in zip(new, r.get("jobs") or [r.get("job") or r]):
            files[n]["job"] = (job.get("job") or job)["id"]
        save()
    while any(not f.get("done") for f in files.values()):
        job = call("POST", "/jobs/claim", {"worker": WORKER, "kinds": [KIND]}).get("job")
        if not job: return False
        params = job.get("params") or {}
        name = params.get("name")
        if params.get("lesson") != lesson:                       # bài khác: để lượt của bài đó
            call("POST", f"/jobs/{job['id']}/release", {"worker": WORKER, "note": "chờ lượt gửi của bài này"}); return False
        if params.get("fp") != fp or name not in files:          # bản ráp cũ
            call("POST", f"/jobs/{job['id']}/fail", {"worker": WORKER, "error": "đã có bản ráp mới", "retry": False}); continue
        item = files[name]
        try:
            if not job.get("file"):
                size = os.path.getsize(item["path"])
                link = call("POST", f"/jobs/{job['id']}/upload", {"file": name, "size": size, "worker": WORKER})
                put(link["url"], item["path"])
                call("POST", f"/jobs/{job['id']}/uploaded", {"file": name, "worker": WORKER})
            call("POST", f"/jobs/{job['id']}/done", {"worker": WORKER, "result": {"lesson": lesson, "fp": fp, "built": entry.get("built", 0), "name": name, "idiom": item["idiom"],
                                                                                   "size": os.path.getsize(item["path"]), "sha256": digest(item["path"]), "vtt": item["vtt"]}})
        except OSError as e:                                      # gồm HTTPError: Vidgen chưa nhận tệp, NAS không tới được
            print("chưa gửi được", name, e, flush=True)
            try: call("POST", f"/jobs/{job['id']}/release", {"worker": WORKER, "note": f"chưa gửi được tệp: {e}"[:120]})
            except OSError as e2: print("trả việc không được", e2, flush=True)
            return False
        item["done"] = True; save()
        print("đã gửi", name, flush=True)
    return True


def read(path):
    if not os.path.exists(path): return {}
    with open(path) as f: return json.load(f)


LATER = 3 * 3600                                           # ráp hỏng ba lần liền thì 3 giờ thử một lần, đến khi được


def may_build(entry, now):
    return entry.get("tries", 0) < 3 or now - entry.get("failed_at", 0) >= LATER


def once(state, go=lambda: True):
    verdicts = read(os.path.join(OUT, "soat.json"))
    def save():
        with open(STATE + ".tmp", "w") as f: json.dump(state, f, ensure_ascii=False, indent=1)
        os.replace(STATE + ".tmp", STATE)
    for lesson in lessons():
        if not soat.ready(lesson, verdicts, source_md5): continue
        fp = fingerprint(lesson, source_md5)
        entry = state.get(str(lesson))
        if not entry or entry.get("fp") != fp: entry = state[str(lesson)] = {"fp": fp, "tries": 0}
        if not entry.get("files"):
            if not may_build(entry, time.time()) or not go(): continue
            try:
                entry["files"] = assemble(lesson); entry["built"] = int(time.time()); save(); print("ráp xong bài", lesson, flush=True)
            except Exception as e:
                entry["tries"] += 1; entry["failed_at"] = int(time.time()); save()
                message = f"{type(e).__name__}: {e}"[:200]
                print("ráp bài", lesson, "lỗi:", message, flush=True)
                if entry["tries"] >= 3:
                    call("POST", "/jobs", {"kind": "idiom-note", "label": f"ĐANG THỬ LẠI · ráp bài {lesson}: {message}"[:120], "group": KIND, "media": "video",
                                           "params": {"lesson": lesson}, "est_seconds": 1, "gpu_plan": "none", "dedupe_key": f"idiom-note:build:{lesson}:{fp}"})
                continue
        try: ship(lesson, entry, save)
        except OSError as e: print("gửi bài", lesson, "lỗi:", e, flush=True)


def install():
    unit = os.path.expanduser("~/.config/systemd/user/idiom-build.service")
    os.makedirs(os.path.dirname(unit), exist_ok=True)
    log = os.path.expanduser("~/idiom-film/build.log")
    with open(unit, "w") as f:
        f.write(f"""[Unit]
Description=Rap va gui video tieng Anh cua khoa English Idioms

[Service]
Environment=FILM_OUT=%h/idiom-film/out
ExecStart=/usr/bin/python3 -u {os.path.abspath(__file__)}
Restart=on-failure
RestartSec=120
StandardOutput=append:{log}
StandardError=append:{log}

[Install]
WantedBy=default.target
""")
    subprocess.run(["systemctl", "--user", "daemon-reload"], check=True)
    subprocess.run(["systemctl", "--user", "enable", "--now", "idiom-build"], check=True)


def main():
    if sys.argv[1:] == ["install"]: return install()
    state = read(STATE)
    while True:
        try: once(state, lambda: toi_luot("english-idioms", "film"))
        except Exception as e: print("lượt này lỗi:", f"{type(e).__name__}: {e}"[:300], flush=True)
        time.sleep(600)


if __name__ == "__main__":
    main()
