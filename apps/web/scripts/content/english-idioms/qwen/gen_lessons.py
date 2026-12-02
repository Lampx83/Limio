"""Bước C: viết đầy đủ nội dung từng bài (khuôn lib.I/lib.L) bằng Qwen, kiểm bằng build.check,
sai thì gửi lại lỗi cho Qwen sửa (tối đa 3 vòng). Kết quả: lessons_qwen.json (khoá = số bài 51..250).

  python3 gen_lessons.py [từ_chỉ_số] [đến_chỉ_số]     (chỉ số trong idioms.json, 0..199; bài số = chỉ số + 51)
"""
import json, os, sys
sys.path.insert(0, "."); sys.path.insert(0, "..")
from qwenlib import ask_json
import build as B

EXAMPLE = {
  "topic": "Behavior", "vi": "Lời khuyên về cách ứng xử",
  "hook": "Đừng làm quá, hỏi người có kinh nghiệm, đừng tiếc chuyện đã rồi: bốn cụm hay xuất hiện như lời khuyên.",
  "idioms": [
    {"i": "make a mountain out of a molehill", "m": "to treat a small problem as if it were a big one", "v": "việc bé xé ra to",
     "r": "trung tính · cụm động từ",
     "e": [["It's only a scratch; you're making a mountain out of a molehill.", "Chỉ là vết xước; bạn đang việc bé xé ra to."],
           ["Don't make a mountain out of a molehill.", "Đừng biến chuyện nhỏ thành chuyện lớn."]],
     "t": "Cách nhớ: \"núi từ ổ chuột chũi\" — cùng ý với \"việc bé xé ra to\". Hay dùng làm lời khuyên.",
     "c": "A student's pen ran out of ink, and she started shouting that her whole exam was ruined.",
     "k": ["She is making a mountain out of a molehill: the delay is only five minutes.", True, "Đúng: coi chuyện rất nhỏ là chuyện lớn."],
     "g": ["make a ____ out of a molehill", ["mountain"]]},
    {"i": "don't cry over spilled milk", "m": "don't be upset about something bad that has already happened", "v": "đừng tiếc chuyện đã rồi",
     "r": "trung tính · câu tục ngữ · mệnh lệnh",
     "e": [["The vase is broken — don't cry over spilled milk.", "Bình vỡ rồi — đừng tiếc chuyện đã rồi."],
           ["I failed once; there's no use crying over spilled milk.", "Tôi trượt một lần; tiếc chuyện đã rồi cũng chẳng ích gì."]],
     "t": "Cách nhớ: sữa đã đổ thì khóc cũng không hứng lại được.",
     "c": "After the team lost the match because of one mistake, the coach told the players to stop blaming themselves and look ahead.",
     "k": ["Don't cry over spilled milk means that you should keep complaining about past mistakes.", False, "Sai: câu này khuyên đừng tiếc chuyện đã qua."],
     "g": ["don't cry over spilled ____", ["milk"]]},
    {"i": "pick someone's brain", "m": "to ask someone with knowledge for information or advice", "v": "hỏi ý kiến, xin kinh nghiệm từ ai",
     "r": "thân mật · cụm động từ",
     "e": [["Can I pick your brain about starting a business?", "Tôi hỏi bạn vài điều về khởi nghiệp được không?"],
           ["I picked her brain about the best places to visit.", "Tôi hỏi cô ấy xem nên đi những đâu."]],
     "t": "~Anh-Mỹ nói pick someone's brain, Anh-Anh hay nói brains. Đây là lời xin hỏi lịch sự, không có ý xấu.",
     "c": "A young designer asks a famous expert to spare half an hour to ask questions about how the industry works.",
     "k": ["He picked her brain about the best way to learn Spanish.", True, "Đúng: hỏi xin lời khuyên."],
     "g": ["pick someone's ____", ["brain", "brains"]]},
    {"i": "don't judge a book by its cover", "m": "don't decide what someone is like only from how they look", "v": "đừng trông mặt mà bắt hình dong",
     "r": "trung tính · câu tục ngữ",
     "e": [["The café looks old, but don't judge a book by its cover — the coffee is great.", "Quán trông cũ nhưng đừng trông mặt mà bắt hình dong — cà phê rất ngon."],
           ["He looks scary, but you can't judge a book by its cover.", "Anh trông dữ nhưng không thể trông mặt mà bắt hình dong."]],
     "t": "Cách nhớ: tương đương tục ngữ Việt \"đừng trông mặt mà bắt hình dong\".",
     "c": "The shabby little restaurant had no sign and a plain door, yet inside it served the best food the visitors had eaten all year.",
     "k": ["She said, \"Don't judge a book by its cover\" after he turned out to be very kind despite looking tough.", True, "Đúng: bề ngoài không nói lên con người."],
     "g": ["don't judge a book by its ____", ["cover"]]}],
  "speak": ["Bạn muốn pick someone's brain về chủ đề gì, và hỏi ai? 2 câu.", "I'd like to pick my teacher's brain about studying abroad. She knows a lot about scholarships."],
  "sum": ["Hai tục ngữ lời khuyên: don't cry over spilled milk và don't judge a book by its cover.", "make a mountain out of a molehill cùng nghĩa với \"việc bé xé ra to\"; pick someone's brain là cách xin ý kiến lịch sự."]}

