"""Worker nào đang chạy trên 232, cho bảng «Worker đang chạy» ở trang quản trị Tiến độ học liệu
(thầy 10/12/2026: «làm sao tôi biết worker nào đang chạy»). tien_do.py gắn danh sách này vào bảng gửi lên web.

«Đang bật» chưa phải «đang làm»: dịch vụ bật mà nhật ký lâu không ghi thêm thì ghi là rảnh.
"""
import datetime
import json
import os
import re
import subprocess
import time

import mon_dang_lam as mon

BUSY_SECONDS = 20 * 60
# (dịch vụ systemd, việc, tệp chạy, nhật ký tính từ thư mục nhà, có phân biệt đang làm / rảnh)
WORKERS = (
    ("idiom-film", "Làm ảnh và clip Book 1", "film/worker.py", "idiom-film/worker.log", True),
    ("idiom-books-film", "Vẽ ảnh phim Book 2–35", "film/worker.py", "idiom-film/books-film.log", True),
    ("idiom-viet-lai", "Viết kịch bản Book 2–35, lặp đến khi đủ", "film/viet_lai.py", "idiom-film/viet-lai.log", True),
    ("idiom-build", "Ráp video Book 1", "video/build.py", "idiom-film/build.log", True),
    ("idiom-book", "Dựng sách lật Book 1", "book/auto_book.py", "idiom-book/auto.log", True),
    ("idiom-the", "Dựng lại flashcard Book 1 khi chữ hoặc tranh đổi", "the/auto_cards.py", "idiom-film/the-auto.log", True),
    ("idiom-song", "Dựng lại bài hát Book 1 khi clip nền đổi", "song/auto_song.py", "song/auto-song.log", True),
    ("idiom-shorts", "Dựng video dọc Book 1 rồi gửi 224 đăng", "short/auto_shorts.py", "idiom-shorts/auto.log", True),
    ("idiom-status", "Báo trạng thái phim và 3D", "film/status232.py", "idiom-film/status.log", False),
    ("idiom-tien-do", "Gửi bảng tiến độ này lên web", "film/tien_do.py", None, False),
)


def state_of(active, written, now, works):
    """off = tắt; on = đang bật; busy = vừa ghi nhật ký; idle = bật mà lâu không ghi."""
    if not active:
        return "off"
    if not works:
        return "on"
    return "busy" if written is not None and now - written <= BUSY_SECONDS else "idle"


def last_line(text):
    lines = [x.strip() for x in text.splitlines() if x.strip()]
    if not lines:
        return ""
    line = re.sub(r"https?://\S+", "…", lines[-1])          # đường dẫn tải tệp có thể mang mã truy cập
    return line if len(line) <= 80 else line[:79] + "…"


def doing_of(text):
    """Thợ ảnh đang làm loại gì, đọc từ vài lệnh gửi/xong gần nhất: portraits = chân dung, frames = ảnh cảnh, clips.
    Trả (danh sách loại, số Book của chân dung gần nhất hoặc None)."""
    lines = [x for x in text.splitlines() if x.startswith(("gửi", "xong "))][-8:]
    kinds, book = set(), None
    for line in lines:
        face = re.search(r"\bnv_[a-z]+(?:_b(\d+))?\b", line)
        if face:
            kinds.add("portraits")
            book = int(face.group(1)) if face.group(1) else book
        elif re.search(r"\bbai\d+[a-z]-(?:den|F|T|P)\b", line):
            kinds.add("frames")
        elif re.search(r"\bbai\d+[a-z]-c\d\b", line):
            kinds.add("clips")
    return sorted(kinds), book


def tail(path, size=2000):
    with open(path, "rb") as f:
        f.seek(0, os.SEEK_END)
        f.seek(max(0, f.tell() - size))
        return f.read().decode("utf-8", "replace")


def read_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def idioms(home):
    """{mã phim: thành ngữ}: Book 1 từ lessons.py, Book 2–35 từ kịch bản ở code-b."""
    out = {}
    try:
        from lessons import LESSON_FILMS
        out.update({k: v["idiom"] for k, v in LESSON_FILMS.items()})
    except Exception as e:  # noqa: BLE001 — thiếu tên thì dòng trạng thái chỉ ghi vị trí
        print("không đọc được lessons.py:", e, flush=True)
    folder = os.path.join(home, "idiom-film", "code-b", "film", "books")
    for name in os.listdir(folder) if os.path.isdir(folder) else []:
        if re.fullmatch(r"b\d+\.json", name):
            out.update({k: v.get("idiom") for k, v in (read_json(os.path.join(folder, name)).get("films") or {}).items()})
    return out


