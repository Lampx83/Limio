"""Soạn thư báo tiến độ khoá English Idioms (chạy trong container idiom-report trên 224).

  python3 report.py <thư mục auto> <thư mục media> <tệp ra .json>

compose/finished là hàm thuần; collect chỉ đọc tệp trạng thái và hàng đợi Vidgen. Nguồn nào không đọc được thì ghi «chưa đọc được».
"""
import json
import os
import shutil
import sys
import time


def short(items, n=5):
    return [f"  - {x}" for x in items[:n]] + ([f"  - và {len(items) - n} mục nữa"] if len(items) > n else [])


def compose(s):
    lines, alarm = [], False
    e = s.get("english")
    if e is None:
        lines.append("Bản tiếng Anh: chưa đọc được trạng thái.")
    else:
        up = e["total"] - e["applied_left"]
        lines.append(f"Bản tiếng Anh: đã đăng {up}/{e['total']} phần (bài, quiz, tên chặng), còn {e['applied_left']}.")
        if e["waiting"]:
            lines += ["Phần chưa đăng được:"] + short(e["waiting"])
        if e["errors"]:
            alarm = True
            lines += ["Lỗi khi đăng:"] + short(e["errors"])
    i = s.get("images")
    lines.append("Ảnh minh hoạ: chưa đọc được." if i is None else f"Ảnh minh hoạ: đã sinh {i['done']}/{i['total']}.")
    v = s.get("videos_vi")
    if v:
        lines.append(f"{v} video giải thích còn nói tiếng Việt.")
    f = s.get("films")
    lines.append("Phim nhà Rosie: chưa đọc được hàng đợi." if f is None else
                 f"Phim nhà Rosie (việc trong hàng đợi Vidgen): xong {f['done']}, đang chạy {f['running']}, chờ {f['queued']}, hỏng {f['failed']}.")
    if s.get("video_lessons"):
        lines.append("Video bài đã thay sang tiếng Anh (tự động): Bài " + ", ".join(map(str, sorted(s["video_lessons"]))) + ".")
    if s.get("film_notes"):
        alarm = True
        lines += ["Mục phim máy làm lại không được, cần người xem:"] + short(s["film_notes"])
    if s.get("disk_free_gb") is not None:
        lines.append(f"Đĩa server 224 còn trống {s['disk_free_gb']} GB.")
        alarm = alarm or s["disk_free_gb"] < 20
    if s.get("stale_hours", 0) >= 3:
        alarm = True
        lines.append(f"Bộ đăng bài đã {s['stale_hours']} giờ không chạy xong lượt nào.")
    if s.get("notes"):
        lines += ["", s["notes"].strip()]
    subject = f"[Limio] English Idioms: tiến độ {s['now']}"
    if finished(s):
        subject, lines = f"[Limio] English Idioms: đã hoàn thành ({s['now']})", lines + ["Khoá đã hoàn thành, thư báo dừng từ đây."]
    elif alarm:
        subject = "[CẦN XEM] " + subject
    return subject, "\n".join(lines)


def finished(s):
    e, i = s.get("english"), s.get("images")
    return bool(e and i and not e["applied_left"] and i["done"] >= i["total"] and s.get("videos_vi") == 0 and s.get("films_complete"))


def read(path):
    try:
        return json.load(open(path, encoding="utf-8"))
    except (OSError, ValueError):
        return None


def english(auto, now):
    status = read(os.path.join(auto, "apply-status.json"))
    if status is None:
        return None, 0
    base_file = os.path.join(auto, "units-total.json")
    total = max(status["units"], read(base_file) or 0)
    json.dump(total, open(base_file, "w"))
    left = status["units"] - status["applied"] - status["done"]
    return {"total": total, "applied_left": left, "waiting": status.get("blocked", []), "errors": status.get("errors", [])}, int((now - status["updated"]) // 3600)


def images(media):
    state = read(os.path.join(media, "state.json"))
    if state is None:
        return None
    return {"done": sum(bool(state.get(f"l{n:03d}-{i}", {}).get("image")) for n in range(1, 250) for i in range(1, 5)), "total": 996}


def films():
    try:
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "media"))
        from vidgen import call
        out = {}
        for state in ("done", "queued", "running", "failed"):
            out[state] = sum(j.get("kind") == "idiom-film" for j in call("GET", f"/jobs?state={state}&limit=500")["jobs"])
        return out
    except (Exception, SystemExit) as e:
        print("không đọc được hàng đợi phim:", type(e).__name__, flush=True)
        return None


def film_notes():
    """Mục phim đã hết lượt tự sinh lại (worker.py, build.py để lại trên trang Hàng đợi)."""
    try:
        from vidgen import call
        return [j.get("label", "") for j in call("GET", "/jobs?state=queued&limit=500")["jobs"] if j.get("kind") == "idiom-note"]
    except (Exception, SystemExit) as e:
        print("không đọc được lời nhắc phim:", type(e).__name__, flush=True)
        return []


def collect(auto, media):
    now = time.time()
    en, stale = english(auto, now)
    videos = read(os.path.join(auto, "videos-vi.json"))
    try:
        notes = open(os.path.join(auto, "notes.txt"), encoding="utf-8").read()   # việc còn thiếu, sửa tay trên server
    except OSError:
        notes = ""
    applied = read(os.path.join(auto, "..", "video", "applied.json")) or {}
    queue = films()
    return {"video_lessons": [int(k) for k in applied if k.isdigit()], "film_notes": film_notes(), "now": time.strftime("%H:%M %d/%m", time.gmtime(now + 7 * 3600)), "english": en, "stale_hours": stale, "images": images(media),
            "videos_vi": videos, "notes": notes, "films": queue, "films_complete": os.path.exists(os.path.join(auto, "films-complete")),
            "disk_free_gb": shutil.disk_usage(media).free // 10**9}


def main():
    auto, media, out = sys.argv[1:4]
    stats = collect(auto, media)
    subject, text = compose(stats)
    json.dump({"subject": subject, "text": text, "finished": finished(stats)}, open(out, "w", encoding="utf-8"), ensure_ascii=False)
    print(subject, text, sep="\n")


if __name__ == "__main__":
    main()
