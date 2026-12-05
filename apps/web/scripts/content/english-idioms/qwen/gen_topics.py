"""Bước A: lập 200 chủ đề bài mới (51–250), mỗi bài sau sẽ có 4 thành ngữ."""
import json, sys
sys.path.insert(0, ".")
from qwenlib import ask_json

EXISTING = ["Food","Numbers","Animals","Colorful People","Lifestyle","Weather","Work","Family","Shopping","Jobs",
 "Success and Failures","Nationalities","Truth and Lies","Money","Leadership","Time","Secrets","Happiness","Change","Hope",
 "Knowledge","Memory","Health","Furniture","Friends","Hobby","Communication","Behavior","Difficult Situations","Age",
 "Travel","Appearance","Emotions","Body","Music","Animals 2","Transportation","Clothes","Decision","Vegetables","Nature",
 "Sports","Colors","Boat","Heart","Sleep","Books","Cake"]
used = list(EXISTING)
topics = []
while len(topics) < 200:
    need = min(40, 200 - len(topics))
    p = f"""I am building a self-study course of English idioms for Vietnamese learners (B1-C1). Each lesson has ONE theme
and teaches 4 common idioms connected to that theme (the idiom contains a word from the theme, or is used to talk about it).
Propose {need} NEW lesson themes. Themes must be concrete and rich in idioms: body parts (hand, head, eye, foot...),
household objects, kitchen, drinks, fruit, trees and plants, insects, birds, fish, farm, tools, buildings and places, city life,
roads and directions, fire, water, earth and stone, metals, school, law, war, games and cards, theatre, art, cooking verbs,
light and dark, size and shape, speed, luck, risk, trouble, anger, fear, love, friendship, honesty, patience, effort, speaking and
silence, jobs, business, banking, shopping, travel, home, fashion, and so on. Do NOT repeat or overlap these used themes: {json.dumps(used)}.
Return ONLY a JSON array of objects: {{"topic": "<English theme, 1-3 words, Title Case>", "vi": "<short Vietnamese lesson subtitle, max 6 words>"}}."""
    got = ask_json(p, temperature=0.8)
    for g in got:
        t = (g.get("topic") or "").strip()
        if t and t.lower() not in [u.lower() for u in used] and g.get("vi"):
            topics.append({"topic": t, "vi": g["vi"].strip()})
            used.append(t)
    print(len(topics), file=sys.stderr)
json.dump(topics[:200], open("topics.json", "w"), ensure_ascii=False, indent=1)
print(len(topics[:200]), "chủ đề")
