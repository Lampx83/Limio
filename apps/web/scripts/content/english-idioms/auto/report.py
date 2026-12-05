"""Soạn thư báo tiến độ khoá English Idioms (chạy trong container idiom-report trên 224).

  python3 report.py <thư mục auto> <thư mục media> <tệp ra .json>

compose/finished là hàm thuần; collect chỉ đọc tệp trạng thái. Nguồn nào không đọc được thì ghi «chưa đọc được».
Việc còn lại làm tay (video, phim, sách) ghi ở auto/notes.txt; xong cả khoá thì tạo tệp auto/course-complete.
"""
import json
import os
import shutil
import sys
import time

TOTAL = 996
LESSONS = 166
LINK = "https://limio.vn/learn/english-idioms/lessons/"
LINKED = 10  # số bài mới ghi kèm đường dẫn; còn lại chỉ ghi số bài


def newly_full(s):
    told = set(s.get("told") or [])
    return [x for x in (s.get("attach") or {}).get("đủ", []) if x["n"] not in told]


def full_lessons(s):
    full = (s.get("attach") or {}).get("đủ")
    if full is None:
        return []
    lines = [f"Bài hoàn chỉnh (đủ 6 ảnh và 6 audio): {len(full)}/{LESSONS}."]
    new = newly_full(s)
    if new:
        lines += ["", f"Mới xong từ thư trước ({len(new)} bài):"]
        lines += [f"{x['title']}\n{LINK}{x['id']}" for x in new[:LINKED]]
        if new[LINKED:]:
            lines.append("và thêm bài " + ", ".join(str(x["n"]) for x in new[LINKED:]))
        lines.append("")
    return lines


def compose(s):
    lines, alarm = [], False
    swapped = s.get("swapped")
    lines.append("Đề cương 6 thành ngữ một bài: " + ("chưa đọc được trạng thái." if swapped is None else "đang chạy trên khoá." if swapped else "đã nhập, còn ẩn."))
    a = s.get("attach")
    if a is None:
        lines.append("Gắn vào bài: chưa đọc được.")
    else:
        lines.append(f"Gắn vào bài: {a['ảnh']}/{TOTAL} thành ngữ có ảnh, {a['audio']}/{TOTAL} có audio phát âm.")
        if a["lỗi"]:
            alarm = True
            lines.append(f"{a['lỗi']} bài gắn bị lỗi ở lượt gần nhất (docker logs idiom-attach).")
    lines += full_lessons(s)
    g = s.get("generated")
    lines.append("Ảnh đã sinh: chưa đọc được." if g is None else f"Ảnh đã sinh (kể cả ảnh đang chờ gắn): {g}/{TOTAL}.")
    if s.get("disk_free_gb") is not None:
        lines.append(f"Đĩa server 224 còn trống {s['disk_free_gb']} GB.")
        alarm = alarm or s["disk_free_gb"] < 20
    if s.get("stale_hours", 0) >= 3:
        alarm = True
        lines.append(f"Bộ gắn media đã {s['stale_hours']} giờ không chạy xong lượt nào.")
    if s.get("notes"):
        lines += ["", s["notes"].strip()]
    new = newly_full(s)
    subject = f"[Limio] English Idioms: " + (f"thêm {len(new)} bài hoàn chỉnh, {s['now']}" if new else f"tiến độ {s['now']}")
    if finished(s):
        subject, lines = f"[Limio] English Idioms: đã hoàn thành ({s['now']})", lines + ["Khoá đã hoàn thành, thư báo dừng từ đây."]
    elif alarm:
        subject = "[CẦN XEM] " + subject
    return subject, "\n".join(lines)


def finished(s):
    a = s.get("attach")
    return bool(s.get("complete") and a and a["ảnh"] >= TOTAL and a["audio"] >= TOTAL)


def read(path):
    try:
        return json.load(open(path, encoding="utf-8"))
    except (OSError, ValueError):
        return None


def generated(media):
    """Số thành ngữ của đề cương đã sinh được ảnh (bộ cũ và bộ của 10 cụm mới)."""
    try:
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "syllabus"))
        from attach_new import generated as made, media_key
        lessons = read(os.path.join(media, "..", "syllabus", "syllabus.json"))["lessons"]
        have = made()
        return sum("image" in have.get(media_key(i["id"]), {}) for lesson in lessons for i in lesson["idioms"])
    except (OSError, ValueError, TypeError, ImportError):
        return None


def collect(auto, media):
    now = time.time()
    syllabus = os.path.join(auto, "..", "syllabus")
    attach = read(os.path.join(syllabus, "attach", "summary.json"))
    state = read(os.path.join(syllabus, "prod", "state.json"))
    try:
        notes = open(os.path.join(auto, "notes.txt"), encoding="utf-8").read()
    except OSError:
        notes = ""
    done = attach is not None and attach["ảnh"] >= TOTAL and attach["audio"] >= TOTAL
    last = read(os.path.join(auto, "report-last.json")) or {}  # thư gửi được gần nhất: bài nào đã báo
    return {"told": last.get("told", []), "now": time.strftime("%H:%M %d/%m", time.gmtime(now + 7 * 3600)), "swapped": None if state is None else "swap" in state, "attach": attach,
            "stale_hours": 0 if attach is None or done else int((now - attach["updated"]) // 3600), "generated": generated(media),
            "notes": notes, "complete": os.path.exists(os.path.join(auto, "course-complete")), "disk_free_gb": shutil.disk_usage(media).free // 10**9}


def main():
    auto, media, out = sys.argv[1:4]
    stats = collect(auto, media)
    subject, text = compose(stats)
    told = sorted(set(stats["told"]) | {x["n"] for x in newly_full(stats)})
    json.dump({"subject": subject, "text": text, "finished": finished(stats), "told": told}, open(out, "w", encoding="utf-8"), ensure_ascii=False)
    print(subject, text, sep="\n")


if __name__ == "__main__":
    main()
