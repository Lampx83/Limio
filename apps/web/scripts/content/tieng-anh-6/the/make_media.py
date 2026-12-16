"""Vẽ tranh và đọc tiếng cho thẻ từ vựng Tiếng Anh 6. Tranh phải qua máy soát mới được gắn vào thẻ.

  python3 make_media.py <thư mục làm việc>      # làm MINUTES phút rồi thoát (chay.sh gọi, cron 15 phút trên 224)

<thư mục>/media/<id thẻ>.webp | .mp3 | .ex.mp3   tệp đã đạt, add-cards.ts gắn vào khoá
<thư mục>/cand/                                   tranh chờ soát và tranh bị loại (đổi tên, không xoá)
<thư mục>/state.json, status.txt
<thư mục>/bao-cao.json                            trạng thái cho trang «Học liệu» (chay.sh đẩy lên Redis)
Mỗi lúc máy chỉ làm một giáo trình, và chỉ làm món thầy tích ở trang «Học liệu»: trước khi gửi việc mới hỏi
toi_luot("english-global", "pictures" | "audio"); không được làm món nào thì chỉ nhận nốt việc đã gửi rồi thoát.
Tranh xếp hàng Vidgen mỗi lần chỉ IMAGES_AT_ONCE cái vì hàng đợi dùng chung (ưu tiên thấp). Không đạt thì Qwen viết cảnh khác
rồi vẽ lại; hỏng nhiều lần thì nghỉ vài giờ rồi làm tiếp, không bỏ. Người xem muốn loại một tranh đã đạt: đổi tên
media/<id>.webp sang cand/<id>.loai.webp, máy sẽ viết cảnh khác rồi vẽ lại.
Cần biến LLM_BASE_URL, LLM_SECKEY, LLM_CHAT_MODEL (Qwen mà web đang dùng) và khoá Vidgen.
"""
import json
import os
import subprocess
import sys
import time
import urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
IDIOMS = os.path.join(HERE, "..", "..", "english-idioms")
sys.path[:0] = [HERE, IDIOMS, os.path.join(IDIOMS, "auto")]
import ve_tranh as v  # noqa: E402  (soát tranh, hỏi Qwen: dùng chung với English Idioms; kéo theo vidgen.py của Idioms)

COURSE = "english-global"
SUFFIXES = {"pictures": (".webp",), "audio": (".mp3", ".ex.mp3")}   # mã món (courseItems.ts) -> tệp của một thẻ

IMAGES_AT_ONCE = 2
AUDIO_AT_ONCE = 4
MINUTES = 13
LOST = 12 * 3600
BUSY = ("queued", "running", "processing", "pending")
STYLE = ("friendly children's textbook illustration, clean warm-brown ink outlines and soft flat watercolor colours on cream paper, "
         "simple scene, a few light background strokes, lots of empty cream paper, sharp focus, wide 16:9 composition")
NEG = "bokeh, depth of field, photographic blur, 3d render, glow, photo, anime, text, letters, words, numbers, caption, logo, sign, label, frame, border"
JUDGE = ('This picture illustrates the English word "{word}" (Vietnamese meaning: {vi}; example: "{ex}") in a textbook for 11-year-old '
         'students. Look very carefully. Answer with JSON only: '
         '{{"writing": true if there is any writing, letters or numbers, '
         '"unsuitable": true only if there is violence, a weapon, blood, alcohol, smoking, or a young child in a dangerous situation, '
         '"broken": true if a person has an extra, missing or detached arm, hand, leg or head, two bodies are fused together, '
         'or an object is drawn twice for no reason or floats with nothing holding it, '
         '"unreal": true if the picture shows something that cannot happen in real life, such as an object with a face or a scene inside a book, '
         '"shows_meaning": true if a student who is told the word would agree that this picture shows it}}')
