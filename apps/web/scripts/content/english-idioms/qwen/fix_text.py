"""Vá chữ lẫn (Hán/Anh) trong phần tiếng Việt và viết lại hook/sum/speak của bài đã thay thành ngữ. Sửa all_lessons.json tại chỗ."""
import json, re, sys
sys.path.insert(0, "."); sys.path.insert(0, "..")
from qwenlib import ask_json, chat
cjk = re.compile(r'[぀-ヿ㐀-鿿가-힯]')
NEW = """too many cooks spoil the broth|keep your shirt on|full of beans|watch one's back|take a leap of faith|come clean|bite one's tongue|see the writing on the wall|jump on the bandwagon|have butterflies in one's stomach|light at the end of the tunnel|a bird in the hand is worth two in the bush|take the plunge|drive someone round the bend|hang up one's boots|pitch in|sit on the fence|end of the road|if you can't beat them, join them|few and far between|this too shall pass|play devil's advocate|sweet-talk someone|cat got your tongue|two's company, three's a crowd|in the driver's seat|hunger is the best sauce|eyes bigger than one's stomach|practice makes perfect""".split("|")
d = json.load(open("all_lessons.json"))

def vi_fix(text, why):
    p = f"""Rewrite this Vietnamese text so it is entirely natural Vietnamese (keep any English idioms in the original English, in plain letters). {why} Keep the same meaning and similar length. Output ONLY the rewritten text, nothing else.\n\nText: {text}"""
    out = chat(p, temperature=0.2, max_tokens=400).strip().strip('"')
    return out.splitlines()[0].strip()

def ok(t): return not cjk.search(t) and not re.search(r"\bfinally\b", t)

n_fix = 0
for key, v in d.items():
    les = v["lesson"]
    idioms = [it["i"] for it in les["idioms"]]
    # 1) viết lại hook/sum/speak nếu bài có thành ngữ vừa thay
    if any(i in NEW for i in idioms) and not v.get("textfixed"):
        p = f"""For a self-study English idioms course, lesson topic "{les['topic']}" (subtitle: {les['vi']}). The 4 idioms are: {json.dumps(idioms, ensure_ascii=False)}.
Write JSON with: "hook": ONE Vietnamese sentence introducing these 4 idioms; "sum": list of exactly 2 short Vietnamese bullet strings summarizing them (mention only these idioms); "speak": [a Vietnamese prompt asking the learner to write 2 sentences using one of the 4 idioms, an English model answer that uses one of them].
Natural Vietnamese only (no Chinese characters). Output ONLY the JSON.
Previous (outdated) version: {json.dumps({"hook": les["hook"], "sum": les["sum"], "speak": les["speak"]}, ensure_ascii=False)}"""
        x = ask_json(p, temperature=0.3, max_tokens=900)
        assert isinstance(x["sum"], list) and len(x["sum"]) == 2 and isinstance(x["speak"], list) and len(x["speak"]) == 2
        les["hook"], les["sum"], les["speak"] = x["hook"], x["sum"], x["speak"]; v["textfixed"] = True; n_fix += 1
        print("viết lại", key, les["topic"], flush=True)
    # 2) chữ Hán / finally lẫn trong phần tiếng Việt
    targets = [("hook", None), ("speak0", None)] + [("sum", i) for i in range(2)]
    for ix, it in enumerate(les["idioms"]):
        targets += [("v", ix), ("t", ix), ("kr", ix)] + [("evi", (ix, j)) for j in range(2)]
    for name, ref in targets:
        if name == "hook": get, put = les["hook"], lambda s: les.__setitem__("hook", s)
        elif name == "speak0": get, put = les["speak"][0], lambda s: les["speak"].__setitem__(0, s)
        elif name == "sum": get, put = les["sum"][ref], lambda s, r=ref: les["sum"].__setitem__(r, s)
        elif name == "v": get, put = les["idioms"][ref]["v"], lambda s, r=ref: les["idioms"][r].__setitem__("v", s)
        elif name == "t": get, put = les["idioms"][ref]["t"], lambda s, r=ref: les["idioms"][r].__setitem__("t", s)
        elif name == "kr": get, put = les["idioms"][ref]["k"][2], lambda s, r=ref: les["idioms"][r]["k"].__setitem__(2, s)
        else:
            a, b = ref; get, put = les["idioms"][a]["e"][b][1], lambda s, a=a, b=b: les["idioms"][a]["e"][b].__setitem__(1, s)
        if ok(get): continue
        for _ in range(3):
            new = vi_fix(get, "Remove any Chinese characters and any stray English words (except the idiom itself).")
            if ok(new) and new: put(new); n_fix += 1; print("sửa chữ lẫn", key, name, "→", new[:70], flush=True); break
json.dump(d, open("all_lessons.json", "w"), ensure_ascii=False, indent=1)
print("đã sửa", n_fix)
