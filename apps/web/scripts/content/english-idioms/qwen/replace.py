"""Thay các thành ngữ yếu/trùng/bịa bằng thành ngữ thật (Claude chọn, Qwen viết nội dung). Sửa all_lessons.json tại chỗ.
   python3 replace.py   (danh sách REPL bên dưới: số bài → [(cũ, mới, nghĩa tiếng Anh)])"""
import json, sys
sys.path.insert(0, "."); sys.path.insert(0, "..")
from qwenlib import ask_json
from repair import problems  # noqa

REPL = {
 58: [("burn one's toast", "too many cooks spoil the broth", "too many people trying to do the same job makes it worse")],
 90: [("hold your horses", "keep your shirt on", "stay calm and don't get angry or impatient")],
 118: [("spit and vinegar", "full of beans", "very lively and energetic")],
 122: [("get someone's back", "watch one's back", "to be careful because someone might try to harm you")],
 125: [("run a risk", "take a leap of faith", "to do something risky trusting that it will turn out well")],
 127: [("tell the truth", "come clean", "to confess or tell the truth about something")],
 133: [("roof of the mouth", "bite one's tongue", "to stop yourself from saying what you really think")],
 138: [("window of time", "see the writing on the wall", "to realize that something bad is going to happen")],
 146: [("rain on someone's parade", "break the ice", "to make people feel relaxed at the start of a meeting or conversation")],
 154: [("sweep under the carpet", "bury one's head in the sand", "to ignore a problem and hope it goes away")],
 159: [("tunnel of love", "light at the end of the tunnel", "a sign that a long, difficult time is about to end")],
 164: [("fall through the cracks", "get cold feet", "to become too nervous to do something you planned")],
 174: [("early bird gets the worm", "a bird in the hand is worth two in the bush", "it is better to keep what you have than risk it for something more")],
 181: [("make someone's day", "walk on air", "to feel extremely happy")],
 191: [("get on someone's nerves", "drive someone round the bend", "to make someone very annoyed or crazy")],
 192: [("throw in the sponge", "hang up one's boots", "to retire or stop doing something you have done for a long time")],
 199: [("give a hand", "pitch in", "to join others in helping with a task")],
 204: [("make a decision", "make up one's mind", "to decide")],
 216: [("end of the world", "end of the road", "the point where something stops or can go no further")],
 220: [("if you can't beat them, eat them", "if you can't beat them, join them", "if you cannot defeat people, it is easier to work with them")],
 226: [("over and over again", "once in a blue moon", "very rarely")],
 228: [("when one door closes, another door opens", "this too shall pass", "a hard time will not last forever")],
 233: [("play a part", "play devil's advocate", "to argue against something just to test the argument")],
 237: [("pour honey in one's ear", "sweet-talk someone", "to flatter or persuade someone with pleasant words")],
 238: [("oh my gosh", "cat got your tongue", "a teasing question asked when someone is unusually silent")],
 239: [("two's company, three's trumpery", "two's company, three's a crowd", "two people are comfortable together but a third person spoils it")],
 240: [("take the front seat", "in the driver's seat", "in control of a situation")],
 244: [("a hungry man thinks of bread", "hunger is the best sauce", "food tastes best when you are very hungry"),
        ("you can't outrun your fork", "eyes bigger than one's stomach", "to take more food than you can eat")],
 249: [("practice makes progress", "practice makes perfect", "doing something many times makes you good at it")],
}

def main():
    num = json.load(open("numbered.json")); allv = json.load(open("all_lessons.json"))
    for n, reps in REPL.items():
        key = num[str(n)]["key"]; les = allv[key]["lesson"]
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
