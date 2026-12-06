"""Soạn thư báo tiến độ khoá English Idioms (chạy trong container idiom-report trên 224).

  python3 report.py <thư mục auto> <thư mục media> <tệp ra .json>

compose/finished là hàm thuần; collect chỉ đọc tệp trạng thái. Nguồn nào không đọc được thì ghi «chưa đọc được».
Bài hoàn chỉnh lấy từ auto/bai-hoan-chinh.json; không có tệp là chưa bài nào. Đủ ảnh và tiếng chưa phải hoàn chỉnh.
Việc còn lại làm tay (video, phim, sách) ghi ở auto/notes.txt; xong cả khoá thì tạo tệp auto/course-complete.

Từ 06/12/2026 thư gửi 3 giờ một lần và có hai phần: ENGLISH (mục trên + trạng thái máy 232 của luồng phim/3D, kênh `en-film`) và
VIETNAMESE (trạng thái do luồng vi-run ghi, kênh `vi`). Hai trạng thái lấy qua status_channel.py (hàng đợi Vidgen); không đọc được hay quá cũ
thì thư nói thẳng «chưa nhận được» chứ không đoán.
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
DONE = "bai-hoan-chinh.json"  # [{n, id, title}]: chỉ ghi bài đã kiểm đủ hết; chưa khâu nào tự ghi tệp này


def newly_done(s):
    told = set(s.get("told_done") or [])
    return [x for x in s.get("done_lessons") or [] if x["n"] not in told]


def lesson_lines(s):
    """Bài hoàn chỉnh theo thầy (05/12/2026): đủ hết, gồm cả video nhà Rosie và sách lật. Đủ ảnh và tiếng chỉ là một phần."""
    done = s.get("done_lessons", [])
    if done is None:
        lines = ["Bài hoàn chỉnh: chưa đọc được."]
    else:
        lines = [f"Bài hoàn chỉnh (đủ nội dung, ảnh, tiếng, video nhà Rosie, sách lật): {len(done)}/{LESSONS}."]
    media = (s.get("attach") or {}).get("đủ")
    if media is not None:
        lines.append(f"Riêng phần ảnh và tiếng: {len(media)}/{LESSONS} bài đã đủ 6 ảnh và 6 tiếng.")
    new = newly_done(s)
    if new:
        lines += ["", f"Mới hoàn chỉnh từ thư trước ({len(new)} bài):"]
        lines += [f"{x['title']}\n{LINK}{x['id']}" for x in new[:LINKED]]
        if new[LINKED:]:
            lines.append("và thêm bài " + ", ".join(str(x["n"]) for x in new[LINKED:]))
        lines.append("")
    return lines


STALE_HOURS = 8  # trạng thái 232 cũ hơn mức này thì báo «CẦN XEM»


def section(title, status, now, who):
    """Một phần của thư từ trạng thái {updatedAt, stages, blockers}; trả (dòng chữ, có cần xem không). status=None là chưa nhận được."""
    if status is None:
        return [f"== {title} ==", f"Chưa nhận được trạng thái từ {who} (chưa xác minh tiến độ phần này)."], False  # chưa từng nhận thì không báo động; đã nhận mà cũ thì báo
    age = max(0, int((now - status["updatedAt"]) // 3600))
    when = time.strftime("%H:%M %d/%m", time.gmtime(status["updatedAt"] + 7 * 3600))
    stale = age >= STALE_HOURS
    lines = [f"== {title} ==", f"Cập nhật {when} giờ VN" + (f" — đã {age} giờ chưa có bản mới, CẦN XEM." if stale else ".")]
    for st in status["stages"]:
        if st["total"]:
            count = f"{st['done'] if st['done'] is not None else '?'}/{st['total']:g}"
            if st["done"] is not None:
                count += f" ({100 * st['done'] / st['total']:.0f}%)"
        else:
            count = "" if st["done"] is None else f"{st['done']:g}"
        lines.append(f"- {st['name']}" + (f": {count}" if count else "") + (f" — {st['note']}" if st["note"] else ""))
    if status["blockers"]:
        lines.append("Đang vướng hoặc chờ: " + "; ".join(status["blockers"]))
    return lines, stale  # việc đang chờ (blockers) chỉ liệt kê; báo động khi trạng thái cũ, tức luồng đó đã ngừng báo


def compose(s):
    lines, alarm = ["== ENGLISH IDIOMS (nước Mỹ) =="], False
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
    lines += lesson_lines(s)
    g = s.get("generated")
    lines.append("Ảnh đã sinh: chưa đọc được." if g is None else f"Ảnh đã sinh (kể cả ảnh đang chờ gắn): {g}/{TOTAL}.")
    if s.get("disk_free_gb") is not None:
        lines.append(f"Đĩa server 224 còn trống {s['disk_free_gb']} GB.")
        alarm = alarm or s["disk_free_gb"] < 20
    if s.get("stale_hours", 0) >= 3:
        alarm = True
        lines.append(f"Bộ gắn media đã {s['stale_hours']} giờ không chạy xong lượt nào.")
    now_epoch = s.get("now_epoch") or time.time()
    film, film_alarm = section("Máy 232: phim Book 1 và mô hình 3D", s.get("en_film"), now_epoch, "máy 232 (dịch vụ idiom-status)")
    lines += [""] + film
    if s.get("notes"):
        lines += ["", s["notes"].strip()]
    vi, vi_alarm = section("VIETNAMESE IDIOMS", s.get("vi"), now_epoch, "luồng vi-run")
    lines += [""] + vi
    alarm = alarm or film_alarm or vi_alarm
    new = newly_done(s)
    subject = f"[Limio] English + Vietnamese Idioms: " + (f"thêm {len(new)} bài hoàn chỉnh, {s['now']}" if new else f"tiến độ {s['now']}")
    if finished(s):
        subject, lines = f"[Limio] English + Vietnamese Idioms: đã hoàn thành ({s['now']})", lines + ["Khoá đã hoàn thành, thư báo dừng từ đây."]
    elif alarm:
        subject = "[CẦN XEM] " + subject
    return subject, "\n".join(lines)


def all_done(status):
    """Mọi chặng của một luồng đã đủ (chặng không biết tổng thì chưa tính là xong)."""
    stages = (status or {}).get("stages") or []
    return bool(stages) and all(st["total"] and st["done"] is not None and st["done"] >= st["total"] for st in stages)


def finished(s):
    """Thư dừng khi cả hai luồng xong: English (đủ ảnh, audio và có course-complete) và Vietnamese (mọi chặng đủ)."""
    a = s.get("attach")
    return bool(s.get("complete") and a and a["ảnh"] >= TOTAL and a["audio"] >= TOTAL and all_done(s.get("vi")))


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


def file_status(stream):
    """Luồng vi còn có thể ghi thẳng tệp trên 224 (đường dẫn ở biến VI_STATUS_FILE, mặc định /vi-idioms/status.json)."""
    if stream != "vi":
        return None
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import status_channel
        return status_channel.normalize(read(os.environ.get("VI_STATUS_FILE", "/vi-idioms/status.json")))
    except Exception:  # noqa: BLE001
        return None


def pull_status(stream):
    """Trạng thái mới nhất của một luồng: tệp (nếu có) hoặc hàng đợi Vidgen, lấy bản mới hơn; không có thì None («chưa nhận được»)."""
    a, b = file_status(stream), _pull_channel(stream)
    return max((x for x in (a, b) if x), key=lambda x: x["updatedAt"], default=None)


def _pull_channel(stream):
    try:
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "media"))
        from vidgen import call
        import status_channel
        return status_channel.pull(call, stream)
    except Exception:  # noqa: BLE001 — mạng, khoá, API đổi: thư vẫn phải đi, phần này ghi chưa đọc được
        return None


def collect(auto, media, pull=pull_status):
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
    listed = os.path.join(auto, DONE)
    return {"done_lessons": read(listed) if os.path.exists(listed) else [], "told_done": last.get("told_done", []), "now": time.strftime("%H:%M %d/%m", time.gmtime(now + 7 * 3600)), "swapped": None if state is None else "swap" in state, "attach": attach,
            "stale_hours": 0 if attach is None or done else int((now - attach["updated"]) // 3600), "generated": generated(media),
            "notes": notes, "now_epoch": now, "en_film": pull("en-film"), "vi": pull("vi"), "complete": os.path.exists(os.path.join(auto, "course-complete")), "disk_free_gb": shutil.disk_usage(media).free // 10**9}


def main():
    auto, media, out = sys.argv[1:4]
    stats = collect(auto, media)
    subject, text = compose(stats)
    told = sorted(set(stats["told_done"]) | {x["n"] for x in newly_done(stats)})
    json.dump({"subject": subject, "text": text, "finished": finished(stats), "told_done": told}, open(out, "w", encoding="utf-8"), ensure_ascii=False)
    print(subject, text, sep="\n")


if __name__ == "__main__":
    main()
