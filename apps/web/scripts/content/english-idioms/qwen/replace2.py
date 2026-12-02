"""Thay các thành ngữ yếu/trùng/bịa bằng thành ngữ thật (Claude chọn, Qwen viết nội dung). Sửa all_lessons.json tại chỗ.
   python3 replace.py   (danh sách REPL bên dưới: số bài → [(cũ, mới, nghĩa tiếng Anh)])"""
import json, sys
sys.path.insert(0, "."); sys.path.insert(0, "..")
from qwenlib import ask_json
from repair import problems  # noqa

REPL = {
 "A": [("break the ice", "jump on the bandwagon", "to join an activity or trend because it is popular")],
 "B": [("get cold feet", "have butterflies in one's stomach", "to feel nervous before doing something")],
 "C": [("walk on air", "take the plunge", "to finally commit to a big decision or action")],
 "D": [("make up one's mind", "sit on the fence", "to avoid choosing between two sides")],
 "E": [("once in a blue moon", "few and far between", "very rare and not often found")],
}

def main():
    num = json.load(open("numbered.json")); allv = json.load(open("all_lessons.json"))
    for n, reps in REPL.items():
        key = next(k for k, v in allv.items() if any(i["i"] == reps[0][0] for i in v["lesson"]["idioms"])); les = allv[key]["lesson"]
        for old, new, meaning in reps:
            ix = [i["i"] for i in les["idioms"]].index(old)
            cur = les["idioms"][ix]
            p = f"""Write one idiom entry for a self-study English idioms course. Output ONLY a JSON object with keys i,m,v,r,e,t,c,k,g (same shape as the sample below), for the idiom "{new}" (meaning: {meaning}).
- i: "{new}" exactly. m: short English definition. v: short Vietnamese meaning, max 70 chars. r: register label like "thân mật · cụm động từ".
- e: exactly 2 [English, Vietnamese] example pairs, each English example containing the idiom (verbs may be inflected).
- t: Vietnamese tip starting with "Cách nhớ:" or "!" (common mistake) or "~" (usage note).
- c: English scene (1-2 sentences, no quotes) the idiom describes, WITHOUT any word of the idiom.
- k: [English sentence using the idiom, boolean, Vietnamese reason starting "Đúng:" or "Sai:"] — ONE item; make the boolean {str(cur['k'][1]).lower()}.
- g: [the idiom with exactly one content word replaced by "____", list of accepted single lowercase words without apostrophes].
Sample entry: {json.dumps(cur, ensure_ascii=False)}"""
            d = ask_json(p, temperature=0.3, max_tokens=2500)
            d = d.get("idiom", d) if isinstance(d.get("idiom"), dict) else d
            d["i"] = new; d["e"] = [list(x) for x in d["e"]]; d["k"] = list(d["k"]); d["g"] = list(d["g"])
            les["idioms"][ix] = d
            print(n, old, "→", new, flush=True)
        allv[key]["unresolved"] = ["recheck"]
    json.dump(allv, open("all_lessons.json", "w"), ensure_ascii=False, indent=1)

main()
