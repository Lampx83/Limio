"""Vẽ tranh minh hoạ cho từng từ vựng HSK: Qwen soạn cảnh → Vidgen vẽ → Qwen soát → để gan-tranh.ts gắn.

  python3 ve_tu.py <thư mục làm việc> [--minutes 13]     # đọc <thư mục>/words.json (xuat-tu.ts ghi), chạy một đợt rồi thoát
  python3 ve_tu.py --soat <ảnh.webp|jpg> "<từ>" "<nghĩa>"  # soát thử một ảnh

Chạy trong container limio-idiom-media trên 224 (ve-tu.sh gọi từ cron). Chạy lại được: trạng thái ở <thư mục>/state.json,
ảnh đạt là <thư mục>/anh/<id>.webp, ảnh bị loại đổi tên (không xoá). Hỏng TRIES lần liền thì nghỉ REST giây rồi vẽ tiếp, không bỏ.
Hàng đợi Vidgen dùng chung với khoá Idioms nên chỉ để AT_ONCE ảnh chờ cùng lúc.
Chỉ nhận việc mới khi trang quản trị «Học liệu» đang chọn HSK và tích món tranh.
Hư từ và từ trừu tượng (了, 也, 今天…) không ai nhìn tranh mà đoán ra được: <thư mục>/canh-tay.json {id từ: cảnh} giữ cảnh viết tay, thường
theo câu ví dụ trên thẻ (bản HSK 1: canh-tay-hsk1.json). Từ có cảnh tay thì vẽ đúng cảnh đó, soát theo cảnh và không bắt đoán mù.
<thư mục>/gui-kem.json là các trường gửi kèm mọi ảnh cho Vidgen (vd. chọn máy vẽ); đọc lại mỗi lần gửi.
Cần: LLM_BASE_URL, LLM_SECKEY, LLM_CHAT_MODEL (Qwen đọc được ảnh) và ~/.config/vidgen/limio-hsk-api.env (không in khoá).
"""
import base64
import json
import os
import random
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

# toi_luot.py: công tắc «máy đang làm giáo trình nào» (nhiều giáo trình cùng lúc). Trên 224 tệp nằm cạnh tệp này.
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "english-idioms"))
from toi_luot import toi_luot

AT_ONCE = 3
TRIES = 3
REST = 3 * 3600
LOST = 2 * 3600

# Phong cách thầy duyệt tối 11/12/2026 (8 tranh mẫu HSK 1)
STYLE = ("Realistic everyday scene, believable in real life. Quick pen-and-wash sketch, flat 2D: loose wobbly dark-brown ink linework, "
         "flat watercolor washes, warm muted palette with one small red accent, few lines, little detail, much bare cream paper, "
         "edges fading softly into the paper. Simple expressive human faces, simple hands. Medium shot. ")
