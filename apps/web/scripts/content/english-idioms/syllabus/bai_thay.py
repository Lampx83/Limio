"""Viết lại mô tả, tổng kết, đề nói và câu mẫu cho những bài có cụm vừa thay → <tệp ra>. Chạy trên server 232, chạy tiếp được:

    python3 bai_thay.py thay-the-2.json thay-the-2-bai.json
"""
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from newtext import WORKERS, ask, lesson_prompt
from newtext_rules import lesson_problems, tidy_lesson, uses

HERE = Path(__file__).resolve().parent


def problems_for(lesson, gone):
    def check(text):
        out = lesson_problems(text)
        if not out:
            body = " ".join([text["description"], *text["summary"], text["speak"], text["sample"]]).lower()
            named = [g for g in gone if re.search(r"(?<![a-z])" + re.escape(g.lower()) + r"(?![a-z])", body)]
            if named:
                out.append(f"do not use the phrase \"{named[0]}\"")
            for key in ("speak", "sample"):
                if sum(uses(i["i"], text[key]) for i in lesson["idioms"]) < 1:
                    out.append(f"{key} must use at least one of the six idioms")
        return out
    return check


def main():
    entries = json.loads((HERE / sys.argv[1]).read_text())
    path = HERE / sys.argv[2]
    done = json.loads(path.read_text()) if path.exists() else {}
    new = {e["id"]: e for e in entries}
    lessons = json.loads((HERE / "syllabus.json").read_text())["lessons"]
    todo = [l for l in lessons if any(i["id"] in new for i in l["idioms"]) and str(l["n"]) not in done]

    def write(lesson):
        gone = [new[i["id"]]["oldName"] for i in lesson["idioms"] if i["id"] in new and new[i["id"]]["oldName"].lower() != i["i"].lower()]
        got = ask(lambda why: lesson_prompt(lesson, why), problems_for(lesson, gone), tidy=tidy_lesson)
        return str(lesson["n"]), got

    failed = []
    with ThreadPoolExecutor(WORKERS) as pool:
        for n, got in pool.map(write, todo):
            if got:
                done[n] = {k: got[k] for k in ("description", "summary", "speak", "sample")}
                path.write_text(json.dumps(done, ensure_ascii=False, indent=1) + "\n")
            else:
                failed.append(n)
            print(n, "xong" if got else "KHÔNG ĐẠT", flush=True)
    print(f"{len(done)} bài, không đạt: {failed or 'không'}")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
