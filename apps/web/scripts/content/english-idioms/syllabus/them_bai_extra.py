"""Manifest cho một Book của nhóm «Extra» (từ Book 36; thầy 15/12/2026) để THÊM vào khoá đang chạy, không đụng bài cũ.

    python3 them_bai_extra.py book36.json <dump.json> manifest-b36.json

dump.json do auto/export.ts xuất. Manifest đưa cho apply-syllabus.ts (chỉ nhập, KHÔNG --swap: Book mới đang ẩn).
Book Extra có ít cụm hơn Book thường, không có bài kiểm tra tổng; bài ôn trộn thêm cụm của các bài trước.
"""
import json
import sys
from pathlib import Path

from compose import new_block, review_lesson, topic_lesson
from harvest import LESSON, harvest
from third_rules import add_example

HERE = Path(__file__).resolve().parent
TAG = "e"                       # chữ đầu mã câu hỏi của nhóm Extra


def extra_module(book, text, third, earlier):
    """earlier: [(bài, [khối])] của các bài đã có trên khoá, để bài ôn trộn thêm."""
    number = int(next(iter(book["modules"])))
    blocks = {}
    for lesson in book["lessons"]:
        for item in lesson["idioms"]:
            block = new_block(item["i"], item["m"], text["idioms"][item["id"]])
            block["html"] = add_example(block["html"], third[item["id"]])
            blocks[item["id"]] = block
    new = [(l, [blocks[i["id"]] for i in l["idioms"]]) for l in book["lessons"]]
    return {"title": f"Book {number}: {book['modules'][str(number)]}",
            "lessons": [topic_lesson(l, bs, text["lessons"][str(l["n"])], TAG) for l, bs in new]
            + [review_lesson(number, new, earlier, TAG)]}


def main():
    load = lambda name: json.loads((HERE / name).read_text())
    book, text, third = load(sys.argv[1]), load("newtext.json"), load("third.json")
    dump = json.loads(Path(sys.argv[2]).read_text())
    modules = {m["id"]: m for m in dump["modules"]}
    visible = {**dump, "lessons": [l for l in dump["lessons"] if not l["isHidden"] and not modules[l["moduleId"]]["isHidden"]]}
    numbers = sorted(int(m[1]) for l in visible["lessons"] if (m := LESSON.match(l["title"])))
    first = book["lessons"][0]["n"]
    if numbers != list(range(1, first)):
        raise SystemExit(f"khoá đang chạy không phải {first - 1} bài (thấy {len(numbers)} bài, cuối {numbers[-1:]})")
    old = [l for l in load("syllabus.json")["lessons"] if l["n"] < first]
    where = {i["id"]: (l["n"], k) for l in old for k, i in enumerate(l["idioms"], 1)}
    blocks, missing = harvest(visible, [i for l in old for i in l["idioms"]], where)
    earlier = [(l, [blocks[i["id"]] for i in l["idioms"]]) for l in old if all(i["id"] in blocks for i in l["idioms"])]
    out = {"course": {"description": dump["course"].get("description", "")}, "intro": {},
           "modules": [extra_module(book, text, third, earlier)]}
    Path(sys.argv[3]).write_text(json.dumps(out, ensure_ascii=False, indent=1))
    lessons = out["modules"][0]["lessons"]
    print(f"{out['modules'][0]['title']} · {len(lessons)} bài · {sum(len(l['quiz']['questions']) for l in lessons)} câu hỏi · "
          f"ôn trộn từ {len(earlier)} bài trước, không tách được {len(missing)} cụm")


if __name__ == "__main__":
    main()