REWRITE = ('Write the scene for one illustration that teaches the English word "{word}" (meaning: {ex}) to 11-year-old Vietnamese students. '
           'A student who sees the picture without any words should be able to guess the word. One realistic moment from everyday life, '
           'at most three people, few objects, each hand holding at most one thing, no text, signs or speech bubbles, never a child near danger. '
           'The previous drawing was rejected ({why}), so write a different, simpler scene. Answer with the scene only, 20 to 40 words.')


def load_cards(cards, scenes):
    """Danh sách thẻ theo thứ tự Unit, kèm cảnh viết tay (thẻ dùng lại tranh cũ thì cảnh rỗng)."""
    return [dict(c, unit=int(u), scene=scenes.get(u, {}).get(c["term"], "")) for u, p in cards.items() for c in p["items"]]


def have(folder, card, suffix=".webp"):
    return os.path.exists(os.path.join(folder, "media", card["id"] + suffix))


def to_draw(cards, state, folder, now, room):
    out = []
    for c in cards:
        if len(out) >= room:
            break
        s = state.get(c["id"]) or {}
        if have(folder, c) or s.get("image_id") or not v.may_draw(s, now):
            continue
        out.append(c)
    return out


def scene_for(card, s, ask=None):
    """Lần đầu dùng cảnh viết tay; sau khi bị loại thì Qwen viết cảnh khác (cùng một đề thì Vidgen ra đúng tranh cũ)."""
    if card["scene"] and not s.get("why") and not s.get("ok"):
        return card["scene"]
    # tới đây mà s["ok"] nghĩa là tranh từng đạt nhưng người xem đã bỏ đi
    why = ", ".join(s.get("why") or (["người xem thấy chưa ra nghĩa"] if s.get("ok") else ["chưa có cảnh"]))
    answer = (ask or v.llm)(REWRITE.format(word=card["term"], ex=f"{card['meaning']}; example: {card.get('example', '')}", why=why))
    lines = answer.strip().strip('"').splitlines()
    if not lines:
        raise OSError("Qwen trả lời rỗng")
    return lines[0].strip().strip('"')


def decide(card, s, candidate, folder, bad):
    """Tranh đạt thì sang media/; không đạt thì đổi tên giữ lại và để vẽ lại."""
    for key in ("image_id", "sent_at"):
        s.pop(key, None)
    if not bad:
        os.replace(candidate, os.path.join(folder, "media", card["id"] + ".webp"))
        s.pop("why", None)
        s["ok"] = True
        return
    s.pop("ok", None)
    s["tries"] = s.get("tries", 0) + 1
    s["why"] = bad
    if s["tries"] >= v.TRIES:
        s["rested_at"] = int(time.time())
    os.replace(candidate, os.path.join(folder, "cand", f"{card['id']}.bo{s.get('rounds', 0)}-{s['tries']}.webp"))


def judge(path, card, s, cards):
    bad = v.failures(v.look(path, JUDGE.format(word=card["term"], vi=card["meaning"], ex=card.get("example", ""))))
    # Đợt đầu còn bắt máy đoán mù đúng từ; hỏng cả đợt thì thôi, kẻo từ trừu tượng không bao giờ có tranh.
    if not bad and not s.get("rounds"):
        pool = [c["term"] for c in cards if c["unit"] == card["unit"]]
        if not v.guessed(path, card["term"], card["id"], pool):
            bad = ["đoán không ra từ"]
    return bad


def status_line(cards, state, folder):
    n = len(cards)
    count = lambda suffix: sum(have(folder, c, suffix) for c in cards)
    drawing = [f"Unit {c['unit']} «{c['term']}»" for c in cards if (state.get(c["id"]) or {}).get("image_id")]
    resting = [f"Unit {c['unit']} «{c['term']}» ({', '.join(s['why'])})" for c in cards
               if not have(folder, c) and (s := state.get(c["id"]) or {}).get("tries", 0) >= v.TRIES]
    line = f"Tranh {count('.webp')}/{n} · tiếng đọc từ {count('.mp3')}/{n} · tiếng đọc câu {count('.ex.mp3')}/{n}"
    if drawing:
        line += " · đang chờ Vidgen vẽ: " + ", ".join(drawing)
    if resting:
        line += " · tạm nghỉ vì hỏng nhiều lần: " + ", ".join(resting)
    return line


