"""Trên máy chủ 224 (cron 10 phút): lấy bảng tiến độ Book 1 mới nhất mà 232 gửi qua Vidgen (film/tien_do.py), điền cột «Lên web»
theo video/applied.json và «Sách lật» theo video/sach-applied.json, tính phần trăm Book 1 rồi ghi Redis của web
(`ops:content-progress:english-idioms`) để trang /admin/tien-do-hoc-lieu hiện. Một lượt rồi thoát:

  python3 tien_do_224.py [--dry-run]

Phần trăm Book 1 = số ô «Xong» trên bảng Từng bài (5 bài × 5 công đoạn), giống thanh tiến độ của trang.
Bảng 232 gửi quá 3 giờ thì ghi chú cũ vào đầu (không đoán số mới).
"""
import datetime, json, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "media"))
sys.path.append(os.path.join(HERE, "..", "film"))     # mon_dang_lam.py (trên 224 để cạnh tệp này)
KIND = "idiom-progress"
KEY = "ops:content-progress:english-idioms"
STALE_HOURS = 3
# trang quản lý khoá English Idioms trên limio.vn (thầy 07/12 hỏi đúng trang này); máy khác đặt COURSE_PAGE
COURSE_PAGE = os.environ.get("COURSE_PAGE", "/instructor/courses/d5f5a188-d99e-457d-bfee-f1c0b68d7b9d?tab=content")


def when(project):
    try: return datetime.datetime.fromisoformat(str(project.get("updatedAt")).replace("Z", "+00:00"))
    except ValueError: return None


def unpack(params, key="z"):
    """Dữ liệu trong params: JSON nén gzip + base64 (film/tien_do.squeeze). `z` = bảng, `s` = món đang làm. Hỏng thì None."""
    import base64, binascii, gzip, zlib
    try: return json.loads(gzip.decompress(base64.b64decode(params.get(key) or "")))
    except (ValueError, OSError, EOFError, binascii.Error, zlib.error): return None


def latest(jobs):
    """Bảng mới nhất (theo updatedAt) trong các việc idiom-progress; không có thì None."""
    best = None
    for job in jobs:
        project = unpack(job.get("params") or {})
        if not isinstance(project, dict) or when(project) is None or not isinstance(project.get("groups"), list): continue
        if best is None or when(project) > when(best): best = project
    return best


def steps_of(jobs):
    """Món đang làm mới nhất 232 gửi: {tên worker: {bước: …}}."""
    found = [d for d in (unpack(j.get("params") or {}, "s") for j in jobs) if isinstance(d, dict) and isinstance(d.get("steps"), dict)]
    return max(found, key=lambda d: str(d.get("at")))["steps"] if found else {}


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


# Thành phần cuốn sách ngoài phim (thầy 08/12: «đưa hết các thành phần cuốn sách vào … để theo dõi thiếu gì, đang sinh gì»).
# Tranh riêng thay ảnh chung chung (book/art.py, sinh trên 224 vào ~/idiom-covers): mã → chỗ sẽ gắn trong sách.
BOOK_ART = {"frontis2": "trang 2 (khác bìa)", "s-title": "thay ảnh cuốn sách mở", "s-writing": "thay ảnh bút lông",
            "s-watch": "thay ảnh đồng hồ", "s-picnic": "thay ảnh giỏ dã ngoại", "s-magnify": "thay ảnh kính lúp"}
COVERS = range(2, 36)
QUEUED = ("queued", "pending")
RUNNING = ("running", "processing")


def count_files(folder, pattern):
    import glob
    return len(glob.glob(os.path.join(folder, pattern)))


def waiting(keys, state, queue):
    """Mã nào đã gửi Vidgen mà chưa có tệp: (đang chạy, đang xếp hàng, lỗi)."""
    run, wait, bad = [], [], []
    for k in keys:
        entry = state.get(k) or {}
        if entry.get("error"): bad.append(k); continue
        st = queue.get(entry.get("id"), "")
        (run if st in RUNNING else wait if st in QUEUED or entry.get("id") else bad).append(k)
    return run, wait, bad


