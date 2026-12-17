"""Xuất UNITS của syllabus.py thành units.json cho máy tạo sách (sổ cái hạt nhân).

  python3 export_units.py        # ghi units.json cạnh tệp này
"""
import json
import os

from syllabus import UNITS

out = [
    {"n": u["n"], "en": u["en"], "vi": u["vi"], "vocab": [list(v) for v in u["vocab"]], "grammar": list(u["grammar"])}
    for u in UNITS
]
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "units.json")
with open(path, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=1)
    f.write("\n")
print(f"{len(out)} Unit, {sum(len(u['vocab']) for u in out)} từ, {sum(len(u['grammar']) for u in out)} điểm ngữ pháp")
