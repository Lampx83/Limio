"""Nhờ Qwen soi các câu sắp xếp từ: câu nào còn cách xếp thứ hai hợp lý thì bỏ (khoá đáp án chỉ nhận một thứ tự).

  python3 ordercheck.py [--dry]
"""
import json, glob, os, sys, concurrent.futures as cf
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import gen
from gen import ask_json, KINDS


def check(f, dry):
    r = json.load(open(f)); d = r["data"]; k = r["kind"]
    rows = [(ei, ii, it) for ei, e in enumerate(d["exercises"], 1) for ii, it in enumerate(e["items"], 1) if it["type"] == "order"]
    if not rows: return
    q = [{"id": f"E{ei}.{ii}", "words": sorted(it["tokens"], key=str.lower), "intended": " ".join(it["tokens"])} for ei, ii, it in rows]
    p = f"""For each item, the words may be arranged into the intended English sentence. Decide whether they can ALSO be arranged into a DIFFERENT, natural, grammatically correct English sentence (swapping two joined nouns/adjectives, moving an adverb or a place/time phrase, etc.). Be strict: if any second natural order exists answer true.
Also decide whether the intended sentence itself is natural, correct English that a teacher would write (no odd or ungrammatical wording): set "ok" false if not.
Items: {json.dumps(q, ensure_ascii=False)}
Return ONLY JSON: {{"alt": {{"E4.1": false, "E4.2": true, ...}}, "ok": {{"E4.1": true, ...}}}} with every id exactly once in both maps."""
    try: res = ask_json(p, temperature=0.1, max_tokens=2000); alt = res.get("alt", {}); okm = res.get("ok", {})
    except Exception as e: print(os.path.basename(f), "Qwen lỗi", str(e)[:60]); return
    bad = {(ei, ii) for ei, ii, it in rows if alt.get(f"E{ei}.{ii}") is True or okm.get(f"E{ei}.{ii}") is False}
    total = sum(len(e["items"]) for e in d["exercises"])
    if bad and total - len(bad) >= KINDS[k]["min_quiz"] - 1:
        print(os.path.basename(f), "bỏ", [(" ".join(it["tokens"])) for ei, ii, it in rows if (ei, ii) in bad], flush=True)
        if not dry:
            for ei, e in enumerate(d["exercises"], 1): e["items"] = [it for ii, it in enumerate(e["items"], 1) if (ei, ii) not in bad]
            d["exercises"] = [e for e in d["exercises"] if e["items"]]
            r["note"] = (r.get("note", "") + " | bỏ câu sắp xếp có hơn một thứ tự đúng").strip(" |")
            json.dump(r, open(f, "w"), ensure_ascii=False, indent=1)
    else: print(os.path.basename(f), "ổn" if not bad else f"có {len(bad)} câu mơ hồ nhưng không đủ câu để bỏ")


if __name__ == "__main__":
    fs = sorted(glob.glob(os.path.join(gen.OUT, "u*-p*.json")))
    with cf.ThreadPoolExecutor(3) as ex: list(ex.map(lambda f: check(f, "--dry" in sys.argv), fs))