def book_parts(lat, covers, queue, lessons_with_films=()):
    """Mục «progress» của Book 1: (danh sách mục, ghi chú). `lat`: thư mục sách lật đang đăng; `covers`: ~/idiom-covers;
    `queue`: {mã ảnh Vidgen: trạng thái}. Chỉ đếm tệp có thật; chưa sinh mà đã gửi thì ghi đang sinh / đang chờ."""
    state = read(os.path.join(covers, "state.json"))
    have = lambda k: os.path.exists(os.path.join(covers, k + ".png"))
    items, notes = [], []

    art_done = [k for k in BOOK_ART if have(k)]
    run, wait, bad = waiting([k for k in BOOK_ART if not have(k)], state, queue)
    bits = [f"đang sinh: {', '.join(run)}"] * bool(run) + [f"chờ hàng đợi Vidgen: {', '.join(wait)}"] * bool(wait) + [f"lỗi hoặc chưa gửi: {', '.join(bad)}"] * bool(bad)
    bits += ["đã sinh xong, chờ thầy duyệt rồi gắn vào sách"] if art_done and not (run or wait) else []
    items.append({"label": "Ảnh riêng cho sách (thay ảnh chung chung)", "done": len(art_done), "total": len(BOOK_ART), "note": "; ".join(bits) or "chưa gửi sinh"})

    rosie = count_files(covers, "rosie-*.png")
    items.append({"label": "Ảnh Rosie giới thiệu (trang giới thiệu)", "done": min(rosie, 1), "total": 1,
                  "note": f"{rosie} ảnh mẫu, chờ thầy chọn" if rosie else "đang sinh trên Vidgen (2 kiểu × 2 ảnh)"})

    pages = count_files(os.path.join(lat, "pages"), "*.jpg")
    items.append({"label": "Trang sách lật (ảnh từng trang)", "done": pages, "total": pages or 1,
                  "note": f"{pages} trang, gồm bìa" if pages else "chưa có bản sách lật nào trên 224"})
    audio = count_files(os.path.join(lat, "audio"), "*.mp4")
    items.append({"label": "Âm thanh «Hear it» (30 thành ngữ)", "done": min(audio, 30), "total": 30, "note": None if audio >= 30 else f"còn thiếu {30 - audio}"})
    films = count_files(os.path.join(lat, "videos"), "bai*.mp4")
    intros = count_files(os.path.join(lat, "videos"), "intro*.mp4")
    lessons = ", ".join(str(n - 600) for n in sorted(int(x) for x in lessons_with_films))
    items.append({"label": "Phim trong sách lật (30 phim + 5 phim mở bài)", "done": min(films + intros, 35), "total": 35,
                  "note": f"có phim bài {lessons}; bài còn lại hiện ảnh chờ phim" if lessons else "chưa bài nào có phim"})
    song = os.path.exists(os.path.join(lat, "videos", "song1.mp4"))
    items.append({"label": "Bài hát «Leo’s First Week» (trang Sing along)", "done": int(song), "total": 1,
                  "note": None if song else "video karaoke bản 6 đã duyệt (08/12), chờ bản sách lật kế tiếp"})
    pdf = os.path.exists(os.path.join(lat, "book.pdf"))
    items.append({"label": "PDF tải về của sách lật (mã QR thay nút bấm)", "done": int(pdf), "total": 1,
                  "note": f"{os.path.getsize(os.path.join(lat, 'book.pdf')) / 1e6:.0f} MB" if pdf else "bản đang đăng chưa có; từ nay mỗi bản dựng kèm PDF"})

    cover_done = [n for n in COVERS if have(f"cover{n}")]
    run, wait, bad = waiting([f"cover{n}" for n in COVERS if not have(f"cover{n}") and f"cover{n}" in state], state, queue)
    unsent = len(COVERS) - len(cover_done) - len(run) - len(wait) - len(bad)
    notes.append(f"Bìa Book 2–35: {len(cover_done)}/{len(COVERS)} có tranh" + (f", {len(run)} đang sinh" if run else "") + (f", {len(wait)} chờ hàng đợi" if wait else "")
                 + (f", {len(bad)} lỗi" if bad else "") + (f", {unsent} chưa gửi (chờ thầy duyệt mẫu Book 2–5)" if unsent else "") + ".")
    return items, notes