CAST = {
    "MAI": "Mai, an 18-year-old Vietnamese university student with straight bangs, one long black braid, a bare round neckline and a plain white blouse",
    "NAM": "a young male classmate with short black hair and a plain mustard-yellow sweater",
    "TEACHER": "an elderly teacher with short grey hair, round glasses and a plain dark-green cardigan",
    "AUNT": "a 40-year-old Chinese woman with shoulder-length black hair and a plain light-blue blouse",
    "UNCLE": "a 42-year-old Chinese man with short neat black hair and a plain grey polo shirt",
    "KID": "an 8-year-old boy with short black hair and a plain orange T-shirt",
}
SCENE = """You write the scene for one small pen-and-watercolour illustration on a Chinese vocabulary flashcard for adult beginners.
Word: {term} ({reading}). Meaning (Vietnamese): {meaning}
Example sentence: {example} = {exampleMeaning}

Show ONE realistic everyday moment that makes the meaning of this word obvious at a glance. The test: a learner who sees only the picture should
guess THIS word. So the thing, action or feeling the word names must be the biggest, central part of the picture. Use the example sentence only if
it keeps the word in the centre; otherwise ignore it. Add no other eye-catching object.
- A thing (food, object, place): show that thing large and clear, with at most one person using or pointing at it.
- A number or amount: show exactly that many identical simple objects in a row on a table, no people.
- An action or feeling: one or two people, face and body showing it clearly.
- A grammar word or pronoun: act out the example sentence.
- "I, me": the person points at their own chest. "you": the person points straight at the viewer. "big, small": two of the same thing, very
  different in size, side by side. "good": a clear thumbs up at something well done.
Good answers:
家 (home, family): Three people. A father, a mother and their little boy stand close and smiling in front of the open door of their small house, arms relaxed at their sides.
人 (person, people): Three people. An old man, a young woman and a boy walk side by side along an empty street, all facing the viewer, hands empty.
喝 (to drink): One person. [NAM] drinks from a big glass of water, eyes closed, one hand holding the glass, the other resting on the table.
冷 (cold): One person. [MAI] shivers on a snowy street in a thick coat, both arms wrapped around herself, breath showing as white mist.
Recurring characters, write the tag in square brackets when one fits: [MAI] young woman student, [NAM] young man classmate, [TEACHER] elderly teacher,
[AUNT] woman of 40, [UNCLE] man of 42, [KID] boy of 8. Describe other people briefly.
With two or three people, describe every one of them in its own words (age, hair, shirt colour) so that each is clearly a different person; a tag counts
as that description. Say only what is there: write sentences without "no", "not" or "without", because the drawing machine draws whatever is mentioned.
[MAI] carries a blue backpack only when you write it, and only at school or in the street.
Rules: start with "No people.", "One person.", "Two people." or "Three people." (three only if the word is about a family or people); say what each visible hand
is doing; each person holds at most one thing; people do not touch each other; no paper, book, screen, clock or calendar facing the viewer;
no writing, signs or speech bubbles; never a child near fire, knives, heights, water or traffic; no weapons, blood, alcohol or smoking.
Write only what can be seen, in English, 15 to 45 words, one paragraph.{again}"""
CHECK = """You are checking one illustration on a Chinese vocabulary flashcard.
Word: "{term}". Meaning (Vietnamese): {meaning}. The picture was meant to show: {scene}

First look slowly and describe what you see. For EACH person separately: where is the left hand, where is the right hand, and is there any other hand
that seems to belong to that person?
Then list the faults. Report only defects that anyone would notice at once and call a broken drawing. Use only these types:
- "body": one person has three hands or three arms or three legs, a hand or head is detached from any body, or two bodies are fused together.
  Do not count fingers. A hand that is hidden, cut off by the frame or behind an object is normal.
- "objects": an object floating in the air with nothing holding it, two objects melted into each other, or an object with an impossible shape.
  Two people holding one object while handing it over is normal.
- "text": clearly readable letters, words or digits.
- "twin": two people in the picture look like the same person drawn twice: the same face and the same hairstyle, even if their clothes differ slightly.
Do not report art style, facial expression, who is looking where, or whether the gesture is the best choice.
"fits" is false only if the picture clearly shows something else or contradicts the meaning. Everyday gestures (waving, bowing, pointing, nodding) are enough.
Answer with JSON only: {{"seen": "...", "faults": [{{"type": "...", "what": "one short sentence"}}], "fits": true}}"""
KINDS = ("body", "objects", "text", "twin")
NEGATION = re.compile(r"\b(no|not|without|nobody|never|nothing)\b|n't\b", re.I)
# Máy soát trên được cho biết trước nghĩa nên hay gật (đêm 11/12: «我» vẽ người chỉ vào người xem vẫn đạt), nên bắt nó đoán mù.
GUESS = ("This is a picture on a vocabulary flashcard, shown without its word. Four meanings (in Vietnamese) are listed below. Which ONE does the "
         "picture show most clearly, so clearly that a learner would pick it too? Answer with the number only. "
         "If it could equally mean several of them, or none, answer 0.\n{choices}")


