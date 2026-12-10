"""Worker nào đang chạy trên 232, cho bảng «Worker đang chạy» ở trang quản trị Tiến độ học liệu
(thầy 10/12/2026: «làm sao tôi biết worker nào đang chạy»). tien_do.py gắn danh sách này vào bảng gửi lên web.

«Đang bật» chưa phải «đang làm»: dịch vụ bật mà nhật ký lâu không ghi thêm thì ghi là rảnh.
"""
import datetime
import os
import re
import subprocess
import time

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


def tail(path):
    with open(path, "rb") as f:
        f.seek(0, os.SEEK_END)
        f.seek(max(0, f.tell() - 2000))
        return f.read().decode("utf-8", "replace")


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
