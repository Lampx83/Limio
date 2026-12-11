"""Trên 232: bảng tiến độ English Idioms Book 1 cho trang quản trị «Tiến độ học liệu» (thầy 07/12/2026: muốn xem phần trăm hoàn thành).

  python3 tien_do.py            # tính và in bảng, không gửi
  python3 tien_do.py --push     # gửi một lần qua hàng đợi Vidgen (việc idiom-progress)
  python3 tien_do.py --loop     # dịch vụ idiom-tien-do: tính mỗi 10 phút, gửi khi bảng đổi hoặc đã 1 giờ chưa gửi
  python3 tien_do.py install    # cài và bật dịch vụ idiom-tien-do

232 và 224 không gọi nhau được: 232 gửi bảng qua Vidgen; video/tien_do_224.py trên 224 điền hai cột «Lên web», «Sách lật»
rồi ghi Redis `ops:content-progress:english-idioms` (khuôn bảng: apps/web/src/app/admin/tien-do-hoc-lieu/page.tsx).
Một khung hay clip chỉ tính XONG khi tệp HIỆN TẠI đã qua soát (soat.passed, đúng md5). Không đếm theo dòng «xong» trong nhật ký
worker: nhật ký còn tính cả bản cũ trước khi sinh lại Full HD.
"""
import datetime, hashlib, json, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "media"), os.path.join(HERE, "..", "video")]
import soat
from lessons import FRAMES, LESSON_FILMS

KIND, WORKER = "idiom-progress", "limio-idiom-progress"
PROJECT = "english-idioms"
LESSONS = (601, 602, 603, 604, 605)
TOPICS = {601: "Effort", 602: "Learning", 603: "Love", 604: "Choices", 605: "Feelings"}   # như LESSON_TOPICS trong video/build.py
CLIPS = ("c1", "c2", "c3", "c4")
COLUMNS = [{"key": "khung", "label": "Khung hình"}, {"key": "clip", "label": "Clip"}, {"key": "rap", "label": "Ráp phim"},
           {"key": "web", "label": "Lên web"}, {"key": "sach", "label": "Sách lật"}]
# Hàng của bảng Từng phim theo thứ tự làm: ảnh cảnh 1, clip cảnh 1, ảnh cảnh 2... (clip cN sinh từ ảnh FRAMES[N-1], xem soat.source_of)
SCENE_COLUMNS = [col for i, (frame, clip) in enumerate(zip(FRAMES, CLIPS), 1)
                 for col in ({"key": frame, "label": f"Cảnh {i}: ảnh"}, {"key": clip, "label": f"Cảnh {i}: clip"})]
SERVICES = (("idiom-film", "Sinh khung và clip, soát rồi sinh lại"), ("idiom-build", "Ráp phim bài đủ khung, clip; gửi sang 224"),
            ("idiom-book", "Dựng sách lật khi có bài mới"))
EVERY, HEARTBEAT = 600, 3600


PER_BOOK, FIRST = 5, 601                # mỗi Book 5 bài; bài 601 là bài 1 của Book 1 (mã 600+n chỉ là mã máy, không hiện cho người đọc)


def place(lesson):
    """(Book, bài thứ mấy trong Book) của một mã bài."""
    return (lesson - FIRST) // PER_BOOK + 1, (lesson - FIRST) % PER_BOOK + 1


def films(lesson):
    return sorted(k for k in LESSON_FILMS if k.startswith(f"bai{lesson:03d}"))


def piece(key, verdicts, md5):
    """Ô của một khung/clip: done = tệp hiện tại đã soát đạt; partial = có tệp nhưng chưa đạt; todo = chưa có tệp."""
    if soat.passed(key, verdicts, md5): return {"state": "done"}
    now = md5(key)
    if now is None: return {"state": "todo", "detail": "chưa sinh"}
    entry = verdicts.get(key) or {}
    problems = "; ".join(entry.get("problems") or [])
    if entry.get("review"): return {"state": "partial", "detail": "CẦN NGƯỜI XEM: " + (problems or "hết lượt sinh lại")}
    if entry.get("md5") == now and problems: return {"state": "partial", "detail": "không đạt, đang sinh lại: " + problems}
    return {"state": "partial", "detail": "chờ soát"}


