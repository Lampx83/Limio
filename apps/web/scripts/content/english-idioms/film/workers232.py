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
    ("idiom-books-gen", "Viết kịch bản Book 2–35", "film/books_loop.py", "idiom-film/books-gen.log", True),
    ("idiom-build", "Giữ giọng nhân vật, ráp video Book 1", "video/build.py", "idiom-film/build.log", True),
    ("idiom-book", "Dựng sách lật Book 1", "book/auto_book.py", "idiom-book/auto.log", True),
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
        if written is not None:
            row["at"] = datetime.datetime.fromtimestamp(written, datetime.timezone.utc).isoformat(timespec="seconds")
            row["last"] = last_line(tail(path))
            if row["state"] == "off" and row["last"].startswith(("HẾT", "XONG")):
                row["state"] = "done"                     # chạy hết việc rồi tự thoát, không phải bị tắt
        rows.append(row)
    return rows
