"""Chạy mãi trên 232 (dịch vụ idiom-songs-all): làm bài hát cho mọi Lesson English Idioms Book 2–35 (Lesson 6–175, 170 bài).

Mỗi bài: Qwen viết lời quanh sáu thành ngữ của Lesson → Vidgen /songs sinh nhạc (nhiều bản) → gióng lời bằng Whisper →
bản nào hát ĐỦ sáu thành ngữ thì dùng. Ra đúng khuôn của bài Book 1 (in/lessons/book<B>-l<j>.{txt,json,mp3},
out/lessons/book<B>-l<j>.words.json) để auto_song.py dựng video từ clip phim khi clip đủ.

    python3 make_songs.py            # vòng lặp
    python3 make_songs.py install    # cài và bật dịch vụ
    python3 make_songs.py thu 6      # thử một Lesson rồi dừng khi bài đó xong

Máy không bỏ cuộc: bài chưa ra bản hát đủ thì viết lại lời rồi thử tiếp; ghi chú lý do ở state.json.
Nhạc xếp hàng chung của Vidgen nên nhường GPU theo thứ tự hàng đợi, không giữ hay dừng máy khác.
Bản không đạt giữ nguyên trong Vidgen (không xoá).
"""
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.expanduser("~")
SONG = os.path.join(HOME, "song")
FILM = os.path.join(HOME, "idiom-film")
AUTO = os.path.join(SONG, "auto-all")
STATE = os.path.join(AUTO, "state.json")
SYLLABUS = os.path.join(HOME, "idiom-nguon", "code", "syllabus", "syllabus.json")
BOOKS = os.path.join(FILM, "code-b", "film", "books")
for _p in (HERE, os.path.join(FILM, "code-b", "film"), os.path.join(FILM, "code", "media")):
    if os.path.isdir(_p):
        sys.path.insert(0, _p)
import lyrics_lib as L  # noqa: E402

LESSONS = list(range(6, 176))                   # Book 2–35; Book 36 «Extra» chưa nằm trong kế hoạch bài hát
MAX_WAITING = 3                                 # Vidgen cho tối đa 3 bài chờ sinh cùng lúc mỗi tài khoản (HTTP 400 «tối đa 3»)
LYRICS_REST = 1800                              # lời Qwen viết chưa qua luật: nghỉ nửa giờ rồi viết lại, không dồn Qwen
PER_ROUND = 6                                   # bản nhạc mỗi lượt lời; hết mà chưa đủ thì viết lời mới
SECONDS = (120, 120, 150)                       # 180 giây thừa chỗ nên máy lặp điệp khúc và bỏ câu (kinh nghiệm Lesson 4, bản v8)
EVERY = 90
NOTE = "Warm children's song, clear slow female vocal, every word distinct. Sing EVERY lyric line once, in order, word for word; skip nothing. Short intro."
IMAGE = "vidgen-lesson:2"


