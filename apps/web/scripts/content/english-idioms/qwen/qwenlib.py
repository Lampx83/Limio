"""Gọi Qwen (vLLM trên máy 232) qua đường hầm SSH.

Chuẩn bị (một lần mỗi phiên):
  IP=$(ssh 232 "docker inspect vllm-qwen35 --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'")
  ssh -f -N -L 18000:$IP:8000 232
Khoá API nằm ở ~/.config/qwen232/key.env (QWEN_KEY=...), không in ra, không commit.
"""
import json, os, re, time, urllib.request

BASE = os.environ.get("QWEN_BASE", "http://127.0.0.1:18000/v1")
MODEL = "qwen3.5-35b-a3b-int4"


def _key():
    for line in open(os.path.expanduser("~/.config/qwen232/key.env")):
        if line.startswith("QWEN_KEY="):
            return line.strip().split("=", 1)[1]
    raise SystemExit("thiếu QWEN_KEY")


def chat(prompt, system=None, temperature=0.6, max_tokens=6000, retries=3):
    msgs = ([{"role": "system", "content": system}] if system else []) + [{"role": "user", "content": prompt}]
    body = json.dumps({"model": MODEL, "messages": msgs, "temperature": temperature, "max_tokens": max_tokens}).encode()
    last = None
    for i in range(retries):
        try:
            req = urllib.request.Request(BASE + "/chat/completions", data=body,
                headers={"Authorization": "Bearer " + _key(), "Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=600) as r:
                return json.loads(r.read())["choices"][0]["message"]["content"]
        except Exception as e:  # mạng rớt, 5xx
            last = e
            time.sleep(5 * (i + 1))
    raise RuntimeError(f"Qwen lỗi: {last}")


def parse_json(text):
    """Lấy khối JSON đầu tiên trong câu trả lời (bỏ rào ```)."""
    t = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.M).strip()
    m = re.search(r"[\[{]", t)
    if not m:
        raise ValueError("không có JSON")
    dec = json.JSONDecoder()
    obj, _ = dec.raw_decode(t[m.start():])
    return obj


def ask_json(prompt, **kw):
    for attempt in range(3):
        try:
            return parse_json(chat(prompt, **kw))
        except (ValueError, json.JSONDecodeError):
            continue
    raise RuntimeError("Qwen không trả JSON hợp lệ sau 3 lần")
