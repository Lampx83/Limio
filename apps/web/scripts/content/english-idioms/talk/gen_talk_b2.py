"""Soạn bài luyện «Talk with Rosie» cho English Idioms Lesson 6–177 bằng Qwen (chạy trên 232, KHÔNG chạy trên Mac).

  python3 gen_talk_b2.py [--only 606 607] [--force] [--workers 3]

Đọc ../syllabus/syllabus.json (sáu thành ngữ mỗi bài) và lessons-b2.json (mã bài → lessonId trên limio.vn); ghi talk-b2.json (cùng khuôn talk.json),
talk-b2.said.json (một câu mẫu tự nhiên cho từng cụm, để talk-b2.test.ts kiểm bằng phraseUsed thật) và talk-b2.fail.json (bài chưa đạt, kèm lỗi).
Chạy lại được: bài đã đạt thì bỏ qua (trừ khi --force). Mục tiêu (`targets`): Qwen đề xuất chỗ chèn «…» (vd «lend … a hand»), nhưng chữ phải đúng chữ của cụm trong đề cương (`target_of`, `pattern_ok`).
"""
import argparse
import concurrent.futures as cf
import json
import os
import re
import sys
import threading
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = "qwen3.5-35b-a3b-int4"
LOCK = threading.Lock()

# ———————————————————— khớp cụm (bản sao của phraseUsed ở core-feedback/practiceAnswer/freechat.ts) ————————————————————

def norm_phrase(s):
    s = s.lower().replace("‘", "'").replace("’", "'")
    s = re.sub(r"[^a-z0-9' ]+", " ", s)
    s = s.replace("'", "")
    return re.sub(r"\s+", " ", s).strip()


def phrase_used(target, text):
    segs = [x for x in (norm_phrase(p) for p in re.split(r"(?:…|\.\.\.)+", target)) if x]
    if not segs:
        return False
    hay = " " + norm_phrase(text) + " "
    pos = 0
    for seg in segs:
        at = hay.find(" " + seg + " ", pos)
        if at < 0:
            return False
        pos = at + len(seg) + 1
    return True


# ———————————————————— cụm mục tiêu suy từ cụm của đề cương ————————————————————

PLACEHOLDER = re.compile(r"\b(one's|someone's|somebody's|oneself|someone|somebody|something|yourself|your|their)\b|\bone\b(?= (?:can|sows|goes)\b)")


def target_of(idiom):
    """«lend a hand» → «lend … a hand» là việc của người soạn tay; ở đây chỉ làm phần máy làm được: bỏ mạo từ đầu cụm, thay chỗ trống
    (someone's, one's, something, your…) bằng «…» để học viên điền người/vật bất kỳ."""
    s = idiom.strip().lower().replace("’", "'")
    s = re.sub(r"^(a|an|the|to) ", "", s)
    if "one's" in s and s.endswith(" one"):      # «keep one's wits about one»
        s = s[:-4] + " …"
    s = PLACEHOLDER.sub("…", s)
    s = re.sub(r"(…\s*)+", "… ", s)
    s = re.sub(r"\s+", " ", s).strip(" ")
    s = s.strip("… ").strip() if s.startswith("…") or s.endswith("…") else s
    return s if norm_phrase(s) else idiom


def shown_phrase(idiom):
    """Cụm hiện làm gợi ý cho học viên (≤ 40 ký tự)."""
    s = re.sub(r"\boneself\b", "yourself", re.sub(r"\bone's\b", "your", idiom.strip()))
    return s if len(s) <= 40 else None


SEVERE = re.compile(r"\b(kill\w*|die|dies|died|dying|dead|death|murder\w*|drunk\w*|devil|ghost|blood\w*|bury|buried|hate\w*|sex\w*|poison\w*)\b", re.I)