def add_steps(rows, call, home=None, now=None, idiom_of=None, started=None):
    """Gắn vào mỗi dòng worker mục «steps»: đang làm đúng món gì, ở đâu (mon_dang_lam). call: gọi API Vidgen."""
    home = home or os.path.expanduser("~")
    now = time.time() if now is None else now
    idiom_of = idiom_of or idioms(home).get
    started = started or started_at
    by_name = {r["name"]: r for r in rows if r["state"] != "off"}

    def log(rel, size=8000):
        path = os.path.join(home, rel)
        if not os.path.exists(path):
            return "", False
        return tail(path, size), now - os.path.getmtime(path) <= BUSY_SECONDS

    def day(rel):
        path = os.path.join(home, rel)
        return mon.vn_day(os.path.getmtime(path)) if os.path.exists(path) else ""

    def seen(name, rel):
        """Bằng chứng máy còn sống: dịch vụ bật từ lúc nào, nhật ký ghi lần cuối lúc nào."""
        path = os.path.join(home, rel)
        return {"since": started(name), "at": os.path.getmtime(path) if os.path.exists(path) else None}

    def put(name, steps):
        if name in by_name:
            by_name[name].setdefault("steps", {}).update(steps)

    put("idiom-shorts", {"shorts": mon.shorts(*log("idiom-shorts/auto.log"), idiom_of, seen=seen("idiom-shorts", "idiom-shorts/auto.log"))})
    put("idiom-book", {"flipbook": mon.flipbook(*log("idiom-book/auto.log"), seen=seen("idiom-book", "idiom-book/auto.log"))})
    put("idiom-build", {"assemble": mon.assemble(*log("idiom-film/build.log"), seen=seen("idiom-build", "idiom-film/build.log"))})
    put("idiom-song", {"song": mon.song(log("song/auto-song.log")[0], day("song/auto-song.log"), seen=seen("idiom-song", "song/auto-song.log"))})
    put("idiom-the", {"cards": mon.cards(log("idiom-film/the-auto.log")[0], day("idiom-film/the-auto.log"), seen=seen("idiom-the", "idiom-film/the-auto.log"))})
    try:
        pictures = {r["id"]: r for r in (call("GET", "/images") or {}).get("items") or []}
        running = (call("GET", "/jobs?state=running&limit=200") or {}).get("jobs") or []
        paused = (call("GET", "/jobs?state=paused&limit=1000") or {}).get("jobs") or []
    except Exception as e:  # noqa: BLE001 — Vidgen chập chờn: trang ghi «chưa biết món nào», lượt sau báo lại
        print("chưa hỏi được Vidgen đang làm gì:", f"{type(e).__name__}: {e}"[:200], flush=True)
        return rows
    for name, out in (("idiom-film", "out"), ("idiom-books-film", "out-b")):
        made = read_json(os.path.join(home, "idiom-film", out, "film.json"))
        flying = [(mon.item(k, idiom_of), v["img"]) for k, v in made.items() if isinstance(v, dict) and v.get("img") and not v.get("file")]
        put(name, mon.images([(it, img) for it, img in flying if it], pictures))
    keys = [(j.get("params") or {}).get("key") or "" for j in running if j.get("kind") in ("idiom-film", "idiom-film-b")]
    verdicts = read_json(os.path.join(home, "idiom-film", "out", "soat.json"))
    review = {k: "; ".join(v.get("problems") or []) for k, v in verdicts.items() if isinstance(v, dict) and v.get("review")}
    held = "thầy chọn đợi vẽ tranh xong rồi mới quay clip cử động mới" if os.path.exists(os.path.join(home, "idiom-film", "giu-clip-chan-dung")) else ""
    video = mon.videos(keys, {j.get("kind") for j in paused}, log("idiom-film/worker.log")[0], idiom_of, review, log("idiom-film/books-film.log")[0], held)
    put("idiom-film", {k: v for k, v in video.items() if k == "clips"})
    put("idiom-books-film", {k: v for k, v in video.items() if k == "live"})
    return rows


def started_at(name):
    """Lúc dịch vụ systemd (người dùng) bật gần nhất, tính bằng giây; không đọc được thì None. systemd ghi «Sat 2026-12-12 02:04:26 UTC»."""
    try:
        text = subprocess.run(["systemctl", "--user", "show", name, "-p", "ActiveEnterTimestamp", "--value"], capture_output=True, text=True, timeout=30).stdout.strip()
        parts = text.split()
        if len(parts) != 4 or parts[3] != "UTC":
            return None          # múi giờ khác thì không đoán
        return datetime.datetime.strptime(f"{parts[1]} {parts[2]}", "%Y-%m-%d %H:%M:%S").replace(tzinfo=datetime.timezone.utc).timestamp()
    except (OSError, subprocess.SubprocessError, ValueError):
        return None


def is_active(name):
    try:
        return subprocess.run(["systemctl", "--user", "is-active", name], capture_output=True, text=True, timeout=30).stdout.strip() == "active"
    except (OSError, subprocess.SubprocessError):
        return False


def collect(now=None, active=is_active, home=None):
    now = time.time() if now is None else now
    home = home or os.path.expanduser("~")
    rows = []
    for name, job, file, log, works in WORKERS:
        path = os.path.join(home, log) if log else None
        written = os.path.getmtime(path) if path and os.path.exists(path) else None
        row = {"name": name, "host": "232", "job": job, "file": file, "state": state_of(active(name), written, now, works)}
        if name == "idiom-viet-lai":                      # dừng thì phải nói vì sao
            why = os.path.join(home, "idiom-film", "viet-lai-ly-do.txt")
            if os.path.exists(why):
                text = tail(why).strip()
                if text:
                    row["why"] = text[:220]
        if written is not None:
            row["at"] = datetime.datetime.fromtimestamp(written, datetime.timezone.utc).isoformat(timespec="seconds")
            text = tail(path)
            row["last"] = last_line(text)
            if file == "film/worker.py":
                kinds, book = doing_of(text)
                row["doing"] = kinds
                if book:
                    row["book"] = book
            if row["state"] == "off" and row["last"].startswith(("HẾT", "XONG")):
                row["state"] = "done"                     # chạy hết việc rồi tự thoát, không phải bị tắt
        rows.append(row)
    return rows