def count_cell(cells):
    done = sum(c["state"] == "done" for c in cells)
    started = any(c["state"] != "todo" for c in cells)
    state = "done" if done == len(cells) else ("partial" if started else "todo")
    return {"state": state, "detail": f"{done}/{len(cells)} đã soát đạt"}


def rap_cell(lesson, ready, entry, fp):
    """Ráp phim: xong khi bản ráp từ đúng các tệp hiện tại đã gửi hết sang 224."""
    files = (entry or {}).get("files") or {}
    shipped = bool(files) and all(f.get("done") for f in files.values())
    if not ready:
        return {"state": "partial", "detail": "đã gửi bản cũ; bản mới chờ đủ khung, clip"} if shipped else {"state": "todo", "detail": "chờ đủ khung, clip"}
    if entry and entry.get("fp") == fp:
        if shipped: return {"state": "done", "detail": f"đã gửi 224 (bản {fp})"}
        if files: return {"state": "partial", "detail": "ráp xong, đang gửi"}
    return {"state": "partial", "detail": "đang ráp"}


def build_project(verdicts, md5, build_state, fingerprint, services, now=None):
    """Bảng kiểu Project của trang Tiến độ học liệu; cột «Lên web», «Sách lật» để 224 điền (mỗi hàng bài mang fp bản đã gửi)."""
    lesson_rows, film_rows = [], []
    frames_all, clips_all = [], []
    for lesson in LESSONS:
        frame_cells, clip_cells = [], []
        for film in films(lesson):
            cells = {p: piece(f"{film}-{p}", verdicts, md5) for p in FRAMES + CLIPS}
            frame_cells += [cells[p] for p in FRAMES]; clip_cells += [cells[p] for p in CLIPS]
            book, nth = place(lesson)
            number = (nth - 1) * len(films(lesson)) + films(lesson).index(film) + 1      # phim thứ mấy trong Book
            film_rows.append({"label": f"{number} · {LESSON_FILMS[film]['idiom']}", "sub": f"Book {book}, bài {nth}", "cells": cells})
        frames_all += frame_cells; clips_all += clip_cells
        entry = build_state.get(str(lesson))
        ready = soat.ready(lesson, verdicts, md5)
        rap = rap_cell(lesson, ready, entry, fingerprint(lesson, md5) if ready else None)
        shipped = (entry or {}).get("fp") if rap["state"] == "done" else None
        book, nth = place(lesson)
        first = (nth - 1) * len(films(lesson)) + 1
        lesson_rows.append({"label": f"Bài {nth} · {TOPICS[lesson]}", "sub": f"Book {book}, phim {first}–{first + len(films(lesson)) - 1}", "lesson": lesson, "fp": shipped,
                            "cells": {"khung": count_cell(frame_cells), "clip": count_cell(clip_cells), "rap": rap,
                                      "web": {"state": "todo", "detail": "224 chưa điền"}, "sach": {"state": "todo", "detail": "224 chưa điền"}}})
    pieces = frames_all + clips_all
    redo = sum(c["state"] == "partial" and c.get("detail", "").startswith("không đạt") for c in pieces)
    review = sum(c["state"] == "partial" and c.get("detail", "").startswith("CẦN NGƯỜI XEM") for c in pieces)
    done = sum(c["state"] == "done" for c in pieces)
    when = datetime.datetime.fromtimestamp(now if now is not None else time.time(), datetime.timezone.utc).isoformat(timespec="seconds")
    return {
        "id": PROJECT, "title": "English Idioms · Book 1", "subtitle": "Phim Video nhà Rosie: 5 bài × 6 phim, máy 232 sinh và soát, 224 đăng lên web",
        "updatedAt": when, "link": {"label": "Sách lật Book 1", "href": "/read/english-idioms"},
        "stats": [{"label": "Khung + clip đã soát đạt", "value": f"{done}/{len(pieces)}", "hint": f"{round(100 * done / len(pieces)) if pieces else 0}%"},
                  {"label": "Đang sinh lại", "value": str(redo), "hint": "soát thấy lỗi (chữ, thừa tay, sai thoại...), đổi hạt giống"},
                  {"label": "Cần người xem", "value": str(review), "hint": "hết lượt tự sinh lại"}],
        "pipelines": [{"name": name, "status": "đang chạy" if services.get(name) else "đang dừng", "note": note} for name, note in SERVICES],
        "groups": [{"id": "bai", "title": "Book 1: từng bài", "note": "Ô «Khung hình», «Clip»: số đã soát đạt trên 24. «Lên web», «Sách lật» do 224 điền.",
                    "columns": COLUMNS, "rows": lesson_rows},
                   {"id": "phim", "title": "Book 1: từng phim (1–30), ảnh và clip của 4 cảnh", "collapsed": True,
                    "columns": SCENE_COLUMNS, "rows": film_rows}],
        "notes": ["Chỉ tính xong khi tệp hiện tại đã qua máy soát (chữ trong hình, thừa tay, câu thoại); bản cũ trước Full HD không tính.",
                  "Máy soát không thay mắt người: phim đã đạt vẫn cần người xem trước khi dùng nơi khác."],
    }


