"""Qwen soạn bài cho khoá Tiếng Anh 6 (Tập 1). Mỗi (unit, loại bài) = một tệp lessons/uNN-<loại>.json.

  python3 gen.py --units 1 [--kinds gs,vp,gr,cm,s1,s2,lb] [--force]

Loại bài: gs Mở đầu (hội thoại + từ khoá) · vp Từ vựng & phát âm · gr Ngữ pháp · cm Giao tiếp ·
          s1 Đọc & Nói · s2 Nghe & Viết · lb Ôn tập unit + dự án nhỏ.
Kiểm tự động (validate) rồi gửi lỗi lại cho Qwen sửa, tối đa 3 vòng. Chữ Hán / chữ Anh lạc trong tiếng Việt bị bắt.
"""
import json, os, re, sys, concurrent.futures as cf
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, "..", "english-idioms", "qwen"))
from qwenlib import ask_json, chat, parse_json
from syllabus import UNITS

OUT = os.path.join(HERE, "lessons"); os.makedirs(OUT, exist_ok=True)
CJK = re.compile(r"[぀-ヿ㐀-鿿가-힯]")
EN_LEAK = re.compile(r"\b(the|and|with|finally|very|because|which|this|that)\b", re.I)

QUIZ_SHAPE = """"quiz": a list of items, each ONE of:
  {"type":"mcq","q":"question","options":["A","B","C","D"],"answer":0,"why":"Vietnamese explanation"}   (answer = index of the single correct option; 3-4 distinct options)
  {"type":"tf","q":"statement","answer":true,"why":"Vietnamese explanation"}
  {"type":"fill","q":"sentence with one ____ blank","answers":["word"],"why":"Vietnamese explanation"}   (answers = accepted single lowercase words)
  {"type":"match","pairs":[["left","right"],["left","right"],["left","right"],["left","right"]],"why":"Vietnamese explanation"}"""

KINDS = {
 "gs": dict(title="Mở đầu: hội thoại và từ khoá", min_quiz=6,
  shape="""{"intro": "1-2 Vietnamese sentences introducing the situation",
 "dialogue": [{"who":"Name","en":"line","vi":"Vietnamese translation"}, ... 8-10 lines between 2 (max 3) invented characters],
 "key": [{"w":"word from the unit vocabulary","ex":["English example sentence","Vietnamese translation"]}, ... exactly 6 words],
 """ + QUIZ_SHAPE + """ (6 items about the dialogue and key words: at least 2 mcq, 2 tf, 1 fill, 1 match)}"""),
 "vp": dict(title="Từ vựng và phát âm", min_quiz=8,
  shape="""{"intro": "1-2 Vietnamese sentences",
 "examples": [{"w":"word (EXACTLY as listed)","ex":["short English example sentence using the word","Vietnamese translation"],"tip":"optional short Vietnamese memory tip or empty string"}, ... one entry for EVERY listed vocabulary word, same order],
 "pron": {"explain":"Vietnamese explanation of how to produce/tell apart the two target sounds (3-5 sentences)","a":["6 English words with the first sound"],"b":["6 English words with the second sound"],"tips":["2-3 short Vietnamese tips"],"twister":["short English sentence rich in the sounds","Vietnamese gloss"]},
 """ + QUIZ_SHAPE + """ (10 items: 4 vocabulary meaning/usage (mcq/match/fill), 3 sound questions (mcq: which word has the sound ..., or which word is different), 3 fill-in using unit words)}"""),
 "gr": dict(title="Ngữ pháp", min_quiz=9,
  shape="""{"intro": "1-2 Vietnamese sentences on why this grammar matters",
 "rules": [{"title":"Vietnamese heading","explain":"clear Vietnamese explanation (form + when to use), 2-5 sentences","examples":[["English example","Vietnamese"],["English example","Vietnamese"],["English example","Vietnamese"]]}, ... one rule block per grammar point, plus extra blocks for negative/question forms or spelling rules when relevant (3-5 blocks in total)],
 "mistakes": [{"wrong":"typical wrong English sentence by Vietnamese learners","right":"corrected sentence","why":"Vietnamese reason"}, ... exactly 3],
 """ + QUIZ_SHAPE + """ (12 items on the grammar: mix of mcq, fill, tf; use unit vocabulary in the sentences; write all 12 in full)}"""),
 "cm": dict(title="Giao tiếp", min_quiz=6,
  shape="""{"intro": "1-2 Vietnamese sentences",
 "patterns": [{"en":"useful sentence pattern or question","vi":"Vietnamese meaning","use":"Vietnamese note on when to use it"}, ... 6-8 items],
 "model": [{"who":"Name","en":"line","vi":"Vietnamese translation"}, ... 6-8 lines, a model conversation using the patterns],
 "tasks": [{"prompt":"Vietnamese speaking task (pair work)","answer":"English model answer (2-4 sentences)"}, ... exactly 3],
 """ + QUIZ_SHAPE + """ (6 items: situational mcq about what to say, plus fill/tf/match)}"""),
 "s1": dict(title="Đọc và nói", min_quiz=6,
  shape="""{"intro": "1-2 Vietnamese sentences",
 "passage": {"title":"English title","text":["paragraph 1 (English)","paragraph 2","paragraph 3"]},   (80-120 words in total, simple A1-A2 English, entirely new text)
 "gist": "Vietnamese summary of the passage, 2-3 sentences",
 "words": [{"w":"English word from the passage","vi":"Vietnamese meaning"}, ... 5-6 items],
 "speak": {"task":"Vietnamese speaking task related to the passage","useful":["3-4 useful English phrases"],"model":"English model answer (3-4 sentences)"},
 """ + QUIZ_SHAPE + """ (6 reading-comprehension items about the passage: at least 3 mcq/tf, 1 fill, 1 match of words)}"""),
 "s2": dict(title="Nghe và viết", min_quiz=5,
  shape="""{"intro": "1-2 Vietnamese sentences",
 "script": [{"who":"Name","en":"line","vi":"Vietnamese translation"}, ... a listening script: either one speaker in 8-10 short lines or a dialogue; 90-120 words in total, simple A1-A2 English, entirely new],
 "listen_tips": ["2-3 short Vietnamese tips on how to listen for the answers"],
 """ + QUIZ_SHAPE + """ (5 listening-comprehension items answerable ONLY from the script: tf and mcq, one fill),
 "writing": {"task":"Vietnamese writing task (paragraph/email/diary as in the unit skills)","outline":["4-5 Vietnamese outline bullets"],"model":"English model text of 60-90 words","checklist":["3-4 short Vietnamese self-check items"]}}"""),
 "lb": dict(title="Ôn tập và dự án nhỏ", min_quiz=9,
  shape="""{"intro": "1-2 Vietnamese sentences",
 "recap": ["4-6 short Vietnamese bullets summarising the key vocabulary, sounds and grammar of the unit"],
 """ + QUIZ_SHAPE + """ (exactly 12 items: vocabulary (4), pronunciation (2), grammar (4), reading/fill (2) — write all 12 in full)
 "project": {"title":"short Vietnamese project title","task":"Vietnamese description of a small hands-on project for the learner (poster/interview/survey/mini presentation), 3-5 sentences","steps":["3-5 Vietnamese steps"],"model":"English model sentences for the project, 3-5 sentences"}}"""),
}

