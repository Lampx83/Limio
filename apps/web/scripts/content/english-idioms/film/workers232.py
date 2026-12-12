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


def hold_reason(home, stuck=()):
    """Vì sao clip chân dung cử động đang bị giữ: đọc đúng lời ghi trong tệp giữ (người tạo tệp là người biết), kèm Book 1 còn mấy cảnh
    và khung nào đang chờ người xem. Không có tệp thì trả chuỗi rỗng; tệp để trống thì nói thẳng là không ghi lý do, không bịa."""
    path = os.path.join(home, "idiom-film", "giu-clip-chan-dung")
    if not os.path.exists(path):
        return ""
    lines = tail(path, 400).strip().splitlines()
    text = re.sub(r"^\d{1,2}/\d{1,2}(?:/\d{4})?:\s*", "", lines[0].strip()) if lines else ""
    text = re.sub(r";?\s*\S*\.py tự bỏ khi xong\.?$", "", text).strip(" .;") or "tệp giữ không ghi lý do"
    left = ""
    try:
        m = re.search(r"còn (\d+) cảnh", tail(os.path.join(home, "idiom-film", "chup-tong", "vong-b1.log"), 400).strip().splitlines()[-1])
        left = f"Book 1 còn {m[1]} cảnh chưa quay xong" if m else ""
    except (OSError, IndexError):
        pass
    after = f"đang kẹt vì khung {', '.join(k for k, _ in stuck)} chờ người xem" if stuck else "xong Book 1 thì tự chạy tiếp"
    return "; ".join(x for x in (text, left, after) if x)


def book1_stuck(verdicts):
    """Khung đầu cảnh của Book 1 đã hết lượt vẽ lại mà máy soát vẫn loại: [(mã, lỗi)]. Chỉ người xem mới gỡ được."""
    out = []
    for key, v in sorted(verdicts.items()):
        if isinstance(v, dict) and v.get("review") and re.fullmatch(r"bai6\d\d[a-z]-(?:den|F|T|P)", key):
            out.append((key, "; ".join(v.get("problems") or []) or "máy soát không ghi lỗi"))
    return out


def portraits_left(home):
    """Số Book (2–35) còn thiếu ít nhất một chân dung trong dàn nhân vật. None nếu chưa đọc được."""
    folder = os.path.join(home, "idiom-film", "code-b", "film", "books")
    have_dir = os.path.join(home, "idiom-film", "out-b", "bo-nhan-vat")
    if not os.path.isdir(folder) or not os.path.isdir(have_dir):
        return None
    have, left = set(os.listdir(have_dir)), 0
    for name in os.listdir(folder):
        m = re.fullmatch(r"b(\d+)\.json", name)
        if m and any(f"{c}_b{m[1]}.png" not in have for c in read_json(os.path.join(folder, name)).get("cast") or []):
            left += 1
    return left


def add_steps(rows, call, home=None, now=None, idiom_of=None):
    """Gắn vào mỗi dòng worker mục «steps»: đang làm đúng món gì, ở đâu (mon_dang_lam). call: gọi API Vidgen."""
    home = home or os.path.expanduser("~")
    now = time.time() if now is None else now
    idiom_of = idiom_of or idioms(home).get
    by_name = {r["name"]: r for r in rows if r["state"] != "off"}

    def log(rel, size=8000):
        path = os.path.join(home, rel)
        if not os.path.exists(path):
            return "", False
        return tail(path, size), now - os.path.getmtime(path) <= BUSY_SECONDS

    def put(name, steps):
        if name in by_name:
            by_name[name].setdefault("steps", {}).update(steps)

    put("idiom-shorts", {"shorts": mon.shorts(*log("idiom-shorts/auto.log"), idiom_of)})
    put("idiom-book", {"flipbook": mon.flipbook(*log("idiom-book/auto.log"))})
    put("idiom-build", {"assemble": mon.assemble(*log("idiom-film/build.log"))})
    put("idiom-song", {"song": mon.song(log("song/auto-song.log")[0])})
    put("idiom-the", {"cards": mon.cards(log("idiom-film/the-auto.log")[0])})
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
    stuck = book1_stuck(verdicts)
    video = mon.videos(keys, {j.get("kind") for j in paused}, log("idiom-film/worker.log")[0], idiom_of, review, log("idiom-film/books-film.log")[0],
                       hold_reason(home, stuck), stuck)
    put("idiom-film", {k: v for k, v in video.items() if k == "clips"})
    put("idiom-books-film", {k: v for k, v in video.items() if k == "live"})
    books = by_name.get("idiom-books-film")
    if books:                                                  # chân dung thành bước riêng thay vì để trang đoán
        step = mon.portraits(portraits_left(home), (books.get("steps") or {}).get("portraits"), books.get("doing") or [], books["state"])
        if step:
            put("idiom-books-film", {"portraits": step})
    return rows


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