# ---- đọc trạng thái thật trên 232 ----
_md5_cache = {}


def cached_md5(key):
    """md5 của tệp hiện tại, nhớ theo (mtime, size) để không đọc lại 240 tệp mỗi 10 phút."""
    from worker import path_of
    path = path_of(key)
    try: st = os.stat(path)
    except OSError: return None
    mark = (st.st_mtime_ns, st.st_size)
    if _md5_cache.get(path, (None,))[0] != mark:
        with open(path, "rb") as f: _md5_cache[path] = (mark, hashlib.md5(f.read()).hexdigest())
    return _md5_cache[path][1]


def read(path):
    try:
        with open(path, encoding="utf-8") as f: return json.load(f)
    except (OSError, ValueError): return {}


def collect():
    from worker import OUT
    from build import fingerprint
    active = {}
    for name, _ in SERVICES:
        try: active[name] = subprocess.run(["systemctl", "--user", "is-active", name], capture_output=True, text=True, timeout=30).stdout.strip() == "active"
        except (OSError, subprocess.SubprocessError): active[name] = False
    import workers232
    project = build_project(read(os.path.join(OUT, "soat.json")), cached_md5, read(os.path.join(OUT, "..", "build.json")), fingerprint, active)
    project["workers"] = workers232.collect()          # bảng «Worker đang chạy» trên trang quản trị (thầy 10/12/2026)
    try:
        from vidgen import call
        workers232.add_steps(project["workers"], call)  # đang làm đúng món gì, Book mấy, Lesson mấy (thầy 11/12/2026)
    except Exception as e:  # noqa: BLE001 — hỏng phần này vẫn phải gửi được bảng tiến độ
        print("không ghi được món đang làm:", f"{type(e).__name__}: {e}"[:200], flush=True)
    return project


