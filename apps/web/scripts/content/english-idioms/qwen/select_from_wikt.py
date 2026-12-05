"""Chọn từ danh sách Wiktionary những thành ngữ phổ biến, hiện đại (B1–C1). Cụm đến từ Wiktionary nên mặc nhiên đã có mục thật."""
import json, random, re, sys
sys.path.insert(0, ".")
from qwenlib import ask_json
from dedupe_lib import norm, tail
cats = json.load(open("wikt_categories.json"))
existing = json.load(open("existing_idioms.json"))
res = json.load(open("idioms_dedup.json"))
pool = json.load(open("pool.json"))
seen = {norm(x) for x in existing} | {"out blue"}; tails = {tail(x) for x in existing}
for v in res.values():
    for it in v["items"] + v["spare"]: seen.add(norm(it["idiom"])); tails.add(tail(it["idiom"]))
for it in pool["items"]: seen.add(norm(it["idiom"])); tails.add(tail(it["idiom"]))
cand = []
for c, ts in cats.items():
    for t in ts:
        ws = t.split()
        if 3 <= len(ws) <= 7 and re.fullmatch(r"[a-z' ,]+", t) and "-" not in t and norm(t) not in seen and tail(t) not in tails:
            cand.append(t)
cand = sorted(set(cand)); random.Random(11).shuffle(cand)
print("ứng viên:", len(cand))
target = int(sys.argv[1]) if len(sys.argv) > 1 else 480
out_f = "pool_wikt.json"
out = json.load(open(out_f)) if __import__("os").path.exists(out_f) else []
pos = 0
while len(out) < target and pos < len(cand):
    batch = cand[pos:pos + 150]; pos += 150
    got = ask_json(f"""From this list of English expressions (from Wiktionary), choose up to 45 that are COMMON in modern everyday English and
useful for B1-C1 learners (widely known idioms/proverbs/similes; skip archaic, regional, vulgar, offensive, very rare or literal phrases).
For each give a short English definition. List: {json.dumps(batch)}
Return ONLY a JSON array: [{{"idiom": "<exactly as in the list>", "meaning": "..."}}]""", temperature=0.2)
    for g in got:
        i = (g.get("idiom") or "").strip()
        if i in batch and norm(i) not in seen and tail(i) not in tails:
            out.append({"idiom": i, "meaning": (g.get("meaning") or "").strip(), "cat": "wikt"}); seen.add(norm(i)); tails.add(tail(i))
    json.dump(out, open(out_f, "w"), ensure_ascii=False, indent=1)
    print(pos, len(out), flush=True)
