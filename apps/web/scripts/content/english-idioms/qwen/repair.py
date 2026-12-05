"""Gộp mọi lessons_*.json, vá bài còn lỗi bằng Qwen (từng thành ngữ), đánh số bài 51.. và ghi all_lessons.json.

  python3 repair.py [--max-rounds 4]

- Kiểm ví dụ có chứa thành ngữ có chuẩn hoá động từ bất quy tắc (held→hold…), tránh báo nhầm.
- Chỉ gọi lại Qwen cho đúng thành ngữ lỗi (hoặc câu đúng-sai của vài thành ngữ khi cả 4 cùng đúng/sai).
- Bài vẫn lỗi sau các vòng → ghi vào all_lessons.json với "unresolved": [...] để loại hoặc xử lý tay.
Thứ tự bài: các bài chủ đề (t0, t1…) trước, rồi các nhóm (g0, g1…).
"""
import json, glob, math, re, sys, copy
sys.path.insert(0, "."); sys.path.insert(0, "..")
from qwenlib import ask_json
import build as B

IRR = dict(held="hold", took="take", taken="take", got="get", gotten="get", made="make", gave="give", given="give", kept="keep",
           went="go", gone="go", came="come", saw="see", seen="see", let="let", ran="run", broke="break", broken="break",
           spoke="speak", spoken="speak", fell="fall", fallen="fall", lost="lose", paid="pay", sold="sell", told="tell",
           thought="think", brought="bring", caught="catch", bought="buy", taught="teach", found="find", felt="feel",
           left="leave", met="meet", sent="send", spent="spend", stood="stand", won="win", wrote="write", written="write",
           drove="drive", driven="drive", ate="eat", eaten="eat", drank="drink", flew="fly", flown="fly", grew="grow",
           grown="grow", knew="know", known="know", threw="throw", thrown="throw", wore="wear", worn="wear", tore="tear",
           hid="hide", hidden="hide", bit="bite", led="lead", fed="feed", dug="dig", hung="hang", struck="strike",
           stuck="stick", swept="sweep", slept="sleep", wept="weep", built="build", lent="lend", bent="bend", meant="mean",
           dealt="deal", shook="shake", shaken="shake", woke="wake", chose="choose", chosen="choose", froze="freeze",
           stole="steal", stolen="steal", rode="ride", rose="rise", risen="rise", sang="sing", rang="ring", swam="swim",
           began="begin", begun="begin", sat="sit", laid="lay", lay="lie", did="do", done="do", was="be", were="be",
           had="have", said="say", forgot="forget", forgotten="forget", beat="beat", beaten="beat", blew="blow",
           blown="blow", drew="draw", drawn="draw", hit="hit", cut="cut", set="set", shut="shut", put="put",
           burnt="burn", spilt="spill", sank="sink", shot="shoot", sold_="sell", understood="understand", overcame="overcome",
           kept_="keep", dealt_="deal", stuck_="stick", swung="swing", spun="spin", sought="seek", fought="fight", forgave="forgive")
STOP = {"one's", "someone", "someone's", "something", "the", "and", "for", "its", "his", "her", "out", "off", "not", "own"}


def stem(w):
    w = IRR.get(w, w)
    for suf in ("ing", "ed", "es", "s", "d"):
        if w.endswith(suf) and len(w) - len(suf) >= 3:
            w = w[: -len(suf)]
            break
    return w[:4]


def words_of(idiom):
    return [stem(IRR.get(w, w)) for w in re.findall(r"[a-z]+", idiom.lower().replace("'s", "")) if len(w) >= 3 and w not in STOP]


def ex_ok(idiom, en):
    ws = words_of(idiom)
    if not ws:
        return True
    toks = [stem(t) for t in re.findall(r"[a-z]+", en.lower())]
    got = sum(1 for w in ws if any(t.startswith(w[:3]) or w.startswith(t[:3]) for t in toks))
    return got >= math.ceil(len(ws) / 2)


def problems(les):
    """Trả về {idiom_index: [lỗi]} và danh sách lỗi cấp bài."""
    per, lesson_level = {}, []
    errs, warns = B.check({0: les})
    falses = sum(1 for it in les["idioms"] if isinstance(it["k"][1], bool) and it["k"][1] is False)
    for ix, it in enumerate(les["idioms"]):
        pr = []
        k = it["k"]
        if not (isinstance(k, list) and len(k) == 3 and isinstance(k[0], str) and isinstance(k[1], bool) and isinstance(k[2], str)):
            pr.append("'k' must be exactly ONE item [English sentence using the idiom, true/false boolean, Vietnamese reason] — not a list of lists")
            per[ix] = pr
            continue
        if len(it["e"]) != 2:
            pr.append("exactly 2 example sentences [English, Vietnamese] are required")
        else:
            for en, _ in it["e"]:
                if not ex_ok(it["i"], en):
                    pr.append(f"each example must clearly contain the idiom '{it['i']}': {en[:70]}")
        if "____" not in it["g"][0]:
            pr.append("'g' stem must contain ____")
        if not it["g"][1] or any("'" in a or "’" in a or " " in a for a in it["g"][1]):
            pr.append("'g' answers must be non-empty single lowercase words without apostrophes (e.g. 'storm', not 'one's')")
        core = [w for w in re.findall(r"[a-z]+", it["i"].lower()) if len(w) > 4 and w not in ("one's", "someone", "something", "before", "other", "about", "under", "after", "where", "which", "while", "think", "thing")]
        for w in core:
            if w[:5] in it["c"].lower():
                pr.append(f"scene 'c' must not contain the word '{w}' (it gives the answer away); rewrite it without any word of the idiom")
                break
        if pr:
            per[ix] = pr
    vs = [it["v"] for it in les["idioms"]]
    for ix, v in enumerate(vs):
        if vs.count(v) > 1 and ix not in per:
            per[ix] = ["Vietnamese meaning 'v' duplicates another idiom in the lesson; make it different and more specific"]
    if falses < 1 or falses > 3:
        lesson_level.append(falses)
    return per, lesson_level


