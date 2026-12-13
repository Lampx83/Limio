"""Vẽ tranh mực và đọc tiếng cho những thành ngữ còn thiếu (auto/thieu-media.ts liệt kê). Tranh phải qua máy soát mới được gắn.

  python3 ve_tranh.py <thư mục làm việc>        # đọc <thư mục>/thieu.json, một lượt rồi thoát

Chạy trong container limio-idiom-media trên 224 (tranh-tu-dong.sh gọi, 15 phút một lượt). Mỗi lượt: nhận tranh đã vẽ xong, soát,
gửi thêm (không quá AT_ONCE tranh chờ trên Vidgen cùng lúc, hàng đợi dùng chung), rồi ghi plan-<mã bài>.json cho attach-idiom-media.ts.
Trạng thái ở <thư mục>/state.json. Tranh không đạt được đổi tên (không xoá) và vẽ lại; hỏng TRIES lần liền thì nghỉ LATER giây rồi
vẽ tiếp, không bỏ (thầy 10/12/2026).
Mô hình: Qwen tự host mà web đang dùng (biến LLM_BASE_URL, LLM_SECKEY, LLM_CHAT_MODEL).
"""
import base64
import glob
import json
import os
import random
import re
import subprocess
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "media"))
AT_ONCE = 6
TRIES = 3
LATER = 3 * 3600


def may_draw(s, now):
    """Tranh này được gửi vẽ chưa. Hỏng nhiều lần thì chờ, hết giờ chờ lại được TRIES lượt mới."""
    if s.get("tries", 0) < TRIES:
        return True
    if now - s.get("rested_at", 0) < LATER:
        return False
    s["rounds"], s["tries"] = s.get("rounds", 0) + 1, 0
    return True

REAL = "Realistic everyday scene, believable in real life. "
WHO = ("a young woman", "an older man", "a middle-aged woman", "a young man", "a grandmother", "two friends", "two work colleagues",
       "a married couple", "a father and his grown daughter", "two neighbours", "a teacher and an adult student", "a shop keeper and a customer")
# thầy 11/12/2026: «nhiều cảnh nó vô lý, phi thực tế như này thì cần làm lại» — lời dặn cũ xin cảnh ngộ nghĩnh, con vật làm trò người
SCENE = ('You write the scene for one pen-and-watercolour illustration in an English idiom book. Idiom: "{name}". Meaning: {meaning}.\n'
         'Show the MEANING with one realistic moment from everyday life, something you could photograph: real people doing ordinary, '
         'physically possible things. Show the meaning, not the words: never draw the food, animals, tools or body parts that the idiom names '
         'unless the meaning itself is about them.\n'
         'Rules: one to three people, mostly adults; say where they are, what each one does and what each one holds; each person holds at most '
         'one thing; at most two important objects, normal size, resting or held, nothing floating, flying or splashing; no animals behaving like '
         'people; faces and body language show the feeling clearly; no text, letters, numbers, signs, screens with writing or speech bubbles, and no paper, book or screen turned toward the viewer; no exaggeration such as huge piles; '
         'suitable for children: no weapons, blood, violence, death, alcohol, smoking or kissing; never a child near danger (fire, stove, '
         'knife, climbing, heights, deep water, traffic).\n'
         'With two or three people, describe each one in its own words (age, hair, clothing colour) so that each is clearly a different '
         'person. The drawing machine draws whatever is mentioned, so say only what is there, in sentences without "no", "not" or "without".\n'
         'Main character this time, if it fits the meaning: {who}. When the meaning is about love or marriage, use two adults of about the same age.\n'
         'The test: someone who sees the picture without any words should be able to guess the meaning. So show something happening AND how a '
         'person reacts to it, with one telling detail; two people just talking, walking or holding an object tells nothing.\n'
         'Good answers:\n'
         '"get a move on": A father stands at an open front door urgently tapping his wristwatch, while his teenage daughter hops on one foot, '
         'hurriedly pulling on a shoe with her backpack half on.\n'
         '"hit the nail on the head": A plumber kneels by a sink and points exactly at one cracked pipe joint spraying water, while the woman '
         'beside him nods hard, amazed, giving a thumbs up.\n'
         '"wait and see": An older man sits on a low stool in a garden, chin on both hands, patiently watching a flower pot with one tiny green '
         'sprout.\n'
         '"a piece of cake": A young man leans back with his hands behind his head, smiling beside his finished jigsaw puzzle, while his friend '
         'across the table still frowns over hers.\n'
         'Answer with the new scene only: just what can be seen, 20 to 40 words, one paragraph.{again}')
