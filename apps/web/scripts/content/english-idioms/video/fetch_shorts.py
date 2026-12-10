"""Trên máy chủ 224 (cron 15 phút): lấy các bộ video dọc 232 đã gửi qua Vidgen (short/auto_shorts.py) rồi thêm vào kênh
English Idioms trên limio.vn/shorts bằng ../up-shorts.sh --them. Một lượt rồi thoát:

  python3 fetch_shorts.py [--dry-run]

Mỗi thành ngữ chỉ đăng bản dựng mới nhất; bản đã đăng ghi ở video/shorts-applied.json. Tệp tải về ở video/shorts-tai-ve/.
"""
import json, os, re, subprocess, sys, time, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "media"))
sys.path.insert(0, HERE)

APPLIED = os.path.join(HERE, "shorts-applied.json")
UP = os.path.join(HERE, "..", "up-shorts.sh")
NAME = re.compile(r"[a-z0-9][a-z0-9-]*\.(mp4|jpg)|index\.json")


def choose(jobs, applied):
    """Mỗi thành ngữ lấy việc gửi có bản dựng mới nhất, mới hơn bản đã đăng. Trả danh sách theo mã."""
    best = {}
    for job in jobs:
        r = job.get("result") or {}
        if not job.get("file") or not {"code", "fp", "name", "sha256", "built"} <= set(r):
            continue
        if r["code"] not in best or r["built"] > best[r["code"]]["result"]["built"]:
            best[r["code"]] = job
    out = []
    for code, job in sorted(best.items()):
        done = applied.get(code) or {}
        if job["result"]["fp"] != done.get("fp") and job["result"]["built"] > done.get("built", -1):
            out.append(job)
    return out


def unpack(zip_path, folder):
    """Giải nén một bộ video: chỉ nhận tên tệp gọn nằm ngay trong gói. Trả các dòng của index.json, đủ tệp mới nhận."""
    with zipfile.ZipFile(zip_path) as z:
        odd = [m.filename for m in z.infolist() if not NAME.fullmatch(m.filename)]
        if odd:
            raise RuntimeError(f"gói video có tên tệp lạ: {odd[0]}")
        z.extractall(folder)
    with open(os.path.join(folder, "index.json"), encoding="utf-8") as f:
        rows = json.load(f)
    missing = [r[k] for r in rows for k in ("video", "poster") if not os.path.exists(os.path.join(folder, r[k]))]
    if not rows or missing:
        raise RuntimeError(f"gói video thiếu tệp: {missing[:2]}")
    return rows


def main():
    from vidgen import call
    from fetch import download
    applied = {}
    if os.path.exists(APPLIED):
        with open(APPLIED) as f: applied = json.load(f)
    jobs = choose(call("GET", "/jobs?state=done&group=idiom-shorts-publish&limit=500").get("jobs", []), applied)
    if not jobs:
        return 0
    base = os.path.join(HERE, "shorts-tai-ve")
    batch = os.path.join(base, "dot-" + time.strftime("%m%d-%H%M%S"))
    os.makedirs(batch, exist_ok=True)
    rows, got = [], []
    for job in jobs:
        r = job["result"]
        try:
            folder = os.path.join(base, f"{r['code']}-{r['fp']}")
            os.makedirs(folder, exist_ok=True)
            mine = unpack(download(job, folder), folder)
            for row in mine:
                for k in ("video", "poster"):
                    target = os.path.join(batch, row[k])
                    if not os.path.exists(target): os.link(os.path.join(folder, row[k]), target)
            rows += mine
            got.append(r)
        except Exception as e:
            print("bộ video", r["code"], "chưa lấy được:", f"{type(e).__name__}: {e}"[:300], flush=True)
    if not rows:
        return 1
    with open(os.path.join(batch, "index.json"), "w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False, indent=1)
    if "--dry-run" in sys.argv:
        print("sẽ đăng", len(rows), "video:", [r["code"] for r in got], flush=True)
        return 0
    subprocess.run(["bash", UP, batch, "--them"], check=True, timeout=3600)
    for r in got:
        applied[r["code"]] = {"fp": r["fp"], "built": r["built"]}
    with open(APPLIED + ".tmp", "w") as f: json.dump(applied, f, indent=1)
    os.replace(APPLIED + ".tmp", APPLIED)
    print("đã đăng video dọc của", [r["code"] for r in got], flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