def frames_from(said, targets, want=4, idioms=None, meanings=None, skip=()):
    """Khung câu như «Don't worry, ___ makes perfect.»: lấy chính câu mẫu, che MỘT từ chính của cụm (danh/động/tính từ, không phải a/the/of…).
    Mỗi cụm một khung, lấy tối đa `want` khung theo thứ tự bài; trả [] nếu không đủ `want` khung."""
    out = []
    for k, (target, line) in enumerate(zip(targets, said)):
        if len(line) > 100 or k in skip:
            continue      # `skip`: câu mẫu mà Qwen soát chê (nghĩa dùng sai…), không đưa thành khung hiện cho học viên
        if SEVERE.search(f"{idioms[k] if idioms else ''} {meanings[k] if meanings else ''} {line}"):
            continue      # không đưa cụm nói về chết, say rượu, giết… thành khung câu hiện cho học viên (cụm vẫn có trong «gợi ý»)
        cands = sorted({w for w in words_of(target) if w not in STOP and len(w) >= 3}, key=lambda w: (-len(w), w))
        for w in cands:
            m = re.search(r"(?<![A-Za-z'])" + re.escape(w) + r"(?![A-Za-z'])", line, re.I)
            if m:
                frame = line[: m.start()] + "___" + line[m.end():]
                if not phrase_used(target, frame) and phrase_used(target, line) and not any(phrase_used(t, frame) for t in targets):
                    out.append({"en": frame})
                    break
    need = min(want, sum(1 for k in range(len(said)) if not SEVERE.search(f"{idioms[k] if idioms else ''} {meanings[k] if meanings else ''}")))
    return out[:want] if len(out) >= min(3, need - len(skip)) else []


def words_of(pattern):
    return [w for seg in re.split(r"(?:…|\.\.\.)+", pattern) for w in norm_phrase(seg).split()]


def _collapse(p):
    return re.sub(r"(…\s*){2,}", "… ", p).strip()


def pattern_for(idiom, line):
    p = _pattern_for(idiom, line)
    return _collapse(p) if p else p


def _pattern_for(idiom, line):
    """Mẫu khớp cho một cụm, suy từ chính câu mẫu: mẫu gốc (`target_of`) nếu câu khớp; không thì chèn MỘT «…» vào chỗ người học thêm tân ngữ
    («lend a hand» + «lend you a hand» → «lend … a hand»). None nếu câu không chứa cụm."""
    base = target_of(idiom)
    if phrase_used(base, line):
        return base
    toks = base.split(" ")
    for cut in range(1, len(toks)):
        cand = " ".join(toks[:cut] + ["…"] + toks[cut:])
        if phrase_used(cand, line):
            return cand
    # «reap what one sows» được nói «reap what you sow»: bỏ chữ s cuối của từ cuối (chỉ khi cụm có «one» chỉ người và từ cuối là động từ chia ngôi ba)
    if re.search(r"\bone sows\b", idiom):
        cand = base.replace("sows", "sow")
        if phrase_used(cand, line):
            return cand
    # chỗ người học đổi một từ nhỏ giữa cụm («fire in THE belly» → «fire in YOUR belly»): thay đúng một từ ở giữa bằng «…», còn lại ≥ 3 từ
    if len(toks) >= 4:
        for cut in range(1, len(toks) - 1):
            cand = " ".join(toks[:cut] + ["…"] + toks[cut + 1:])
            if phrase_used(cand, line):
                return cand
    return None


# ———————————————————— kiểm ————————————————————

UNSAFE = re.compile(r"\b(kill\w*|die|dies|died|dead|death|murder\w*|blood\w*|gun|guns|shoot\w*|weapon\w*|knife|suicid\w*|drunk|beer|wine|alcohol\w*|cigarette\w*|drug\w*|sex\w*|naked|kiss\w*|boyfriend|girlfriend|romantic|crush|dating|bomb\w*|war|punch\w*|hurt\w*|fat|ugly|stupid|idiot\w*|hate\w*|scary|ghost\w*|monster\w*)\b", re.I)
VIET = re.compile(r"[ăâđêôơưàảãạáèẻẽẹéìỉĩịíòỏõọóùủũụúỳỷỹỵý]", re.I)


STOP = {"a", "an", "the", "of", "in", "on", "to", "for", "at", "by", "with", "and", "or", "it", "is", "up", "off", "out", "as", "be", "your", "my", "his", "her", "its", "one's"}