def positive(scene):
    """Máy vẽ chế độ «fast» hay vẽ đúng thứ bị phủ định («no shopping bags» ra túi), nên bỏ các mệnh đề phủ định khỏi đề."""
    scene = re.sub(r"^\s*No people\.", "Only objects.", scene)
    sentences = []
    for sentence in re.split(r"(?<=[.!?])\s+", scene.strip()):
        if not NEGATION.search(sentence):  # câu không phủ định thì giữ nguyên chữ
            sentences.append(sentence)
            continue
        parts = [p for p in re.split(r"\s*[,;]\s*", sentence.rstrip(".!?")) if p and not NEGATION.search(p)]
        if parts:
            text = ", ".join(parts)
            sentences.append(text[0].upper() + text[1:] + ".")
    return " ".join(sentences)


def prompt_for(scene):
    scene = positive(scene)
    return STYLE + re.sub(r"\[([A-Za-z_]+)\]", lambda m: CAST.get(m.group(1).upper(), "a " + m.group(1).lower()), scene)


def request_for(scene, extra=None):
    """Đề gửi Vidgen. «fast» là chế độ của 8 tranh mẫu; chế độ này không nhận negative_prompt."""
    return {"prompt": prompt_for(scene), "ratio": "16:9", "count": 1, "quality": "fast", **(extra or {})}


def by_scene(word, scene):
    """Từ có cảnh viết tay: người đã chọn cảnh hợp với từ, máy soát chỉ cần chấm tranh có đúng cảnh không."""
    return {**word, "meaning": scene}


def failures(answer):
    """Lý do tranh không đạt; [] là đạt; None là không đọc được câu trả lời (phải soát lại, không được coi là đạt)."""
    found = re.search(r"\{.*\}", answer, re.S)
    try:
        data = json.loads(found.group(0))
        out = [f"{f['type']}: {f.get('what', '')}" for f in data["faults"] if f.get("type") in KINDS]
        fits = data["fits"]
    except (AttributeError, ValueError, KeyError, TypeError):
        return None
    return out if fits is True else out + ["không ra nghĩa"]


def guessed(path, word, words, see):
    """Cho máy xem tranh không chú thích, chọn 1 trong 4 nghĩa (3 nghĩa nhiễu lấy từ các từ khác). True nếu chọn đúng."""
    rnd = random.Random(word["id"])
    others = sorted({w["meaning"] for w in words if w["meaning"] != word["meaning"]})
    choices = rnd.sample(others, min(3, len(others))) + [word["meaning"]]
    rnd.shuffle(choices)
    answer = see(path, GUESS.format(choices="\n".join(f"{i}. {c}" for i, c in enumerate(choices, 1))))
    return answer.strip()[:1] == str(choices.index(word["meaning"]) + 1)


def may_draw(s, now):
    """Từ này được gửi vẽ chưa. Hỏng nhiều lần thì chờ, hết giờ chờ lại được TRIES lượt mới."""
    if s.get("tries", 0) < TRIES:
        return True
    if now - s.get("rested_at", 0) < REST:
        return False
    s["rounds"], s["tries"] = s.get("rounds", 0) + 1, 0
    return True


def to_submit(words, state, now, at_once=AT_ONCE):
    room = at_once - sum(1 for s in state.values() if s.get("job") and not s.get("file"))
    out = []
    for w in words:
        if len(out) >= room:
            break
        s = state.get(w["id"], {})
        if s.get("ok") or s.get("job") or s.get("file") or not may_draw(s, now):
            continue
        out.append(w)
    return out


def reject(s, why, now):
    s["tries"], s["why"] = s.get("tries", 0) + 1, why
    if s["tries"] >= TRIES:
        s["rested_at"] = int(now)
    for key in ("file", "job", "scene", "sent_at"):
        s.pop(key, None)


