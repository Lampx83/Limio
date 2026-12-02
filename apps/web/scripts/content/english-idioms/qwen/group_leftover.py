"""Gom thành ngữ còn lại (chủ đề thiếu cụm + kho nhóm nghĩa + kho Wiktionary) thành bài 4 cụm có chủ đề chung."""
import json, sys
sys.path.insert(0, ".")
from qwenlib import ask_json
res = json.load(open("idioms_dedup.json"))
items = []
for k in sorted(res, key=int):
    v = res[k]
    if len(v["items"]) < 4:
        items += [dict(it, src="topic:" + v["topic"]) for it in v["items"] + v["spare"]]
    else:
        items += [dict(it, src="topic:" + v["topic"]) for it in v["spare"]]
items += [dict(it, src="cat:" + it.get("cat", "")) for it in json.load(open("pool.json"))["items"]]
items += [dict(it, src="wikt") for it in json.load(open("pool_wikt.json"))]
print("kho còn lại:", len(items))
need = int(sys.argv[1]) if len(sys.argv) > 1 else 119
groups, carry, pos = [], [], 0
while len(groups) < need and (pos < len(items) or carry):
    batch = carry + items[pos:pos + 48 - len(carry)]; pos += 48 - len(carry)
    if len(batch) < 8: break
    listing = [{"i": b["idiom"], "m": b["meaning"][:70], "hint": b["src"][:30]} for b in batch]
    got = ask_json(f"""Group these English idioms into lesson groups of EXACTLY 4 idioms that share one clear theme for a learner
(a shared key word, a shared meaning, or a shared situation). A lesson theme is a short English Title Case name (1-3 words) and a short
Vietnamese subtitle (max 6 words). Use each idiom at most once; leave out idioms that do not fit any group. Make as many groups as you
can (at most 12). Copy idioms EXACTLY as given. Idioms: {json.dumps(listing)}
Return ONLY JSON: [{{"topic": "...", "vi": "...", "idioms": ["...", "...", "...", "..."]}}]""", temperature=0.3, max_tokens=5000)
    by = {b["idiom"]: b for b in batch}
    used = set()
    for g in got:
        ids = [i for i in g.get("idioms", []) if i in by and i not in used]
        if len(ids) == 4 and g.get("topic") and g.get("vi"):
            groups.append({"topic": g["topic"].strip(), "vi": g["vi"].strip(),
                           "items": [{"idiom": i, "meaning": by[i]["meaning"]} for i in ids]})
            used |= set(ids)
    carry = [b for b in batch if b["idiom"] not in used][:16]
    print(len(groups), len(carry), flush=True)
json.dump(groups[:need], open("groups.json", "w"), ensure_ascii=False, indent=1)
print("nhóm:", len(groups[:need]))
