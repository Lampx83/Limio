"""Dịch toàn bộ chữ tiếng Việt của khoá English Idioms bằng Qwen (chạy trên 232), có kiểm từng đoạn, chạy tiếp được.

  QWEN_BASE=http://<ip vllm>:8000/v1 python3 translate_auto.py <dump.json> <thư mục ra> [--limit N]

Ra: <ra>/memory.json (nguồn → tiếng Anh, chỉ đoạn đã qua kiểm), <ra>/failed.json, <ra>/translate-status.json.
"""
import json
import os
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "..", "qwen"))
from course import sources
from segments import valid

SYSTEM = """You localise an English-idioms course from Vietnamese into plain, natural international English (CEFR B1-C1 readers).
Rules, all mandatory:
- Output ONLY a JSON object with the same keys as the input; each value is the English version of that string.
- No Vietnamese may remain. Do not add information, examples or opinions; do not drop information.
- Keep every tag token such as <x1>, </x1>, <x2/> exactly once each, wrapping the corresponding words. Never write other tags.
- Keep every blank ____ , numbers, emoji, HTML entities, arrows and punctuation such as ↔.
- English idioms and English sentences already inside the string must be copied unchanged (including those inside “ ”).
- A Vietnamese gloss of an idiom becomes a short plain-English paraphrase of that meaning; if an English dictionary-style definition is already in the string, word the paraphrase differently from it.
- Vietnamese sayings offered as an equivalent are replaced by their plain meaning (do not transliterate them).
- The course is for learners from any country: never mention Vietnam's language or its speakers. "Write sentences in Vietnamese" becomes "write sentences in English"; "this matches a Vietnamese image X" becomes a plain remark that the image is easy to picture; drop Vietnamese sayings used for comparison.
- Address the learner as "you". Sentence case. Keep labels as short as the original."""


def translate_batch(strings, ask, rounds=4):
    """ask(prompt) -> chữ trả lời. Trả (đã đạt {nguồn: tiếng Anh}, không đạt {nguồn: lý do})."""
    from qwenlib import parse_json
    done, why = {}, {s: "" for s in strings}
    for _ in range(rounds):
        todo = list(why)
        if not todo:
            break
        payload = {str(i + 1): s for i, s in enumerate(todo)}
        notes = "".join(f"\nKey {i + 1}: your previous version was rejected because: {why[s]}." for i, s in enumerate(todo) if why[s])
        try:
            reply = parse_json(ask(json.dumps(payload, ensure_ascii=False, indent=0) + notes))
            assert isinstance(reply, dict)
        except Exception as e:
            why = {s: f"câu trả lời không đọc được ({type(e).__name__})" for s in todo}
            continue
        for i, s in enumerate(todo):
            out = reply.get(str(i + 1))
            reason = valid(s, out) if isinstance(out, str) else "thiếu khoá trong câu trả lời"
            if reason:
                why[s] = reason
            else:
                done[s] = out.strip()
                del why[s]
    return done, why


def dump_json(path, value):
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(value, f, ensure_ascii=False, indent=0)
    os.replace(path + ".tmp", path)


def load_json(path, default):
    return json.load(open(path, encoding="utf-8")) if os.path.exists(path) else default


def keep(memory, wanted):
    """Bỏ bản dịch không còn cần hoặc không còn qua kiểm (luật kiểm có thể chặt thêm giữa các lượt chạy)."""
    wanted = set(wanted)
    return {s: t for s, t in memory.items() if s in wanted and not valid(s, t)}


def batches(strings, size=20, chars=3500):
    group, n = [], 0
    for s in strings:
        if group and (len(group) >= size or n + len(s) > chars):
            yield group
            group, n = [], 0
        group.append(s)
        n += len(s)
    if group:
        yield group


def main():
    dump_path, out = sys.argv[1:3]
    limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else None
    os.makedirs(out, exist_ok=True)
    import qwenlib

    def ask(prompt):
        return qwenlib.chat(prompt, system=SYSTEM, temperature=0.2, max_tokens=6000)

    wanted = sources(json.load(open(dump_path, encoding="utf-8")))
    memory_path, failed_path = os.path.join(out, "memory.json"), os.path.join(out, "failed.json")
    memory, failed = keep(load_json(memory_path, {}), wanted), {}
    todo = [s for s in wanted if s not in memory][:limit]
    lock, started = threading.Lock(), time.time()

    def status(running):
        dump_json(os.path.join(out, "translate-status.json"),
                  {"total": len(wanted), "done": sum(s in memory for s in wanted), "failed": len(failed), "running": running, "updated": int(time.time())})

    status(True)
    print(f"cần dịch {len(todo)}/{len(wanted)} đoạn", flush=True)
    with ThreadPoolExecutor(int(os.environ.get("PARALLEL", "4"))) as pool:
        jobs = [pool.submit(translate_batch, b, ask) for b in batches(todo)]
        for i, job in enumerate(as_completed(jobs), 1):
            try:
                done, why = job.result()
            except Exception as e:  # máy dịch tắt hẳn: để lượt sau làm lại
                print("lô lỗi:", e, flush=True)
                continue
            with lock:
                memory.update(done)
                failed.update(why)
                dump_json(memory_path, memory)
                dump_json(failed_path, failed)
                status(True)
            if i % 10 == 0 or i == len(jobs):
                rate = i / max(1, time.time() - started)
                print(f"lô {i}/{len(jobs)}, đã đạt {len(memory)}, không đạt {len(failed)}, còn khoảng {int((len(jobs) - i) / rate / 60)} phút", flush=True)
    status(False)


if __name__ == "__main__":
    main()
