#!/usr/bin/env python3
"""Máy làm học liệu hỏi trước khi nhận việc mới: admin đang cho làm giáo trình nào, tích những món nào.

Chọn ở trang quản trị «Học liệu». Mỗi lúc một giáo trình, và chỉ làm món được tích. Giáo trình nào cũng dùng được tệp này:
  Python   from toi_luot import toi_luot ; if toi_luot("hsk", "pictures"): ...
  shell    python3 toi_luot.py hsk pictures || exit 0
Mã món là khoá trong apps/web/src/lib/courseItems.ts (pictures, audio, film, live, song, shorts, cards, flipbook…).
Không hỏi được web thì theo lần hỏi được gần nhất; chưa hỏi được lần nào thì coi là English Idioms, món nào cũng được.
"""
import json, os, sys, time, urllib.request

# trong docker trên 224 · từ 232 và từ 224 ngoài docker · dự phòng. Đặt LIMIO_DANG_LAM_URL để hỏi chỗ khác.
HOSTS = ["http://web:3000", "http://10.2.13.55:8004", "https://limio.vn"]
CACHE = os.path.expanduser("~/.cache/limio-dang-lam")
DEFAULT = "english-idioms"
_said = {}


def ask(url):
    with urllib.request.urlopen(url, timeout=10) as r:
        answer = json.load(r)
    return {"course": answer["course"], "items": answer.get("items")}


def dang_lam():
    """{"course": giáo trình máy được làm, "items": món được tích, hoặc None nếu web chưa có bảng tích}."""
    own = os.environ.get("LIMIO_DANG_LAM_URL")
    for url in [own] if own else [h + "/api/ops/dang-lam" for h in HOSTS]:
        try:
            answer = ask(url)
        except Exception:
            continue
        try:
            os.makedirs(os.path.dirname(CACHE), exist_ok=True)
            with open(CACHE, "w") as f:
                json.dump(answer, f)
        except OSError:
            pass
        return answer
    try:
        with open(CACHE) as f:
            answer = json.load(f)
        return {"course": answer["course"], "items": answer.get("items")}
    except (OSError, ValueError, KeyError, TypeError):
        return {"course": DEFAULT, "items": None}


def mon_duoc_lam(course=DEFAULT):
    """Các món máy được làm lúc này của giáo trình: None = món nào cũng được; tập rỗng = nghỉ."""
    now = dang_lam()
    if now["course"] != course:
        return set()
    return None if now["items"] is None else set(now["items"])


def toi_luot(course=DEFAULT, *items):
    """True nếu máy được làm: đúng lượt giáo trình, và ít nhất một trong các món nêu ra được tích. Ghi nhật ký lúc đổi."""
    allowed = mon_duoc_lam(course)
    ok = allowed is None or bool(allowed & set(items) if items else allowed)
    if _said.get((course, items), True) != ok:
        what = " ".join(items) or course
        print(time.strftime("%H:%M"), f"được làm lại: {what}" if ok else f"tạm nghỉ: admin chưa cho làm {what} ({course})", flush=True)
    _said[(course, items)] = ok
    return ok


if __name__ == "__main__":
    sys.exit(0 if toi_luot(*(sys.argv[1:] or [DEFAULT])) else 1)