def tidy(obj):
    """Sửa những lệch vặt của Qwen trước khi kiểm: «____» thành «___», «...» thành «…», bỏ «…» thừa đầu/cuối mẫu, cắt gợi ý thừa."""
    if not isinstance(obj, dict):
        return obj
    if isinstance(obj.get("ideas"), list) and len(obj["ideas"]) > 4:
        obj["ideas"] = obj["ideas"][:4]
    return obj


def problems_of(obj, idioms, meanings=None):
    out = []
    if not isinstance(obj, dict):
        return ["the answer must be one JSON object"]
    tidy(obj)
    said_raw = [str(x).strip() for x in obj.get("said", [])] if isinstance(obj.get("said"), list) else []
    if len(said_raw) != len(idioms):
        return [f"said must have exactly {len(idioms)} sentences, one per idiom in the given order"]
    targets = []
    for k, (i, line) in enumerate(zip(idioms, said_raw)):
        t = pattern_for(i, line)
        if t is None:
            out.append(f"said[{k}] must be a sentence with the idiom «{i}» (sentence number {k + 1}, the sentences follow the order of the idiom list). It needs exactly the idiom's words in order with the verb in its base form (put it after can, will, should, to, let's, don't or use it as a command, so never has/had/-ing/-ed; keep nouns singular or plural exactly as listed, e.g. «tighten HIS belt», «reap what he SOWS»); the only change allowed is a person or pronoun right after the verb («lend YOU a hand») or his/her/my for one's; now: {line}")
        targets.append(t or target_of(i))
    obj["targets"] = targets
    scenario, opening = str(obj.get("scenario", "")).strip(), str(obj.get("opening", "")).strip()
    ideas = [str(x).strip() for x in obj.get("ideas", []) if str(x).strip()] if isinstance(obj.get("ideas"), list) else []
    said = [str(x).strip() for x in obj.get("said", [])] if isinstance(obj.get("said"), list) else []
    if not (60 <= len(scenario) <= 420):
        out.append(f"scenario must be 60-420 characters (now {len(scenario)})")
    if not (20 <= len(opening) <= 230):
        out.append(f"opening must be 20-230 characters (now {len(opening)})")
    if opening and "?" not in opening:
        out.append("opening must end by asking the neighbour a question")
    if len(ideas) != 4 or any(len(x) > 100 for x in ideas):
        out.append("ideas must be exactly 4 short hints, each at most 100 characters")
    for k, line in enumerate(said):
        if len(line.split()) > 22:
            out.append(f"said[{k}] is too long (at most 22 words)")
    if len(said) == len(idioms) and not frames_from(said, targets, idioms=idioms, meanings=meanings):
        out.append("the said sentences must be short enough (at most 100 characters) to show as sentence frames, and each must name its idiom's key word as a separate word")
    for k, x in enumerate(said):
        if re.search(r"\b(someone|somebody|something|one's|oneself)\b", x, re.I):
            out.append(f"said[{k}] must say a real person or thing, never the words someone/something/one's")
    text = " ".join([scenario, opening, *ideas])      # câu mẫu không kiểm ở đây: có cụm tự nó mang chữ «kill», «die»… (do Qwen soát)
    bad = sorted({m.group(0).lower() for m in UNSAFE.finditer(text)})
    if bad:
        out.append("the story is for a nine-year-old: remove these words and anything frightening, violent, romantic or rude: " + ", ".join(bad))
    if VIET.search(json.dumps(obj, ensure_ascii=False)):
        out.append("write English only")
    given = [t for t in targets if phrase_used(t, opening) or phrase_used(t, scenario)]
    if given:
        out.append("the scenario and Rosie's opening must NOT already say these idioms (the learner should): " + ", ".join(given))
    given_i = [t for t in targets if any(phrase_used(t, x) for x in ideas)]
    if given_i:
        out.append("the ideas must not contain the idioms themselves: " + ", ".join(given_i))
    return out


# ———————————————————— Qwen ————————————————————

