"""Chữ cấp bài và chữ cho cụm còn thiếu của Book mới (mặc định Book 34–35; đưa tên tệp Book khác) → newtext.json. Chạy trên 232, chạy lại được.

    python3 viet_bai34_35.py [book36.json]

Cụm có chữ «one's» (pick one's battles, show one's true colors, act one's age) Qwen hay khoét đúng chữ đó làm chỗ điền: câu điền đặt sẵn ở đây.
"""
import json
import sys
from pathlib import Path

import newtext as nt
from newtext_rules import idiom_problems, lesson_problems, tidy_lesson
from qwenlib import ask_json

HERE = Path(__file__).resolve().parent
GAPS = {"pick one's battles": ("pick one's ____", ["battles"]), "show one's true colors": ("show one's true ____", ["colors"]),
        "act one's age": ("act one's ____", ["age"])}


def main():
    path = HERE / "newtext.json"
    text = json.loads(path.read_text())
    book = json.loads((HERE / (sys.argv[1] if len(sys.argv) > 1 else "book34-35.json")).read_text())
    wanted = {l["n"] for l in book["lessons"]}
    fresh = {str(l["n"]): l for l in json.loads((HERE / "syllabus.json").read_text())["lessons"] if l["n"] in wanted}
    thay = {e["id"]: e for e in json.loads((HERE / "thay-the.json").read_text())}
    bad = []
    for lesson in fresh.values():
        for item in lesson["idioms"]:
            key = item["id"]
            if key in thay:                                     # cụm thay thế: chữ đã soạn và soát tay
                text["idioms"][key] = {k: thay[key][k] for k in ("register", "examples", "tipKind", "tip", "situation", "sentence",
                                                                 "isCorrect", "why", "gap", "gapAnswers")}
                continue
            if key in text["idioms"] and not idiom_problems(item["i"], text["idioms"][key]):
                continue
            got = None
            for t in range(8):
                try:
                    g = ask_json(nt.idiom_prompt(item, ""), temperature=0.5 + t * 0.05, max_tokens=7000)
                except RuntimeError:
                    continue
                if item["i"] in GAPS:
                    g["gap"], g["gapAnswers"] = GAPS[item["i"]]
                if not idiom_problems(item["i"], g):
                    got = g
                    break
            if got:
                text["idioms"][key] = got
            else:
                bad.append(item["i"])
    for n, lesson in fresh.items():
        if n in text["lessons"] and not lesson_problems(text["lessons"][n]):
            continue
        got = nt.ask(lambda why: nt.lesson_prompt(lesson, why), lesson_problems, tidy=tidy_lesson)
        if got:
            text["lessons"][n] = got
        else:
            bad.append("bài " + n)
    text["modules"].update(book["modules"])
    path.write_text(json.dumps(text, ensure_ascii=False, indent=1))
    print("xong" if not bad else f"chưa đạt: {bad}")
    for n in fresh:
        if n in text["lessons"]:
            print(n, fresh[n]["title"], "—", text["lessons"][n]["description"])


if __name__ == "__main__":
    main()