def left_of(cards, folder, item):
    return [c for c in cards if not all(have(folder, c, x) for x in SUFFIXES[item])]


def has_work(cards, folder, allowed):
    return any(left_of(cards, folder, item) for item in allowed)


def report(cards, state, folder, allowed, at):
    """Bảng trạng thái theo khuôn trang «Học liệu» (docs/van-hanh/tien-do-hoc-lieu.md). allowed: món được làm lúc này."""
    def step(item, flying, doing, what):
        left = left_of(cards, folder, item)
        if not left:
            return {"state": "auto", "label": "Đã đủ", "items": [], "note": ""}
        note = f"còn {len(left)}/{len(cards)} thẻ"
        if item not in allowed:
            return {"state": "paused", "label": "Tạm dừng", "items": [], "note": note + "; admin chưa cho máy làm món này"}
        flying = [c for c in left if c in flying]
        items = [f"{what} «{c['term']}» · Lớp 6 Tập 1 · Unit {c['unit']}" for c in (flying or left)[:2]]
        return {"state": "run", "label": doing, "items": items, "note": note}

    drawing = [c for c in cards if (state.get(c["id"]) or {}).get("image_id")]
    reading = [c for c in cards if any(k.startswith("audio") for k in state.get(c["id"]) or {})]
    worker = {"name": "english6-the", "host": "224", "job": "Vẽ tranh, thu giọng cho thẻ từ vựng", "file": "make_media.py",
              "state": "done" if not has_work(cards, folder, SUFFIXES) else "busy" if has_work(cards, folder, allowed) else "idle",
              "steps": {"pictures": step("pictures", drawing, "Đang vẽ", "tranh thẻ"),
                        "audio": step("audio", reading, "Đang thu", "tiếng thẻ")}}
    return {"id": "english-global-the", "title": "English Global · thẻ từ vựng", "updatedAt": at, "course": COURSE, "workers": [worker]}