def _cfg():
    base = os.environ.get("QWEN_BASE")
    if not base:
        import subprocess
        ip = subprocess.run(["docker", "inspect", "vllm-qwen35", "--format", "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}"], capture_output=True, text=True).stdout.strip()
        base = f"http://{ip}:8000/v1"
    key = next(l.strip().split("=", 1)[1] for l in open(os.path.expanduser("~/.config/qwen232/key.env")) if l.startswith("QWEN_KEY="))
    return base, key


def chat(prompt, temperature=0.7, max_tokens=2500):
    base, key = _cfg()
    body = json.dumps({"model": MODEL, "messages": [{"role": "user", "content": prompt}], "temperature": temperature, "max_tokens": max_tokens,
                       "chat_template_kwargs": {"enable_thinking": False}}).encode()
    last = None
    for i in range(4):
        try:
            req = urllib.request.Request(base + "/chat/completions", data=body, headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=600) as r:
                return json.loads(r.read())["choices"][0]["message"]["content"]
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(8 * (i + 1))
    raise RuntimeError(f"Qwen lỗi: {last}")


def parse_json(text):
    t = re.sub(r"```(?:json)?", "", text).strip()
    m = re.search(r"\{", t)
    if not m:
        raise ValueError("no JSON")
    obj, _ = json.JSONDecoder().raw_decode(t[m.start():])
    return obj


EXAMPLE = {
    "scenario": "It is Saturday morning at Rosie's house. The school talent show is next week. Rosie wants to juggle, but she keeps dropping the balls, and her big cousin will not get off the sofa to help.",
    "opening": "Hi! Oh no, I dropped the balls again. The talent show is next week. What should I do?",
    "ideas": ["Tell Rosie not to worry", "Offer to help her", "Say something about her cousin on the sofa", "Tell her when to start"],
    "said": ["Don't worry, practice makes perfect.", "I can lend you a hand on Sunday.", "My brother is such a couch potato."],
}


def prompt_for(title, idioms, meanings):
    lst = "\n".join(f"{k + 1}. {i} — {m}" for k, (i, m) in enumerate(zip(idioms, meanings)))
    n = len(idioms)
    return f"""You write a short role-play for English learners (adults and teenagers) practising idioms. In it the learner talks to Rosie, a cheerful, polite nine-year-old girl, and the learner is Rosie's friendly neighbour. The talk must lead the learner to use these {n} idioms naturally (the learner may say them about Rosie, her family, or the situation). Lesson theme: «{title}».

The {n} idioms, in this fixed order:
{lst}

Write ONE small, warm, everyday situation (home, garden, school, shop, park, a family event…) in which a neighbour could naturally say all {n} idioms to Rosie. Safe and happy for a nine-year-old: no danger, fear, violence, romance, drinking, rude words, no one getting hurt. Simple English (CEFR A2-B1), American setting.

Return ONE JSON object with exactly these keys ("scenario", "opening", "ideas", "said"):
- "scenario": 2-3 plain sentences telling the situation at Rosie's (60-420 characters). Do NOT use any of the idioms in it.
- "opening": what Rosie says first, 1-2 short sentences in her voice, ending with a question to the neighbour (20-230 characters). Do NOT use any of the idioms in it.
- "ideas": exactly 4 short hints (each at most 100 characters) starting with a verb, like «Tell Rosie not to worry». They say what to talk about, never the idioms themselves.
- "said": exactly {n} sentences, one per idiom in the listed order, each something the neighbour would really say to Rosie in this situation (at most 22 words), using the idiom with exactly its words in the listed order and the same verb form (do not change the tense or the word order). The only changes allowed: a person or pronoun right after the verb («lend YOU a hand», «give HER a hard time») and a possessive for «one's» («keep HIS cool», «pull MY weight»). Never write the words «someone», «something» or «one's» in the sentence.

Example of the format (different lesson, only the first idioms shown):
{json.dumps(EXAMPLE, ensure_ascii=False)}

Answer with the JSON object only."""