CASTS = [("Mai", "girl", "Nam", "boy"), ("Khoa", "boy", "Lan", "girl"), ("Ben", "boy", "Lucy", "girl"), ("Minh", "boy", "Hoa", "girl"),
         ("Nga", "girl", "Duc", "boy"), ("Tom", "boy", "Anna", "girl"), ("Linh", "girl", "Long", "boy"), ("Emma", "girl", "Tuan", "boy"),
         ("Phong", "boy", "Thu", "girl"), ("Sam", "boy", "Mia", "girl"), ("Hung", "boy", "Chi", "girl"), ("Kim", "girl", "Bao", "boy")]
KEYS = {1: ["boarding school", "calculator", "classmate", "swimming pool", "smart", "share"],
        2: ["cooker", "wardrobe", "flat", "furniture", "next to", "in front of"],
        3: ["shy", "funny", "creative", "slim", "shoulder", "confident"],
        4: ["cathedral", "railway station", "narrow", "busy", "suburb", "famous"],
        5: ["backpack", "waterfall", "island", "desert", "litter", "amazing"],
        6: ["firework", "lucky money", "decorate", "celebrate", "relative", "wish"]}
NOTES = {1: "'smart' here means neat, tidy, well-dressed (uniform, clothes, appearance) — never 'clever'; 'art' = the school subject Art; 'compass' = the drawing tool used in Maths.",
         2: "'crazy' and 'strange' = odd, unusual; 'flat' = apartment; 'hall' = the entrance hall of a house.",
         4: "'cross' = go across a road or bridge; 'turning' = a place where a road turns off; 'dislike' = not like.",
         5: "'compass' here = the navigation tool that shows north (la bàn); 'litter' is a verb (drop rubbish); 'mount' = mountain in names (Mount Fansipan).",
         6: "'strike' = hit/ring (a bell or a gong); 'wish' can be a noun or a verb; 'cheer' = shout happily to support or celebrate."}
GRAM = {1: "present simple (all forms, with do/does), adverbs of frequency, to be, have/has, can/can't, imperatives, 'This is...', wh-questions",
        2: "possessive 's / s', prepositions of place (in, on, under, behind, in front of, next to, between), there is / there are",
        3: "present continuous (am/is/are + V-ing), have/has for appearance, like + V-ing, 'What does he/she look like?', 'What is he/she like?'",
        4: "comparative adjectives (-er than, more ... than, good/better, bad/worse), Let's / Shall we, simple directions with imperatives, first / then / after that / finally",
        5: "countable and uncountable nouns, a/an, some/any, much/many/a lot of, must / mustn't",
        6: "should / shouldn't for advice, some / any for amount"}
FORBID = "past tenses, future (will / going to), present perfect, passive voice, conditionals, relative clauses, reported speech, gerund subjects, any other structure not listed"
FUNC = set("""everyone everywhere something someone anything nothing everything better worse place mustn't shouldn't mustnt shouldnt a an the i you he she it we they me him her us them my your his its our their this that these those there here is am are was be been do does did done have has had can could will would shall should must may might not no yes and or but so because if when while then than too very also just only again all any some many much more most other another each every both few little lot lots what who whom whose which where when why how whether to of in on at by for with from about into over under after before between through during up down out off near next around behind front across along against among beside inside outside above below ago now today tonight tomorrow yesterday always usually often sometimes never ever already still yet one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred first second third fourth fifth last next well good bad ok okay hello hi hey bye goodbye please thanks thank sorry sure oh wow great let lets dont doesnt isnt arent cant wont didnt wasnt werent im ive ill id youre hes shes its were theyre thats whats whos wheres hows theres heres lets mr mrs ms miss""".split())

META = set("""sh ha br er unit rewrite dialogue context possessive continuous comparative superlative choose correct frequency complete sentence sentences word words verb verbs noun nouns adjective adverb preposition prepositions singular plural form forms mean means select answer answers question questions option options odd pronunciation pronounce sound sounds true false blank fill match pair pairs statement text read listen speaker which same different opposite example examples missing right wrong best grammatically grammar tense negative positive pronoun article oclock mcq tf""".split())


def _load(p, default):
    try: return json.load(open(os.path.join(HERE, p)))
    except Exception: return default
BASIC = set(_load("basic_words.json", []))
BOOKV = {n: _load(f"book_vocab/u{n:02d}.json", {}) for n in range(1, 7)}
NAMES = {c[0].lower() for c in CASTS} | {c[2].lower() for c in CASTS} | set("ban gioc binh hanh viet nam tet vietnam english maths pe mr ms".split())
VIETC = re.compile(r"[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]", re.I)
TOK = re.compile(r"[A-Za-z]+(?:'[A-Za-z]+)?")


def allowed_words(u):
    A = set(FUNC) | META | BASIC | NAMES | set(re.findall(r"[a-z]+", NOTES.get(u['n'], '').lower())) | set(re.findall(r"[a-z]+", ' '.join(u['extra_vocab']).lower()))
    for x in UNITS:
        if x["n"] > u["n"]: continue
        for w, *_ in x["vocab"]: A |= set(re.findall(r"[a-z]+", w.lower()))
        b = BOOKV.get(x["n"], {})
        for w in b.get("words", []) + b.get("phrases", []): A |= set(re.findall(r"[a-z]+", str(w).lower()))
    return A


