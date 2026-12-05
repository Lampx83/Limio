"""Qwen chấm độ hay gặp và độ dễ đoán của từng cụm → ease.json (chạy tiếp được). Chạy trên server 232:

    python3 ease.py

Ba lượt chấm, mỗi lượt xáo lô khác nhau, rồi lấy trung bình (ease_rules.py). Điểm thô giữ ở ease_raw.json.
"""
import json
import os
import random
import subprocess
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "qwen")]
if "QWEN_BASE" not in os.environ:
    ip = subprocess.run(["docker", "inspect", "vllm-qwen35", "--format", "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}"],
                        capture_output=True, text=True, check=True).stdout.split()[0]
    os.environ["QWEN_BASE"] = f"http://{ip}:8000/v1"
from ease_rules import combine, valid  # noqa: E402
from qwenlib import ask_json  # noqa: E402

BATCH, PASSES, WORKERS = 24, 3, 6


def prompt_for(batch):
    return ("You grade English idioms for a course that starts with the easiest and most useful ones. Give two integer scores from 1 to 10.\n"
            "common: how often an adult meets this idiom today in films, chat, work and news. "
            "10 = heard all the time (a piece of cake, break the ice); 7 = ordinary (call it a day, under the weather); "
            "4 = understood but not said often; 2 = old-fashioned, literary or regional; 1 = almost nobody says it.\n"
            "clear: how easily a pre-intermediate learner can work out the meaning from the words. "
            "10 = simple words and an obvious meaning (easier said than done); 7 = simple words and a picture that helps (miss the boat); "
            "4 = needs explaining (spill the beans); 1 = rare words or a meaning impossible to guess (kick the bucket, cut a swathe).\n"
            "Use the whole scale; most idioms are not above 7.\n"
            'Reply with JSON only: [{"id": "...", "common": 5, "clear": 5}]\n\n'
            + "\n".join(f'{i["id"]} | {i["i"]} | {i["m"]}' for i in batch))


def main():
    items = json.loads((HERE / "pool.json").read_text())
    path = HERE / "ease_raw.json"
    passes = json.loads(path.read_text()) if path.exists() else [{} for _ in range(PASSES)]
    lock = threading.Lock()

    def grade(number, batch):
        try:
            got = valid(ask_json(prompt_for(batch), temperature=0.2 + 0.1 * number, max_tokens=9000), batch)
        except (RuntimeError, TypeError) as e:
            print("lô lỗi:", e, flush=True)
            return
        with lock:
            passes[number].update(got)
            path.write_text(json.dumps(passes))

    with ThreadPoolExecutor(WORKERS) as pool:
        for attempt in range(4):
            jobs = []
            for number in range(PASSES):
                todo = [i for i in items if i["id"] not in passes[number]]
                random.Random(100 * attempt + number).shuffle(todo)
                jobs += [pool.submit(grade, number, todo[k:k + BATCH]) for k in range(0, len(todo), BATCH)]
            if not jobs:
                break
            for job in jobs:
                job.result()
            print(f"vòng {attempt + 1}: " + ", ".join(f"{len(p)}/{len(items)}" for p in passes), flush=True)
    short = [i["id"] for i in items if sum(i["id"] in p for p in passes) < PASSES]
    scores = combine(passes, [i["id"] for i in items])
    (HERE / "ease.json").write_text(json.dumps(scores, indent=1))
    print(f"xong {len(scores)} cụm; {len(short)} cụm có ít hơn {PASSES} lượt chấm", flush=True)


if __name__ == "__main__":
    main()