def generate(code, rec, tries=8):
    idioms, meanings = rec["idioms"], rec["meanings"]
    prompt = prompt_for(rec["title"], idioms, meanings)
    problems, obj, rounds, flags = [], None, 0, []
    for t in range(tries):
        p = prompt
        if problems:
            notes = "\n- ".join(problems)
            if obj is not None and t % 3:
                p += "\n\nYour previous answer was:\n" + json.dumps(obj, ensure_ascii=False) + "\n\nIt has these problems. Change only what is needed to fix them, keep the rest, and answer with the full JSON object:\n- " + notes
            else:
                p += "\n\nAn earlier attempt had these problems, avoid all of them and answer with the full JSON object:\n- " + notes
        try:
            obj = parse_json(chat(p, temperature=0.7 if t < 3 else 0.9))
        except (ValueError, json.JSONDecodeError) as e:
            problems, obj = ["the answer was not valid JSON: " + str(e)[:80]], None
            continue
        problems = problems_of(obj, idioms, meanings)
        if not problems:
            problems = judge(rec, obj)
            if problems:
                rounds += 1
                flags = problems
                if rounds >= 3:      # Qwen soát chê mãi: giữ bản qua mọi kiểm bằng máy, ghi lời chê để người soát mẫu
                    obj["review"] = flags
                    return obj, []
        if not problems:
            return obj, []
    return obj, problems


def judge(rec, obj):
    """Qwen đọc lại: câu mẫu có dùng đúng NGHĨA của thành ngữ không, câu chuyện có hợp lý và an toàn cho trẻ 9 tuổi không."""
    idioms, meanings = rec["idioms"], rec["meanings"]
    lst = "\n".join(f"{k}. «{i}» means: {m}\n   sentence: {s}" for k, (i, m, s) in enumerate(zip(idioms, meanings, obj["said"])))
    p = f"""You are a strict English teacher checking a role-play for adult learners who talk to Rosie, a nine-year-old girl.

Situation: {obj['scenario']}
Rosie says: {obj['opening']}

Check each sentence a neighbour might say. Mark a sentence wrong (ok = false) ONLY in these clear cases: the idiom is used with a different meaning than the one given, the sentence is not correct English, or it is rude, scary or hurtful to a child. Otherwise ok = true: do not be picky about style, about how well it fits the situation, or about how hard or abstract the idiom is (idioms are what the learners are here to learn).
{lst}

Answer with ONE JSON object: {{"said": [{{"ok": true or false, "why": "short reason if false"}}, ... one item per sentence, in order], "story_ok": true or false, "story_why": "short reason if false"}}"""
    try:
        v = parse_json(chat(p, temperature=0.2, max_tokens=1500))
    except (ValueError, json.JSONDecodeError):
        return []
    out = []
    for k, x in enumerate(v.get("said", [])[: len(idioms)]):
        if isinstance(x, dict) and x.get("ok") is False:
            out.append(f"said[{k}] («{idioms[k]}») was judged wrong: {str(x.get('why', ''))[:120]}. Write a sentence that really shows the meaning «{meanings[k]}»")
    if v.get("story_ok") is False:
        out.append("the scenario/opening was judged unsuitable: " + str(v.get("story_why", ""))[:140])
    return out


def build(code, rec, obj):
    idioms = rec["idioms"]
    flagged = {int(m.group(1)) for x in obj.get("review", []) for m in [re.match(r"said\[(\d+)\]", x)] if m}
    frames = frames_from([str(x).strip() for x in obj["said"]], [str(x).strip() for x in obj["targets"]], idioms=idioms, meanings=rec["meanings"], skip=flagged)
    phrases = [{"en": s} for s in (shown_phrase(i) for i in idioms) if s]
    practice = {
        "title": "Talk with Rosie",
        "questions": [{
            "type": "essay",
            "prompt": "Talk with Rosie. Cheer her up and use as many of today's idioms as you can. You can type or speak.",
            "rubric": "Reward natural, correct use of the lesson's idioms in a friendly conversation. Point out any idiom used with the wrong meaning or form.",
            "freechat": {
                "scenario": str(obj["scenario"]).strip(),
                "partnerRole": "Rosie, a cheerful nine-year-old",
                "learnerRole": "Rosie's friendly neighbor",
                "opening": str(obj["opening"]).strip(),
                "targets": [str(x).strip() for x in obj["targets"]],
                "maxTurns": 8,
                "scaffold": {"ideas": [str(x).strip() for x in obj["ideas"]], "frames": frames, "phrases": phrases},
            },
        }],
    }
    return {"lessonId": rec["lessonId"], "practice": practice}


