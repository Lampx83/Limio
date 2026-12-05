"""Gom bài dễ trước khó sau theo luật (pack.py, ease.json) rồi nhờ Qwen đặt tên tiếng Anh cho từng bài → syllabus.json. Chạy trên server 232:

    python3 title.py

Tên bài không được trùng nhau và không được trùng tên chủ đề của chương trình đã tham khảo (banned_titles.json).
"""
import json
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "qwen")]
if "QWEN_BASE" not in os.environ:
    ip = subprocess.run(["docker", "inspect", "vllm-qwen35", "--format", "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}"],
                        capture_output=True, text=True, check=True).stdout.split()[0]
    os.environ["QWEN_BASE"] = f"http://{ip}:8000/v1"
from ease_rules import graded  # noqa: E402
from families import FAMILIES  # noqa: E402
from pack import metrics, pack_easy  # noqa: E402
from qwenlib import ask_json  # noqa: E402
from title_rules import apply_fixes, overused, title_case, title_ok  # noqa: E402

SEED = 20261205
WINDOW = 90  # mỗi bài gom cụm cùng tình huống trong 90 cụm dễ kế tiếp


def main():
    load = lambda name: json.loads((HERE / name).read_text())
    items = graded(load("pool.json"), load("labels.json"), load("ease.json"))
    lessons = pack_easy(items, seed=SEED, window=WINDOW)
    banned = json.loads((HERE / "banned_titles.json").read_text())
    by = {i["id"]: i for i in items}
    path = HERE / "titles.json"
    titles = json.loads(path.read_text()) if path.exists() else {}
    missing = []
    for n, lesson in enumerate(lessons, 1):
        key = ",".join(lesson["ids"])
        if key in titles:
            continue
        refused = []
        for attempt in range(12):
            used = list(titles.values())
            openings = {w for w in (t.split()[0] for t in used) if sum(t.split()[0] == w for t in used) >= 3}
            avoid = overused(used)
            prompt = ("Write a title (2 to 5 words) for a chapter of a story book for English learners. "
                      "The chapter teaches the six idioms below. The title names one real-life moment or feeling where people would say them, "
                      "in plain everyday English. Do not string together the pictures inside the idioms. "
                      "Never use the words idiom, lesson, phrase, master, managing, navigating, fixing, guide or daily. "
                      "No numbers, no commas, no colon, no quotes.\n"
                      f"Main situation: {FAMILIES[lesson['family']]}.\n"
                      + "\n".join(f'- {by[i]["i"]}: {by[i]["m"]}' for i in lesson["ids"])
                      + ("\nDo not start with: " + ", ".join(sorted(openings)) if openings else "")
                      + ("\nWords already used too often, do not use them: " + ", ".join(avoid) if avoid else "")
                      + ("\nAlready taken or refused: " + "; ".join(refused[-8:] + used[-40:]) if used or refused else "")
                      + '\nReply with JSON only: {"title": "..."}')
            title = str(ask_json(prompt, temperature=0.8 + attempt * 0.04, max_tokens=4000).get("title", "")).strip().strip('."')
            if title_ok(title, used, banned, idioms=[by[i]["i"] for i in lesson["ids"]]):
                titles[key] = title
                break
            refused.append(title)
        else:
            missing.append(n)
        path.write_text(json.dumps(titles, indent=1))
        if n % 20 == 0:
            print(f"{n}/{len(lessons)}", flush=True)
    if missing:
        sys.exit(f"Traceback: còn bài chưa có tên đạt: {missing}")
    out = [{"n": n, "title": title_case(titles[",".join(l["ids"])]), "family": l["family"],
            "idioms": [{k: by[i][k] for k in ("id", "i", "m", "qq", "level")} for i in l["ids"]]} for n, l in enumerate(lessons, 1)]
    out = apply_fixes(out, load("title_fixes.json"))
    report = metrics(lessons, items)
    (HERE / "syllabus.json").write_text(json.dumps({"seed": SEED, "metrics": report, "lessons": out}, ensure_ascii=False, indent=1))
    print("xong:", report)


if __name__ == "__main__":
    main()