JUDGE = ('This picture illustrates the idiom "{name}" (meaning: {meaning}) in a book for children. Look very carefully. Answer with JSON only: '
         '{{"writing": true if there is any writing, letters or numbers, '
         '"unsuitable": true only if there is violence, a weapon, blood, alcohol, smoking, or a young child in a dangerous situation '
         '(an adult doing something a little daring is fine), '
         '"broken": true if a person has an extra, missing or detached arm, hand, leg or head, two bodies are fused together, '
         'or an object is drawn twice for no reason or floats with nothing holding it, '
         '"twin": true if two people in the picture look like the same person drawn twice: the same face and the same hairstyle, even if their clothes differ, '
         '"unreal": true if the picture shows something that cannot happen in real life, such as an animal behaving like a person or a giant object, '
         '"shows_meaning": true if a learner who is told the meaning would agree that this picture fits it}}')


# Máy soát trên được cho biết trước nghĩa nên gần như tranh nào cũng gật (11/12: Book 1 đạt 25 tranh, xem bằng mắt 14 tranh
# không ai đoán ra). Câu này bắt nó đoán mù; thử trên 25 tranh ấy thì khớp mắt người 18 tranh, bắt được 9/14 tranh yếu.
GUESS = ("Look at this picture without any caption. Four meanings are listed below. Which ONE does the picture show most clearly, so clearly that "
         "a language learner would pick it too? Answer with the number only. If the picture could equally mean several of them, or none, answer 0.\n{choices}")


def guessed(path, meaning, key, pool, see=None):
    """Cho máy xem tranh không chú thích, chọn 1 trong 4 nghĩa (3 nghĩa nhiễu lấy từ pool). True nếu chọn đúng."""
    rnd = random.Random(key)
    others = sorted({m for m in pool if m != meaning})
    choices = rnd.sample(others, min(3, len(others))) + [meaning]
    rnd.shuffle(choices)
    answer = (see or show)(path, GUESS.format(choices="\n".join(f"{i}. {c}" for i, c in enumerate(choices, 1))))
    return answer.strip()[:1] == str(choices.index(meaning) + 1)


def who_of(key):
    """Nhân vật chính gợi ý cho tranh này, để cả sách không toàn một kiểu người."""
    return WHO[sum(key.encode()) % len(WHO)]


# Máy vẽ hay vẽ đúng thứ bị phủ định («no shopping bags» ra túi): bỏ mệnh đề phủ định khỏi đề (13/12/2026, hai tranh nhân đôi người)
NEGATION = re.compile(r"\b(no|not|without|nobody|never|nothing|neither|nor)\b|n't\b", re.I)


def positive(scene):
    sentences = []
    for sentence in re.split(r"(?<=[.!?])\s+", scene.strip()):
        if not NEGATION.search(sentence):
            sentences.append(sentence)
            continue
        parts = [p for p in re.split(r"\s*[,;]\s*", sentence.rstrip(".!?")) if p and not NEGATION.search(p)]
        if parts:
            text = ", ".join(parts)
            sentences.append(text[0].upper() + text[1:] + ".")
    return " ".join(sentences)


def write_scene(item, key, why=(), ask=None):
    """Đề vẽ một cảnh đời thực nói lên nghĩa của thành ngữ. why: lý do tranh lần trước bị loại."""
    again = f"\nThe previous drawing was rejected ({', '.join(why)}). Write a different, simpler scene with fewer people and objects." if why else ""
    answer = (ask or llm)(SCENE.format(name=item["name"], meaning=item["meaning"], who=who_of(key), again=again))
    lines = answer.strip().strip('"').splitlines()
    scene = positive(lines[0].strip().strip('"')) if lines else ""
    if not scene:
        raise OSError("Qwen trả lời rỗng")
    return REAL + scene


def failures(seen):
    """Lý do tranh không đạt, theo câu trả lời của máy soát. Trả lời thiếu mục nào coi như không đạt mục đó."""
    faults = (("writing", "có chữ trong hình"), ("unsuitable", "không hợp trẻ em"), ("broken", "hình hỏng"), ("twin", "một người bị vẽ thành hai"), ("unreal", "phi thực tế"))
    out = [word for key, word in faults if seen.get(key) is not False]
    if seen.get("shows_meaning") is not True:
        out.append("không ra nghĩa")
    return out


def plans(wanted, state, folder):
    """{mã bài: [việc gắn]} cho những gì đã sẵn sàng."""
    out = {}
    for item in wanted:
        slug = f"{item['lessonId']}-{item['n']}"
        s = state.get(slug) or {}
        op = {"n": item["n"]}
        if item["picture"] and s.get("ok") and os.path.exists(os.path.join(folder, f"{slug}.webp")):
            op.update(image=f"{slug}.webp", alt=item["name"])
        if item["audio"] and os.path.exists(os.path.join(folder, f"{slug}.mp4")):
            op["audio"] = f"{slug}.mp4"
        if len(op) > 1:
            out.setdefault(item["lessonId"], []).append(op)
    return out


