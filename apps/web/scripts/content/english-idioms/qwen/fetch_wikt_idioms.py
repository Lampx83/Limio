"""Tải danh sách mục Wiktionary thuộc Category:English idioms / proverbs / similes (nguồn thật để chọn thành ngữ)."""
import json, time, urllib.parse, urllib.request
UA = {"User-Agent": "idiom-course-check/1.0 (educational; Wiktionary API client)"}
out = {}
for cat in ["English idioms", "English proverbs", "English similes"]:
    cont, titles = None, []
    while True:
        q = {"action": "query", "list": "categorymembers", "cmtitle": "Category:" + cat, "cmlimit": "500", "cmnamespace": "0", "format": "json"}
        if cont: q["cmcontinue"] = cont
        for a in range(6):
            try:
                d = json.loads(urllib.request.urlopen(urllib.request.Request("https://en.wiktionary.org/w/api.php?" + urllib.parse.urlencode(q), headers=UA), timeout=40).read()); break
            except Exception as e:
                time.sleep(10 * (a + 1))
        else:
            raise SystemExit("hỏng mạng")
        titles += [m["title"] for m in d["query"]["categorymembers"]]
        cont = d.get("continue", {}).get("cmcontinue")
        print(cat, len(titles), flush=True)
        time.sleep(1.2)
        if not cont: break
    out[cat] = titles
json.dump(out, open("wikt_categories.json", "w"), ensure_ascii=False)
print({k: len(v) for k, v in out.items()})