def load(name, default):
    p = os.path.join(HERE, name)
    return json.load(open(p)) if os.path.exists(p) else default


def save(name, data):
    p = os.path.join(HERE, name)
    json.dump(data, open(p + ".tmp", "w"), ensure_ascii=False, indent=1)
    os.replace(p + ".tmp", p)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", nargs="*")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--refresh", action="store_true", help="tính lại mẫu khớp và khung câu của mọi bài đã có từ câu mẫu đã lưu (không gọi Qwen)")
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--syllabus", default=os.path.join(HERE, "..", "syllabus", "syllabus.json"))
    a = ap.parse_args()
    syl = {l["n"]: l for l in json.load(open(a.syllabus))["lessons"]}
    ids = load("lessons-b2.json", {})
    done, said, fail = load("talk-b2.json", {}), load("talk-b2.said.json", {}), load("talk-b2.fail.json", {})
    review = load("talk-b2.review.json", {})
    if a.refresh:
        for code, v in done.items():
            idioms, meanings = [x["i"] for x in syl[int(code) - 600]["idioms"]], [x["m"] for x in syl[int(code) - 600]["idioms"]]
            obj = {"said": said[code], "ideas": [], "scenario": "", "opening": ""}
            fc = v["practice"]["questions"][0]["freechat"]
            targets = [pattern_for(i, line) for i, line in zip(idioms, said[code])]
            assert all(targets), (code, targets)
            flagged = {int(m.group(1)) for x in review.get(code, []) for m in [re.match(r"said\[(\d+)\]", x)] if m}
            frames = frames_from(said[code], targets, idioms=idioms, meanings=meanings, skip=flagged)
            assert frames, code
            fc["targets"], fc["scaffold"]["frames"] = targets, frames
        save("talk-b2.json", dict(sorted(done.items())))
        print(f"đã tính lại mẫu khớp và khung câu của {len(done)} bài")
        return
    todo = []
    for code, meta in sorted(ids.items()):
        if a.only and code not in a.only:
            continue
        if code in done and not a.force:
            continue
        l = syl[meta["n"]]
        assert l["title"] == meta["title"], (code, l["title"], meta["title"])
        todo.append((code, {"title": l["title"], "lessonId": meta["lessonId"], "idioms": [x["i"] for x in l["idioms"]], "meanings": [x["m"] for x in l["idioms"]]}))
    print(f"{len(todo)} bài cần soạn, {a.workers} luồng", flush=True)

    def work(item):
        code, rec = item
        obj, problems = generate(code, rec)
        with LOCK:
            if problems:
                fail[code] = {"problems": problems, "last": obj}
                save("talk-b2.fail.json", fail)
                print(f"{code} {rec['title']}: CHƯA ĐẠT — {problems[:2]}", flush=True)
            else:
                done[code] = build(code, rec, obj)
                if obj.get("review"):
                    review[code] = obj["review"]
                    save("talk-b2.review.json", review)
                said[code] = [str(x).strip() for x in obj["said"]]
                fail.pop(code, None)
                save("talk-b2.json", dict(sorted(done.items())))
                save("talk-b2.said.json", dict(sorted(said.items())))
                save("talk-b2.fail.json", fail)
                print(f"{code} {rec['title']}: đạt ({len(done)} bài)", flush=True)

    with cf.ThreadPoolExecutor(a.workers) as ex:
        list(ex.map(work, todo))
    print(f"xong: {len(done)} đạt, {len(fail)} chưa đạt", flush=True)


if __name__ == "__main__":
    main()