def llm(content, temperature=0.7, max_tokens=300):
    body = {"model": os.environ.get("LLM_CHAT_MODEL", ""), "temperature": temperature, "max_tokens": max_tokens,
            "chat_template_kwargs": {"enable_thinking": False}, "messages": [{"role": "user", "content": content}]}
    request = urllib.request.Request(os.environ["LLM_BASE_URL"].rstrip("/") + "/chat/completions", data=json.dumps(body).encode(),
                                     headers={"Content-Type": "application/json", "x-ollama-seckey": os.environ.get("LLM_SECKEY", "")})
    with urllib.request.urlopen(request, timeout=300) as r:
        return json.loads(r.read())["choices"][0]["message"]["content"]


def show(path, question):
    """Đưa máy xem một tranh kèm câu hỏi, trả nguyên câu trả lời."""
    with open(path, "rb") as f:
        data = base64.b64encode(f.read()).decode()
    return llm([{"type": "image_url", "image_url": {"url": "data:image/webp;base64," + data}}, {"type": "text", "text": question}], temperature=0)


def look(path, question):
    answer = show(path, question)
    try:
        return json.loads(answer[answer.index("{"): answer.rindex("}") + 1])
    except ValueError:
        return {}


def read_aloud(call, item, target):
    """Đọc «thành ngữ. ví dụ 1 ví dụ 2» giọng af_heart, ra tệp chỉ có tiếng."""
    text = f"{item['name']}. " + " ".join(item["examples"][:2])
    job = call("POST", "/audio", {"text": text, "voice": "af_heart", "speed": 0.95, "language": "en"})["id"]
    for _ in range(60):
        a = call("GET", f"/audio/{job}")
        if a.get("state") not in ("queued", "running", "processing", "pending"):
            break
        time.sleep(3)
    if a.get("state") != "done":
        raise OSError(f"đọc tiếng chưa xong: {a.get('state')}")
    wav = target + ".wav"
    with open(wav, "wb") as f:
        f.write(call("GET", f"/audio/{job}/file", raw=True))
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-c:a", "aac", "-b:a", "64k", "-ac", "1", "-movflags", "+faststart", target], check=True)
    os.replace(wav, wav + ".dung-roi")


def main(folder):
    import gen_media as gm
    gm.OUT, gm.STATE_F = folder, os.path.join(folder, "state.json")
    gm.state = json.load(open(gm.STATE_F)) if os.path.exists(gm.STATE_F) else {}
    state = gm.state
    with open(os.path.join(folder, "thieu.json"), encoding="utf-8") as f:
        wanted = json.load(f)
    slug = lambda item: f"{item['lessonId']}-{item['n']}"

    for item in [w for w in wanted if w["audio"] and len(w["examples"]) >= 2][:20]:
        target = os.path.join(folder, slug(item) + ".mp4")
        if not os.path.exists(target):
            try:
                read_aloud(gm.call, item, target)
            except OSError as e:
                print("tiếng", item["name"], e, flush=True)

    pictures = [w for w in wanted if w["picture"]]
    gm.collect_images()
    for item in pictures:
        s = state.get(slug(item)) or {}
        path = os.path.join(folder, slug(item) + ".webp")
        if not s.get("image") or s.get("ok") or not os.path.exists(path):
            continue
        bad = failures(look(path, JUDGE.format(name=item["name"], meaning=item["meaning"])))
        if not bad:
            s["ok"] = True
            print("đạt:", item["name"], flush=True)
        else:
            s["tries"] = s.get("tries", 0) + 1
            s["why"] = bad
            if s["tries"] >= TRIES:
                s["rested_at"] = int(time.time())
            os.replace(path, path[:-5] + f".bo{s['tries']}.webp")
            for key in ("image", "image_id", "scene"):
                s.pop(key, None)
            print("vẽ lại:", item["name"], ", ".join(bad), flush=True)
        gm.save()

    waiting = sum(1 for w in pictures if (state.get(slug(w)) or {}).get("image_id") and not (state.get(slug(w)) or {}).get("image"))
    for item in pictures:
        if waiting >= AT_ONCE:
            break
        s = state.setdefault(slug(item), {})
        if s.get("image") or s.get("image_id") or not may_draw(s, time.time()):
            continue
        s["scene"] = write_scene(item, slug(item), why=s.get("why") or ())
        gm.submit_image(slug(item), {"i": item["name"], "m": item["meaning"]})
        waiting += bool(s.get("image_id"))
    gm.save()

    for old in glob.glob(os.path.join(folder, "plan-*.json")):
        os.replace(old, old + ".cu")
    ready = plans(wanted, state, folder)
    for lesson, ops in ready.items():
        with open(os.path.join(folder, f"plan-{lesson}.json"), "w", encoding="utf-8") as f:
            json.dump(ops, f, ensure_ascii=False)
    stuck = sum(1 for w in pictures if (state.get(slug(w)) or {}).get("tries", 0) >= TRIES)
    print(time.strftime("%H:%M"), f"thiếu tranh {len(pictures)}, đang vẽ {waiting}, gắn được {sum(map(len, ready.values()))}, hỏng nhiều lần đang nghỉ chờ vẽ lại {stuck}", flush=True)


if __name__ == "__main__":
    main(sys.argv[1])
