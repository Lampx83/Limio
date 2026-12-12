#!/usr/bin/env python3
"""Máy làm học liệu hỏi trước khi nhận việc mới: admin đang cho làm giáo trình nào, tích những món nào.

Chọn ở trang quản trị «Học liệu». Làm được nhiều giáo trình cùng lúc (thầy Lâm 12/12/2026), chỉ làm món được tích. Giáo trình nào cũng dùng được tệp này:
  Python   from toi_luot import toi_luot ; if toi_luot("hsk", "pictures"): ...
  shell    python3 toi_luot.py hsk pictures || exit 0
Mã món là khoá trong apps/web/src/lib/courseItems.ts (pictures, audio, film, live, song, shorts, cards, flipbook…).
Không hỏi được web thì theo lần hỏi được gần nhất; chưa hỏi được lần nào thì coi là English Idioms, món nào cũng được.
Web cũ chỉ trả một giáo trình (`course`, `items`) thì coi như danh sách một khoá.
"""
import json, os, sys, time, urllib.request

# trong docker trên 224 · từ 232 và từ 224 ngoài docker · dự phòng. Đặt LIMIO_DANG_LAM_URL để hỏi chỗ khác.
HOSTS = ["http://web:3000", "http://10.2.13.55:8004", "https://limio.vn"]
CACHE = os.path.expanduser("~/.cache/limio-dang-lam")
DEFAULT = "english-idioms"
_said = {}


def chuan(answer):
    """Đưa câu trả lời của web về một dạng: {"courses": [...], "itemsByCourse": {khoá: món | None}} (kèm course/items = khoá đầu, cho nơi khác còn đọc)."""
    if isinstance(answer.get("courses"), list):
        courses = [c for c in answer["courses"] if isinstance(c, str)]
        by = answer.get("itemsByCourse") or {}
        by = {c: by.get(c) for c in courses}
    else:
        course = answer.get("course")
        courses = [course] if course else []
        by = {course: answer.get("items")} if course else {}
    first = courses[0] if courses else ""
    return {"courses": courses, "itemsByCourse": by, "course": first, "items": by.get(first) if first else []}


def ask(url):
    with urllib.request.urlopen(url, timeout=10) as r:
        return chuan(json.load(r))


def dang_lam():
    """{"courses": các giáo trình máy được làm, "itemsByCourse": món được tích của từng khoá (None nếu web chưa có bảng tích), "course"/"items": khoá đầu}."""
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
            return chuan(json.load(f))
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return chuan({"course": DEFAULT, "items": None})


def mon_duoc_lam(course=DEFAULT):
    """Các món máy được làm lúc này của giáo trình: None = món nào cũng được; tập rỗng = nghỉ."""
    now = dang_lam()
    if course not in now["courses"]:
        return set()
    items = now["itemsByCourse"].get(course)
    return None if items is None else set(items)


def toi_luot(course=DEFAULT, *items):
    """True nếu máy được làm: giáo trình đang chạy, và ít nhất một trong các món nêu ra được tích. Ghi nhật ký lúc đổi."""
    allowed = mon_duoc_lam(course)
    ok = allowed is None or bool(allowed & set(items) if items else allowed)
    if _said.get((course, items), True) != ok:
        what = " ".join(items) or course
        print(time.strftime("%H:%M"), f"được làm lại: {what}" if ok else f"tạm nghỉ: admin chưa cho làm {what} ({course})", flush=True)
    _said[(course, items)] = ok
    return ok


if __name__ == "__main__":
    sys.exit(0 if toi_luot(*(sys.argv[1:] or [DEFAULT])) else 1)
