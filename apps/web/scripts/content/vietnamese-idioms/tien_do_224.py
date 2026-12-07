"""Trên máy chủ 224 (cron 10 phút): đọc status.json mà luồng Vietnamese Idioms tự ghi
(/home/codelab/services/vi-idioms/status.json: updatedAt, stages[{name, done, total, note}], blockers[], now)
rồi ghi Redis của web (`ops:content-progress:vietnamese-idioms`) để trang /admin/tien-do-hoc-lieu hiện Book 1.
Không sửa status.json, không đoán số: mục nào thiếu số thì bỏ qua. Một lượt rồi thoát:

  python3 tien_do_224.py [--dry-run] [--status <tệp>]

Phim của Vietnamese là phim ghép ảnh (CPU) từ 4 khung hình, không có clip AI, nên trang đếm theo công đoạn, không theo từng ô.
"""
import datetime, json, os, subprocess, sys

KEY = "ops:content-progress:vietnamese-idioms"
STATUS = os.environ.get("VI_STATUS", "/home/codelab/services/vi-idioms/status.json")
STALE_HOURS = 6


def when(text):
    try:
        t = datetime.datetime.fromisoformat(str(text).replace("Z", "+00:00"))
    except ValueError:
        return None
    return t if t.tzinfo else t.replace(tzinfo=datetime.timezone.utc)


def project(status, now):
    """status.json → khuôn Project của trang (apps/web/src/lib/contentProgress.ts)."""
    updated = when(status.get("updatedAt")) or now
    progress, stats, notes = [], [], []
    for st in status.get("stages") or []:
        name, done, total = str(st.get("name") or "").strip(), st.get("done"), st.get("total")
        if not name or not isinstance(done, (int, float)) or not isinstance(total, (int, float)) or total <= 0:
            continue
        if name.lower().startswith("cả khoá"):
            stats.append({"label": name, "value": f"{int(done)}/{int(total)}", "hint": st.get("note") or ""})
            continue
        item = {"label": name, "done": int(done), "total": int(total)}
        if st.get("note"): item["note"] = str(st["note"])
        progress.append(item)
    for b in status.get("blockers") or []:
        notes.append(f"Đang chờ: {b}")
    if now - updated > datetime.timedelta(hours=STALE_HOURS):
        notes.insert(0, f"status.json chưa cập nhật từ {updated.isoformat(timespec='minutes')} (quá {STALE_HOURS} giờ): luồng Vietnamese có thể đang dừng.")
    out = {
        "id": "vietnamese-idioms",
        "title": "Vietnamese Idioms · Book 1",
        "subtitle": "Phim ghép ảnh (CPU) từ 4 ảnh cảnh, không dùng phim AI. Số liệu do luồng Vietnamese ghi ở status.json trên 224.",
        "updatedAt": updated.astimezone(datetime.timezone.utc).isoformat(timespec="seconds"),
        "stats": stats,
        "progress": progress,
        "notes": notes,
    }
    if status.get("now"):
        out["pipelines"] = [{"name": "Việc đang làm", "status": "đang chạy", "note": str(status["now"])}]
    return out


def main(argv):
    path = argv[argv.index("--status") + 1] if "--status" in argv else STATUS
    with open(path, encoding="utf-8") as f:
        status = json.load(f)
    text = json.dumps(project(status, datetime.datetime.now(datetime.timezone.utc)), ensure_ascii=False)
    if "--dry-run" in argv:
        print(text); return 0
    container = os.environ.get("REDIS_CONTAINER", "feedbackme-redis-1")
    subprocess.run(["docker", "exec", "-i", container, "redis-cli", "-x", "SET", KEY], input=text.encode(), check=True, capture_output=True, timeout=60)
    print("đã ghi", KEY, flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
