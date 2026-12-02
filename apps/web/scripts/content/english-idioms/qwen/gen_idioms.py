"""Bước B: với mỗi chủ đề, xin Qwen 10 thành ngữ ứng viên, kiểm từng cái trên Wiktionary
(phải có mục và thuộc loại idiom / proverb / simile / phrasal verb), rồi giữ 4 cái đã xác minh.
Cái nào không xác minh được thì bỏ; bài nào thiếu 4 thì ghi vào `thieu`, KHÔNG tự bịa cho đủ.

  python3 gen_idioms.py [từ_chỉ_số] [đến_chỉ_số]     (chỉ số trong topics.json, nửa mở)
"""
import json, re, sys, time, urllib.parse, urllib.request, os
sys.path.insert(0, ".")
from qwenlib import ask_json

OK_CATS = ["English multiword terms", "English idioms", "English proverbs", "English similes", "English phrasal verbs", "English set phrases"]
UA = {"User-Agent": "idiom-course-check/1.0 (educational; Wiktionary API client)"}
CACHE_F = "wikt_cache.json"
cache = json.load(open(CACHE_F)) if os.path.exists(CACHE_F) else {}


def wikt_batch(titles):
    """Điền cache[title.lower()] = True/False cho mọi tiêu đề. Một yêu cầu cho tối đa 40 tiêu đề."""
    todo = [t for t in dict.fromkeys(titles) if t.lower() not in cache]
    for i in range(0, len(todo), 40):
        chunk = todo[i:i + 40]
        q = urllib.parse.urlencode({"action": "query", "titles": "|".join(chunk), "prop": "categories", "cllimit": "max",
                                    "clcategories": "|".join("Category:" + c for c in OK_CATS),
                                    "redirects": "1", "format": "json", "formatversion": "2"})
        for attempt in range(6):
            try:
                d = json.loads(urllib.request.urlopen(urllib.request.Request("https://en.wiktionary.org/w/api.php?" + q, headers=UA), timeout=40).read())
                break
            except urllib.error.HTTPError as e:
                time.sleep(10 * (attempt + 1) if e.code == 429 else 3)
            except Exception:
                time.sleep(3)
        else:
            continue  # không xác minh được → không ghi cache, coi như chưa xác minh
        qr = d.get("query", {})
        ok_pages = {p["title"].lower() for p in qr.get("pages", []) if p.get("categories")}
        alias = {}
        for n in qr.get("normalized", []) + qr.get("redirects", []):
            alias[n["from"].lower()] = n["to"].lower()
        for t in chunk:
            k, hops = t.lower(), 0
            while k in alias and hops < 4:
                k, hops = alias[k], hops + 1
            cache[t.lower()] = k in ok_pages
        time.sleep(1.2)


def variants(idiom):
    i = idiom.strip().lower().rstrip(".")
    out = [i, re.sub(r"\b(my|your|his|her|their|our)\b", "one's", i), re.sub(r"\b(somebody|somebody's)\b", "someone", i), re.sub(r"^to ", "", i)]
    return list(dict.fromkeys(out))


def verify_many(idioms):
    wikt_batch([v for i in idioms for v in variants(i)])
    return {i: any(cache.get(v) for v in variants(i)) for i in idioms}


def theme_words(topic):
    ws = re.findall(r"[a-z]+", topic.lower())
    return [w for w in ws if w not in ("and", "the", "of", "in") and len(w) > 2]


def on_theme(idiom, topic):
    low = idiom.lower()
    return any(w[:max(3, len(w) - 2)] in low for w in theme_words(topic))


topics = json.load(open("topics.json"))
a = int(sys.argv[1]) if len(sys.argv) > 1 else 0
b = int(sys.argv[2]) if len(sys.argv) > 2 else len(topics)
existing = {x.lower() for x in json.load(open("existing_idioms.json"))}
res_f = "idioms.json"
res = json.load(open(res_f)) if os.path.exists(res_f) else {}
taken = set(existing)
tails = {" ".join(re.findall(r"[a-z']+", x)[-3:]) for x in existing}
for v in res.values():
    taken |= {i["idiom"].lower() for i in v["items"]}

for idx in range(a, b):
    t = topics[idx]
    key = str(idx)
    if key in res and len(res[key]["items"]) >= 4:
        continue
    kept, rejected = [], []
    for attempt in range(3):
        p = f"""You are an English lexicographer. Theme: "{t['topic']}".
List 10 genuine, widely used English idioms, proverbs or similes that relate to this theme (ideally the idiom contains a word from the
theme; otherwise it must clearly be about it). Only REAL, established expressions found in dictionaries such as Cambridge, Oxford, Collins or Wiktionary;
no invented or literal phrases. Prefer expressions used in modern everyday English (B1-C1 learners). Use the base form with
"one's"/"someone" for variable words (e.g. "put one's foot down", "keep an eye on someone"). Do NOT list any of these: {sorted(taken)[:300]}.
Return ONLY a JSON array: [{{"idiom": "...", "meaning": "short English definition"}}]"""
        got = ask_json(p, temperature=0.5)
        cands = [g for g in got if (g.get("idiom") or "").strip() and g["idiom"].strip().lower() not in taken
                 and not any(g["idiom"].strip().lower() == k["idiom"].lower() for k in kept)]
        ok = verify_many([g["idiom"].strip() for g in cands])
        for g in cands:
            i = g["idiom"].strip()
            ks = " ".join(re.findall(r"[a-z']+", i.lower())[-3:])
            if len(re.findall(r"[A-Za-z']+", i)) < 3 or "-" in i:
                rejected.append(i + " [ngắn]")
            elif ks in tails:
                rejected.append(i + " [trùng đuôi]")
            elif not ok[i]:
                rejected.append(i + " [wikt]")
            else:
                kept.append({"idiom": i, "meaning": (g.get("meaning") or "").strip(), "onTheme": on_theme(i, t["topic"])})
                tails.add(ks)
        kept.sort(key=lambda k: not k["onTheme"])
        if len(kept) >= 4:
            break
    res[key] = {"topic": t["topic"], "vi": t["vi"], "items": kept[:4], "spare": kept[4:], "rejected": rejected}
    for k in kept[:4]:
        taken.add(k["idiom"].lower())
    for k in kept[4:]:
        tails.discard(" ".join(re.findall(r"[a-z']+", k["idiom"].lower())[-3:]))
    json.dump(res, open(res_f, "w"), ensure_ascii=False, indent=1)
    json.dump(cache, open(CACHE_F, "w"))
    print(idx, t["topic"], "→", [k["idiom"] for k in kept[:4]], "| loại:", len(rejected), flush=True)