def _known(w, A):
    w = w.lower().replace("'", "")
    if w in A: return True
    for suf, rep in (("s", ""), ("es", ""), ("ies", "y"), ("ed", ""), ("ed", "e"), ("d", ""), ("ing", ""), ("ing", "e"), ("er", ""), ("er", "e"), ("est", ""), ("est", "e"), ("ly", ""), ("ier", "y"), ("iest", "y"), ("ily", "y"), ("ful", ""), ("less", ""), ("ness", ""), ("tion", "te"), ("ion", ""), ("ive", ""), ("al", ""), ("ment", ""), ("s", "")):
        if w.endswith(suf) and len(w) > len(suf) + 1:
            b = w[: -len(suf)] + rep
            if b in A or (len(b) > 2 and b[-1] == b[-2] and b[:-1] in A): return True
    return False


def english_strings(d, key=""):
    skip = {"type", "why", "intro", "explain", "gist", "tip", "tips", "use", "task", "prompt", "checklist", "outline", "recap", "steps", "title", "who", "listen_tips", "vi"}
    if isinstance(d, dict):
        for k, v in d.items():
            if k in skip and not isinstance(v, (dict, list)): continue
            yield from english_strings(v, k)
    elif isinstance(d, list):
        for x in d: yield from english_strings(x, key)
    elif isinstance(d, str) and not VIETC.search(d) and key not in skip:
        yield d


def curriculum_check(u, d, probs):
    A = allowed_words(u)
    bad = {}; where = []
    for t in english_strings(d):
        for m in TOK.finditer(t):
            w = m.group(0)
            if w[0].isupper() and m.start() > 0 and t[:m.start()].strip(): continue  # tên riêng giữa câu
            if len(w) > 1 and not _known(w, A):
                bad.setdefault(w.lower(), 0); bad[w.lower()] += 1
                if len(where) < 8 and t not in [x[1] for x in where]: where.append((w.lower(), t))
    if bad:
        probs.append("words outside the textbook vocabulary (do NOT use them — replace with allowed words and rewrite those sentences): " + ", ".join(sorted(bad)[:25])
                     + " | e.g. in: " + " || ".join(f"[{w}] {t[:90]}" for w, t in where))


KIND_ORDER = ["gs", "vp", "gr", "cm", "s1", "s2", "lb", "p1", "p2", "p3"]


def cast_for(u, kind):
    a, ga, b, gb = CASTS[(u["n"] * 5 + KIND_ORDER.index(kind) * 3) % len(CASTS)]
    return f"{a} ({ga}) and {b} ({gb})"


ITEM_SHAPE = """Each exercise: {"title":"Vietnamese heading with the instruction, e.g. 'Bài tập 1 — Điền từ còn thiếu (đã cho chữ cái đầu)'", "items":[ ... 4-6 items of ONE kind ]}
Item kinds (use exactly these shapes):
  {"type":"mcq","q":"sentence or question","options":["A","B","C","D"],"answer":0,"why":"Vietnamese explanation"}
  {"type":"tf","q":"statement","answer":true,"why":"Vietnamese explanation"}
  {"type":"fill","q":"sentence with one ____ blank","hint":"short clue, e.g. first letter + dashes 'c _ _ _ _ _ _ _ _ _' or the verb in brackets '(go)'","answers":["word"],"why":"Vietnamese explanation"}   (answers = accepted single lowercase words, letters only)
  {"type":"short","q":"English prompt to transform or answer, e.g. 'Make it negative: She plays chess.'","answers":["main correct full sentence","a second acceptable full sentence (optional)"],"why":"Vietnamese explanation"}
  {"type":"order","tokens":["words","of","the","correct","sentence","in","order"],"why":"Vietnamese explanation"}   (5-9 words, no punctuation tokens, first word capitalised as in the sentence)
  {"type":"match","pairs":[["left","right"],["left","right"],["left","right"],["left","right"],["left","right"]],"why":"Vietnamese explanation"}"""

PRACTICE = """Design rules (this is a printed-worksheet style practice set, modelled on typical Vietnamese grade-6 practice sheets):
- Each exercise has ONE clear task and ONE item kind; items inside an exercise are independent, short (one sentence), and have exactly one right answer.
- Everything is NEW content written by you (new sentences, new names); use only the allowed vocabulary and grammar.
- short answers: the "answers" array holds 1-3 complete accepted sentences, each written WITH its final full stop or question mark exactly once; wording must be the natural one (no unusual variants).
- order items: "tokens" in the correct order, the sentence must be unambiguous (only one natural order — no "and"/"or" lists, no movable adverbs or place/time phrases that can swap); keep small words such as "the", "a", "to" in the tokens.
- fill items: with the blank alone only ONE word may fit. Put the Vietnamese meaning in brackets when testing vocabulary. NEVER make a blank that several adverbs/verbs/adjectives could fill (for example always/usually/often/never, big/small). The "hint" must match the answer exactly (same first letter, one dash per remaining letter).
- Wrong options of mcq items must also use only allowed words and must be clearly wrong, never a second correct answer.
- Do not repeat the same sentence or the same answer word in two items; do not copy one item with a tiny change.
- The "why" of every item states the rule or meaning in Vietnamese and may quote the English word; it never contradicts the answer."""

