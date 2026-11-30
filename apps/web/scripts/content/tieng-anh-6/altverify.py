"""Soi lại từng thứ tự thay thế (altSequences) bằng một lượt Qwen khắt khe: chỉ giữ thứ tự mà giáo viên lớp 6 chấp nhận hoàn toàn và nghĩa y hệt."""
import json, glob, os, sys, concurrent.futures as cf
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import gen
from gen import ask_json


def run(f):
    r = json.load(open(f)); d = r["data"]; rows = []
    for ei, e in enumerate(d["exercises"], 1):
        for ii, it in enumerate(e["items"], 1):
            if it["type"] == "order" and it.get("alts"):
                for ai, a in enumerate(it["alts"]): rows.append({"id": f"E{ei}.{ii}.{ai}", "original": " ".join(it["tokens"]), "alternative": " ".join(a)})
    if not rows: return
    p = f"""You are a strict English teacher for grade-6 learners. For each pair, decide whether the ALTERNATIVE is (1) completely grammatical and natural English (as a native teacher would write it, with no doubt at all) AND (2) has exactly the same meaning as the ORIGINAL. Answer false if the word order is odd, if an adverb sits in a wrong place (for example 'never' after a main verb), if a phrase is broken, or if the meaning changes (for example who does what to whom).
Pairs: {json.dumps(rows, ensure_ascii=False)}
Return ONLY JSON: {{"valid": {{"<id>": true/false}}}} with every id exactly once."""
    try: v = ask_json(p, temperature=0.0, max_tokens=2000).get("valid", {})
    except Exception as e: print(os.path.basename(f), "Qwen lỗi"); return
    kept = removed = 0
    for ei, e in enumerate(d["exercises"], 1):
        for ii, it in enumerate(e["items"], 1):
            if it["type"] == "order" and it.get("alts"):
                new = [a for ai, a in enumerate(it["alts"]) if v.get(f"E{ei}.{ii}.{ai}") is True]
                kept += len(new); removed += len(it["alts"]) - len(new); it["alts"] = new
    json.dump(r, open(f, "w"), ensure_ascii=False, indent=1)
    print(os.path.basename(f), f"giữ {kept}, bỏ {removed} thứ tự thay thế", flush=True)


if __name__ == "__main__":
    fs = sorted(glob.glob(os.path.join(gen.OUT, "u*-p[23].json")))
    with cf.ThreadPoolExecutor(3) as ex: list(ex.map(run, fs))
