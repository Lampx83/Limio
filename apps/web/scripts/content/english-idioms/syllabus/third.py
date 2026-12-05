"""Qwen viết ví dụ thứ ba cho từng thành ngữ → third.json (chạy tiếp được). Chạy trên server 232:

    python3 third.py examples.json        # {mã cụm: [hai ví dụ đang có]}
"""
import json
import os
import subprocess
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
BATCH, WORKERS = 12, 6
sys.path[:0] = [str(HERE), str(HERE.parent / "qwen")]
if "QWEN_BASE" not in os.environ:
    ip = subprocess.run(["docker", "inspect", "vllm-qwen35", "--format", "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}"],
                        capture_output=True, text=True, check=True).stdout.split()[0]
    os.environ["QWEN_BASE"] = f"http://{ip}:8000/v1"
from qwenlib import ask_json  # noqa: E402
from third_rules import third_problems  # noqa: E402


def prompt_for(batch, have):
    return ("For each English idiom below write ONE more example sentence for learners. Use the idiom naturally and correctly, "
            "in a clearly different everyday situation from the two examples shown (home, school, work, travel, friends, sport). "
            "8 to 18 simple words, one sentence, plain British or American English, no names of real people or brands.\n"
            'Reply with JSON only: [{"id": "...", "example": "..."}]\n\n'
            + "\n".join(f'{i["id"]} | {i["i"]} | {i["m"]} | already: {" / ".join(have[i["id"]])}' for i in batch))


def main():
    pool = json.loads((HERE / "pool.json").read_text())
    have = json.loads(Path(sys.argv[1]).read_text())
    path = HERE / "third.json"
    done = json.loads(path.read_text()) if path.exists() else {}
    lock = threading.Lock()

    def write(batch, attempt):
        try:
            rows = ask_json(prompt_for(batch, have), temperature=0.6 + 0.05 * attempt, max_tokens=9000)
        except RuntimeError as e:
            print("lô lỗi:", e, flush=True)
            return
        got = {r.get("id"): r.get("example") for r in rows if isinstance(r, dict)}
        with lock:
            for i in batch:
                if not third_problems(i["i"], got.get(i["id"]), have[i["id"]]):
                    done[i["id"]] = got[i["id"]].strip()
            path.write_text(json.dumps(done, ensure_ascii=False, indent=1))

    with ThreadPoolExecutor(WORKERS) as workers:
        for attempt in range(8):
            todo = [i for i in pool if i["id"] not in done]
            if not todo:
                break
            size = BATCH if attempt < 4 else 4
            for job in [workers.submit(write, todo[k:k + size], attempt) for k in range(0, len(todo), size)]:
                job.result()
            print(f"vòng {attempt + 1}: {len(done)}/{len(pool)}", flush=True)
    left = [i["id"] for i in pool if i["id"] not in done]
    print("xong" if not left else f"còn thiếu {len(left)}: {left[:12]}", flush=True)
    sys.exit(1 if left else 0)


if __name__ == "__main__":
    main()