KINDS.update({
 "p1": dict(title="Luyện tập từ vựng", min_items=18, min_quiz=16, shape="""{"intro":"1-2 Vietnamese sentences about what the practice covers",
 "box":["10 vocabulary words of the unit used in the cloze exercise (a word box)"],
 "exercises":[ exactly 5 exercises in this order:
   1) first-letter spelling: 5 'fill' items, clue = a short English definition plus the Vietnamese meaning, hint = first letter and one dash per missing letter,
   2) definitions: ONE 'match' item with 5 pairs [English definition, word],
   3) best word in context: 5 'mcq' items (collocations such as play/do/have/study + noun, or the right unit word for the sentence),
   4) cloze with the word box: 5 'fill' items whose answers come from "box",
   5) sounds: 3 'mcq' items on the unit's pronunciation focus (which word has the sound ...? / which word is different?) ]} 
""" + ITEM_SHAPE + "\n" + PRACTICE),
 "p2": dict(title="Luyện tập ngữ pháp", min_items=19, min_quiz=17, shape="""{"intro":"1-2 Vietnamese sentences about what the practice covers",
 "tips":["3 short Vietnamese reminders of the key grammar forms of this unit (no examples longer than 6 words)"],
 "exercises":[ exactly 5 exercises in this order:
   1) choose the best answer: 5 'mcq' items on the unit grammar,
   2) verb forms or the key grammar word in brackets: 5 'fill' items (hint = the base word in brackets),
   3) transform the sentence (negative / question / possessive / comparative ... whatever fits the unit grammar): 4 'short' items,
   4) reorder the words into a correct sentence: 4 'order' items,
   5) a second task typical for this grammar (adverb position, prepositions, countable/uncountable, advice ... as the unit requires): 4-5 'mcq' or 'fill' items ]}
""" + ITEM_SHAPE + "\n" + PRACTICE),
 "p3": dict(title="Luyện tập đọc và viết câu", min_items=17, min_quiz=15, shape="""{"intro":"1-2 Vietnamese sentences about what the practice covers",
 "passage":{"title":"English title","text":["paragraph 1 (English)","paragraph 2"]},   (70-100 words in total, simple A1-A2 English, entirely new; about the unit topic)
 "exercises":[ exactly 5 exercises in this order:
   1) true/false about the passage: 4 'tf' items,
   2) answer the questions about the passage: 4 'short' items (wh- or yes/no questions; the answer is a short full sentence found in or inferred from the passage),
   3) complete the second sentence so that it means the same as the first (e.g. 'Nam's bag is bigger than Lan's bag.' -> 'Lan's bag is smaller than Nam's bag.' style, using the unit grammar): 3 'short' items,
   4) reorder the words into a correct sentence: 3 'order' items,
   5) complete a short dialogue line by line with the verb in brackets: 4 'fill' items, each 'q' = a dialogue line with the blank, hint = the verb in brackets ]}
""" + ITEM_SHAPE + "\n" + PRACTICE),
})

RULES = """Rules (all mandatory):
- Audience: Vietnamese students (about 11-12 years old, English level A1-A2, grade 6). English must be simple, natural, correct. Vietnamese must be natural, clear and friendly (use "bạn" for the learner), NO Chinese characters, NO English words inside Vietnamese sentences except the English being taught (put those in plain text).
- All texts are NEW and invented by you: do not reproduce any existing textbook text; invent your own characters with ordinary Vietnamese or English first names (for example Hoa, Tuan, Linh, Khoa, Ben, Lucy) and fresh situations.
- Use the unit's vocabulary and grammar naturally: pick the words that fit the situation, do NOT cram the whole word list into the lesson. Every English sentence must be grammatically correct, idiomatic and the kind of thing a real child or teacher would actually say (no odd collocations such as "knock on my desk"; "classmate" is singular, so use "he/she", not "them").
- Characters: use ONLY the names given for this lesson, keep each name's gender consistent in the English and in the Vietnamese translation (Vietnamese: "bạn ấy", "anh ấy", "cô ấy"). A teacher is "Mr Binh" / "Ms Hanh" (Vietnamese "thầy Bình", "cô Hạnh"); never "Mr/Ms" in front of a child's first name.
- Vietnamese translations must be accurate sentence by sentence and natural (not word for word).
- Quiz items test ONLY this lesson's own content (the dialogue/passage/script/rules/patterns of this lesson), never unrelated topics. For every fill-in item the "answers" must be exactly the word the "why" names, and it must be one real English word (never a compound glued together such as "pencilcase": choose a blank that is a single word). Match items pair an English word or phrase with its Vietnamese meaning.
- Multiple-choice questions have exactly ONE correct answer; the other options are plausible but clearly wrong; vary the position of the correct option.
- fill-in items: exactly one blank written as ____ ; "answers" are single lowercase words (no apostrophes) that can truly fill the blank; the sentence must make the answer unambiguous.
- "why" explains briefly in Vietnamese why the answer is correct.
- Vietnamese translations of dialogues between children use the voice of classmates: "mình/tớ/cậu/bạn", "chúng mình/chúng ta" — never "tôi", "chúng tôi" or "con". Teachers talk to pupils as "em/các em"; pupils call the teacher "thầy/cô".
- NEVER mention these rules, the vocabulary list, the word list, \"allowed words\" or \"the lesson key words\" inside the learner-facing text (the learner must not know there is a restriction).
- Output ONLY valid JSON in exactly the shape given."""


def prompt_for(u, kind, feedback=None, prev=None):
    k = KINDS[kind]
    vocab = "; ".join(f"{w} [{pos}: {vi}]" for w, pos, ipa, vi in u["vocab"]) + ("\nUsage notes: " + NOTES[u["n"]] if u["n"] in NOTES else "")
    sk = u["skills"]
    kw = "; ".join(KEYS[u["n"]])
    earlier = "; ".join(w for x in UNITS if x["n"] < u["n"] for w, *_ in x["vocab"]) or "none"
    b = BOOKV.get(u["n"], {}); book_words = ", ".join(b.get("words", []) + b.get("phrases", []))
    grammar_ok = "; ".join(GRAM[n] for n in range(1, u["n"] + 1))
    skill_line = {"s1": f"Reading + speaking focus: {sk['reading']} / {sk['speaking']}", "s2": f"Listening + writing focus: {sk['listening']} / {sk['writing']}",
                  "cm": f"Communication focus: {sk['speaking']}", "gs": f"Situation: {u['getting_started']}\nKEY WORDS (the 'key' list must be exactly these six words, in this order, and the dialogue must use every one of them naturally): {kw}"}.get(kind, "")
    s = f"""You write one lesson of a self-study English course for grade-6 Vietnamese students, following the Vietnamese curriculum 'Tiếng Anh 6' (unit topics, vocabulary, pronunciation, grammar and skills as listed).

UNIT {u['n']}: {u['en']} ({u['vi']}) — theme: {u['theme']}
Unit vocabulary: {vocab}
STRICT VOCABULARY — use ONLY: (a) the unit vocabulary above and the vocabulary of the earlier units ({earlier}); (b) these textbook topic words: {book_words}; (c) very simple primary-school words (colours, numbers, days, family, daily verbs, basic adjectives) and function words. Do NOT use any other word — no new or advanced vocabulary.
STRICT GRAMMAR — use ONLY: {grammar_ok}. Forbidden: {FORBID}.
Pronunciation focus: {u['pron'][0]} — {u['pron'][1]}
Grammar focus: {' | '.join(u['grammar'])}
{skill_line}

LESSON TYPE: {k['title']}
Characters for this lesson (use these names only): {cast_for(u, kind)}
{RULES}

JSON SHAPE:
{k['shape']}"""
    if feedback:
        if prev is not None:
            s += "\n\nYOUR PREVIOUS ANSWER (edit it, keep everything that is fine):\n" + json.dumps(prev, ensure_ascii=False)
        s += "\n\nProblems found in the previous answer — fix ALL of them and return the full corrected JSON:\n- " + "\n- ".join(feedback)
    return s


