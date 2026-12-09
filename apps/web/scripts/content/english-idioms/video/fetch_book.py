"""Trên máy chủ 224 (cron 15 phút, không chạy trong container idiom-video-en vì image đó không có upload-book.ts): lấy bản sách lật
Book 1 mới nhất mà 232 đã gửi qua Vidgen (book/ship_book.py) rồi đăng lên /read/english-idioms bằng ../up-sach.sh (chạy upload-book.ts
trong image web đang chạy, đúng đường đăng tay). Một lượt rồi thoát:

  python3 fetch_book.py [--dry-run] [--force]

Bản dựng lại vì đổi khuôn sách (232: auto_book.py rebuild, kết quả có "rebuild": true) được đăng dù phim không đổi; --force cũng vậy
cho bản đã gửi trước khi có cờ đó (thầy 08/12: sửa khung phim thành ảnh phim nhà Rosie mà sách trên web không đổi).

Chỉ đăng bản có đủ mọi bài của bản đã đăng trước (không lùi về bản ít phim hơn), tệp đúng sha256, giải nén an toàn và có index.html,
xem.html, pages/. Tệp tải về ở video/sach-tai-ve/b1-<số>/; bản đã đăng ghi ở video/sach-applied.json. upload-book.ts ghi đè bản đang
đọc, không xoá tệp cũ; muốn quay lại bản trước thì đăng lại thư mục của bản đó.
"""
import json, os, subprocess, sys, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "media"))
sys.path.insert(0, HERE)
from vidgen import call
from fetch import download

APPLIED = os.path.join(HERE, "sach-applied.json")
NEED = ("index.html", "xem.html", "pages")
UP = os.path.join(HERE, "..", "up-sach.sh")


def choose(jobs, applied, force=False):
    """Việc gửi sách nên đăng: bản dựng mới nhất (built lớn nhất) có tệp, mới hơn bản đã đăng và không thiếu bài nào của bản đó. Không có thì None."""
    best = None
    for job in jobs:
        r = job.get("result") or {}
        if not job.get("file") or not {"number", "lessons", "name", "sha256", "built"} <= set(r):
            continue
        if best is None or r["built"] > best["result"]["built"]:
            best = job
    if best is None:
        return None
    r = best["result"]
    same_films = r.get("sig") and r.get("sig") == applied.get("sig") and r["lessons"] == applied.get("lessons")
    if r["built"] <= applied.get("built", -1) or same_films and not (force or r.get("rebuild")):
        return None
    if not set(applied.get("lessons", [])) <= set(r["lessons"]):
        return None                                                   # bản này thiếu bài đã có phim trên web: không lùi
    return best


def unpack(zip_path, folder):
    """Giải nén zip vào folder; từ chối đường dẫn tuyệt đối, '..' và liên kết."""
    root = os.path.realpath(folder)
    with zipfile.ZipFile(zip_path) as z:
        for m in z.infolist():
            target = os.path.realpath(os.path.join(root, m.filename))
            link = (m.external_attr >> 16) & 0o170000 == 0o120000
            if link or os.path.isabs(m.filename) or not (target == root or target.startswith(root + os.sep)):
                raise RuntimeError(f"tệp sách có đường dẫn lạ: {m.filename}")
        z.extractall(root)
    missing = [n for n in NEED if not os.path.exists(os.path.join(root, n))]
    if missing:
        raise RuntimeError(f"bản sách thiếu {', '.join(missing)}")
    return root


def main():
    dry = "--dry-run" in sys.argv
    applied = {}
    if os.path.exists(APPLIED):
        with open(APPLIED) as f: applied = json.load(f)
    jobs = call("GET", "/jobs?state=done&group=idiom-book-publish&limit=100").get("jobs", [])
    job = choose(jobs, applied, force="--force" in sys.argv)
    if not job:
        return 0
    r = job["result"]
    base = os.path.join(HERE, "sach-tai-ve", f"b1-{r['number']}")
    os.makedirs(base, exist_ok=True)
    try:
        zip_path = download(job, base)
        lat = os.path.join(base, "lat")
        if not os.path.exists(os.path.join(lat, "xem.html")):
            os.makedirs(lat, exist_ok=True)
            unpack(zip_path, lat)
        if dry:
            print("sẽ đăng sách bản", r["number"], "bài", r["lessons"], flush=True); return 0
        subprocess.run(["bash", UP, lat], check=True, timeout=3600)
    except Exception as e:
        print("sách bản", r["number"], "chưa đăng được:", f"{type(e).__name__}: {e}"[:300], flush=True)
        return 1
    applied = {"number": r["number"], "lessons": r["lessons"], "sig": r.get("sig") or {}, "built": r["built"], "job": job["id"]}
    with open(APPLIED + ".tmp", "w") as f: json.dump(applied, f, indent=1)
    os.replace(APPLIED + ".tmp", APPLIED)
    print("đã đăng sách lật bản", r["number"], "bài", r["lessons"], flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