def llm(content, temperature, max_tokens):
    body = {"model": os.environ.get("LLM_CHAT_MODEL", ""), "temperature": temperature, "max_tokens": max_tokens,
            "chat_template_kwargs": {"enable_thinking": False}, "messages": [{"role": "user", "content": content}]}
    request = urllib.request.Request(os.environ["LLM_BASE_URL"].rstrip("/") + "/chat/completions", data=json.dumps(body).encode(),
                                     headers={"Content-Type": "application/json", "x-ollama-seckey": os.environ.get("LLM_SECKEY", "")})
    with urllib.request.urlopen(request, timeout=300) as r:
        return json.loads(r.read())["choices"][0]["message"]["content"]


def write_scene(word, why=()):
    again = f"\nThe previous drawing was rejected ({'; '.join(why)[:300]}). Write a different, simpler scene with fewer people, hands and objects." if why else ""
    fields = {k: word.get(k) or "" for k in ("term", "reading", "meaning", "example", "exampleMeaning")}
    lines = llm(SCENE.format(again=again, **fields), 0.7, 300).strip().strip('"').splitlines()
    if not lines or not lines[0].strip():
        raise OSError("Qwen trả lời rỗng")
    return lines[0].strip().strip('"')


def show(path, question):
    """Đưa máy xem một ảnh kèm câu hỏi, trả nguyên câu trả lời."""
    kind = "webp" if path.endswith(".webp") else "jpeg"
    with open(path, "rb") as f:
        data = base64.b64encode(f.read()).decode()
    return llm([{"type": "image_url", "image_url": {"url": f"data:image/{kind};base64,{data}"}}, {"type": "text", "text": question}], 0, 900)


def check(path, word, scene):
    return failures(show(path, CHECK.format(term=word["term"], meaning=word["meaning"], scene=scene)))


def vidgen(method, path, body=None, raw=False):
    env = {}
    with open(os.path.expanduser("~/.config/vidgen/limio-hsk-api.env")) as f:
        for line in f:
            if "=" in line and not line.startswith("#"):
                k, val = line.strip().removeprefix("export ").split("=", 1)
                env[k] = val.strip().strip('"')
    request = urllib.request.Request(env["VIDGEN_API_BASE"] + path, data=json.dumps(body).encode() if body else None, method=method,
                                     headers={"Authorization": "Bearer " + env["VIDGEN_API_KEY"], "Content-Type": "application/json",
                                              "User-Agent": "limio-hsk-client/1.0"})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(request, timeout=120) as r:
                data = r.read()
            return data if raw else json.loads(data or b"{}")
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 4:
                raise
            time.sleep(60)