def save(folder, state):
    tmp = os.path.join(folder, "state.json.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(state, f, ensure_ascii=False, indent=1)
    os.replace(tmp, os.path.join(folder, "state.json"))


def audio_round(call, cards, state, folder, may_send=True):
    jobs = [(c, suffix, text) for c in cards for suffix, text in ((".mp3", c["term"]), (".ex.mp3", c.get("example")))
            if text and not have(folder, c, suffix)]
    flying = 0
    for c, suffix, text in jobs:
        s = state.setdefault(c["id"], {})
        key = "audio" + suffix
        if not s.get(key):
            if not may_send or flying >= AUDIO_AT_ONCE:
                continue
            s[key] = call("POST", "/audio", {"text": text, "voice": "af_heart", "speed": 0.95, "language": "en"})["id"]
            save(folder, state)
            flying += 1
            continue
        try:
            job = call("GET", f"/audio/{s[key]}")
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise
            job = {"state": "lost"}
        if job.get("state") in BUSY:
            flying += 1
            continue
        if job.get("state") == "done":
            wav = os.path.join(folder, "cand", c["id"] + suffix + ".wav")
            with open(wav, "wb") as f:
                f.write(call("GET", f"/audio/{s[key]}/file", raw=True))
            part = wav + ".part.mp3"
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-b:a", "64k", part], check=True)
            os.replace(part, os.path.join(folder, "media", c["id"] + suffix))
        s.pop(key)
        save(folder, state)


def image_round(call, cards, state, folder, may_send=True):
    waiting = [c for c in cards if (state.get(c["id"]) or {}).get("image_id")]
    if waiting:
        by_id = {x["id"]: x for x in call("GET", "/images").get("items", [])}
        for c in waiting:
            s = state[c["id"]]
            job = by_id.get(s["image_id"])
            if not job or job["state"] in BUSY:
                if time.time() - s.get("sent_at", 0) > LOST:
                    s.pop("image_id")
                continue
            if job["state"] != "done":
                s.pop("image_id")
                print("Vidgen vẽ hỏng, gửi lại:", c["term"], job.get("error"), flush=True)
                continue
            png = os.path.join(folder, "cand", c["id"] + ".png")
            webp = os.path.join(folder, "cand", c["id"] + ".webp")
            with open(png, "wb") as f:
                f.write(call("GET", f"/images/{s['image_id']}/file", raw=True))
            subprocess.run(["cwebp", "-quiet", "-q", "82", "-resize", "1280", "0", png, "-o", webp], check=True)
            bad = judge(webp, c, s, cards)
            decide(c, s, webp, folder, bad)
            print("đạt:" if not bad else f"vẽ lại ({', '.join(bad)}):", f"Unit {c['unit']}", c["term"], flush=True)
            save(folder, state)
    flying = sum(1 for c in cards if (state.get(c["id"]) or {}).get("image_id"))
    for c in to_draw(cards, state, folder, time.time(), IMAGES_AT_ONCE - flying if may_send else 0):
        s = state.setdefault(c["id"], {})
        scene = scene_for(c, s)
        try:
            r = call("POST", "/images", {"prompt": f"{scene}, {STYLE}", "ratio": "16:9", "count": 1, "quality": "medium", "negative_prompt": NEG})
        except urllib.error.HTTPError as e:
            if e.code != 400:
                raise
            s["tries"], s["why"] = s.get("tries", 0) + 1, ["Vidgen từ chối đề cảnh"]
            if s["tries"] >= v.TRIES:
                s["rested_at"] = int(time.time())
            save(folder, state)
            continue
        s.update(image_id=r["ids"][0], sent_at=int(time.time()), scene=scene)
        save(folder, state)


def main(folder):
    from toi_luot import toi_luot
    from vidgen import call
    for name in ("media", "cand"):
        os.makedirs(os.path.join(folder, name), exist_ok=True)
    read = lambda name: json.load(open(os.path.join(HERE, name), encoding="utf-8"))
    cards = load_cards(read("cards.json"), read("scenes.json"))
    try:
        with open(os.path.join(folder, "state.json"), encoding="utf-8") as f:
            state = json.load(f)
    except FileNotFoundError:
        state = {}
    until = time.time() + MINUTES * 60
    while True:
        allowed = {item for item in SUFFIXES if toi_luot(COURSE, item)}
        for step, item in ((audio_round, "audio"), (image_round, "pictures")):
            try:
                step(call, cards, state, folder, may_send=item in allowed)
            except (OSError, subprocess.SubprocessError, ValueError, KeyError) as e:  # mạng đứt, Vidgen hay Qwen bận: thử lại
                print(time.strftime("%H:%M"), step.__name__, "lỗi, thử lại:", f"{type(e).__name__}: {e}"[:200], flush=True)
        line = status_line(cards, state, folder)
        names = {"pictures": "tranh", "audio": "tiếng"}
        off = [names[i] for i in SUFFIXES if i not in allowed]
        if off:
            line += f" · tạm nghỉ ({', '.join(off)}): admin chưa cho máy làm"
        with open(os.path.join(folder, "status.txt"), "w", encoding="utf-8") as f:
            f.write(time.strftime("%d/%m %H:%M UTC ") + line + "\n")
        with open(os.path.join(folder, "bao-cao.json"), "w", encoding="utf-8") as f:
            json.dump(report(cards, state, folder, allowed, time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())), f, ensure_ascii=False)
        if not has_work(cards, folder, allowed) or time.time() >= until:
            break
        time.sleep(20)
    print(time.strftime("%H:%M"), line, flush=True)


if __name__ == "__main__":
    main(sys.argv[1])
