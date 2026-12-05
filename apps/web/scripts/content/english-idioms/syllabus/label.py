"""Qwen gắn nhóm tình huống và độ khó cho từng cụm → labels.json (chạy tiếp được). Chạy trên server 232:

    python3 label.py

Độ khó: 1 rất thông dụng trong tiếng Anh ngày nay, 2 vừa, 3 hiếm, cũ hoặc chỉ dùng ở một vùng.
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
from families import FAMILIES  # noqa: E402
from qwenlib import ask_json  # noqa: E402

BATCH = 20


def valid(rows, batch):
    got = {r.get("id"): r for r in rows if isinstance(r, dict)}
    out = {}
    for item in batch:
        r = got.get(item["id"], {})
        if r.get("family") in FAMILIES and r.get("level") in (1, 2, 3):
            out[item["id"]] = {"family": r["family"], "level": r["level"]}
    return out


def main():
    items = json.loads((HERE / "pool.json").read_text())
    path = HERE / "labels.json"
    labels = json.loads(path.read_text()) if path.exists() else {}
    for attempt in range(4):
        todo = [i for i in items if i["id"] not in labels]
        if not todo:
            break
        for start in range(0, len(todo), BATCH):
            batch = todo[start:start + BATCH]
            prompt = ("Classify each English idiom for a self-study course.\n"
                      "family: exactly one key from this list (choose by the situation in which a learner would use the idiom):\n"
                      + "\n".join(f"- {k}: {v}" for k, v in FAMILIES.items())
                      + "\nlevel: 1 = very common in everyday modern English, 2 = moderately common, 3 = rare, dated or regional.\n"
                      "Use all three levels honestly; about a third each overall.\n"
                      'Reply with JSON only: [{"id": "...", "family": "...", "level": 1}]\n\n'
                      + "\n".join(f'{i["id"]} | {i["i"]} | {i["m"]}' for i in batch))
            try:
                labels.update(valid(ask_json(prompt, temperature=0.2, max_tokens=9000), batch))
            except RuntimeError as e:
                print("lô lỗi:", e, flush=True)
            path.write_text(json.dumps(labels, indent=1))
            print(f"vòng {attempt + 1}: {len(labels)}/{len(items)}", flush=True)
    missing = [i["id"] for i in items if i["id"] not in labels]
    print("xong" if not missing else f"còn thiếu {len(missing)}: {missing[:10]}")
    sys.exit(1 if missing else 0)


if __name__ == "__main__":
    main()
