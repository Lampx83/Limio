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

SCENE = ('Write ONE image prompt (English, 25-45 words) for a children\'s book illustration that makes the MEANING of the idiom "{name}" '
         '(meaning: {meaning}) obvious at a glance. Show one simple, funny scene with animals or people acting out the meaning, not just the '
         'literal words. One main subject plus at most two small props, ordinary realistic sizes.\n'
         'Rules: suitable for young children; no weapons, blood, violence, death, alcohol, smoking or romance; never a child near danger '
         '(fire, stove, oven, knife, climbing, heights, deep water, traffic); no text, letters, numbers, signs or speech bubbles.\n'
         'Output only the prompt.')
JUDGE = ('This picture illustrates the idiom "{name}" (meaning: {meaning}) in a book for children. Look very carefully. Answer with JSON only: '
         '{{"writing": true if there is any writing, letters or numbers, '
         '"unsuitable": true if there is violence, a weapon, blood, alcohol, smoking, or a child in a dangerous situation, '
         '"broken": true if a body is deformed, has extra or missing limbs, or objects are merged or floating impossibly, '
         '"shows_meaning": true if a learner could connect this picture with the meaning}}')


def failures(seen):
    """Lý do tranh không đạt, theo câu trả lời của máy soát. Trả lời thiếu mục nào coi như không đạt mục đó."""
    out = [word for key, word in (("writing", "có chữ trong hình"), ("unsuitable", "không hợp trẻ em"), ("broken", "hình hỏng")) if seen.get(key) is not False]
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


def look(path, question):
    with open(path, "rb") as f:
        data = base64.b64encode(f.read()).decode()
    answer = llm([{"type": "image_url", "image_url": {"url": "data:image/webp;base64," + data}}, {"type": "text", "text": question}], temperature=0)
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
        s["scene"] = llm(SCENE.format(name=item["name"], meaning=item["meaning"])).strip().strip('"').splitlines()[0]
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