# ── kiểm tra ──────────────────────────────────────────────────────────────────
def vi_ok(t):
    return isinstance(t, str) and t.strip() and not CJK.search(t)


def check_quiz(q, kind, probs):
    if not isinstance(q, list) or len(q) < KINDS[kind]["min_quiz"]:
        probs.append(f"quiz needs at least {KINDS[kind]['min_quiz']} items"); return
    for i, it in enumerate(q, 1):
        t = it.get("type") if isinstance(it, dict) else None
        tag = f"quiz #{i}"
        if t == "mcq":
            o = it.get("options")
            if not (isinstance(o, list) and 3 <= len(o) <= 4 and len({str(x).strip().lower() for x in o}) == len(o)):
                probs.append(f"{tag}: mcq needs 3-4 distinct options")
            elif not (isinstance(it.get("answer"), int) and 0 <= it["answer"] < len(o)):
                probs.append(f"{tag}: mcq 'answer' must be an option index")
        elif t == "tf":
            if not isinstance(it.get("answer"), bool): probs.append(f"{tag}: tf 'answer' must be true/false")
        elif t == "fill":
            a = it.get("answers")
            if not (isinstance(it.get("q"), str) and it["q"].count("____") == 1): probs.append(f"{tag}: fill needs exactly one ____")
            if not (isinstance(a, list) and a and all(isinstance(x, str) and re.fullmatch(r"[a-z]+", x) for x in a)):
                probs.append(f"{tag}: fill answers must be single lowercase words (letters only)")
        elif t == "match":
            p = it.get("pairs")
            if not (isinstance(p, list) and 3 <= len(p) <= 6 and all(isinstance(x, list) and len(x) == 2 and all(isinstance(y, str) and y.strip() for y in x) for x in p)):
                probs.append(f"{tag}: match needs 3-6 pairs [left,right]")
            elif len({x[1] for x in p}) != len(p) or len({x[0] for x in p}) != len(p):
                probs.append(f"{tag}: match pairs must have distinct left and right items")
        else:
            probs.append(f"{tag}: unknown type"); continue
        if not vi_ok(it.get("why")): probs.append(f"{tag}: 'why' must be Vietnamese text without Chinese characters")
        if not isinstance(it.get("q", it.get("pairs")), (str, list)): probs.append(f"{tag}: missing question")
    # đáp án mcq không dồn một vị trí
    pos = [it["answer"] for it in q if isinstance(it, dict) and it.get("type") == "mcq" and isinstance(it.get("answer"), int)]
    if len(pos) >= 4 and len(set(pos)) == 1:
        probs.append("vary the position of the correct mcq option (they are all the same index)")


PEER_BAD = re.compile(r"(?<!\w)(?:Chúng tôi|chúng tôi|Tôi|tôi)(?!\w)|(?<!\w)[Cc]on (?:nên|hãy|phải|đã|sẽ|có thể|ơi)")
META_LEAK = re.compile(r"danh sách từ vựng|từ vựng (?:cho phép|bắt buộc)|không có trong (?:từ vựng|danh sách)|không nằm trong (?:từ vựng|danh sách)|đổi thành '[^']+' vì", re.I)


def scan_vi(d, probs, path=""):
    """Chữ Hán ở đâu cũng sai; từ Anh lạc trong trường tiếng Việt (vi/why/intro/explain...)."""
    if isinstance(d, dict):
        if "who" in d and isinstance(d.get("vi"), str) and PEER_BAD.search(d["vi"]):
            probs.append(f"{path}.vi: the Vietnamese of a children's dialogue must sound like classmates talking ('mình', 'tớ', 'cậu', 'bạn', 'chúng mình', 'chúng ta'), never 'tôi', 'chúng tôi' or 'con': {d['vi'][:70]}")
        for k, v in d.items():
            if isinstance(v, str):
                if META_LEAK.search(v): probs.append(f"{path}.{k}: talks about the word list / vocabulary restrictions — learners must never see this; rewrite the text as a normal explanation: {v[:80]}")
                if CJK.search(v): probs.append(f"{path}.{k}: contains Chinese characters")
                elif k in ("vi", "why", "intro", "explain", "use", "gist", "task", "tip") and EN_LEAK.search(re.sub(r"[\"'“‘*_`][^\"'”’*_`]{2,200}?[\"'”’*_`]", "", v)):
                    probs.append(f"{path}.{k}: stray English words in a Vietnamese field: {v[:70]}")
            else:
                scan_vi(v, probs, f"{path}.{k}")
    elif isinstance(d, list):
        for i, x in enumerate(d): scan_vi(x, probs, f"{path}[{i}]")


PKINDS = ("p1", "p2", "p3")


def flatten(d):
    out = []
    for ei, ex in enumerate(d.get("exercises") or [], 1):
        for ii, it in enumerate((ex.get("items") if isinstance(ex, dict) else None) or [], 1):
            if isinstance(it, dict): out.append((ei, ii, it))
    return out


