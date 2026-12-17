"""Chạy mãi trên 232 (dịch vụ idiom-song): bài hát Book 1 tự dựng lại phần hình khi clip phim làm nền được thay (thầy 10/12/2026:
«bài hát cũng thế, cứ có đủ là tự chạy»). Nhạc và lời giữ nguyên. Xong thì thay bản dùng trong sách lật và Song studio;
auto_book.py thấy tệp đổi thì tự dựng lại sách. Bản cũ cất ở ~/song/out/cu/, không xoá.

    python3 auto_song.py            # vòng lặp, 15 phút một lượt
    python3 auto_song.py install    # cài và bật dịch vụ
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time

sys.path += [os.path.dirname(os.path.abspath(__file__)), os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
from toi_luot import toi_luot   # admin chọn giáo trình cho máy làm; nhiều giáo trình cùng lúc
try:
    from cpu_slot import cpu_slot   # tối đa 4 việc nặng CPU cùng lúc trên 232
except ImportError:                 # chưa chép cpu_slot.py cạnh mã: chạy như cũ, không giới hạn
    import contextlib
    cpu_slot = lambda *a, **k: contextlib.nullcontext()
    print("CẢNH BÁO: không có cpu_slot.py cạnh mã, việc nặng CPU không bị giới hạn", flush=True)

HOME = os.path.expanduser("~")
SONG = os.path.join(HOME, "song")
FILM = os.path.join(HOME, "idiom-film", "out")
STATE = os.path.join(SONG, "out", "auto-song.json")
SPEECH = os.path.join(SONG, "out", "clip-speech.json")
EVERY = 900
REST = 3 * 3600                  # một bài không dựng lại quá một lần mỗi 3 giờ (đợt thay clip về lai rai)


def read(path, empty):
    if not os.path.exists(path):
        return empty
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def write(path, data):
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(path + ".tmp", path)


def md5(path):
    with open(path, "rb") as f:
        return hashlib.md5(f.read()).hexdigest()


def songs(root=SONG):
    """Bài hát theo Lesson (có cấu hình in/lessons/book<B>-l<J>.json: Book 1 và các Book 2–35 do make_songs.py làm) và bài hát cả Book 1."""
    out = []
    for book in range(1, 36):
        for n in range(1, 6):
            stem = f"book{book}-l{n}"
            config = f"in/lessons/{stem}.json"
            data = read(os.path.join(root, config), None)
            ready = book == 1 or all(os.path.exists(os.path.join(root, f"in/lessons/{stem}.mp3" if k == "mp3" else f"out/lessons/{stem}.words.json")) for k in ("mp3", "words"))
            if data and ready:                                  # Book 2+: cấu hình có từ lúc viết lời, nhạc và mốc chữ chỉ có khi bản hát đủ thành ngữ
                out.append(dict(id=f"l{n}" if book == 1 else f"b{book}l{n}", films=[i["film"] for i in data["idioms"]], config=config,
                                audio=f"in/lessons/{stem}.mp3", words=f"out/lessons/{stem}.words.json", bg=f"out/lessons/{stem}.bg.mp4",
                                full=f"out/lessons/{stem}.mp4", small=f"out/lessons/sach/{stem}", studio=f"song{book}-l{n}", height=720, crf=28))
    out.append(dict(id="book1", films=[f"bai60{n}{c}" for n in range(1, 6) for c in "abcdef"], config=None, audio="in/leo-A.mp3",
                    words="out/leo-A.words.json", bg="out/bg-clips-A-v6.mp4", full="out/leo-A-clip-v6.mp4", small="out/book1-song",
                    studio="song1", height=1080, crf=26))
    return out


def passed(films, folder, verdicts):
    """{tên clip: md5} của những clip đã soát đạt đúng bản đang có."""
    good = {}
    for film in films:
        for k in range(1, 5):
            name = f"{film}-c{k}"
            path, verdict = os.path.join(folder, name + ".mp4"), verdicts.get(name) or {}
            if verdict.get("ok") and os.path.exists(path) and md5(path) == verdict.get("md5"):
                good[name] = verdict["md5"]
    return good


def enough(films, good):
    return all(any(name.startswith(film + "-") for name in good) for film in films)


def due(entry, stamp, now):
    return stamp != entry.get("stamp") and ("at" not in entry or now - entry["at"] >= REST)


def changed(good, scanned):
    return sorted(name for name, sum_ in good.items() if scanned.get(name) != sum_)


def swap(pairs, keep):
    """Đưa từng tệp mới vào chỗ tệp đang dùng; tệp cũ chuyển vào `keep`."""
    os.makedirs(keep, exist_ok=True)
    for new, target in pairs:
        if os.path.exists(target):
            os.replace(target, os.path.join(keep, os.path.basename(target)))
        os.makedirs(os.path.dirname(target), exist_ok=True)
        shutil.move(new, target)


def docker(image, entry, *args, extra=()):
    with cpu_slot("bài hát (docker)"):
        subprocess.run(["docker", "run", "--rm", "--network", "none", "--user", f"{os.getuid()}:{os.getgid()}", "-e", "HOME=/tmp",
                        "-v", f"{SONG}:/song", "-v", f"{HOME}/idiom-film:/film:ro", *extra, "--entrypoint", entry, image, *args],
                       check=True, timeout=3 * 3600)


def listen(good, state):
    """Clip mới phải được dò lại đoạn có người nói (speech.py), kẻo nền bài hát lấy trúng đoạn nhân vật đang nói."""
    scanned = state.setdefault("speech", {})
    new = changed(good, scanned)
    if not new:
        return
    spans = read(SPEECH, {})
    if any(name in spans for name in new):
        shutil.copy(SPEECH, SPEECH + time.strftime(".truoc-%m%d-%H%M%S"))
        write(SPEECH, {k: v for k, v in spans.items() if k not in new})
    print(time.strftime("%H:%M"), "dò tiếng nói trong", len(new), "clip", flush=True)
    docker("vidgen-lesson:2", "python3", "/song/code/speech.py", "/film/out/clips", "/song/out/clip-speech.json",
           extra=("-e", "HF_HUB_OFFLINE=1", "-v", f"{HOME}/vidgen-render/voiceclone/hf:/hf:ro"))
    scanned.update({name: good[name] for name in new})
    write(STATE, state)


def render(song):
    work = f"out/auto/{song['id']}-{time.strftime('%m%d-%H%M%S')}"
    os.makedirs(os.path.join(SONG, work))
    config = ["--config", "/song/" + song["config"]] if song["config"] else []
    common = ["--words", "/song/" + song["words"], "--audio", "/song/" + song["audio"]]
    background = "/song/code/lesson_bg.py" if song["config"] else "/song/code/bg_clips.py"
    docker("vidgen-render:1", "python3", background, *config, *common,
           "--out", f"/song/{work}/bg.mp4", "--work", "/tmp/canh")          # cảnh trung gian nằm trong container, chạy xong tự mất
    docker("vidgen-render:1", "python3", "/song/code/karaoke.py", *config, *common, "--bg", "video",
           "--bgfile", f"/song/{work}/bg.mp4", "--out", f"/song/{work}/full.mp4")
    docker("vidgen-render:1", "ffmpeg", "-loglevel", "error", "-y", "-i", f"/song/{work}/full.mp4", "-vf", f"scale=-2:{song['height']}",
           "-c:v", "libx264", "-crf", str(song["crf"]), "-preset", "medium", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart",
           f"/song/{work}/small.mp4")
    docker("vidgen-render:1", "ffmpeg", "-loglevel", "error", "-y", "-ss", "4", "-i", f"/song/{work}/full.mp4", "-frames:v", "1",
           "-vf", "scale=-2:1080", "-q:v", "3", f"/song/{work}/small.jpg")
    return os.path.join(SONG, work)


def put_in_place(song, work):
    keep = os.path.join(SONG, "out", "cu", f"{song['id']}-{time.strftime('%m%d-%H%M%S')}")
    big = [(os.path.join(work, "bg.mp4"), os.path.join(SONG, song["bg"])), (os.path.join(work, "full.mp4"), os.path.join(SONG, song["full"]))]
    first = os.path.join(SONG, "out", "cu", f"{song['id']}-goc")
    if os.path.exists(first):                               # bản nền lớn dựng lại được và đĩa 232 sắp đầy: chỉ giữ bản gốc đầu tiên
        for new, target in big:
            os.replace(new, target)
    else:
        swap(big, first)
    swap([(os.path.join(work, "small.mp4"), os.path.join(SONG, song["small"] + ".mp4")),
          (os.path.join(work, "small.jpg"), os.path.join(SONG, song["small"] + ".jpg"))], keep)
    for ext in ("mp4", "json"):                             # studio_assets.py bỏ qua tệp đã có, nên cất bản cũ trước
        old = os.path.join(SONG, "out", "studio", f"{song['studio']}-studio.{ext}")
        if os.path.exists(old):
            os.replace(old, os.path.join(keep, os.path.basename(old)))
    with cpu_slot("bài hát (studio)"):
        subprocess.run([sys.executable, os.path.join(SONG, "code", "studio_assets.py"), song["studio"]], check=True, timeout=3600)


def once(go=lambda: True):
    verdicts = read(os.path.join(FILM, "soat.json"), {})
    state = read(STATE, {})
    for song in songs():
        good = passed(song["films"], os.path.join(FILM, "clips"), verdicts)
        if not enough(song["films"], good):
            continue
        h = hashlib.md5(json.dumps(good, sort_keys=True).encode())
        for key in ("config", "audio", "words"):
            if song[key]:
                h.update(md5(os.path.join(SONG, song[key])).encode())
        stamp = h.hexdigest()[:12]
        if not due(state.get(song["id"], {}), stamp, time.time()):
            continue
        if not go():
            return
        try:
            listen(good, state)
            print(time.strftime("%H:%M"), "dựng lại bài hát", song["id"], flush=True)
            put_in_place(song, render(song))
        except Exception as e:                              # một bài hỏng không chặn bài khác; lượt sau làm lại
            print(time.strftime("%H:%M"), "bài", song["id"], "chưa dựng được:", f"{type(e).__name__}: {e}"[:300], flush=True)
            continue
        state[song["id"]] = {"stamp": stamp, "at": int(time.time())}
        write(STATE, state)
        print(time.strftime("%H:%M"), "xong bài hát", song["id"], flush=True)


def install():
    log = os.path.join(HOME, "song", "auto-song.log")
    unit = os.path.join(HOME, ".config", "systemd", "user", "idiom-song.service")
    os.makedirs(os.path.dirname(unit), exist_ok=True)
    with open(unit, "w") as f:
        f.write(f"""[Unit]
Description=Tu dung lai bai hat English Idioms khi clip nen doi

[Service]
ExecStart=/usr/bin/python3 -u {os.path.abspath(__file__)}
Restart=on-failure
RestartSec=300
Nice=10
StandardOutput=append:{log}
StandardError=append:{log}

[Install]
WantedBy=default.target
""")
    subprocess.run(["systemctl", "--user", "daemon-reload"], check=True)
    subprocess.run(["systemctl", "--user", "enable", "--now", "idiom-song"], check=True)


def main():
    if sys.argv[1:] == ["install"]:
        return install()
    while True:
        try:
            once(lambda: toi_luot("english-idioms", "song"))
        except Exception as e:
            print(time.strftime("%H:%M"), "lượt này lỗi:", f"{type(e).__name__}: {e}"[:300], flush=True)
        time.sleep(EVERY)


if __name__ == "__main__":
    main()
