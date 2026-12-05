"""Qwen viết chữ còn thiếu cho đề cương 6 cụm → newtext.json (chạy tiếp được). Chạy trên server 232:

    python3 newtext.py

idioms: cụm chưa có khối trên khoá đang chạy (missing.json); lessons: mô tả, tổng kết, đề nói; modules: tên chặng.
Mục nào không qua luật (newtext_rules.py) sau 8 lần thì liệt kê và thoát mã 1.
"""
import json
import os
import subprocess
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORKERS = 8
sys.path[:0] = [str(HERE), str(HERE.parent / "qwen")]
if "QWEN_BASE" not in os.environ:
    ip = subprocess.run(["docker", "inspect", "vllm-qwen35", "--format", "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}"],
                        capture_output=True, text=True, check=True).stdout.split()[0]
    os.environ["QWEN_BASE"] = f"http://{ip}:8000/v1"
from newtext_rules import idiom_problems, lesson_problems, tidy_lesson  # noqa: E402
from parts import parts  # noqa: E402
from qwenlib import ask_json  # noqa: E402
from title_rules import title_case, title_ok  # noqa: E402


def idiom_prompt(item, why):
    return ("You write material for a self-study English idioms course. Plain, natural British or American English.\n"
            f'Idiom: "{item["i"]}" — meaning: {item["m"]}\n'
            "Reply with JSON only, with exactly these keys:\n"
            '"register": e.g. "informal · verb phrase";\n'
            '"examples": two natural sentences that use the idiom;\n'
            '"tipKind": "tip" (a memory picture) or "trap" (a common mistake with this exact idiom);\n'
            '"tip": 15-40 words, no invented history or etymology;\n'
            '"situation": 18-35 words describing a concrete scene where the idiom fits, WITHOUT using any word of the idiom;\n'
            '"sentence": one sentence using the idiom; "isCorrect": true if it uses the real meaning, false if it contradicts it;\n'
            '"why": one sentence explaining that judgement;\n'
            '"gap": the idiom with exactly one of its content words replaced by ____; "gapAnswers": [that word], no apostrophe.'
            + (f"\nYour previous answer was rejected: {why}" if why else ""))


def lesson_prompt(lesson, why):
    return ("Write lesson-level text for a self-study English idioms course. The lesson teaches these six idioms:\n"
            + "\n".join(f'- {i["i"]}: {i["m"]}' for i in lesson["idioms"])
            + f'\nLesson title: {lesson["title"]}\n'
            "Reply with JSON only: {\"description\": one sentence of 12-28 words saying what situations the six idioms help with (never say four), "
            "\"summary\": a JSON array of two strings, [\"first sentence\", \"second sentence\"], each 10-30 words, that connect or contrast some of these idioms, "
            "\"speak\": a short speaking or writing task of 10-30 words that invites the learner to use two of these idioms about their own life, "
            "\"sample\": a natural answer of 15-45 words using those two idioms}"
            + (f"\nYour previous answer was rejected: {why}" if why else ""))


def ask(prompt_of, problems, tries=8, tidy=lambda got: got):
    why = ""
    for attempt in range(tries):
        try:
            got = tidy(ask_json(prompt_of(why), temperature=0.5 + attempt * 0.06, max_tokens=7000))
        except RuntimeError as e:
            why = str(e)
            continue
        found = problems(got) if isinstance(got, dict) else ["not a JSON object"]
        if not found:
            return got
        why = "; ".join(found)
    return None


def main():
    pool = {i["id"]: i for i in json.loads((HERE / "pool.json").read_text())}
    lessons = json.loads((HERE / "syllabus.json").read_text())["lessons"]
    missing = json.loads((HERE / "missing.json").read_text())
    path = HERE / "newtext.json"
    done = json.loads(path.read_text()) if path.exists() else {"idioms": {}, "lessons": {}, "modules": {}}
    failed = []

    lock = threading.Lock()

    def save():
        path.write_text(json.dumps(done, ensure_ascii=False, indent=1))

    def fill(kind, key, prompt_of, problems, label):
        got = ask(prompt_of, problems, tidy=tidy_lesson if kind == "lessons" else lambda g: g)
        with lock:
            if got:
                done[kind][key] = got
                save()
                if kind == "lessons" and len(done[kind]) % 20 == 0:
                    print(f"bài {len(done[kind])}/{len(lessons)}", flush=True)
            else:
                failed.append(label)

    with ThreadPoolExecutor(WORKERS) as pool_:
        jobs = [pool_.submit(fill, "idioms", key, (lambda item: lambda why: idiom_prompt(item, why))(pool[key]),
                             (lambda item: lambda g: idiom_problems(item["i"], g))(pool[key]), key)
                for key in missing if key not in done["idioms"]]
        jobs += [pool_.submit(fill, "lessons", str(lesson["n"]), (lambda it: lambda why: lesson_prompt(it, why))(lesson),
                              lesson_problems, f"bài {lesson['n']}")
                 for lesson in lessons if str(lesson["n"]) not in done["lessons"]]
        for job in jobs:
            job.result()
    print(f"cụm mới: {len(done['idioms'])}/{len(missing)}, bài {len(done['lessons'])}/{len(lessons)}", flush=True)
    for c, group in enumerate(parts(lessons), 1):
        if str(c) in done["modules"]:
            continue
        used = list(done["modules"].values())
        for attempt in range(24):
            got = ask_json("Name one part of a story book for English learners in 2 to 4 plain words, no commas, no numbers. "
                           "It contains these chapters: " + "; ".join(l["title"] for l in group)
                           + ("\nAlready used: " + "; ".join(used) if used else "") + '\nReply with JSON only: {"title": "..."}',
                           temperature=min(0.7 + attempt * 0.03, 1.2), max_tokens=4000)
            title = str(got.get("title", "")).strip().strip('."')
            if title_ok(title, used):
                done["modules"][str(c)] = title_case(title)
                save()
                break
        else:
            failed.append(f"chặng {c}")
    print("xong" if not failed else f"Traceback: chưa đạt {failed}", flush=True)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
