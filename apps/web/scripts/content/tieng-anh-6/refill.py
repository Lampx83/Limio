"""Bù lại câu sắp xếp từ (đã bị bỏ vì có nhiều thứ tự đúng): Qwen soạn câu mới, Qwen soi lại, giữ câu duy nhất một thứ tự.

  python3 refill.py [--target 3]
"""
import json, glob, os, re, sys, concurrent.futures as cf
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import gen
from gen import UNITS, ask_json


def need_order(d):
    return sum(1 for e in d["exercises"] for it in e["items"] if it["type"] == "order")


def fill(f, target):
    r = json.load(open(f)); d = r["data"]; u = UNITS[r["unit"] - 1]; k = r["kind"]
    have = need_order(d)
    if have >= target: return
    ctx = gen.prompt_for(u, k).split("LESSON TYPE:")[0]
    used = {" ".join(it["tokens"]).lower() for e in d["exercises"] for it in e["items"] if it["type"] == "order"}
    got = []
    for attempt in range(3):
        if have + len(got) >= target: break
        p = f"""{ctx}
Write 6 NEW word-order items for a practice sheet about this unit's grammar. Each is one short English sentence (5-8 words) whose words, shuffled, can be rebuilt in ONLY ONE natural order. Good: questions starting with a wh-word, 'there is/are' sentences are NOT good (place phrases can move), no 'and'/'or', no adverbs or time/place phrases that can move to another position, no lists. Prefer a subject + verb + object core sentence, a question like 'What does Lan like', or a negative sentence. Every word must be allowed. First word capitalised, no final punctuation in tokens.
Return ONLY JSON: {{"items":[{{"tokens":["..."],"why":"Vietnamese explanation of the word order (rule)"}}]}}"""
        try: cand = ask_json(p, temperature=0.7, max_tokens=2500).get("items", [])
        except Exception: continue
        good = []
        for c in cand:
            tk = c.get("tokens")
            if not (isinstance(tk, list) and 4 <= len(tk) <= 9 and all(isinstance(x, str) and x.strip() and " " not in x for x in tk) and gen.vi_ok(c.get("why"))): continue
            if any(x.lower() in ("and", "or") for x in tk) or not tk[0][0].isupper(): continue
            s = " ".join(tk)
            if s.lower() in used: continue
            pr = []; gen.curriculum_check(u, {"x": s}, pr)
            if pr: continue
            good.append({"type": "order", "tokens": tk, "why": c["why"].strip(), "level": 3}); used.add(s.lower())
        if not good: continue
        q = [{"id": f"N{i}", "words": sorted(g["tokens"], key=str.lower), "intended": " ".join(g["tokens"])} for i, g in enumerate(good)]
        try:
            alt = ask_json(f"""For each item, can the words ALSO be arranged into a DIFFERENT natural, grammatically correct English sentence? Be strict (if any second natural order exists answer true).
Items: {json.dumps(q, ensure_ascii=False)}
Also say whether the intended sentence is natural, correct English ("ok").
Return ONLY JSON: {{"alt": {{"N0": false, ...}}, "ok": {{"N0": true, ...}}}}""", temperature=0.1, max_tokens=1000)
        except Exception: continue
        got += [g for i, g in enumerate(good) if alt.get("alt", {}).get(f"N{i}") is False and alt.get("ok", {}).get(f"N{i}") is True][: target - have - len(got)]
    if not got: print(os.path.basename(f), "không bù được"); return
    ex = next((e for e in d["exercises"] if "Sắp xếp" in e["title"]), None)
    if ex: ex["items"] += got
    else: d["exercises"].append({"title": "Sắp xếp các từ thành câu đúng", "items": got})
    r["note"] = (r.get("note", "") + " | bù câu sắp xếp từ bằng Qwen").strip(" |")
    json.dump(r, open(f, "w"), ensure_ascii=False, indent=1)
    print(os.path.basename(f), f"bù {len(got)} câu:", [" ".join(g["tokens"]) for g in got], flush=True)


if __name__ == "__main__":
    t = int(sys.argv[sys.argv.index("--target") + 1]) if "--target" in sys.argv else 3
    fs = sorted(glob.glob(os.path.join(gen.OUT, "u*-p[23].json")))
    with cf.ThreadPoolExecutor(3) as ex: list(ex.map(lambda f: fill(f, t), fs))
