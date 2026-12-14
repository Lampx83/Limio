"""Nối Book 34–35 (book34-35.json), hay một tệp Book khác cùng khuôn (book36.json), vào pool.json, syllabus.json, module_names.json. Chạy lại không nhân đôi.

    python3 them_book34_35.py [book36.json]

Bài 167–175 đứng sau bài 166; parts.py chia lại thành 35 Book, bài 166 sang Book 34. Dừng nếu một cụm mới trùng kho cũ.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / "qwen")]
from dedupe_lib import norm  # noqa: E402


def load(name):
    return json.loads((HERE / name).read_text())


def save(name, data, indent=1):
    (HERE / name).write_text(json.dumps(data, ensure_ascii=False, indent=indent) + "\n")


def main():
    add = load(sys.argv[1] if len(sys.argv) > 1 else "book34-35.json")
    pool, syl, names = load("pool.json"), load("syllabus.json"), load("module_names.json")
    have = {x["id"] for x in pool}
    new = [dict(i, qq=None) for l in add["lessons"] for i in l["idioms"]]
    mine = {i["id"] for i in new}
    old = {norm(x["i"]): x["i"] for x in pool if x["id"] not in mine}
    clash = [(i["i"], old[norm(i["i"])]) for i in new if norm(i["i"]) in old]
    if clash:
        sys.exit(f"trùng kho cũ: {clash}")
    if len({norm(i["i"]) for i in new}) != len(new):
        sys.exit("trùng nhau trong tệp Book mới")
    pool += [{k: i[k] for k in ("id", "i", "m", "qq")} for i in new if i["id"] not in have]
    nums = {l["n"] for l in syl["lessons"]}
    syl["lessons"] += [{**l, "idioms": [dict(i, qq=None) for i in l["idioms"]]} for l in add["lessons"] if l["n"] not in nums]
    syl["metrics"]["lessons"] = len(syl["lessons"])
    names.update(add["modules"])
    save("pool.json", pool)
    save("syllabus.json", syl)
    save("module_names.json", names)
    print(f"kho {len(pool)} cụm · {len(syl['lessons'])} bài · {len(names)} Book")


if __name__ == "__main__":
    main()