def check_practice(u, kind, d, probs):
    ex = d.get("exercises")
    if not (isinstance(ex, list) and 4 <= len(ex) <= 6): probs.append("'exercises' needs 5 exercises"); return
    n = 0
    for ei, e in enumerate(ex, 1):
        if not (isinstance(e, dict) and vi_ok(e.get("title")) and isinstance(e.get("items"), list) and 1 <= len(e["items"]) <= 8): probs.append(f"E{ei}: needs a Vietnamese title and 1-8 items"); continue
        for ii, it in enumerate(e["items"], 1):
            n += 1; tag = f"E{ei}.{ii}"; t = it.get("type") if isinstance(it, dict) else None
            if t == "mcq":
                o = it.get("options")
                if not (isinstance(o, list) and 3 <= len(o) <= 4 and len({str(x).strip().lower() for x in o}) == len(o) and isinstance(it.get("answer"), int) and 0 <= it["answer"] < len(o)): probs.append(f"{tag}: mcq needs 3-4 distinct options and an answer index")
            elif t == "tf":
                if not isinstance(it.get("answer"), bool): probs.append(f"{tag}: tf answer must be true/false")
            elif t == "fill":
                a = it.get("answers")
                if not (isinstance(it.get("q"), str) and it["q"].count("____") == 1): probs.append(f"{tag}: fill needs exactly one ____")
                if not (isinstance(a, list) and a and all(isinstance(x, str) and re.fullmatch(r"[a-z]+", x) for x in a)): probs.append(f"{tag}: fill answers must be single lowercase words (letters only)")
            elif t == "short":
                a = it.get("answers")
                if not (isinstance(it.get("q"), str) and isinstance(a, list) and 1 <= len(a) <= 3 and all(isinstance(x, str) and x.strip() for x in a)): probs.append(f"{tag}: short needs q and 1-3 answers")
            elif t == "order":
                tk = it.get("tokens")
                if not (isinstance(tk, list) and 4 <= len(tk) <= 10 and all(isinstance(x, str) and x.strip() and " " not in x.strip() for x in tk)): probs.append(f"{tag}: order needs 4-10 single-word tokens")
                elif any(x.strip().lower() in ("and", "or") for x in tk): probs.append(f"{tag}: order sentences must not contain 'and'/'or' — the two joined parts can be swapped, so the key is not unique; use another sentence")
            elif t == "match":
                p = it.get("pairs")
                if not (isinstance(p, list) and 4 <= len(p) <= 6 and all(isinstance(x, list) and len(x) == 2 and all(isinstance(y, str) and y.strip() for y in x) for x in p)) or len({x[1] for x in p if isinstance(x, list) and len(x) == 2}) != len(p): probs.append(f"{tag}: match needs 4-6 pairs with distinct right items")
            else: probs.append(f"{tag}: unknown type"); continue
            if not vi_ok(it.get("why")): probs.append(f"{tag}: 'why' must be Vietnamese text")
    if n < KINDS[kind]["min_items"]: probs.append(f"only {n} items in total; at least {KINDS[kind]['min_items']} are needed")
    if kind == "p1" and not (isinstance(d.get("box"), list) and len(d["box"]) >= 8): probs.append("'box' needs 10 words")
    if kind == "p2" and not (isinstance(d.get("tips"), list) and d["tips"]): probs.append("'tips' needs 3 reminders")
    if kind == "p3":
        p = d.get("passage")
        if not (isinstance(p, dict) and isinstance(p.get("text"), list) and 1 <= len(p["text"]) <= 4 and 55 <= sum(len(x.split()) for x in p["text"]) <= 130): probs.append("'passage' needs a title and 70-100 words")