def digest(project):
    return hashlib.md5(json.dumps({k: v for k, v in project.items() if k != "updatedAt"}, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


PARAMS_MAX = 3900                     # Vidgen nhận params dưới 4096 ký tự; bảng đầy đủ ~15 KB, nén gzip + base64 còn ~2,4 KB


def squeeze(data):
    """JSON → gzip + base64."""
    import base64, gzip
    return base64.b64encode(gzip.compress(json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode(), 9)).decode()


def split_steps(project):
    """Tách «steps» (món đang làm) khỏi bảng: gửi chung thì quá cỡ params và bảng Từng phim bị lược."""
    workers = project.get("workers") or []
    steps = {w["name"]: w["steps"] for w in workers if w.get("steps")}
    if not steps:
        return project, {}
    return {**project, "workers": [{k: v for k, v in w.items() if k != "steps"} for w in workers]}, steps


def pack(project):
    """Bảng nén gzip + base64 cho vừa params của Vidgen. Quá cỡ thì bỏ dần lời giải thích ở bảng Từng phim (trước hết những ô
    chỉ ghi «chưa sinh», «chờ soát») rồi bỏ cả bảng đó."""
    import copy
    z = squeeze
    text = z(project)
    if len(text) <= PARAMS_MAX: return text
    slim = copy.deepcopy(project)
    for keep_problems in (True, False):
        for g in slim["groups"][1:]:
            for r in g["rows"]:
                for c in r["cells"].values():
                    if not keep_problems or c.get("detail") in ("chưa sinh", "chờ soát"): c.pop("detail", None)
        text = z(slim)
        if len(text) <= PARAMS_MAX: return text
    slim["groups"] = slim["groups"][:1]
    slim.setdefault("notes", []).append("Bảng Từng phim quá lớn để gửi qua Vidgen nên bị lược.")
    return z(slim)


def push(call, project):
    """Việc idiom-progress mang bảng (nén) trong params, thêm một việc mang «món đang làm»; tự nhận và đóng chúng để hàng đợi không treo."""
    # một nhóm mỗi ngày: Vidgen không trả quá 1000 việc một nhóm và không cho sắp mới trước, dồn một nhóm thì trang sẽ kẹt ở bảng cũ
    bare, steps = split_steps(project)
    key = f"{KIND}:{PROJECT}:{digest(project)[:12]}:{project['updatedAt'][:13]}"
    job = {"kind": KIND, "label": "Idioms tiến độ · Book 1", "group": f"{KIND}-{project['updatedAt'][:10]}", "group_label": "Idioms: bảng tiến độ",
           "media": "video", "est_seconds": 1, "gpu_plan": "none"}
    jobs = [{**job, "params": {"z": pack(bare)}, "dedupe_key": key}]
    if steps:
        jobs.append({**job, "label": "Idioms tiến độ · món đang làm", "params": {"s": squeeze({"at": project["updatedAt"], "steps": steps})}, "dedupe_key": key + ":s"})
    call("POST", "/jobs", {"jobs": jobs})
    for _ in range(20):
        job = (call("POST", "/jobs/claim", {"worker": WORKER, "kinds": [KIND]}) or {}).get("job")
        if not job: break
        call("POST", f"/jobs/{job['id']}/done", {"worker": WORKER, "result": {"project": PROJECT}})


def install():
    unit = os.path.expanduser("~/.config/systemd/user/idiom-tien-do.service")
    os.makedirs(os.path.dirname(unit), exist_ok=True)
    with open(unit, "w") as f:
        f.write("[Unit]\nDescription=Bang tien do English Idioms Book 1 cho trang quan tri Limio\n\n[Service]\n"
                f"ExecStart=/usr/bin/python3 -u {os.path.abspath(__file__)} --loop\nEnvironment=FILM_OUT=%h/idiom-film/out GENAI_LOCAL=1\n"
                "Restart=on-failure\nRestartSec=60\n\n[Install]\nWantedBy=default.target\n")
    subprocess.run(["systemctl", "--user", "daemon-reload"], check=True)
    subprocess.run(["systemctl", "--user", "enable", "--now", "idiom-tien-do"], check=True)
    print("đã bật idiom-tien-do")


def main(argv):
    if "install" in argv: return install()
    if "--push" not in argv and "--loop" not in argv:
        print(json.dumps(collect(), ensure_ascii=False, indent=1)); return 0
    from vidgen import call
    last, sent_at = None, 0.0
    while True:
        try:
            project = collect()
            if digest(project) != last or time.time() - sent_at > HEARTBEAT:
                push(call, project); last, sent_at = digest(project), time.time()
                print(time.strftime("%H:%M"), "đã gửi bảng tiến độ", project["stats"][0]["value"], flush=True)
        except Exception as e:  # noqa: BLE001 — Vidgen chập chờn hay tệp đang ghi dở: thử lại lượt sau
            print(time.strftime("%H:%M"), "chưa gửi được:", f"{type(e).__name__}: {e}"[:200], flush=True)
        if "--loop" not in argv: return 0
        time.sleep(EVERY)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