def read(path, empty):
    if not os.path.exists(path):
        return empty
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def write(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(path + ".tmp", path)


def say(*a):
    print(time.strftime("%m-%d %H:%M"), *a, flush=True)


def lesson_data(n):
    """(Lesson trong đề cương, [phim của từng thành ngữ hoặc None])."""
    lesson = read(SYLLABUS, {})["lessons"][n - 1]
    book = L.book_of(n)[0]
    films = read(os.path.join(BOOKS, f"b{book:02d}.json"), {}).get("films", {})
    return lesson, [films.get(L.film_code(n, k)) for k in range(len(lesson["idioms"]))]


def write_lyrics(n, chat=None, trouble=()):
    """Hỏi Qwen đến khi lời qua luật (tối đa 6 lượt, mỗi lượt kèm lỗi của lượt trước). Trả (tiêu đề, cụm hát, lời) hoặc None."""
    if chat is None:
        from book_gen import chat
    lesson, films = lesson_data(n)
    hints = {i["i"]: ((f or {}).get("hl") or "") for i, f in zip(lesson["idioms"], films)}
    ask = L.prompt(lesson, L.first_names(films), hints, trouble)
    problems = []
    for _ in range(6):
        extra = "\n\nYour last answer had these problems, fix all of them:\n- " + "\n- ".join(problems[:8]) if problems else ""
        parsed = L.parse_answer(chat(ask + extra, temperature=0.8, max_tokens=1500))
        if not parsed:
            problems = ["answer exactly in the shape asked: TITLE, SUNG, then the six labelled sections"]
            continue
        problems = L.lyric_problems(lesson, *parsed)
        if not problems:
            return parsed
    say(f"Lesson {n}: lời chưa qua luật sau 6 lượt:", "; ".join(problems[:3]))
    return None


def align(sid, variant):
    """Gióng lời bản `variant` của bài `sid` bằng Whisper (ảnh vidgen-lesson:2, không mạng). Trả {heard, quality…}."""
    out = f"out/lessons/{sid}.{variant}.words.json"
    subprocess.run(["docker", "run", "--rm", "--network", "none", "--user", f"{os.getuid()}:{os.getgid()}", "-e", "HOME=/tmp", "-e", "HF_HUB_OFFLINE=1",
                    "-v", f"{SONG}:/song", "-v", f"{HOME}/vidgen-render/voiceclone/hf:/hf:ro", "--entrypoint", "python3", IMAGE,
                    "/song/code/align.py", f"/song/in/lessons/{sid}.{variant}.mp3", f"/song/in/lessons/{sid}.txt", "/song/" + out],
                   check=True, timeout=1800, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return read(os.path.join(SONG, out), {})


def submit(call, entry, variant):
    lyrics = open(os.path.join(SONG, "in", "lessons", entry["id"] + ".txt"), encoding="utf-8").read()
    body = {"style": "thieu-nhi", "mode": "hat", "language": "en", "voice": "nu", "seconds": SECONDS[len(entry["variants"]) % 3], "bpm": 80, "note": NOTE,
            "title": f"{entry['id']} {entry['title']} ({variant})", "lyrics": lyrics}
    try:
        return call("POST", "/songs", body)["item"]["id"]
    except urllib.error.HTTPError as e:
        if e.code == 400:                                  # đang đủ bài chờ sinh: lượt sau gửi tiếp
            return None
        raise


def adopt(entry, variant):
    """Bản `variant` hát đủ: thành bản chính của bài (mp3 và mốc chữ đúng tên auto_song.py đọc)."""
    sid = entry["id"]
    shutil.copy(os.path.join(SONG, "in", "lessons", f"{sid}.{variant}.mp3"), os.path.join(SONG, "in", "lessons", f"{sid}.mp3"))
    shutil.copy(os.path.join(SONG, "out", "lessons", f"{sid}.{variant}.words.json"), os.path.join(SONG, "out", "lessons", f"{sid}.words.json"))


def start_lyrics(n, state, chat=None):
    entry = state.setdefault(str(n), {"id": L.song_id(n), "rounds": 0})
    got = write_lyrics(n, chat, entry.get("trouble") or ())
    if not got:
        entry["note"], entry["retry_at"] = "Qwen chưa viết được lời qua luật; viết lại sau nửa giờ", int(time.time()) + LYRICS_REST
        return False
    title, sung, lyrics = got
    lesson, _ = lesson_data(n)
    base = os.path.join(SONG, "in", "lessons")
    os.makedirs(base, exist_ok=True)
    with open(os.path.join(base, entry["id"] + ".txt"), "w", encoding="utf-8") as f:
        f.write(lyrics)
    write(os.path.join(base, entry["id"] + ".json"), L.config(lesson, n, title, sung, [L.film_code(n, k) for k in range(len(lesson["idioms"]))]))
    entry.update(title=title, sung=sung, rounds=entry["rounds"] + 1, variants={}, note="đã viết lời, chờ sinh nhạc")
    return True


GIVE_UP_AFTER = 3                                       # bản đã gióng mà vẫn cùng thiếu một cụm thì thôi, đổi lời


def common_missing(variants):
    """Cụm thiếu ở MỌI bản đã gióng của lời này (sau GIVE_UP_AFTER bản); rỗng nếu chưa đủ bản hoặc mỗi bản thiếu một kiểu."""
    checked = [v for v in variants.values() if v.get("checked")]
    if len(checked) < GIVE_UP_AFTER:
        return []
    common = set(checked[0].get("missing") or [])
    for v in checked[1:]:
        common &= set(v.get("missing") or [])
    return sorted(c for c in common if not c.startswith("(Vidgen"))


def check_variants(call, entry, songs):
    """Nhận bản nhạc đã xong, gióng lời; bản đủ sáu thành ngữ thì nhận làm bản chính."""
    for variant, v in sorted(entry["variants"].items()):
        if v.get("checked"):
            continue
        item = songs.get(v["sid"], {})
        if item.get("state") in ("failed", "error"):
            v["checked"], v["missing"] = True, [f"(Vidgen báo lỗi: {item.get('error', '')})"]
            continue
        if item.get("state") != "done":
            continue
        path = os.path.join(SONG, "in", "lessons", f"{entry['id']}.{variant}.mp3")
        if not os.path.exists(path):
            with open(path, "wb") as f:
                f.write(call("GET", f"/songs/{v['sid']}/file", raw=True))
        heard = align(entry["id"], variant).get("heard", "")
        v["checked"], v["missing"] = True, L.missing(entry["sung"], heard)
        say(f"{entry['id']} bản {variant}: thiếu {v['missing'] or 'không'}")
        if not v["missing"]:
            adopt(entry, variant)
            entry.update(done=True, note=f"bản {variant} hát đủ", at=int(time.time()))
            return


def step(call, state, chat=None):
    """Một lượt qua các bài: nhận nhạc xong, gióng lời, nhận bài đạt; bài nào thiếu việc thì viết lời hoặc gửi thêm nhạc."""
    songs = {i["id"]: i for i in call("GET", "/songs")["items"]}
    waiting = sum(1 for e in state.values() for v in e.get("variants", {}).values() if not v.get("checked") and songs.get(v["sid"], {}).get("state") not in ("done", "failed", "error"))
    for n in LESSONS:
        entry = state.get(str(n))
        if entry and entry.get("done"):
            continue
        if not entry or "variants" not in entry:
            if waiting >= MAX_WAITING:
                break
            if entry and entry.get("retry_at", 0) > time.time():
                continue
            if not start_lyrics(n, state, chat):
                write(STATE, state)
                continue
            entry = state[str(n)]
            say(f"Lesson {n} ({entry['id']}): lời «{entry['title']}» vòng {entry['rounds']}")
        check_variants(call, entry, songs)
        write(STATE, state)
        if entry.get("done"):
            continue
        variants = entry["variants"]
        open_ = sum(1 for v in variants.values() if not v.get("checked"))
        stuck = common_missing(variants)
        if open_ == 0 and (len(variants) >= PER_ROUND or stuck):
            entry.pop("variants")                           # hết lượt lời này mà chưa đủ: viết lời mới ở lượt sau
            entry["trouble"] = stuck                        # cụm nhạc không hát rõ ở mọi bản: lời mới đặt chúng đầu dòng
            entry["note"] = f"{len(variants)} bản chưa hát đủ, viết lời mới"
            write(STATE, state)
            continue
        while len(variants) < PER_ROUND and open_ < 2 and waiting < MAX_WAITING:
            variant = f"r{entry['rounds']}{'abcdefghijklmnop'[len(variants)]}"      # tên có số lượt lời: lời mới không đụng tệp nhạc của lời cũ
            sid = submit(call, entry, variant)
            if not sid:
                return sum(1 for e in state.values() if e.get("done"))
            variants[variant] = {"sid": sid, "at": int(time.time())}
            open_ += 1
            waiting += 1
            say(f"{entry['id']} gửi nhạc bản {variant}")
            write(STATE, state)
    return sum(1 for e in state.values() if e.get("done"))


def install():
    log = os.path.join(SONG, "auto-all.log")
    unit = os.path.join(HOME, ".config", "systemd", "user", "idiom-songs-all.service")
    os.makedirs(os.path.dirname(unit), exist_ok=True)
    with open(unit, "w") as f:
        f.write(f"""[Unit]
Description=Lam bai hat Lesson English Idioms Book 2-35 (loi, nhac, gioi loi)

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
    subprocess.run(["systemctl", "--user", "enable", "--now", "idiom-songs-all"], check=True)


def main():
    global LESSONS
    if sys.argv[1:] == ["install"]:
        return install()
    from vidgen import call
    one = sys.argv[1:2] == ["thu"]
    if one:
        LESSONS = [int(sys.argv[2])]
    while True:
        try:
            state = read(STATE, {})
            done = step(call, state)
            write(STATE, state)
            say(f"{done}/170 bài đã có bản hát đủ")
            if one and done:
                return
        except Exception as e:
            say("lượt này lỗi:", f"{type(e).__name__}: {e}"[:300])
        time.sleep(EVERY)


if __name__ == "__main__":
    main()
