"""Gom bài theo luật (pack.py) rồi nhờ Qwen đặt tên tiếng Anh cho từng bài → syllabus.json. Chạy trên server 232:

    python3 title.py

Tên bài không được trùng nhau và không được trùng tên chủ đề của chương trình đã tham khảo (banned_titles.json).
"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "qwen")]
if "QWEN_BASE" not in os.environ:
    ip = subprocess.run(["docker", "inspect", "vllm-qwen35", "--format", "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}"],
                        capture_output=True, text=True, check=True).stdout.split()[0]
    os.environ["QWEN_BASE"] = f"http://{ip}:8000/v1"
from families import FAMILIES  # noqa: E402
from pack import metrics, pack  # noqa: E402
from qwenlib import ask_json  # noqa: E402

SEED = 20261205


def plain(title):
    return re.sub(r"[^a-z]+", " ", title.lower()).strip()


def main():
    items = json.loads((HERE / "pool.json").read_text())
    labels = json.loads((HERE / "labels.json").read_text())
    for i in items:
        i.update(labels[i["id"]])
    lessons = pack(items, seed=SEED)
    banned = {plain(t) for t in json.loads((HERE / "banned_titles.json").read_text())}
    by = {i["id"]: i for i in items}
    path = HERE / "titles.json"
    titles = json.loads(path.read_text()) if path.exists() else {}
    for n, lesson in enumerate(lessons, 1):
        key = ",".join(lesson["ids"])
        used = banned | {plain(t) for t in titles.values()}
        if key in titles:
            continue
        for _ in range(5):
            prompt = ("Write one short English lesson title (3 to 6 words, plain and vivid, no colon, no quotes) for a lesson with these six idioms.\n"
                      f"Main situation: {FAMILIES[lesson['family']]}.\n"
                      + "\n".join(f'- {by[i]["i"]}: {by[i]["m"]}' for i in lesson["ids"])
                      + "\nDo not use any of these titles: " + "; ".join(sorted(used)[-80:])
                      + '\nReply with JSON only: {"title": "..."}')
            title = str(ask_json(prompt, temperature=0.8, max_tokens=4000).get("title", "")).strip().strip('."')
            if 2 <= len(title.split()) <= 7 and plain(title) not in used:
                titles[key] = title
                break
        else:
            titles[key] = f"{FAMILIES[lesson['family']].split(',')[0].capitalize()} {n}"
        path.write_text(json.dumps(titles, indent=1))
        if n % 20 == 0:
            print(f"{n}/{len(lessons)}", flush=True)
    out = [{"n": n, "title": titles[",".join(l["ids"])], "family": l["family"],
            "idioms": [{k: by[i][k] for k in ("id", "i", "m", "qq", "level")} for i in l["ids"]]} for n, l in enumerate(lessons, 1)]
    report = metrics(lessons, items)
    (HERE / "syllabus.json").write_text(json.dumps({"seed": SEED, "metrics": report, "lessons": out}, ensure_ascii=False, indent=1))
    print("xong:", report)


if __name__ == "__main__":
    main()