def fix_idiom(les, ix, pr, want_k=None):
    it = les["idioms"][ix]
    extra = ""
    if want_k is not None:
        extra = f"\nAlso: the 'k' sentence must be {'TRUE (idiom used correctly), boolean true' if want_k else 'FALSE (idiom clearly used wrongly), boolean false'}; the reason starts with {'Đúng:' if want_k else 'Sai:'}."
    p = f"""Fix this one idiom entry of an English idioms course. Output ONLY the full corrected JSON object with the same keys (i,m,v,r,e,t,c,k,g).

Keys: i idiom; m English meaning; v Vietnamese meaning (max 70 chars); r register label; e = exactly 2 [English, Vietnamese] example pairs, each English example containing the idiom (verbs may be inflected); t Vietnamese tip ("Cách nhớ:" / "!" trap / "~" note); c English scene WITHOUT any word of the idiom; k [English sentence using the idiom, true/false boolean, Vietnamese reason "Đúng:"/"Sai:"]; g [sentence with the idiom where one content word is "____", list of accepted single lowercase words without apostrophes].

Current entry: {json.dumps(it, ensure_ascii=False)}

Problems to fix:
- """ + "\n- ".join(pr) + extra
    d = ask_json(p, temperature=0.3, max_tokens=2500)
    d = d["idiom"] if "idiom" in d and isinstance(d["idiom"], dict) else d
    d["i"] = it["i"]
    d["e"] = [list(x) for x in d["e"]]
    d["k"] = list(d["k"]); d["g"] = list(d["g"])
    assert len(d["e"]) == 2 and isinstance(d["k"][1], bool) and "____" in d["g"][0]
    les["idioms"][ix] = d


def repair(les, rounds):
    for _ in range(rounds):
        per, ll = problems(les)
        if not per and not ll:
            return []
        for ix, pr in per.items():
            try:
                fix_idiom(les, ix, pr)
            except Exception as e:
                print("   vá lỗi", les["idioms"][ix]["i"], type(e).__name__, str(e)[:60], flush=True)
        per, ll = problems(les)
        if ll:
            f = ll[0]
            idx = [ix for ix, it in enumerate(les["idioms"]) if it["k"][1] is (f == 0)]
            n_flip = 2 if f in (0, 4) else 1
            for ix in idx[:n_flip]:
                try:
                    fix_idiom(les, ix, ["rewrite only the 'k' item as requested"], want_k=(f > 3))
                except Exception as e:
                    print("   vá k", les["idioms"][ix]["i"], type(e).__name__, flush=True)
    per, ll = problems(les)
    return [f"{les['idioms'][i]['i']}: " + "; ".join(p) for i, p in per.items()] + ([f"{ll[0]}/4 sai"] if ll else [])


if __name__ == "__main__":
    rounds = int(sys.argv[sys.argv.index("--max-rounds") + 1]) if "--max-rounds" in sys.argv else 4
    allv = {}
    for f in glob.glob("lessons_*.json"):
        allv.update(json.load(open(f)))
    def order(k):
        return (0 if k[0] == "t" else 1, int(k[1:]))
    keys = sorted(allv, key=order)
    prev = json.load(open("all_lessons.json")) if __import__("os").path.exists("all_lessons.json") else {}
    out = {}
    for k in keys:
        les = copy.deepcopy(prev[k]["lesson"] if k in prev else allv[k]["lesson"])
        if k in prev and not prev[k].get("unresolved"):
            out[k] = prev[k]
            continue
        un = repair(les, rounds)
        out[k] = {"lesson": les, "unresolved": un}
        print(k, les["topic"], "còn:", len(un), flush=True)
        json.dump(out, open("all_lessons.json", "w"), ensure_ascii=False, indent=1)
    json.dump(out, open("all_lessons.json", "w"), ensure_ascii=False, indent=1)
    print("tổng", len(out), "bài; còn lỗi:", sum(1 for v in out.values() if v["unresolved"]))