class Job:
    def __init__(self, folder):
        self.folder = folder
        self.pictures = os.path.join(folder, "anh")
        os.makedirs(self.pictures, exist_ok=True)
        self.state_file = os.path.join(folder, "state.json")
        self.state = json.load(open(self.state_file)) if os.path.exists(self.state_file) else {}
        with open(os.path.join(folder, "words.json"), encoding="utf-8") as f:
            self.words = json.load(f)

    def side(self, name):
        """Tệp JSON phụ trong thư mục làm việc; chưa có thì {}."""
        path = os.path.join(self.folder, name)
        if not os.path.exists(path):
            return {}
        with open(path, encoding="utf-8") as f:
            return json.load(f)

    def save(self):
        with open(self.state_file + ".tmp", "w", encoding="utf-8") as f:
            json.dump(self.state, f, ensure_ascii=False, indent=1)
        os.replace(self.state_file + ".tmp", self.state_file)

    def path(self, word_id):
        return os.path.join(self.pictures, word_id + ".webp")

    def collect(self):
        waiting = {s["job"]: i for i, s in self.state.items() if s.get("job") and not s.get("file")}
        if not waiting:
            return
        library = {x["id"]: x for x in vidgen("GET", "/images").get("items", [])}
        for job, word_id in waiting.items():
            s, found = self.state[word_id], library.get(job)
            if found is None:
                if time.time() - s.get("sent_at", 0) > LOST:
                    s.pop("job")
            elif found["state"] == "done":
                raw = self.path(word_id) + ".goc"
                with open(raw, "wb") as f:
                    f.write(vidgen("GET", f"/images/{job}/file", raw=True))
                subprocess.run(["cwebp", "-quiet", "-q", "80", "-resize", "960", "0", raw, "-o", self.path(word_id)], check=True)
                os.remove(raw)
                s["file"] = word_id + ".webp"
                self.save()
                try:  # thư viện Vidgen có hạn: tải về rồi thì trả chỗ
                    vidgen("DELETE", f"/images/{job}")
                except OSError:
                    pass
            elif found["state"] == "failed":
                s.pop("job")
                s["why"] = [f"Vidgen lỗi: {str(found.get('error'))[:200]}"]
        self.save()

    def review(self):
        by_id = {w["id"]: w for w in self.words}
        by_hand = self.side("canh-tay.json")
        for word_id, s in list(self.state.items()):
            if s.get("ok") or not s.get("file") or word_id not in by_id:
                continue
            word = by_id[word_id]
            hand = word_id in by_hand
            bad = check(self.path(word_id), by_scene(word, s.get("scene", "")) if hand else word, s.get("scene", ""))
            if bad is None:
                continue
            if not bad and not hand and not guessed(self.path(word_id), word, self.words, show):
                bad = ["không ra nghĩa: xem tranh không chú thích thì không đoán được"]
            if not bad:
                s["ok"] = True
                print("đạt:", word["term"], word["lesson"], flush=True)
            else:
                os.replace(self.path(word_id), self.path(word_id)[:-5] + f".bo{s.get('rounds', 0)}-{s.get('tries', 0)}.webp")
                reject(s, bad, time.time())
                print("vẽ lại:", word["term"], "; ".join(bad)[:200], flush=True)
            self.save()

    def submit(self):
        if not toi_luot("hsk", "pictures"):  # ảnh đã gửi vẫn thu về và soát; chỉ không nhận việc mới
            return
        by_hand, extra = self.side("canh-tay.json"), self.side("gui-kem.json")
        for word in to_submit(self.words, self.state, time.time()):
            s = self.state.setdefault(word["id"], {})
            s["scene"] = by_hand.get(word["id"]) or write_scene(word, s.get("why") or ())
            try:
                made = vidgen("POST", "/images", request_for(s["scene"], extra))
            except urllib.error.HTTPError as e:
                if e.code != 400:
                    raise
                reject(s, [f"Vidgen từ chối đề: {e.read().decode(errors='replace')[:200]}"], time.time())
                print("đề bị từ chối:", word["term"], s["why"][0], flush=True)
            else:
                s["job"], s["sent_at"] = made["ids"][0], int(time.time())
            self.save()

    def summary(self):
        ok = sum(1 for w in self.words if self.state.get(w["id"], {}).get("ok"))
        resting = sum(1 for w in self.words if self.state.get(w["id"], {}).get("tries", 0) >= TRIES)
        return f"{time.strftime('%d/%m %H:%M')} đạt {ok}/{len(self.words)} từ, đang nghỉ chờ vẽ lại {resting}"


def main(folder, minutes):
    job = Job(folder)
    end = time.time() + minutes * 60
    while time.time() < end:
        for step in (job.collect, job.review, job.submit):
            try:
                step()
            except Exception as e:  # lỗi mạng, Qwen, Vidgen: ghi lại, vòng sau làm tiếp
                print("lỗi ở", step.__name__, type(e).__name__, str(e)[:200], flush=True)
        if all(job.state.get(w["id"], {}).get("ok") for w in job.words):
            print("XONG", flush=True)
            break
        if not toi_luot("hsk", "pictures") and not any(s.get("job") and not s.get("ok") for s in job.state.values()):
            break
        time.sleep(15)
    print(job.summary(), flush=True)


if __name__ == "__main__":
    if sys.argv[1] == "--soat":
        print(check(sys.argv[2], {"term": sys.argv[3], "meaning": sys.argv[4]}, ""))
    else:
        main(sys.argv[1], int(sys.argv[sys.argv.index("--minutes") + 1]) if "--minutes" in sys.argv else 13)