# Container Idioms trên 224, cho bảng «Worker đang chạy» (232 gửi phần của nó trong bảng; thầy 10/12/2026)
CONTAINERS = (("idiom-video-en", "Nhận video từ 232, thay vào bài", "video/fetch.py"),
              ("idiom-report", "Gửi thư tiến độ 3 giờ một lần", "server/report_loop.sh"),
              ("idiom-attach", "Gắn ảnh, âm thanh vào bài", "syllabus/attach_new.py"),
              ("idiom-gen", "Sinh ảnh cho bài web", "media/gen_media.py"))


def container_row(name, job, file, running, log):
    """log: dòng cuối của `docker logs --timestamps`. Dòng mở đầu bằng XONG nghĩa là việc đã hoàn tất."""
    stamp, _, line = log.strip().partition(" ")
    state = "done" if line.startswith("XONG") else "on" if running else "off"
    row = {"name": name, "host": "224", "job": job, "file": file, "state": state}
    if line:
        row["at"] = stamp[:19] + "Z"
        row["last"] = line if len(line) <= 80 else line[:79] + "…"
    return row


# Việc chạy bằng cron trên 224: (tên, việc, tệp chạy, nhật ký). Cron 15 phút một lượt, quá CRON_QUIET không ghi là đã tắt.
CRONS = (("idiom-tranh-tu-dong", "Vẽ tranh mực, đọc tiếng cho thành ngữ còn thiếu", "auto/tranh-tu-dong.sh", os.path.join(HERE, "..", "auto", "tranh.log")),)
CRON_QUIET = 45 * 60           # có nhịp do cron ghi mỗi lượt (15 phút): im quá 45 phút là mất tín hiệu
CRON_QUIET_LOG = 2 * 3600      # chỉ có nhật ký: cron bỏ lượt không ghi gì (16/12 từng im 90 phút mà máy vẫn sống)


def read_beat(path):
    """Nhịp do tranh-tu-dong.sh ghi mỗi lượt: «<giây> <việc>». Không đọc được hoặc sai khuôn thì None."""
    try:
        with open(path, encoding="utf-8") as f:
            head, _, text = f.read().strip().partition(" ")
        return float(head), text.strip()
    except (OSError, ValueError):
        return None


def cron_row(name, job, file, log, now=None, beat=None):
    """Việc chạy bằng cron. Có tệp nhịp (beat) thì tin nhịp: cron ghi mỗi lượt kể cả lượt nghỉ. Không thì dựa vào lần ghi cuối của nhật ký."""
    row = {"name": name, "host": "224", "job": job, "file": file, "state": "off"}
    try:
        written = os.path.getmtime(log)
        with open(log, encoding="utf-8", errors="replace") as f:
            lines = f.read()[-4000:].splitlines()
    except OSError:
        return row
    pulse = read_beat(beat) if beat else None
    quiet = CRON_QUIET_LOG
    if pulse:
        written, quiet, row["beat"] = pulse[0], CRON_QUIET, True
    if (time.time() if now is None else now) - written <= quiet:
        row["state"] = "on"
    row["at"] = datetime.datetime.fromtimestamp(written, datetime.timezone.utc).isoformat(timespec="seconds")
    summary = next((x for x in reversed(lines) if "đang vẽ" in x), lines[-1] if lines else "")
    if pulse and pulse[1].startswith("nghỉ"):
        summary = pulse[1]
    row["last"] = summary if len(summary) <= 80 else summary[:79] + "…"
    return row


def docker(*args):
    try:
        r = subprocess.run(["docker", *args], capture_output=True, text=True, timeout=30)
    except (OSError, subprocess.SubprocessError):
        return ""
    return (r.stdout + r.stderr) if r.returncode == 0 else ""


def container_workers():
    rows = []
    for name, job, file in CONTAINERS:
        running = docker("inspect", name, "--format", "{{.State.Running}}").strip() == "true"
        lines = docker("logs", "--timestamps", "--tail", "1", name).strip().splitlines()
        rows.append(container_row(name, job, file, running, lines[-1] if lines else ""))
    return rows


