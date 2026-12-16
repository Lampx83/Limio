"""Viết lại kịch bản Book 2–35 bằng dàn mới (2–3 con vật), trang phục mỗi người một màu và luật mới (10/12/2026). Chạy trên 232:

    python3 viet_lai.py install             # cài thành dịch vụ idiom-viet-lai: chạy nền, chết thì tự bật lại, tắt máy bật lại vẫn chạy
    python3 viet_lai.py chuan-bi [Book …]   # cất bản cũ vào ~/idiom-film/giu-lai-1012/books-cu, chia dàn và trang phục mới
    python3 viet_lai.py viet [Book …]       # soạn phim, 8 Book một lúc; viết lại phim trượt luật mãi đến khi đủ, không bỏ cuộc
                                            # (thầy 10/12/2026); đang trượt vì gì thì ghi ở ~/idiom-film/viet-lai-ly-do.txt
"""
import json
import os
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import book_fix
import book_gen
import book_plan

BOOKS = range(2, 36)
KEEP = os.path.expanduser("~/idiom-film/giu-lai-1012/books-cu")
VERSION = 2
REASON = os.path.expanduser("~/idiom-film/viet-lai-ly-do.txt")
LONGEST_NAP = 900     # vòng không thêm được phim nào thì nghỉ lâu dần trước vòng sau, nhiều nhất 15 phút


def path_of(book):
    return os.path.join(book_gen.OUT, f"b{book:02d}.json")


def prepare(book):
    path = path_of(book)
    old = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    if old.get("v") == VERSION:
        return
    os.makedirs(KEEP, exist_ok=True)
    if old and not os.path.exists(os.path.join(KEEP, os.path.basename(path))):
        shutil.copy(path, os.path.join(KEEP, os.path.basename(path)))
    cast = book_plan.cast_for(book)
    data = dict(v=VERSION, book=book, name=old.get("name", ""), cast=cast, outfits=book_gen.make_outfits(book, cast), films={}, failed={})
    json.dump(data, open(path + ".tmp", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    os.replace(path + ".tmp", path)
    print("dàn mới Book", book, " ".join(cast), flush=True)


def read_book(book):
    try:
        with open(path_of(book), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def write(book):
    before = read_book(book)
    if before and not before.get("failed") and len(before.get("films", {})) + len(before.get("held", {})) >= 30:
        return                                  # Book đủ rồi
    try:
        data = book_gen.build_book(book)
        print(f"Book {book} xong: {len(data['films'])} phim, hỏng {len(data.get('failed', {}))}, chờ quyết {len(data.get('held', {}))}", flush=True)
        if len(data["films"]) > len(before.get("films", {})):
            subprocess.run(["systemctl", "--user", "restart", "idiom-books-film"], check=False)     # máy vẽ nhận kịch bản mới
    except Exception as e:                      # một Book hỏng không chặn các Book khác
        print(f"Book {book} LỖI: {e!r}", flush=True)


def tally(which):
    """(số phim đã đạt, {mã phim trượt: [lỗi]}) của các Book."""
    done, failed = 0, {}
    for book in which:
        data = read_book(book)
        done += len(data.get("films", {}))
        failed.update(data.get("failed", {}))
    return done, failed


def write_round(which):
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(write, which))


def report(why):
    with open(REASON, "w", encoding="utf-8") as f:
        f.write(why + "\n")


def write_until_done(which, one_round=write_round, count=tally, sleep=time.sleep, tell=report):
    """Viết lại cho đến khi không còn phim trượt. Vòng không tiến thì nghỉ lâu dần rồi làm tiếp, không bao giờ bỏ."""
    done, _ = count(which)
    quiet = 0
    while True:
        one_round(which)
        now, failed = count(which)
        if not failed:
            tell("")
            return
        quiet = 0 if now > done else quiet + 1
        done = now
        tell(f"đang viết lại: {book_fix.summary(failed)}")
        print(f"còn {len(failed)} kịch bản trượt, viết tiếp", flush=True)
        sleep(min(quiet * 60, LONGEST_NAP))


def unit(here, home):
    log = f"{home}/idiom-film/viet-lai.log"
    return f"""[Unit]
Description=Viet kich ban phim Book 2-35 English Idioms den khi xong

[Service]
WorkingDirectory={here}
ExecStart=/usr/bin/python3 -u {here}/viet_lai.py viet
Restart=on-failure
RestartSec=120
StandardOutput=append:{log}
StandardError=append:{log}

[Install]
WantedBy=default.target
"""


def install():
    home = os.path.expanduser("~")
    path = os.path.join(home, ".config", "systemd", "user", "idiom-viet-lai.service")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        f.write(unit(os.path.dirname(os.path.abspath(__file__)), home))
    subprocess.run(["systemctl", "--user", "daemon-reload"], check=True)
    subprocess.run(["systemctl", "--user", "disable", "--now", "idiom-books-gen"], check=False)     # máy viết cũ, kẻo hai máy ghi cùng tệp
    subprocess.run(["systemctl", "--user", "enable", "idiom-viet-lai"], check=True)
    subprocess.run(["systemctl", "--user", "restart", "idiom-viet-lai"], check=True)


if __name__ == "__main__":
    if sys.argv[1] == "install":
        sys.exit(install())
    job, which = sys.argv[1], [int(x) for x in sys.argv[2:]] or list(BOOKS)
    if job == "chuan-bi":
        with ThreadPoolExecutor(8) as pool:
            list(pool.map(prepare, which))
    else:
        write_until_done(which)
    print("HẾT", job, flush=True)
