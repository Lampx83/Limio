#!/usr/bin/env python3
"""Báo lên trang quản trị «Học liệu» máy vẽ tranh HSK đang làm gì (docs/van-hanh/tien-do-hoc-lieu.md, «Máy báo đang làm gì»).

ve-tu.sh gọi trên server 224 trước và sau mỗi lượt vẽ:
  python3 bao_may.py data/hsk1 1 ["lý do lỗi"]     in JSON, đưa vào Redis ops:content-progress:hsk-may
Không gửi số đếm: trang đã tự đếm số bài có tranh, còn đây là số từ.
"""
import contextlib
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.append(os.path.join(HERE, "..", "english-idioms"))  # trên server toi_luot.py nằm ngay cạnh
from toi_luot import toi_luot


def bao_cao(level, words, state, turn, error="", now=None):
    at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now))
    mine = [(w, state.get(w["id"], {})) for w in words]
    ok = sum(1 for _, s in mine if s.get("ok"))
    drawing = [w["term"] for w, s in mine if s.get("job") and not s.get("ok")]
    if error:
        kind, label, note, worker = "error", "Lỗi", error, "on"
    elif ok == len(words):
        kind, label, note, worker = "auto", "Đã đủ tranh", "", "done"
    elif not turn:
        kind, label, note, worker = "paused", "Tạm nghỉ", "admin chưa chọn HSK hoặc chưa tích món Tranh", "idle"
    else:
        kind, label, note, worker = "run", "Đang vẽ tranh", "", "busy"
    done = f"tranh từ vựng HSK {level}: đạt {ok}/{len(words)} từ"
    items = [done] + (["đang vẽ: " + ", ".join(drawing)] if drawing and kind == "run" else [])
    return {
        "id": "hsk-may", "title": "HSK · máy làm học liệu", "course": "hsk", "updatedAt": at,
        "workers": [{"name": "hsk-tranh-tu", "host": "224", "job": "Vẽ tranh từ vựng", "file": "ve_tu.py", "state": worker, "at": at, "last": done,
                     "steps": {"pictures": {"state": kind, "label": label, "items": items, "note": note}}}],
    }


def main(folder, level, error=""):
    with open(os.path.join(folder, "words.json"), encoding="utf-8") as f:
        words = json.load(f)
    path = os.path.join(folder, "state.json")
    state = {}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            state = json.load(f)
    with contextlib.redirect_stdout(sys.stderr):  # toi_luot ghi nhật ký ra màn hình, còn stdout chỉ được có JSON
        turn = toi_luot("hsk", "pictures")
    print(json.dumps(bao_cao(level, words, state, turn, error), ensure_ascii=False))


if __name__ == "__main__":
    main(*sys.argv[1:4])
