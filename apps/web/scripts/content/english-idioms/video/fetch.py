"""Trên 224 (container idiom-video-en): lấy bộ video tiếng Anh mà 232 đã gửi qua Vidgen rồi thay vào bài. Một lượt rồi thoát.

  python3 fetch.py [--dry-run]

Mỗi bài cần đủ mọi việc `idiom-publish` (mỗi phim một tệp và video mở bài) đã xong của cùng một bản ráp. Tệp tải về ở video/tai-ve/l00N-<bản ráp>/, đối chiếu
sha256; bản đã gắn ghi ở video/applied.json; bản cũ của bài ghi ở video/backups/.
"""
import hashlib, json, os, subprocess, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "media"))
from vidgen import call

WEB = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))        # apps/web
APPLIED = os.path.join(HERE, "applied.json")
REORDERED = 600   # khoá đã xếp lại bài dễ lên trước: phim mang số bài cũ (dưới 600) nay trỏ sang bài khác, không gắn nữa
urlopen = urllib.request.urlopen


def names_of(lesson):
    films = "abcdef" if lesson >= 500 else "abcd"                      # mã 500+n: đề cương 6 thành ngữ
    return [f"rosie-bai{lesson:03d}{x}.mp4" for x in films] + [f"gioithieu-l{lesson:03d}en-01.mp4"]


def choose(jobs, applied, first=0):
    """{bài: bản ráp mới nhất đã đủ tệp mà chưa gắn}."""
    builds = {}
    for job in jobs:
        r = job.get("result") or {}
        if job.get("file") and {"lesson", "fp", "name", "sha256"} <= set(r) and int(r["lesson"]) >= first:
            builds.setdefault((int(r["lesson"]), r["fp"]), {})[r["name"]] = job
    best = {}
    for (lesson, fp), found in builds.items():
        if not set(names_of(lesson)) <= set(found): continue
        built = max(j["result"].get("built", 0) for j in found.values())
        if lesson not in best or built > best[lesson]["built"]:
            best[lesson] = {"fp": fp, "built": built, "jobs": {n: found[n] for n in names_of(lesson)}}
    return {n: b for n, b in sorted(best.items()) if applied.get(str(n)) != b["fp"] and b["built"] > applied.get(f"built-{n}", -1)}


def sha(path):
    with open(path, "rb") as f: return hashlib.sha256(f.read()).hexdigest()


def download(job, folder):
    r = job["result"]
    path = os.path.join(folder, os.path.basename(r["name"]))
    if os.path.exists(path) and sha(path) == r["sha256"]: return path
    link = call("GET", f"/jobs/{job['id']}/file")
    with urlopen(link["url"], timeout=1800) as source, open(path + ".part", "wb") as target:
        while True:
            chunk = source.read(1 << 20)
            if not chunk: break
            target.write(chunk)
    if sha(path + ".part") != r["sha256"]: raise RuntimeError(f"tệp tải về sai nội dung: {r['name']}")
    os.replace(path + ".part", path)
    return path


def prepare(lesson, build):
    """Tải video của bài, viết phụ đề, cắt ảnh bìa, viết films.json cho apply-video.ts."""
    folder = os.path.join(HERE, "tai-ve", f"l{lesson:03d}-{build['fp']}")
    os.makedirs(folder, exist_ok=True)
    entries = []
    for name, job in build["jobs"].items():
        path = download(job, folder)
        stem = name[:-4]
        intro = name.startswith("gioithieu")
        with open(os.path.join(folder, stem + ".vtt"), "w", encoding="utf-8") as f: f.write(job["result"]["vtt"])
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", "2" if intro else "1", "-i", path, "-frames:v", "1", "-q:v", "3", os.path.join(folder, stem + ".jpg")], check=True)
        entry = {"mp4": name, "vtt": stem + ".vtt", "jpg": stem + ".jpg"}
        if intro:
            entry["seconds"] = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                                                    capture_output=True, text=True, check=True).stdout.strip())
            opening = entry
        else:
            entries.append({**entry, "key": stem.split("-")[1], "idiom": job["result"]["idiom"]})
    with open(os.path.join(folder, "films.json"), "w", encoding="utf-8") as f:
        json.dump({"lesson": lesson, "intro": opening, "films": entries}, f, ensure_ascii=False, indent=1)
    return folder


def main():
    dry = "--dry-run" in sys.argv
    applied = {}
    if os.path.exists(APPLIED):
        with open(APPLIED) as f: applied = json.load(f)
    jobs = call("GET", "/jobs?state=done&group=idiom-publish&limit=500").get("jobs", [])
    failed = 0
    for lesson, build in choose(jobs, applied, first=REORDERED).items():
        try:
            folder = prepare(lesson, build)
            command = ["npx", "tsx", os.path.join(HERE, "apply-video.ts"), "--dir", folder, "--backup", os.path.join(HERE, "backups")]
            subprocess.run(command + (["--dry-run"] if dry else []), cwd=WEB, check=True, timeout=1800)
        except Exception as e:
            failed += 1; print("bài", lesson, "chưa gắn được:", f"{type(e).__name__}: {e}"[:300], flush=True); continue
        if dry: continue
        applied.update({str(lesson): build["fp"], f"built-{lesson}": build["built"]})
        with open(APPLIED + ".tmp", "w") as f: json.dump(applied, f, indent=1)
        os.replace(APPLIED + ".tmp", APPLIED)
        print("đã gắn video tiếng Anh cho bài", lesson, flush=True)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