def validate(u, kind, d):
    probs = []
    if not isinstance(d, dict): return ["not a JSON object"]
    if not vi_ok(d.get("intro")): probs.append("'intro' must be Vietnamese text")
    if kind in ("gs", "cm", "s2"):
        key = {"gs": "dialogue", "cm": "model", "s2": "script"}[kind]
        L = d.get(key)
        if not (isinstance(L, list) and len(L) >= 6 and all(isinstance(x, dict) and all(isinstance(x.get(f), str) and x[f].strip() for f in ("who", "en", "vi")) for x in L)):
            probs.append(f"'{key}' needs at least 6 lines with who/en/vi")
        elif len({x["who"] for x in L}) > 3: probs.append(f"'{key}' may have at most 3 speakers")
    if kind == "gs":
        kk = d.get("key")
        names = {w for w, *_ in u["vocab"]}
        if isinstance(kk, list) and [x.get("w") for x in kk if isinstance(x, dict)] != KEYS[u["n"]]:
            probs.append("'key' must list exactly these words in this order: " + ", ".join(KEYS[u["n"]]))
        elif not (isinstance(kk, list) and len(kk) == 6 and all(isinstance(x, dict) and x.get("w") in names and isinstance(x.get("ex"), list) and len(x["ex"]) == 2 for x in kk)):
            probs.append("'key' needs exactly 6 items whose 'w' is one of the unit vocabulary words, each with ex [English, Vietnamese]")
    if kind == "vp":
        ex = d.get("examples"); names = [w for w, *_ in u["vocab"]]
        if isinstance(ex, list):
            for x in ex:
                if isinstance(x, dict) and isinstance(x.get("w"), str): x["w"] = re.split(r"\s*[\(\[=:]", x["w"])[0].strip()
            by = {x["w"]: x for x in ex if isinstance(x, dict) and "w" in x}
            miss = [w for w in names if w not in by]
            if miss: probs.append("'examples' is missing these vocabulary words (write 'w' as the bare word only, no part of speech or meaning): " + ", ".join(miss))
            else: d["examples"] = ex = [by[w] for w in names]
        if not (isinstance(ex, list) and [x.get("w") for x in ex if isinstance(x, dict)] == names):
            pass
        else:
            for x in ex:
                if not (isinstance(x.get("ex"), list) and len(x["ex"]) == 2 and all(isinstance(y, str) and y.strip() for y in x["ex"])): probs.append(f"example for '{x['w']}' needs [English, Vietnamese]")
                elif x["w"].split()[0][:4].lower() not in x["ex"][0].lower() and x["w"].lower() not in x["ex"][0].lower():
                    probs.append(f"the example for '{x['w']}' must contain the word")
        p = d.get("pron")
        if not (isinstance(p, dict) and vi_ok(p.get("explain")) and isinstance(p.get("a"), list) and isinstance(p.get("b"), list) and len(p["a"]) >= 5 and len(p["b"]) >= 5 and isinstance(p.get("twister"), list) and len(p["twister"]) == 2):
            probs.append("'pron' needs explain, a (6 words), b (6 words), tips, twister [English, Vietnamese]")
    if kind == "gr":
        r = d.get("rules"); m = d.get("mistakes")
        if not (isinstance(r, list) and 3 <= len(r) <= 6 and all(isinstance(x, dict) and vi_ok(x.get("explain")) and isinstance(x.get("examples"), list) and len(x["examples"]) >= 2 for x in r)): probs.append("'rules' needs 3-6 blocks with Vietnamese explain and at least 2 examples [English, Vietnamese]")
        if not (isinstance(m, list) and len(m) == 3 and all(isinstance(x, dict) and all(isinstance(x.get(f), str) and x[f].strip() for f in ("wrong", "right", "why")) for x in m)): probs.append("'mistakes' needs exactly 3 items wrong/right/why")
    if kind == "cm":
        if not (isinstance(d.get("patterns"), list) and 6 <= len(d["patterns"]) <= 8): probs.append("'patterns' needs 6-8 items")
        if not (isinstance(d.get("tasks"), list) and len(d["tasks"]) == 3): probs.append("'tasks' needs exactly 3 items")
    if kind == "s1":
        p = d.get("passage")
        if not (isinstance(p, dict) and isinstance(p.get("text"), list) and 2 <= len(p["text"]) <= 4):
            probs.append("'passage' needs title and 2-4 paragraphs")
        else:
            wc = sum(len(t.split()) for t in p["text"])
            if not 70 <= wc <= 140: probs.append(f"passage has {wc} words; it must be 80-120")
        if not (isinstance(d.get("words"), list) and 4 <= len(d["words"]) <= 7): probs.append("'words' needs 5-6 items")
        if not (isinstance(d.get("speak"), dict) and isinstance(d["speak"].get("model"), str)): probs.append("'speak' needs task, useful, model")
    if kind == "s2":
        w = d.get("writing")
        if not (isinstance(w, dict) and vi_ok(w.get("task")) and isinstance(w.get("outline"), list) and isinstance(w.get("model"), str) and 50 <= len(w["model"].split()) <= 110):
            probs.append("'writing' needs task, outline, model (60-90 words), checklist")
        sc = d.get("script")
        if isinstance(sc, list):
            wc = sum(len(x.get("en", "").split()) for x in sc if isinstance(x, dict))
            if not 80 <= wc <= 140: probs.append(f"script has {wc} words; it must be 90-120")
    if kind == "lb":
        if not (isinstance(d.get("recap"), list) and len(d["recap"]) >= 4): probs.append("'recap' needs 4-6 bullets")
        pr = d.get("project")
        if not (isinstance(pr, dict) and vi_ok(pr.get("task")) and isinstance(pr.get("steps"), list) and isinstance(pr.get("model"), str)): probs.append("'project' needs title, task, steps, model")
    if kind in PKINDS: check_practice(u, kind, d, probs)
    else: check_quiz(d.get("quiz"), kind, probs)
    scan_vi(d, probs)
    curriculum_check(u, d, probs)
    return probs


def context_of(kind, d):
    if kind == "p3": return json.dumps({"passage": d.get("passage")}, ensure_ascii=False)
    key = {"gs": "dialogue", "cm": "model", "s1": "passage", "s2": "script"}.get(kind)
    return json.dumps({k: d.get(k) for k in ([key] if key else []) + (["patterns"] if kind == "cm" else []) + (["rules"] if kind == "gr" else [])}, ensure_ascii=False) if key or kind == "gr" else ""


def solve_check(kind, d, probs):
    """Một lượt Qwen làm bài trắc nghiệm mù (không thấy đáp án); lệch đáp án => nghi sai khoá hoặc đề mơ hồ."""
    items = []
    if kind in PKINDS: src = [(f"E{ei}.{ii}", it) for ei, ii, it in flatten(d)]
    else: src = [(f"quiz #{i}", it) for i, it in enumerate(d.get("quiz", []), 1)]
    labels = {}
    for i, (lab, it) in enumerate(src, 1):
        labels[i] = (lab, it)
        h = (" (clue: " + it["hint"] + ")") if it.get("hint") else ""
        if it.get("type") == "mcq": items.append({"n": i, "type": "mcq", "q": it["q"], "options": it["options"]})
        elif it.get("type") == "tf": items.append({"n": i, "type": "tf", "q": it["q"]})
        elif it.get("type") == "fill": items.append({"n": i, "type": "fill", "q": it["q"] + h})
    if not items: return
    ctx = context_of(kind, d)
    p = ("You are a careful English teacher. Answer each question below" + (" using the lesson text given" if ctx else "") + ". "
         "mcq: give the index (0-based) of the single best option; tf: true or false; fill: ONE lowercase word.\n"
         + (f"LESSON TEXT: {ctx}\n" if ctx else "") + f"QUESTIONS: {json.dumps(items, ensure_ascii=False)}\n"
         'Return ONLY JSON: {"answers":[{"n":1,"a":0}, ...]} with the same n numbers.')
    try:
        got = {x["n"]: x["a"] for x in ask_json(p, temperature=0.1, max_tokens=3000)["answers"]}
    except Exception:
        return
    for i, (lab, it) in labels.items():
        if i not in got: continue
        a, t = got[i], it.get("type")
        if t == "mcq" and a != it["answer"]:
            probs.append(f"{lab}: an independent solver chose option {a} but the key is {it['answer']} — the question is ambiguous or the key is wrong; fix the item")
        elif t == "tf" and a != it["answer"]:
            probs.append(f"{lab}: an independent solver answered {a} but the key is {it['answer']} — fix the statement or the key")
        elif t == "fill" and isinstance(a, str) and a.strip().lower() not in it["answers"]:
            probs.append(f"{lab}: an independent solver wrote '{a}' but accepted answers are {it['answers']} — make the blank unambiguous (or add '{a}' to answers if it is also correct)")


def labelled(d):
    if not isinstance(d.get("exercises"), list): return d
    import copy
    c = copy.deepcopy(d)
    for ei, ii, it in flatten(c): it["id"] = f"E{ei}.{ii}"
    return c


