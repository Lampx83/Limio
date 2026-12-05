"""Bổ sung kho thành ngữ đã xác minh theo NHÓM Ý NGHĨA (không theo từ khoá), để lấp chỗ thiếu của các chủ đề.
Mỗi nhóm: Qwen đề xuất 15 cụm → kiểm Wiktionary → loại trùng toàn cục → ghi vào pool.json."""
import json, os, re, sys
sys.path.insert(0, ".")
src = open("gen_idioms.py", encoding="utf-8").read().split("topics = json.load")[0]
exec(src)
from qwenlib import ask_json
from dedupe_lib import norm, tail  # noqa

existing = json.load(open("existing_idioms.json"))
res = json.load(open("idioms_dedup.json"))
pool_f = "pool.json"
pool = json.load(open(pool_f)) if os.path.exists(pool_f) else {"cats": [], "items": []}
seen = {norm(x) for x in existing} | {"out blue"}
tails = {tail(x) for x in existing}
for v in res.values():
    for it in v["items"] + v["spare"]:
        seen.add(norm(it["idiom"])); tails.add(tail(it["idiom"]))
for it in pool["items"]:
    seen.add(norm(it["idiom"])); tails.add(tail(it["idiom"]))

if not pool["cats"]:
    pool["cats"] = ask_json("""List 70 everyday meaning-categories that English idioms commonly express, for a Vietnamese learner course
(e.g. "being angry", "giving up", "taking a risk", "praising someone", "avoiding a topic", "working hard", "wasting time", "being lucky",
"making a mistake", "being in a hurry", "being rich", "feeling relaxed", "being in trouble", "telling a lie"...). Short English names,
no duplicates, broad variety. Return ONLY a JSON array of strings.""", temperature=0.8)
    json.dump(pool, open(pool_f, "w"), ensure_ascii=False, indent=1)

target = int(sys.argv[1]) if len(sys.argv) > 1 else 330
done_c = set(pool.get("done", []))
for cat in pool["cats"]:
    if len(pool["items"]) >= target:
        break
    if cat in done_c:
        continue
    got = ask_json(f"""List 16 genuine, widely used English idioms, proverbs or similes that express: "{cat}".
Only real, established expressions found in dictionaries (Cambridge, Oxford, Collins, Wiktionary); modern everyday English (B1-C1);
at least 3 words each; base form with "one's"/"someone". Do NOT include: {sorted(seen)[:150]}.
Return ONLY a JSON array: [{{"idiom": "...", "meaning": "short English definition"}}]""", temperature=0.6)
    cands = [g for g in got if (g.get("idiom") or "").strip()]
    ok = verify_many([g["idiom"].strip() for g in cands])
    added = 0
    for g in cands:
        i = g["idiom"].strip()
        if len(re.findall(r"[A-Za-z']+", i)) < 3 or "-" in i or not ok[i]:
            continue
        if norm(i) in seen or tail(i) in tails:
            continue
        pool["items"].append({"idiom": i, "meaning": (g.get("meaning") or "").strip(), "cat": cat})
        seen.add(norm(i)); tails.add(tail(i)); added += 1
    pool.setdefault("done", []).append(cat)
    json.dump(pool, open(pool_f, "w"), ensure_ascii=False, indent=1)
    json.dump(cache, open(CACHE_F, "w"))
    print(cat, "+", added, "| pool", len(pool["items"]), flush=True)