RULES = """Rules (all mandatory):
- Write for Vietnamese self-learners (B1-C1). English fields in natural modern English; Vietnamese fields in natural, idiomatic Vietnamese (not word-for-word).
- "i": the idiom in base form exactly as given. "m": short English definition. "v": short Vietnamese meaning, UNIQUE within the lesson, max 70 characters.
- "r": register/grammar label in Vietnamese-English style like "thân mật · cụm động từ".
- "e": exactly 2 example sentences [English, Vietnamese]; each English example MUST contain the idiom (verb forms may be inflected).
- "t": a tip in Vietnamese. Start with "Cách nhớ:" for a memory aid; start with "!" for a common mistake (trap: grammar, wrong form, wrong register); start with "~" for a usage note (regional, tone, when to avoid). Use "!" or "~" for roughly half of the idioms.
- "c": an English scene (1-2 sentences, no quotes) that the idiom describes, WITHOUT using any content word of the idiom (it is a quiz stem: learner picks the idiom).
- "k": [an English sentence using the idiom, true/false boolean, Vietnamese reason starting with "Đúng:" or "Sai:"]. Exactly 2 of the 4 "k" sentences must be false (boolean false, idiom used wrongly) and the other 2 true; the false sentence must be clearly contradictory to the idiom's meaning (never a debatable case).
- "g": [the idiom with exactly one word replaced by "____" (the stem for a fill-in question), list of accepted answers]. Answers are single lowercase words WITHOUT apostrophes. The blanked word must be a content word, not "the" or "a".
- "speak": [a Vietnamese prompt asking the learner to write 2 sentences using one idiom of the lesson, an English model answer using it].
- "sum": exactly 2 short Vietnamese bullet strings.
- "hook": one Vietnamese sentence introducing the 4 idioms (like the example).
- Be accurate: if you are not sure about the meaning of an idiom, give the meaning given in the input and keep examples simple and literal to that meaning. Never invent facts."""


def make_lesson(n, entry, feedback=None):
    items = [{"i": x["idiom"], "meaning_hint": x["meaning"]} for x in entry["items"]]
    p = f"""Write one lesson of a self-study English idioms course. Output ONLY JSON in exactly the same shape as the example.

{RULES}

EXAMPLE (lesson on "Behavior"):
{json.dumps(EXAMPLE, ensure_ascii=False)}

NOW WRITE THE LESSON.
topic: {entry['topic']}   vi (Vietnamese lesson subtitle): {entry['vi']}
The 4 idioms (keep this order): {json.dumps(items, ensure_ascii=False)}"""
    if feedback:
        p += "\n\nYour previous attempt had these problems — fix ALL of them and return the full corrected JSON:\n- " + "\n- ".join(feedback)
    return ask_json(p, temperature=0.4, max_tokens=7000)


STOP = {"one's", "someone", "someone's", "something", "the", "and", "for", "its", "his", "her", "out", "off", "not"}


def example_problems(les):
    import re, math
    probs = []
    for it in les["idioms"]:
        words = [w for w in re.findall(r"[a-z]+", it["i"].lower().replace("'s", "")) if len(w) >= 3 and w not in STOP]
        if not words:
            continue
        need = math.ceil(len(words) / 2)
        for en, _ in it["e"]:
            low = en.lower()
            got = sum(1 for w in words if w[:4] in low)
            if got < need:
                probs.append(f"{it['i']}: example does not clearly contain the idiom: {en[:60]}")
    return probs


def to_lesson(n, d, entry):
    from lib import I, L
    its = []
    for src, x in zip(entry["items"], d["idioms"]):
        its.append(I(src["idiom"], x["m"], x["v"], x["r"], [tuple(e) for e in x["e"]], x["t"], x["c"], tuple(x["k"]), tuple(x["g"])))
    return L(n, entry["topic"], entry["vi"], d["hook"], its, tuple(d["speak"]), list(d["sum"]))


if __name__ == "__main__":
    # python3 gen_lessons.py <specs.json> <slice> <of>   → lessons_qwen.<slice>.json
    specs = json.load(open(sys.argv[1]))
    sl, of = int(sys.argv[2]), int(sys.argv[3])
    out_f = f"lessons_{os.path.basename(sys.argv[1])[:-5]}.{sl}{os.environ.get('SUFFIX', '')}.json"
    out = json.load(open(out_f)) if os.path.exists(out_f) else {}
    for idx, entry in enumerate(specs):
        key = entry["key"]
        if idx % of != sl or key in out:
            continue
        if os.environ.get("ONLY") and key not in os.environ["ONLY"].split(","):
            continue
        fb, last = None, None
        for attempt in range(3):
            try:
                d = make_lesson(0, entry, fb)
                les = to_lesson(0, d, entry)
                errs, warns = B.check({0: les})
                hard = errs + [w for w in warns if "lộ đáp án" in w or "câu đúng-sai" in w] + example_problems(les)
            except Exception as e:
                fb = [f"JSON in the wrong shape ({type(e).__name__}: {str(e)[:80]}). Follow the example shape exactly: 'e' is a list of exactly 2 [English, Vietnamese] pairs, 'k' is [sentence, boolean, reason], 'g' is [stem, [answers]]."]
                continue
            last = (les, errs, warns, hard)
            if not hard:
                break
            fb = hard
        if last is None:
            print(key, entry["topic"], "THẤT BẠI", flush=True)
            continue
        les, errs, warns, hard = last
        out[key] = {"lesson": les, "errs": errs, "warns": warns, "hard": hard}
        json.dump(out, open(out_f, "w"), ensure_ascii=False, indent=1)
        print(key, entry["topic"], "lỗi:", len(errs), "tồn:", len(hard), flush=True)