def teacher_audit(u, kind, d, probs):
    """Một lượt Qwen soát lỗi như giáo viên: ngữ pháp, tiếng Anh gượng, dịch sai, 'why' mâu thuẫn đáp án."""
    p = ("You are a strict but fair English teacher checking a lesson for Vietnamese grade-6 students (A1-A2). Read the lesson JSON and list ONLY real errors:\n"
         "- English grammar/spelling errors or sentences no native speaker would say\n- wrong or unnatural Vietnamese translations (including wrong gender or number)\n"
         "- a quiz 'why' that contradicts its answer key, or a key that is wrong, or a fill-in answer that is not a single real English word\n- explanations or rules that are inaccurate (e.g. spelling rules)\n- facts that contradict the dialogue/passage/script\n"
         "Each exercise item carries an id like E2.3 — use that id as 'where'. Do not report style preferences. The unit vocabulary meanings below are official: do NOT dispute them (only report a word used in the wrong sense). If the lesson is fine return an empty list.\n"
         + "UNIT VOCABULARY: " + "; ".join(f"{w} = {vi}" for w, pos, ipa, vi in u["vocab"]) + ("\nUsage notes: " + NOTES[u["n"]] if u["n"] in NOTES else "") + "\n"
         'Return ONLY JSON: {"issues":[{"where":"path like quiz #3 or dialogue line 2","problem":"short description and the fix"}]}\n\nLESSON:\n' + json.dumps(labelled(d), ensure_ascii=False))
    try:
        issues = ask_json(p, temperature=0.1, max_tokens=3000).get("issues", [])
    except Exception:
        return
    for x in issues[:8]:
        if isinstance(x, dict) and x.get("problem"): probs.append(f"{x.get('where', '?')}: {x['problem']}")


def tidy_practice(d):
    """Chuẩn hoá máy móc: bỏ đáp án trùng, cắt khoảng trắng."""
    try:
        for ei, ii, it in flatten(d):
            if isinstance(it.get("answers"), list):
                seen = []
                for a in it["answers"]:
                    a = a.strip() if isinstance(a, str) else a
                    if a not in seen: seen.append(a)
                it["answers"] = seen
    except Exception: pass


def make(u, kind, fb=None, prev=None):
    best = None
    for attempt in range(5):
        try:
            d = ask_json(prompt_for(u, kind, fb, prev), temperature=0.5, max_tokens=9000)
        except Exception as e:
            fb = [f"invalid JSON ({str(e)[:80]}). Output only the JSON object in the exact shape."]; continue
        if kind in PKINDS: tidy_practice(d)
        probs = validate(u, kind, d)
        if not probs:
            solve_check(kind, d, probs)
            teacher_audit(u, kind, d, probs)
        if best is None or len(probs) < len(best[1]): best = (d, probs)
        if not probs: return d, []
        fb = probs[:14]; prev = d
    if not best: return None, ["no output"]
    d, probs = best
    if kind in PKINDS and isinstance(d, dict):
        bad = {(int(m.group(1)), int(m.group(2))) for p in probs if (m := re.match(r"E(\d+)\.(\d+)", p))}
        if bad and isinstance(d.get("exercises"), list):
            total = len(flatten(d))
            if total - len(bad) >= KINDS[kind]["min_quiz"]:
                for ei, ex in enumerate(d["exercises"], 1):
                    if isinstance(ex, dict) and isinstance(ex.get("items"), list):
                        ex["items"] = [it for ii, it in enumerate(ex["items"], 1) if (ei, ii) not in bad]
                d["exercises"] = [ex for ex in d["exercises"] if isinstance(ex, dict) and ex.get("items")]
                probs = [p for p in probs if not re.match(r"E\d+\.\d+", p)]
        return d, probs
    # còn lỗi gắn với câu quiz cụ thể => bỏ câu đó (nếu quiz còn đủ ít nhất min-2 câu)
    bad = {int(m.group(1)) for p in probs if (m := re.match(r"quiz #(\d+)", p))}
    q = d.get("quiz") if isinstance(d, dict) else None
    if bad and isinstance(q, list):
        keep = [it for i, it in enumerate(q, 1) if i not in bad]
        if len(keep) >= max(3, KINDS[kind]["min_quiz"] - 2):
            d["quiz"] = keep; probs = [p for p in probs if not re.match(r"quiz #\d+", p)]
            if kind != "gs" and not probs: probs = []
    return d, probs


def run_one(u, kind, force, repair=False):
    f = os.path.join(OUT, f"u{u['n']:02d}-{kind}.json")
    old = None
    if os.path.exists(f) and repair:
        old = json.load(open(f))
        if not old["unresolved"]: return
        d, probs = make(u, kind, fb=old["unresolved"][:14], prev=old["data"])
        if d is not None and len(probs) >= len(old["unresolved"]) and sum(map(len, probs)) >= sum(map(len, old["unresolved"])):
            print(f"u{u['n']} {kind}: sửa không tốt hơn, giữ bản cũ ({len(old['unresolved'])} lỗi)", flush=True); return
    else:
        if os.path.exists(f) and not force: return
        d, probs = make(u, kind)
    if d is None: print(f"u{u['n']} {kind}: THẤT BẠI", flush=True); return
    json.dump({"unit": u["n"], "kind": kind, "data": d, "unresolved": probs}, open(f, "w"), ensure_ascii=False, indent=1)
    print(f"u{u['n']} {kind}: còn {len(probs)} lỗi", ("— " + "; ".join(probs[:2])[:300]) if probs else "", flush=True)


if __name__ == "__main__":
    a = sys.argv
    units = [int(x) for x in a[a.index("--units") + 1].split(",")] if "--units" in a else [1]
    kinds = a[a.index("--kinds") + 1].split(",") if "--kinds" in a else list(KINDS)
    jobs = int(a[a.index("--jobs") + 1]) if "--jobs" in a else 3
    force = "--force" in a; repair = "--repair" in a
    todo = [(u, k) for u in UNITS if u["n"] in units for k in kinds]
    with cf.ThreadPoolExecutor(jobs) as ex:
        list(ex.map(lambda t: run_one(t[0], t[1], force, repair), todo))
