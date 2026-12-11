#!/usr/bin/env python3
"""Máy làm học liệu hỏi trước khi nhận việc mới: admin đang cho làm giáo trình nào (mỗi lúc một giáo trình).

Chọn ở trang quản trị «Học liệu». Giáo trình nào cũng dùng được tệp này:
  Python   from toi_luot import toi_luot ; if toi_luot("hsk"): ...
  shell    python3 toi_luot.py hsk || exit 0
Không hỏi được web thì theo lần hỏi được gần nhất; chưa hỏi được lần nào thì coi là English Idioms.
"""
import json, os, sys, time, urllib.request

# trong docker trên 224 · từ 232 và từ 224 ngoài docker · dự phòng. Đặt LIMIO_DANG_LAM_URL để hỏi chỗ khác.
HOSTS = ["http://web:3000", "http://10.2.13.55:8004", "https://limio.vn"]
CACHE = os.path.expanduser("~/.cache/limio-dang-lam")
DEFAULT = "english-idioms"
_said = {}


def ask(url):
    with urllib.request.urlopen(url, timeout=10) as r:
        return json.load(r)["course"]


def dang_lam():
    """Mã giáo trình máy được làm lúc này."""
    own = os.environ.get("LIMIO_DANG_LAM_URL")
    for url in [own] if own else [h + "/api/ops/dang-lam" for h in HOSTS]:
        try:
            course = ask(url)
        except Exception:
            continue
        try:
            os.makedirs(os.path.dirname(CACHE), exist_ok=True)
            with open(CACHE, "w") as f:
                f.write(course)
        except OSError:
            pass
        return course
    try:
        with open(CACHE) as f:
            return f.read().strip() or DEFAULT
    except OSError:
        return DEFAULT


def toi_luot(course=DEFAULT):
    """True nếu tới lượt giáo trình này. Chỉ ghi nhật ký lúc đổi trạng thái."""
    now = dang_lam()
    mine = now == course
    if _said.get(course, True) != mine:
        print(time.strftime("%H:%M"), "tới lượt lại, làm tiếp" if mine else f"tạm nghỉ: admin đang cho máy làm {now}", flush=True)
    _said[course] = mine
    return mine


if __name__ == "__main__":
    sys.exit(0 if toi_luot(sys.argv[1] if len(sys.argv) > 1 else DEFAULT) else 1)
