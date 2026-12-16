"""Soát tranh mực của khoá English Idioms bằng Qwen đọc ảnh (thầy 11/12/2026: «nhiều cảnh nó vô lý, phi thực tế… cần làm lại»).

Chạy trên máy 232 (cần container vllm-qwen35):
  python3 soat_tranh.py <tranh.json> <thư mục ảnh <id>.webp> <tệp kết quả.json>

tranh.json: [{ "id", "idiom", "meaning" }]. Chạy lại được: ảnh đã soát thì bỏ qua. Kết quả mỗi ảnh: {"verdict", "faults", "seen"},
verdict là «hong» (sai người, đồ vật, vô lý, có chữ), «phi-thuc-te» (cố ý vẽ điều không có thật) hay «dat».
Máy chỉ lọc; tranh bị đánh dấu vẫn phải xem lại bằng mắt trước khi vẽ lại.
"""
import base64
import concurrent.futures
import json
import os
import re
import subprocess
import sys
import urllib.request

BROKEN = ("body", "objects", "logic", "text")
ASK = """You are a strict art director checking one illustration for a language textbook. It illustrates the idiom "{idiom}" (meaning: {meaning}).

First look slowly and describe what you see: every person and animal, how many hands and feet each one shows, what every hand holds, and every loose object.

Then list the faults. Use only these types:
- "body": wrong anatomy: an extra, missing or detached hand, arm, leg, foot, shoe or head; bodies fused together.
- "objects": an object duplicated for no reason (one person holding two cups), a spare object such as a third shoe, something floating with nothing holding it, things passing through each other, an object with an impossible shape.
- "logic": cause and effect make no sense (a stain with no way to get there, liquid pouring from nowhere), or a viewer cannot tell what is happening.
- "fantasy": the scene shows something that cannot happen in real life, on purpose (giant objects, animals behaving like people, a metal balloon, cats raining from the sky).
- "text": letters or words drawn in the picture.
Do not report art style, colours, ink splashes or soft edges.

Answer with JSON only: {{"seen": "your description", "faults": [{{"type": "...", "what": "one short sentence"}}]}}"""


def parse(answer):
    """Danh sách lỗi trong câu trả lời, [] nếu máy bảo không lỗi, None nếu không đọc được (khác với không lỗi)."""
    found = re.search(r"\{.*\}", answer, re.S)
    if not found:
        return None
    try:
        faults = json.loads(found.group(0))["faults"]
        return [{"type": f["type"], "what": f.get("what", "")} for f in faults if f.get("type") in BROKEN + ("fantasy",)]
    except (ValueError, KeyError, TypeError, AttributeError):
        return None


def verdict(faults):
    kinds = {f["type"] for f in faults}
    if kinds & set(BROKEN):
        return "hong"
    return "phi-thuc-te" if kinds else "dat"


def qwen():
    """(địa chỉ, khoá) của Qwen trên máy 232."""
    with open(os.path.expanduser("~/.config/qwen232/key.env")) as f:
        key = next(line.split("=", 1)[1].strip() for line in f if line.startswith("QWEN_KEY="))
    ip = subprocess.run(["docker", "inspect", "vllm-qwen35", "--format", "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}"],
                        capture_output=True, text=True, check=True, timeout=60).stdout.split()[0]
    return f"http://{ip}:8000/v1/chat/completions", key


def look(server, path, idiom, meaning):
    """Soát một ảnh. Trả {"verdict", "faults", "seen"} hoặc None nếu máy trả lời không đọc được."""
    url, key = server
    jpeg = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vf", "scale=1024:-2", "-frames:v", "1", "-f", "image2pipe", "-c:v", "mjpeg", "-q:v", "3", "-"],
                          capture_output=True, check=True, timeout=120).stdout
    body = {"model": "qwen3.5-35b-a3b-int4", "temperature": 0, "max_tokens": 900, "chat_template_kwargs": {"enable_thinking": False},
            "messages": [{"role": "user", "content": [{"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + base64.b64encode(jpeg).decode()}},
                                                      {"type": "text", "text": ASK.format(idiom=idiom, meaning=meaning)}]}]}
    request = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=600) as r:
        answer = json.loads(r.read())["choices"][0]["message"]["content"]
    faults = parse(answer)
    if faults is None:
        return None
    seen = re.search(r'"seen"\s*:\s*"((?:[^"\\]|\\.)*)"', answer)
    return {"verdict": verdict(faults), "faults": faults, "seen": seen.group(1) if seen else ""}


def main(list_path, folder, out_path):
    with open(list_path, encoding="utf-8") as f:
        pictures = json.load(f)
    try:
        with open(out_path, encoding="utf-8") as f:
            done = json.load(f)
    except (OSError, ValueError):
        done = {}
    server = qwen()
    todo = [p for p in pictures if p["id"] not in done]
    with concurrent.futures.ThreadPoolExecutor(3) as pool:              # Qwen dùng chung: ba ảnh một lúc là đủ
        jobs = {pool.submit(look, server, os.path.join(folder, p["id"] + ".webp"), p["idiom"], p.get("meaning", "")): p for p in todo}
        for n, job in enumerate(concurrent.futures.as_completed(jobs), 1):
            p = jobs[job]
            try:
                result = job.result()
            except (OSError, subprocess.SubprocessError, ValueError, KeyError) as e:
                print("lỗi", p["id"], f"{type(e).__name__}: {e}"[:150], flush=True)
                continue
            if result:
                done[p["id"]] = result
            if n % 25 == 0 or n == len(todo):
                with open(out_path, "w", encoding="utf-8") as f:
                    json.dump(done, f, ensure_ascii=False, indent=1)
                counts = {v: sum(1 for r in done.values() if r["verdict"] == v) for v in ("hong", "phi-thuc-te", "dat")}
                print(f"{len(done)}/{len(pictures)} {counts}", flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:4])
