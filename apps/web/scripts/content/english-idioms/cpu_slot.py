#!/usr/bin/env python3
"""Giới hạn việc nặng CPU chạy cùng lúc trên 232 (thầy Lâm duyệt 12/12/2026, khi cho nhiều giáo trình chạy song song).

Tối đa SLOTS tiến trình nặng (ffmpeg, Whisper, dựng sách lật/PDF) cùng lúc trên cả máy, mỗi tiến trình tối đa THREADS luồng.
Mỗi ngăn là một tệp khoá `flock` dưới ~/.cache/limio-cpu: tiến trình chết thì hệ điều hành tự nhả ngăn, không bao giờ kẹt khoá.
Không đặt khoá cho việc GPU (qua hàng đợi Vidgen) và không dùng ở 224 (224 chỉ nhập bài lên web và cron, xem docs/van-hanh/tien-do-hoc-lieu.md).

  from cpu_slot import cpu_slot, THREADS
  with cpu_slot("ffmpeg"):
      subprocess.run([...])

Vào lồng nhau trong cùng một tiến trình thì dùng chung ngăn đã giữ (không tự chặn mình). Chỉnh bằng biến môi trường
LIMIO_CPU_SLOTS, LIMIO_CPU_THREADS, LIMIO_CPU_DIR.
"""
import contextlib, fcntl, os, threading, time

SLOTS = int(os.environ.get("LIMIO_CPU_SLOTS", "4"))
THREADS = int(os.environ.get("LIMIO_CPU_THREADS", "8"))
DIR = os.environ.get("LIMIO_CPU_DIR", os.path.expanduser("~/.cache/limio-cpu"))
POLL = 2.0
_local = threading.local()


def _try(i):
    fd = os.open(os.path.join(DIR, f"ngan{i}.lock"), os.O_CREAT | os.O_RDWR, 0o666)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return fd
    except OSError:
        os.close(fd)
        return None


def _take(what, log):
    os.makedirs(DIR, exist_ok=True)
    began, said = time.time(), 0
    while True:
        for i in range(SLOTS):
            fd = _try(i)
            if fd is not None:
                if said:
                    log(time.strftime("%H:%M"), f"có ngăn CPU {i + 1}/{SLOTS} cho {what} sau {int(time.time() - began)} giây chờ")
                return fd
        if time.time() - began >= said * 60 + 30:     # sau 30 giây báo một lần, rồi mỗi phút
            log(time.strftime("%H:%M"), f"chờ ngăn CPU cho {what}: cả {SLOTS} ngăn đang bận")
            said += 1
        time.sleep(POLL)


@contextlib.contextmanager
def cpu_slot(what="", log=lambda *a: print(*a, flush=True)):
    if getattr(_local, "fd", None) is not None:
        yield
        return
    fd = _take(what, log)
    _local.fd = fd
    try:
        yield
    finally:
        _local.fd = None
        os.close(fd)                                   # đóng thì khoá nhả


def heavy(command):
    """Lệnh có phải việc nặng CPU không: ffmpeg, hoặc docker run/exec (Whisper, Chrome, dựng sách)."""
    c = [str(x) for x in command]
    return bool(c) and (os.path.basename(c[0]) == "ffmpeg" or (os.path.basename(c[0]) == "docker" and len(c) > 1 and c[1] in ("run", "exec")))
