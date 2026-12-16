"""Gắn tiếng đọc, tranh mực vào bài của Book mới (mặc định Book 34–35; --book b36 cho Book 36). Chạy trên 224, gọi lại được.

  python3 gan_media_b34.py tieng [--book b36] [--dry-run]
  python3 gan_media_b34.py tranh [--bo b34-3,b35-7] [--dry-run]     # --bo: tranh chưa đạt, chờ vẽ lại

ke-hoach-<book>.json: mỗi bài một danh sách mục {n, id, folder, name}; state-<book>.json: mã bài trên web (apply-syllabus.ts ghi).
"""
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
INSIDE = "/app/apps/web/scripts/content/english-idioms"


def main():
    what, dry = sys.argv[1], "--dry-run" in sys.argv
    skip = set(sys.argv[sys.argv.index("--bo") + 1].split(",")) if "--bo" in sys.argv else set()
    ext, field = {"tieng": (".mp4", "audio"), "tranh": (".webp", "image")}[what]
    book = sys.argv[sys.argv.index("--book") + 1] if "--book" in sys.argv else "b34"
    plan = json.load(open(os.path.join(HERE, f"ke-hoach-{book}.json"), encoding="utf-8"))
    state = json.load(open(os.path.join(HERE, f"state-{book}.json"), encoding="utf-8"))
    work = os.path.join(ROOT, "media", f"gan-{book}")
    os.makedirs(work, exist_ok=True)
    missing, failed = [], []
    for lesson in plan:
        ops = []
        for item in lesson["items"]:
            source = os.path.join(ROOT, "media", item["folder"], item["id"] + ext)
            if item["id"] in skip or not os.path.exists(source):
                missing.append(item["id"])
                continue
            shutil.copyfile(source, os.path.join(work, item["id"] + ext))
            op = {"n": item["n"], field: item["id"] + ext}
            if field == "image":
                op["alt"] = item["name"]
            ops.append(op)
        if not ops:
            continue
        name = f"plan-{lesson['lesson']}-{what}.json"
        json.dump(ops, open(os.path.join(work, name), "w", encoding="utf-8"), ensure_ascii=False)
        command = ["bash", os.path.join(HERE, "run-ts.sh"), "../../attach-idiom-media.ts", "--course", "english-idioms",
                   "--lesson-id", state["lessons"][lesson["key"]], "--dir", f"{INSIDE}/media/gan-{book}", "--plan", f"{INSIDE}/media/gan-{book}/{name}"]
        out = subprocess.run(command + (["--dry-run"] if dry else []), capture_output=True, text=True, timeout=600).stdout
        ok = ("(dry-run) sửa khối" in out) if dry else ("✔ sửa khối" in out or "đã có" in out)
        print(f"bài {lesson['lesson']}: {len(ops)} {what} {'ok' if ok else 'LỖI'}", flush=True)
        if not ok:
            failed.append(lesson["lesson"])
            print(out[-1500:], flush=True)
    print("còn thiếu:", len(missing), missing[:60])
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
