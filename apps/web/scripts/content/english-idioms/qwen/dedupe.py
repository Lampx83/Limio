"""Lọc trùng thành ngữ toàn cục (50 bài cũ + 197 chủ đề mới) theo dạng chuẩn hoá, rồi báo bài còn thiếu."""
import json, re, sys
STOP = {"the", "a", "an", "one's", "someone's", "someone", "something", "somebody", "to", "your", "my", "his", "her", "their", "our", "its", "of"}

def norm(i):
    ws = [w for w in re.findall(r"[a-z]+", i.lower().replace("’", "'").replace("'s", "")) if w not in STOP]
    return " ".join(ws)

def tail(i):
    return " ".join(norm(i).split()[-2:])

existing = json.load(open("existing_idioms.json"))
seen = {norm(x) for x in existing} | {"out blue"}
tails = {tail(x) for x in existing}
res = json.load(open("idioms.json"))
dups, short = [], []
for k in sorted(res, key=int):
    v = res[k]
    keep = []
    for it in v["items"] + v.get("spare", []):
        n = norm(it["idiom"])
        if n in seen or tail(it["idiom"]) in tails:
            dups.append((k, it["idiom"])); continue
        keep.append(it)
        seen.add(n); tails.add(tail(it["idiom"]))
    v["items"], v["spare"] = keep[:4], keep[4:]
    if len(v["items"]) < 4:
        short.append(k)
json.dump(res, open("idioms_dedup.json", "w"), ensure_ascii=False, indent=1)
tot = sum(len(v["items"]) + len(v["spare"]) for v in res.values())
print("chủ đề:", len(res), "| trùng bỏ:", len(dups), "| còn thiếu 4:", len(short), "| tổng cụm dùng được:", tot)
print(dups[:15])
