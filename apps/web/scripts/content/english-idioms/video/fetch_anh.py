"""Trên 224 (container idiom-video-en): lấy video thành ngữ Book 2+ mà 232 đã dựng (build_anh.py) và gửi qua Vidgen, rồi thay vào bài. Một lượt rồi thoát.

  python3 fetch_anh.py [--dry-run] [--jobs <tệp JSON các mã việc>]

Chạy bằng cron của 224 (cùng khoá /tmp/limio-nhap-224.lock với các việc nhập bài khác, khỏi ghi đè lên nhau):
  */15 * * * * flock -n /tmp/idiom-fetch-anh.lock flock -w 600 /tmp/limio-nhap-224.lock docker exec -w /app/apps/web idiom-video-en \\
      python3 scripts/content/english-idioms/video/fetch_anh.py >> <thư mục video>/anh.log 2>&1

Mỗi thành ngữ là một việc `idiom-publish-anh` đã xong, xếp nhóm theo Book (`idiom-publish-anh-b02`…); thành ngữ nào có bản dựng mới (dấu khác bản đã gắn) thì tải về, gắn vào mục của nó trong bài.
Bài chỉ có một phần thành ngữ có video thì phần còn lại giữ tranh, đến khi đủ khung đạt thì 232 dựng nốt. Tệp tải về ở video/tai-ve-anh/l<bài>/,
bản đã gắn ghi ở video/applied-anh.json, thành ngữ không có trong bài ghi ở video/missing-anh.json, bản cũ của bài ở video/backups/.
"""
import json, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fetch                      # dùng lại cách tải và đối chiếu sha256 của bộ video Book 1
from fetch import call

WEB = fetch.WEB
APPLIED, MISSING = os.path.join(HERE, "applied-anh.json"), os.path.join(HERE, "missing-anh.json")
KIND = "idiom-publish-anh"
FIRST = 606                       # Book 1 (601–605) đã có video nhà Rosie, do fetch.py lo
LIMIT = 500                       # Vidgen trả nhiều nhất chừng này việc mỗi nhóm, việc cũ nhất trước
GROUPS = [f"{KIND}-b{n:02d}" for n in range(2, 41)]      # một nhóm mỗi Book, khớp group_of trong build_anh.py
RETRY_AFTER = 3600                # bài gắn lỗi thì một giờ sau thử lại


def read(path):
    if not os.path.exists(path): return {}
    with open(path) as f: return json.load(f)


def write(path, data):
    with open(path + ".tmp", "w") as f: json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(path + ".tmp", path)


def done_jobs():
    """Việc gửi video đã xong của mọi Book. Nhóm chạm mức LIMIT thì báo ra log: các bản dựng sau đang bị khuất."""
    jobs = []
    for group in GROUPS:
        got = call("GET", f"/jobs?state=done&group={group}&limit={LIMIT}").get("jobs", [])
        if len(got) >= LIMIT: print("nhóm", group, "đã đủ", LIMIT, "việc, video dựng sau sẽ không thấy", flush=True)
        jobs += got
    return jobs


def jobs_by_id(ids):
    """Đọc từng việc theo mã, cho những việc nằm ngoài danh sách nhóm."""
    found = [call("GET", f"/jobs/{i}") for i in ids]
    return [j.get("job") or j for j in found]


def choose(jobs, applied, now=0):
    """{bài: {mã: việc}}: bản dựng mới nhất của mỗi thành ngữ chưa gắn (dấu khác bản đã gắn và dựng mới hơn), bài lỗi gần đây thì để sau."""
    newest = {}
    for job in jobs:
        r = job.get("result") or {}
        if job.get("file") and {"code", "lesson", "fp", "name", "sha256", "vtt", "built"} <= set(r) and int(r["lesson"]) >= FIRST:
            if r["code"] not in newest or r["built"] > newest[r["code"]]["result"]["built"]: newest[r["code"]] = job
    out = {}
    for code, job in sorted(newest.items()):
        r, have = job["result"], applied.get(code) or {}
        if have.get("fp") == r["fp"] or r["built"] <= have.get("built", -1): continue
        if now - (applied.get(f"loi-{r['lesson']}") or {}).get("at", -RETRY_AFTER) < RETRY_AFTER: continue
        out.setdefault(int(r["lesson"]), {})[code] = job
    return out


def prepare(lesson, found):
    """Tải video, viết phụ đề, cắt ảnh bìa, viết films.json cho apply-anh.ts."""
    folder = os.path.join(HERE, "tai-ve-anh", f"l{lesson:03d}")
    os.makedirs(folder, exist_ok=True)
    films = []
    for code, job in found.items():
        r = job["result"]
        path = fetch.download(job, folder)
        stem = os.path.basename(r["name"])[:-4]
        with open(os.path.join(folder, stem + ".vtt"), "w", encoding="utf-8") as f: f.write(r["vtt"])
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", "1", "-i", path, "-frames:v", "1", "-q:v", "3", os.path.join(folder, stem + ".jpg")], check=True)
        films.append({"key": f"bai{code}", "code": code, "idiom": r["idiom"], "mp4": stem + ".mp4", "vtt": stem + ".vtt", "jpg": stem + ".jpg"})
    with open(os.path.join(folder, "films.json"), "w", encoding="utf-8") as f: json.dump({"lesson": lesson, "films": films}, f, ensure_ascii=False, indent=1)
    return folder, films


def main():
    dry = "--dry-run" in sys.argv
    applied, missing = read(APPLIED), read(MISSING)
    if "--jobs" in sys.argv:
        with open(sys.argv[sys.argv.index("--jobs") + 1]) as f: jobs = jobs_by_id(json.load(f))
    else: jobs = done_jobs()
    failed = 0
    for lesson, found in choose(jobs, applied, time.time()).items():
        try:
            folder, films = prepare(lesson, found)
            command = ["npx", "tsx", os.path.join(HERE, "apply-anh.ts"), "--dir", folder, "--backup", os.path.join(HERE, "backups")]
            subprocess.run(command + (["--dry-run"] if dry else []), cwd=WEB, check=True, timeout=1800)
            result = read(os.path.join(folder, "result.json"))
        except Exception as e:
            failed += 1; applied[f"loi-{lesson}"] = {"at": int(time.time())}; write(APPLIED, applied)
            print("bài", lesson, "chưa gắn được:", f"{type(e).__name__}: {e}"[:300], flush=True); continue
        if dry: continue
        applied.pop(f"loi-{lesson}", None)
        for film in films:
            r = found[film["code"]]["result"]
            if f"bai{film['code']}" in result["placed"]:
                applied[film["code"]] = {"fp": r["fp"], "built": r["built"], "clips": r.get("clips", 0)}; missing.pop(film["code"], None)
            else:
                applied[film["code"]] = {"fp": r["fp"], "built": r["built"], "missing": True}      # không có trong bài: thử lại khi 232 dựng bản mới
                missing[film["code"]] = {"idiom": film["idiom"], "lesson": lesson}
        write(APPLIED, applied); write(MISSING, missing)
        print(f"đã gắn video cho bài {lesson}: {len(result['placed'])} thành ngữ" + (f", không thấy trong bài: {len(result['missing'])}" if result["missing"] else ""), flush=True)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
