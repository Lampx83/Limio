"""Ghi cụm thay thế (thay-the.json) vào đề cương: syllabus.json, pool.json, book34-35.json, third.json, newtext.json. Chạy lại không đổi gì.

    python3 thay_de_cuong.py [thay-the.json]

Mỗi cụm mới đứng đúng chỗ cụm cũ (cùng bài, cùng vị trí, cùng độ khó), nên mã phim và thứ tự bài không đổi.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def load(name):
    return json.loads((HERE / name).read_text())


def save(name, data):
    old = (HERE / name).read_text()
    indent = None if old.count("\n") < 3 else len(old.split("\n")[1]) - len(old.split("\n")[1].lstrip())
    (HERE / name).write_text(json.dumps(data, ensure_ascii=False, indent=indent) + ("\n" if old.endswith("\n") else ""))


def swapped(item, new):
    entry = new.get(item["id"])
    return {**item, "id": entry["id"], "i": entry["i"], "m": entry["m"], "qq": None} if entry else item


def main():
    entries = load(sys.argv[1] if len(sys.argv) > 1 else "thay-the.json")
    new = {e["old"]: e for e in entries}
    pool, syllabus, extra, third, text = (load(n) for n in ("pool.json", "syllabus.json", "book34-35.json", "third.json", "newtext.json"))
    save("pool.json", [swapped(x, new) for x in pool])
    for data, name in ((syllabus, "syllabus.json"), (extra, "book34-35.json")):
        for lesson in data["lessons"]:
            lesson["idioms"] = [swapped(x, new) for x in lesson["idioms"]]
        save(name, data)
    keys = ("register", "examples", "tipKind", "tip", "situation", "sentence", "isCorrect", "why", "gap", "gapAnswers")
    for e in entries:
        third[e["id"]] = e["third"]
        text["idioms"][e["id"]] = {k: e[k] for k in keys}
    save("third.json", third)
    save("newtext.json", text)
    names = [x["i"] for l in load("syllabus.json")["lessons"] for x in l["idioms"]]
    print(f"{len(names)} cụm, trong đó {sum(e['i'] in names for e in entries)}/{len(entries)} cụm mới")


if __name__ == "__main__":
    main()
