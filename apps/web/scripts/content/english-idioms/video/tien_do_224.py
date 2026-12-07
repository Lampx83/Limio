"""Trên máy chủ 224 (cron 10 phút): lấy bảng tiến độ Book 1 mới nhất mà 232 gửi qua Vidgen (film/tien_do.py), điền cột «Lên web»
theo video/applied.json và «Sách lật» theo video/sach-applied.json, tính phần trăm Book 1 rồi ghi Redis của web
(`ops:content-progress:english-idioms`) để trang /admin/tien-do-hoc-lieu hiện. Một lượt rồi thoát:

  python3 tien_do_224.py [--dry-run]

Phần trăm Book 1 = số ô «Xong» trên bảng Từng bài (5 bài × 5 công đoạn), giống thanh tiến độ của trang.
Bảng 232 gửi quá 3 giờ thì ghi chú cũ vào đầu (không đoán số mới).
"""
import datetime, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "media"))
KIND = "idiom-progress"
KEY = "ops:content-progress:english-idioms"
STALE_HOURS = 3
# trang quản lý khoá English Idioms trên limio.vn (thầy 07/12 hỏi đúng trang này); máy khác đặt COURSE_PAGE
COURSE_PAGE = os.environ.get("COURSE_PAGE", "/instructor/courses/d5f5a188-d99e-457d-bfee-f1c0b68d7b9d?tab=content")


def when(project):
    try: return datetime.datetime.fromisoformat(str(project.get("updatedAt")).replace("Z", "+00:00"))
    except ValueError: return None


def unpack(params):
    """Bảng trong params: `z` = JSON nén gzip + base64 (film/tien_do.pack). Hỏng thì None."""
    import base64, binascii, gzip, zlib
    try: return json.loads(gzip.decompress(base64.b64decode(params.get("z") or "")))
    except (ValueError, OSError, EOFError, binascii.Error, zlib.error): return None


def latest(jobs):
    """Bảng mới nhất (theo updatedAt) trong các việc idiom-progress; không có thì None."""
    best = None
    for job in jobs:
        project = unpack(job.get("params") or {})
        if not isinstance(project, dict) or when(project) is None or not isinstance(project.get("groups"), list): continue
        if best is None or when(project) > when(best): best = project
    return best


def web_cell(fp, have, where="web"):
    """fp: bản ráp mới nhất 232 đã gửi xong (None nếu chưa); have: bản đang dùng ở nơi đó (None nếu chưa có)."""
    if have is None: return {"state": "todo", "detail": f"chưa có trên {where}"}
    if fp and have == fp: return {"state": "done", "detail": f"{where} đang dùng bản mới nhất ({fp})"}
    return {"state": "partial", "detail": f"{where} đang dùng bản cũ; " + ("bản mới sắp thay" if fp else "bản mới chưa xong")}


def merge(project, applied, book, now):
    """Điền «Lên web», «Sách lật» cho bảng Từng bài, thêm ô phần trăm Book 1; bỏ hai trường nội bộ lesson, fp."""
    rows = next((g["rows"] for g in project["groups"] if g.get("id") == "bai"), [])
    sig = book.get("sig") or {}
    for row in rows:
        lesson = str(row.pop("lesson", ""))
        fp = row.pop("fp", None)
        row["cells"]["web"] = web_cell(fp, applied.get(lesson))
        in_book = lesson in {str(n) for n in book.get("lessons") or []}
        row["cells"]["sach"] = web_cell(fp, sig.get(lesson) if in_book else None, "sách lật")
    cells = [c for r in rows for c in r["cells"].values() if c["state"] != "na"]
    done = sum(c["state"] == "done" for c in cells)
    pct = round(100 * done / len(cells)) if cells else 0
    project["link"] = {"label": "Mở trang quản lý khoá", "href": COURSE_PAGE}
    project["stats"] = [{"label": "Book 1 hoàn thành", "value": f"{pct}%", "hint": f"{done}/{len(cells)} công đoạn xong (5 bài × 5 công đoạn)"}] + list(project.get("stats") or [])
    age = when(project)
    if age and (now - age).total_seconds() > STALE_HOURS * 3600:
        project.setdefault("notes", []).insert(0, f"Bảng này máy 232 gửi lúc {age:%H:%M %d/%m} (UTC), đã quá {STALE_HOURS} giờ: dịch vụ idiom-tien-do trên 232 có thể đang dừng.")
    return project


def read(path):
    try:
        with open(path, encoding="utf-8") as f: return json.load(f)
    except (OSError, ValueError): return {}


def main(argv):
    from vidgen import call
    # Vidgen trả lượt cũ trước, không sắp mới nhất: xin đủ nhiều để có bảng mới nhất (limit=50 từng kẹt trang ở bảng cũ, 08/12)
    jobs = call("GET", f"/jobs?state=done&group={KIND}&limit=1000").get("jobs", [])
    project = latest(jobs)
    if not project:
        print("chưa có bảng tiến độ nào từ 232", flush=True); return 1
    project = merge(project, read(os.path.join(HERE, "applied.json")), read(os.path.join(HERE, "sach-applied.json")), datetime.datetime.now(datetime.timezone.utc))
    text = json.dumps(project, ensure_ascii=False)
    if "--dry-run" in argv:
        print(text[:2000]); return 0
    container = os.environ.get("REDIS_CONTAINER", "feedbackme-redis-1")
    subprocess.run(["docker", "exec", "-i", container, "redis-cli", "-x", "SET", KEY], input=text.encode(), check=True, capture_output=True, timeout=60)
    print("đã ghi", KEY, project["stats"][0]["value"], flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
