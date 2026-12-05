"""Đặt lại tên bài (topic EN + vi) theo 4 thành ngữ thật của bài, không trùng nhau. Sửa all_lessons.json."""
import json, re, sys
sys.path.insert(0, "."); sys.path.insert(0, "..")
from qwenlib import ask_json
d = json.load(open("all_lessons.json"))
used_topic, used_vi = set(), set()
def norm(s): return re.sub(r"\W+", " ", s.lower()).strip()
for key, v in d.items():
    les = v["lesson"]
    idioms = [it["i"] + " (" + it["v"] + ")" for it in les["idioms"]]
    avoid = sorted(used_topic)[-80:]
    for attempt in range(4):
        p = f"""A self-study English idioms course groups idioms in lessons of 4. Give this lesson a short title.
Idioms (with Vietnamese meaning): {json.dumps(idioms, ensure_ascii=False)}
Return JSON {{"topic": "...", "vi": "..."}}:
- topic: English title, 2-4 words, Title Case, naming what the 4 idioms have in common (a theme, a key word they share, or the situation they describe). No quotes.
- vi: Vietnamese subtitle, natural and clear, 4-9 words, like "Thành ngữ về ..." or a short phrase. No Chinese characters.
- It must be DIFFERENT from these titles already used: {json.dumps(avoid)}.{(' Previous try rejected: ' + last) if attempt else ''}"""
        try:
            x = ask_json(p, temperature=0.5, max_tokens=300)
            t, vi = str(x["topic"]).strip(), str(x["vi"]).strip()
        except Exception as e:
            last = "bad JSON"; continue
        if re.search(r"[぀-鿿]", vi + t) or norm(t) in used_topic or norm(vi) in used_vi or len(t) > 40 or len(vi) > 80:
            last = f"'{t}' / '{vi}' duplicates or invalid"; continue
        les["topic"], les["vi"] = t, vi; break
    else:
        print("giữ tên cũ", key, les["topic"]); t, vi = les["topic"], les["vi"]
    used_topic.add(norm(les["topic"])); used_vi.add(norm(les["vi"]))
    print(key, "→", les["topic"], "|", les["vi"], flush=True)
json.dump(d, open("all_lessons.json", "w"), ensure_ascii=False, indent=1)