def read(path):
    try:
        with open(path, encoding="utf-8") as f: return json.load(f)
    except (OSError, ValueError): return {}


def groups(now):
    """Nhóm việc cần đọc: hôm nay, hôm qua (film/tien_do.py gửi mỗi ngày một nhóm)."""
    return [f"{KIND}-{(now - datetime.timedelta(days=d)):%Y-%m-%d}" for d in (0, 1)]


def picture_step(rows, home=HERE, beat=None, now=None):
    """Tranh mực đang vẽ đúng thành ngữ nào, Book mấy, Lesson mấy."""
    import mon_dang_lam as mon
    folder = os.path.join(home, "..", "media", "tranh-tu-dong")
    wanted, state = read(os.path.join(folder, "thieu.json")), read(os.path.join(folder, "state.json"))
    if not isinstance(wanted, list):
        return None
    lessons = {i["i"].lower(): l["n"] for l in read(os.path.join(home, "..", "syllabus", "syllabus.json")).get("lessons", []) for i in l["idioms"]}
    return mon.pictures(wanted, state, rows, lambda name: lessons.get(name.lower()), beat=beat, now=now)


def main(argv):
    from vidgen import call
    # Vidgen trả lượt cũ trước, không sắp mới nhất: xin đủ nhiều để có bảng mới nhất (limit=50 từng kẹt trang ở bảng cũ, 08/12)
    now = datetime.datetime.now(datetime.timezone.utc)
    read_group = lambda g: call("GET", f"/jobs?state=done&group={g}&limit=1000").get("jobs", [])
    jobs = [j for g in groups(now) for j in read_group(g)]
    project = latest(jobs) or latest(read_group(KIND))         # KIND: nhóm cũ, trước khi chia theo ngày
    if not project:
        print("chưa có bảng tiến độ nào từ 232", flush=True); return 1
    book = read(os.path.join(HERE, "sach-applied.json"))
    project = merge(project, read(os.path.join(HERE, "applied.json")), book, now)
    try:
        rows = {i["id"]: i for i in call("GET", "/images").get("items", [])}
    except Exception:  # noqa: BLE001 — Vidgen chập chờn: vẫn đếm tệp, chỉ không biết ảnh nào đang chạy
        rows = {}
    queue = {i: r.get("state", "") for i, r in rows.items()}
    lat = os.path.join(HERE, "sach-tai-ve", f"b1-{book.get('number')}", "lat")
    items, notes = book_parts(lat, os.path.expanduser("~/idiom-covers"), queue, book.get("lessons") or [])
    project["progress"] = items + list(project.get("progress") or [])
    project.setdefault("notes", []).extend(notes)
    if project.get("workers"):
        steps = steps_of(jobs)
        for row in project["workers"]:
            if row["name"] in steps:
                row["steps"] = steps[row["name"]]
        crons = [cron_row(*c, beat=os.path.join(HERE, "..", "media", "tranh-tu-dong", "nhip")) if c[0] == "idiom-tranh-tu-dong" else cron_row(*c) for c in CRONS]
        import mon_dang_lam as mon
        for row in crons:
            if row["name"] == "idiom-tranh-tu-dong" and rows:     # máy im thì chính bước tranh nói «không thấy máy báo từ…»
                at = mon.to_epoch(row.get("at"))
                row["steps"] = {"pictures": picture_step(rows, beat={"at": at, "exact": bool(row.get("beat"))} if at else None, now=time.time())}
        project["workers"] = project["workers"] + container_workers() + crons
    text = json.dumps(project, ensure_ascii=False)
    if "--dry-run" in argv:
        print(text[:2000]); return 0
    container = os.environ.get("REDIS_CONTAINER", "feedbackme-redis-1")
    subprocess.run(["docker", "exec", "-i", container, "redis-cli", "-x", "SET", KEY], input=text.encode(), check=True, capture_output=True, timeout=60)
    print("đã ghi", KEY, project["stats"][0]["value"], flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
