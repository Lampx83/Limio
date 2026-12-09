"""Trên 224: tải các phim Vietnamese Idioms mà 232 đã dựng xong (việc `vi-idiom-phim` trên hàng đợi Vidgen, kèm tệp) về <thư mục>/vNN.mp4.

  python3 fetch_vi_films.py [thư mục, mặc định ./phim]

Mỗi phim lấy bản xong muộn nhất; bản đã tải ghi ở <thư mục>/jobs.json (mã phim → mã việc) nên chạy lại chỉ tải phim mới dựng lại.
224 và 232 không gọi được nhau, nên tệp đi qua NAS của Vidgen (vi_auto_dung.py tải lên trước khi báo xong).
Sau đó: attach-vi-media.ts --films <thư mục> gắn phim vào bài.
"""
import json, os, re, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from vidgen import call  # noqa: E402

KIND = "vi-idiom-phim"
urlopen = urllib.request.urlopen


def latest(jobs):
    """{mã phim vNN: việc xong muộn nhất có tệp mp4}."""
    best = {}
    for job in jobs:
        key = (job.get("result") or {}).get("key") or (job.get("params") or {}).get("key") or ""
        name = (job.get("file") or {}).get("name", "")
        if job.get("kind") != KIND or job.get("state") != "done" or not re.fullmatch(r"v\d\d", key) or not name.endswith(".mp4"): continue
        if key not in best or job.get("finished_at", 0) > best[key].get("finished_at", 0): best[key] = job
    return dict(sorted(best.items()))


def download(job, path):
    link = call("GET", f"/jobs/{job['id']}/file")
    with urlopen(link["url"], timeout=1800) as source, open(path + ".part", "wb") as target:
        while True:
            chunk = source.read(1 << 20)
            if not chunk: break
            target.write(chunk)
    size = os.path.getsize(path + ".part")
    if size != job["file"]["size"]: raise RuntimeError(f"tệp tải về thiếu: {os.path.basename(path)} {size} / {job['file']['size']} byte")
    os.replace(path + ".part", path)


def main(folder):
    os.makedirs(folder, exist_ok=True)
    record = os.path.join(folder, "jobs.json")
    got = json.load(open(record)) if os.path.exists(record) else {}
    jobs = call("GET", "/jobs?state=done&group=vi-idiom-film&limit=500").get("jobs", [])
    new = 0
    for key, job in latest(jobs).items():
        path = os.path.join(folder, f"{key}.mp4")
        if got.get(key) == job["id"] and os.path.exists(path): continue
        download(job, path)
        got[key] = job["id"]; new += 1
        with open(record + ".tmp", "w") as f: json.dump(got, f, indent=1)
        os.replace(record + ".tmp", record)
        print("đã tải", key, flush=True)
    print(f"phim mới {new} · có sẵn {len(got)}", flush=True)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "phim"))
