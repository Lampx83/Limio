"""Câu sắp xếp từ: Qwen liệt kê MỌI thứ tự đúng khác (nền tảng chấm được `altSequences`), loại câu không tự nhiên,
rồi bù cho đủ 3 câu mỗi bài luyện tập p2/p3.

  python3 orders.py [--target 3]
"""
import json, glob, os, sys, concurrent.futures as cf
from collections import Counter
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import gen
from gen import UNITS, ask_json

MAX_ALTS = 3


def judge(items):
    """items: [{'id','tokens'}] -> {id: (ok, alts)} ; alts = các hoán vị khác, mỗi cái là list token đúng bằng bộ từ gốc."""
    q = [{"id": i["id"], "words": sorted(i["tokens"], key=str.lower), "intended": " ".join(i["tokens"])} for i in items]
    p = f"""Each item gives words and the intended English sentence built from them. Answer for each item:
- "ok": true only if the intended sentence is natural, correct English that a teacher would write (not odd or ungrammatical);
- "alts": EVERY OTHER arrangement of exactly the same words that is also a natural, correct sentence with the same meaning (for example swapping two joined nouns, or moving an adverb or a place/time phrase). Each alternative is a list of the words in order, using the given words exactly (same spelling and capitalisation). Use [] when the intended order is the only natural one.
Items: {json.dumps(q, ensure_ascii=False)}
Return ONLY JSON: {{"results": {{"<id>": {{"ok": true, "alts": [["w1","w2"]]}}}}}} with every id exactly once."""
    res = ask_json(p, temperature=0.1, max_tokens=3500).get("results", {})
    out = {}
    for i in items:
        r = res.get(i["id"]) or {}
        base = Counter(i["tokens"]); good = []
        for a in r.get("alts") or []:
            if isinstance(a, list) and a and all(isinstance(x, str) for x in a) and Counter(a) == base and a != i["tokens"] and a not in good: good.append(a)
        out[i["id"]] = (r.get("ok") is True, good)
    return out


def prep(f, target):
    r = json.load(open(f)); d = r["data"]; u = UNITS[r["unit"] - 1]; k = r["kind"]; changed = False
    # A. câu đã có
    todo = [(ei, ii, it) for ei, e in enumerate(d["exercises"], 1) for ii, it in enumerate(e["items"], 1) if it["type"] == "order" and "alts" not in it]
    drop = set()
    if todo:
        try: res = judge([{"id": f"E{ei}.{ii}", "tokens": it["tokens"]} for ei, ii, it in todo])
        except Exception as e: print(os.path.basename(f), "Qwen lỗi", str(e)[:50]); return
        for ei, ii, it in todo:
            ok, alts = res[f"E{ei}.{ii}"]
            if not ok or len(alts) > MAX_ALTS: drop.add((ei, ii))
            else: it["alts"] = alts
        for ei, e in enumerate(d["exercises"], 1): e["items"] = [it for ii, it in enumerate(e["items"], 1) if (ei, ii) not in drop]
        d["exercises"] = [e for e in d["exercises"] if e["items"]]; changed = True
    # B. bù
    have = sum(1 for e in d["exercises"] for it in e["items"] if it["type"] == "order")
    ctx = gen.prompt_for(u, k).split("LESSON TYPE:")[0]
    used = {" ".join(it["tokens"]).lower() for e in d["exercises"] for it in e["items"] if it["type"] == "order"}
    got = []
    for attempt in range(4):
        if have + len(got) >= target: break
        p = f"""{ctx}
Write 6 NEW word-order items for a practice sheet about this unit's grammar. Each is one short natural English sentence (5-9 words), no 'and'/'or' lists. First word capitalised, no punctuation tokens. Every word must be allowed.
Return ONLY JSON: {{"items":[{{"tokens":["..."],"why":"Vietnamese explanation of the word order (rule)"}}]}}"""
        try: cand = ask_json(p, temperature=0.7, max_tokens=2500).get("items", [])
        except Exception: continue
        good = []
        for c in cand:
            tk = c.get("tokens")
            if not (isinstance(tk, list) and 4 <= len(tk) <= 9 and all(isinstance(x, str) and x.strip() and " " not in x for x in tk) and gen.vi_ok(c.get("why"))): continue
            if any(x.lower() in ("and", "or") for x in tk) or not tk[0][0].isupper() or " ".join(tk).lower() in used: continue
            pr = []; gen.curriculum_check(u, {"x": " ".join(tk)}, pr)
            if pr: continue
            good.append({"type": "order", "tokens": tk, "why": c["why"].strip(), "level": 3}); used.add(" ".join(tk).lower())
        if not good: continue
        try: res = judge([{"id": f"N{i}", "tokens": g["tokens"]} for i, g in enumerate(good)])
        except Exception: continue
        for i, g in enumerate(good):
            ok, alts = res[f"N{i}"]
            if ok and len(alts) <= MAX_ALTS and have + len(got) < target: g["alts"] = alts; got.append(g)
    if got:
        ex = next((e for e in d["exercises"] if "Sắp xếp" in e["title"]), None)
        if ex: ex["items"] += got
        else: d["exercises"].append({"title": "Sắp xếp các từ thành câu đúng", "items": got})
        changed = True
    if changed:
        r["note"] = (r.get("note", "") + " | câu sắp xếp có altSequences do Qwen liệt kê").strip(" |")
        json.dump(r, open(f, "w"), ensure_ascii=False, indent=1)
    n = sum(1 for e in d["exercises"] for it in e["items"] if it["type"] == "order")
    a = sum(len(it.get("alts", [])) for e in d["exercises"] for it in e["items"] if it["type"] == "order")
    print(f"{os.path.basename(f)}: bỏ {len(drop)}, bù {len(got)}, còn {n} câu sắp xếp ({a} thứ tự thay thế)", flush=True)


if __name__ == "__main__":
    t = int(sys.argv[sys.argv.index("--target") + 1]) if "--target" in sys.argv else 3
    fs = sorted(glob.glob(os.path.join(gen.OUT, "u*-p[23].json")))
    with cf.ThreadPoolExecutor(3) as ex: list(ex.map(lambda f: prep(f, t), fs))
