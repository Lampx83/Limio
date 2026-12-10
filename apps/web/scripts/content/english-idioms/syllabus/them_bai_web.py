"""Manifest cho hai Book mới (34, 35) để THÊM vào khoá đang chạy, không đụng bài cũ (thầy 10/12/2026: «hoàn thiện đi nhé»).

    python3 them_bai_web.py <dump.json> manifest-b34.json

dump.json do auto/export.ts xuất. Manifest đưa cho apply-syllabus.ts (chỉ nhập, KHÔNG --swap: hai chặng mới đang ẩn).
Bài 167–175 mới; bài 166 đã có trên khoá, chuyển sang Book 34 lúc mở (them-book.ts) nên ở đây chỉ dùng nó cho bài ôn.
Câu hỏi ôn lấy cả thành ngữ các Book trước, trừ bài có cụm đang chờ thay (khoá đang chạy còn tên cũ).
"""
import json
import re
import sys
from pathlib import Path

from compose import mastery_test, new_block, review_lesson, topic_lesson
from harvest import harvest
from third_rules import add_example

HERE = Path(__file__).resolve().parent
TAG = "g"                       # chữ đầu mã câu hỏi, chưa dùng ở lần nhập nào


def main():
    load = lambda name: json.loads((HERE / name).read_text())
    dump = json.loads(Path(sys.argv[1]).read_text())
    lessons, text, third = load("syllabus.json")["lessons"], load("newtext.json"), load("third.json")
    modules = {m["id"]: m for m in dump["modules"]}
    visible = {**dump, "lessons": [l for l in dump["lessons"] if not l["isHidden"] and not modules[l["moduleId"]]["isHidden"]]}
    numbers = sorted(int(m[1]) for l in visible["lessons"] if (m := re.match(r"Lesson (\d+) ·", l["title"])))
    if numbers != list(range(1, 167)):
        raise SystemExit(f"khoá đang chạy không phải 166 bài (thấy {len(numbers)} bài, cuối {numbers[-1:]})")

    old = [l for l in lessons if l["n"] <= 166 and not any(i["id"].startswith("tm-") for i in l["idioms"])]
    where = {i["id"]: (l["n"], k) for l in old for k, i in enumerate(l["idioms"], 1)}
    blocks, missing = harvest(visible, [i for l in old for i in l["idioms"]], where)
    if missing:
        raise SystemExit(f"không thấy trên khoá: {missing[:8]}")
    new = [l for l in lessons if l["n"] >= 167]
    for lesson in new:
        for item in lesson["idioms"]:
            block = new_block(item["i"], item["m"], text["idioms"][item["id"]])
            block["html"] = add_example(block["html"], third[item["id"]])
            blocks[item["id"]] = block

    pairs = lambda chosen: [(l, [blocks[i["id"]] for i in l["idioms"]]) for l in chosen]
    earlier = pairs([l for l in old if l["n"] < 166])
    b34 = pairs([l for l in old + new if 166 <= l["n"] <= 170])
    b35 = pairs([l for l in new if l["n"] >= 171])
    if len(b34) != 5 or len(b35) != 5:
        raise SystemExit(f"Book 34 có {len(b34)} bài, Book 35 có {len(b35)} bài (cần 5 và 5)")
    topics = lambda chosen: [topic_lesson(l, bs, text["lessons"][str(l["n"])], TAG) for l, bs in chosen if l["n"] >= 167]
    out = {"course": {"description": dump["course"].get("description", "")}, "intro": {},
           "modules": [
               {"title": f"Book 34: {text['modules']['34']}", "lessons": topics(b34) + [review_lesson(34, b34, earlier, TAG)]},
               {"title": f"Book 35: {text['modules']['35']}",
                "lessons": topics(b35) + [review_lesson(35, b35, earlier + b34, TAG),
                                          mastery_test([x for x in b34 + b35 if x[0]["n"] >= 167], TAG)]},
           ]}
    Path(sys.argv[2]).write_text(json.dumps(out, ensure_ascii=False, indent=1))
    all_lessons = [l for m in out["modules"] for l in m["lessons"]]
    print(f"{len(out['modules'])} Book · {len(all_lessons)} bài · {sum(len(l['quiz']['questions']) for l in all_lessons)} câu hỏi")
    for m in out["modules"]:
        print(" ", m["title"], "|", "; ".join(l["title"] for l in m["lessons"]))


if __name__ == "__main__":
    main()
