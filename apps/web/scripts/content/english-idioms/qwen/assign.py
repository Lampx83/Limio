"""Đánh số bài 51.. từ all_lessons.json (chỉ bài hết lỗi), kiểm trùng thành ngữ toàn khoá → numbered.json
   python3 assign.py [--include-unresolved]"""
import json, sys
from dedupe_lib import norm
inc = "--include-unresolved" in sys.argv
allv = json.load(open("all_lessons.json"))
seen = {norm(i) for i in json.load(open("existing_idioms.json"))} if True else set()
out, n, skipped = {}, 51, []
for k, v in allv.items():
    if v["unresolved"] and not inc:
        skipped.append((k, v["lesson"]["topic"], "còn lỗi")); continue
    idioms = [norm(it["i"]) for it in v["lesson"]["idioms"]]
    dup = [i for i in idioms if i in seen]
    if dup or len(set(idioms)) < 4:
        skipped.append((k, v["lesson"]["topic"], f"trùng: {dup}")); continue
    seen.update(idioms)
    les = v["lesson"]; les["n"] = n
    out[str(n)] = {"lesson": les, "key": k}
    n += 1
json.dump(out, open("numbered.json", "w"), ensure_ascii=False, indent=1)
print(len(out), "bài được đánh số 51–%d; bỏ qua %d" % (n - 1, len(skipped)))
for s in skipped: print("  bỏ:", s)
