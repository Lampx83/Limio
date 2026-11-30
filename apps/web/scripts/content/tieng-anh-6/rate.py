"""Nhờ Qwen xếp độ khó (1 dễ · 2 vừa · 3 khó) cho từng câu trong các bài luyện tập p1/p2/p3.

  python3 rate.py [--units 1,2] [--jobs 3] [--force]

Ghi `level` vào từng item của lessons/uNN-pK.json. Câu nào Qwen không chấm được thì rơi về quy tắc theo dạng câu.
"""
import json, os, sys, concurrent.futures as cf
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import gen
from gen import UNITS, PKINDS, ask_json, flatten

BASE = {"tf": 1, "match": 1, "mcq": 1, "fill": 2, "short": 3, "order": 3}


def rate(u, kind, f, force):
    r = json.load(open(f)); d = r["data"]
    items = flatten(d)
    if not force and all("level" in it for _, _, it in items): return
    rows = []
    for ei, ii, it in items:
        q = it.get("q") or " ".join(it.get("tokens", [])) or json.dumps(it.get("pairs", ""), ensure_ascii=False)
        rows.append({"id": f"E{ei}.{ii}", "type": it["type"], "q": q[:160], "answer": it.get("answers") or it.get("answer")})
    p = f"""Grade-6 Vietnamese learners (English A1-A2) will do these practice items. Rate each item's difficulty for such a learner:
1 = easy (recognise or pick the obvious answer, one very simple step),
2 = medium (fill a word, choose between close options, apply one rule),
3 = hard (produce or transform a whole sentence, reorder words, combine several rules, or distractors that are close).
Use all three levels fairly evenly across the list (about one third each), and rate by the real thinking needed, not only by the item type.
Items: {json.dumps(rows, ensure_ascii=False)}
Return ONLY JSON: {{"levels": {{"E1.1": 1, "E1.2": 2, ...}}}} with every id exactly once."""
    try: lv = ask_json(p, temperature=0.2, max_tokens=3000).get("levels", {})
    except Exception as e:
        print(f"{os.path.basename(f)}: Qwen lỗi ({str(e)[:50]}) — dùng quy tắc theo dạng", flush=True); lv = {}
    n = 0
    for ei, ii, it in items:
        v = lv.get(f"E{ei}.{ii}")
        if v in (1, 2, 3): n += 1
        it["level"] = v if v in (1, 2, 3) else BASE[it["type"]]
    json.dump(r, open(f, "w"), ensure_ascii=False, indent=1)
    c = [sum(1 for *_, it in items if it["level"] == k) for k in (1, 2, 3)]
    print(f"{os.path.basename(f)}: Qwen chấm {n}/{len(items)} câu; dễ/vừa/khó = {c}", flush=True)


if __name__ == "__main__":
    a = sys.argv
    units = [int(x) for x in a[a.index("--units") + 1].split(",")] if "--units" in a else [1, 2, 3, 4, 5, 6]
    jobs = int(a[a.index("--jobs") + 1]) if "--jobs" in a else 3
    todo = [(u, k, os.path.join(gen.OUT, f"u{u['n']:02d}-{k}.json")) for u in UNITS if u["n"] in units for k in PKINDS]
    with cf.ThreadPoolExecutor(jobs) as ex:
        list(ex.map(lambda t: rate(t[0], t[1], t[2], "--force" in a), [t for t in todo if os.path.exists(t[2])]))
