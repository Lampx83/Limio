"""Sinh ảnh minh hoạ + audio phát âm cho từng thành ngữ của khoá English Idioms, QUA VIDGEN (không tự chạy mô hình).

  python3 gen_media.py --src ../qwen/numbered.json [--from 51 --to 250] [--audio-only | --image-only]

- Nguồn: numbered.json = {"51": {"lesson": {...}}, ...} (do qwen/assign.py ghi).
- Ảnh: Qwen viết một đề cảnh (tiếng Anh, không chữ) → Vidgen /images (16:9, quality medium: 20 bước, ~4 lần nhanh hơn max; thầy chọn 07/12, FIT1 làm max mất ~539 giây một ảnh) → tải → webp → xoá khỏi thư viện Vidgen
  (thư viện tối đa 300 ảnh). Audio: /audio giọng af_heart (idiom + 2 câu ví dụ) → wav → AAC .mp4 chỉ có tiếng.
- Ra: out/<slug>.webp, out/<slug>.mp4 (slug = l<bài 3 chữ số>-<mục 1..4>); trạng thái ở state.json → chạy lại tiếp được.
- Khoá Vidgen ~/.config/vidgen/limio-hsk-api.env (không in). Cần đường hầm Qwen 18000 cho đề ảnh.
"""
import json, os, subprocess, sys, time, urllib.request, urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "qwen"))
from qwenlib import chat

OUT = os.path.join(HERE, "out"); os.makedirs(OUT, exist_ok=True)
STATE_F = os.path.join(HERE, "state.json")
state = json.load(open(STATE_F)) if os.path.exists(STATE_F) else {}

from vidgen import call


def save():
    tmp = STATE_F + ".tmp"  # ghi nguyên tử: attach_batch đọc state.json trong lúc tệp này đang chạy
    with open(tmp, "w") as f:
        json.dump(state, f, ensure_ascii=False, indent=1)
    os.replace(tmp, STATE_F)


SCENES_F = os.path.join(HERE, "scenes.json")  # mô tả cảnh viết sẵn (prefill_scenes.py) để máy không có Qwen vẫn chạy được
SCENES = json.load(open(SCENES_F)) if os.path.exists(SCENES_F) else {}


STYLE = ("loose brown ink linework and very pale flat watercolor washes on cream paper, "
         "warm muted palette with one small saturated accent, simple clean background of only a few light ink strokes, "
         "plenty of empty cream paper, edges of the painting fading softly into the paper, a few ink splatters, "
         "sharp focus, natural paper texture, wide 16:9 composition")
NEG = ("bokeh, depth of field, photographic blur, 3d render, smooth gradient, glow, photo, anime, chibi, "
       "black page border, book spine, notebook, frame, text, letters, words, caption, logo, signboard, sign, label")
BUSY = ("queued", "running", "processing", "pending")


def scene_prompt(idiom, meaning, retry_note=""):
    if os.environ.get("NO_QWEN"):  # không có Qwen: đề cảnh đơn giản dựng từ nghĩa, không chép nguyên thành ngữ
        return f"A friendly simple scene of one cheerful person acting out this idea with gestures and one prop: {meaning}"
    q = f"""Write ONE image prompt (English, 25-45 words) for an illustration of the idiom "{idiom}" (meaning: {meaning}).
Show a single simple, funny, easy-to-read scene: either the literal image of the idiom, or one clear figure acting out its meaning.
One main subject (an object, animal or person) plus at most two small props; friendly expression; clean uncluttered composition.
Rules: no text, no letters, no numbers, no signs, no speech bubbles, no words like caption/label/lettering/writing; no brand names; nothing violent or sexual.
Output only the prompt text, no quotes.{retry_note}"""
    t = chat(q, temperature=0.7, max_tokens=300).strip().strip('"')
    return t.splitlines()[0].strip()


def want_items(src, lo, hi):
    for k in sorted(src, key=int):
        n = int(k)
        if lo <= n <= hi:
            for ix, it in enumerate(src[k]["lesson"]["idioms"], 1):
                yield n, ix, it


def do_audio(slug, it):
    s = state.setdefault(slug, {})
    if s.get("audio"):
        return
    if not s.get("audio_id"):
        text = f"{it['i']}. {it['e'][0][0]} {it['e'][1][0]}"
        r = call("POST", "/audio", {"text": text, "voice": "af_heart", "speed": 0.95, "language": "en"})
        s["audio_id"] = r["id"]; save()
    for _ in range(60):
        lst = call("GET", "/audio"); items = lst.get("items", lst if isinstance(lst, list) else [])
        m = [i for i in items if i.get("id") == s["audio_id"]]
        if m and m[0]["state"] not in BUSY:
            if m[0]["state"] != "done":
                s.pop("audio_id"); s["audio_err"] = m[0].get("error", ""); save(); return
            wav = os.path.join(OUT, f"{slug}.wav")
            open(wav, "wb").write(call("GET", f"/audio/{s['audio_id']}/file", raw=True))
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-c:a", "aac", "-b:a", "64k", "-ac", "1",
                            "-movflags", "+faststart", os.path.join(OUT, f"{slug}.mp4")], check=True)
            os.remove(wav)
            s["audio"] = f"{slug}.mp4"; save(); return
        time.sleep(3)


def submit_image(slug, it):
    s = state.setdefault(slug, {})
    if s.get("image") or s.get("image_id"):
        return
    note = ""
    for attempt in range(3):
        scene = s.get("scene") or (None if note else SCENES.get(slug)) or scene_prompt(it["i"], it["m"], note)
        s["scene"] = scene
        try:
            r = call("POST", "/images", {"prompt": f"{scene}, {STYLE}", "ratio": "16:9", "count": 1, "quality": "medium", "negative_prompt": NEG})
            s["image_id"] = r["ids"][0]; s.pop("image_err", None); save(); return
        except urllib.error.HTTPError as e:
            body = e.read().decode()[:200]
            s["image_err"] = f"{e.code} {body}"
            if e.code in (400, 422):  # đề bị từ chối: viết đề khác; lỗi khác (429, 5xx) giữ nguyên đề
                s.pop("scene"); note = f"\nThe previous prompt was rejected ({body}). Avoid anything resembling text, lettering or captions."
            save()
            if e.code not in (400, 422):
                time.sleep(20)
    print("  ảnh bị từ chối:", slug, s.get("image_err"), flush=True)


def collect_images():
    """Tải ảnh đã xong, đổi webp, xoá khỏi Vidgen. Trả về số ảnh còn chờ."""
    pend = {s["image_id"]: slug for slug, s in state.items() if s.get("image_id") and not s.get("image")}
    if not pend:
        return 0
    lst = call("GET", "/images"); by = {i["id"]: i for i in lst.get("items", [])}
    left = 0
    for iid, slug in pend.items():
        it = by.get(iid)
        if not it or it["state"] in BUSY:
            left += 1; continue
        if it["state"] not in ("done", "ready", "succeeded", "completed"):
            state[slug].pop("image_id"); state[slug]["image_err"] = it.get("error", it["state"]); save(); continue
        png = os.path.join(OUT, f"{slug}.png")
        open(png, "wb").write(call("GET", f"/images/{iid}/file", raw=True))
        subprocess.run(["cwebp", "-quiet", "-q", "82", "-resize", "1280", "0", png, "-o", os.path.join(OUT, f"{slug}.webp")], check=True)
        os.remove(png)
        state[slug]["image"] = f"{slug}.webp"; save()
        try:
            call("DELETE", f"/images/{iid}")
        except Exception:
            pass
    return left


if __name__ == "__main__":
    a = sys.argv
    src = json.load(open(a[a.index("--src") + 1]))
    lo = int(a[a.index("--from") + 1]) if "--from" in a else 51
    hi = int(a[a.index("--to") + 1]) if "--to" in a else 250
    do_a, do_i = "--image-only" not in a, "--audio-only" not in a
    MAXQ = int(os.environ.get("MAXQ", "100"))  # số ảnh chờ cùng lúc trên Vidgen (thư viện tối đa 300, dùng chung)
    items = list(want_items(src, lo, hi))
    print("tổng", len(items), "thành ngữ", flush=True)
    sent = 0
    for n, ix, it in items:
        slug = f"l{n:03d}-{ix}"
        if do_a:
            try:
                do_audio(slug, it)
            except Exception as e:
                print("audio lỗi", slug, type(e).__name__, str(e)[:80], flush=True)
        cur = state.get(slug, {})
        if do_i and not (cur.get("image") or cur.get("image_id")):  # đã gửi/đã xong thì bỏ qua ngay, không nghỉ PACE
            sent += 1
            if sent % 8 == 1:  # thu ảnh thưa (mỗi 8 lần gửi); lỗi thu ảnh (429…) chỉ bỏ qua, không chặn việc gửi
                try:
                    collect_images()
                except Exception as e:
                    print("thu ảnh lỗi (bỏ qua, lát nữa thử lại)", str(e)[:80], flush=True); time.sleep(20)
            try:
                submit_image(slug, it)
            except Exception as e:
                print("ảnh lỗi", slug, type(e).__name__, str(e)[:80], flush=True)
            time.sleep(float(os.environ.get("PACE", "0")))  # nghỉ giữa các lần gửi để khỏi bị Vidgen giới hạn tốc độ (429)
        if ix == 4:
            done_i = sum(1 for s in state.values() if s.get("image")); done_a = sum(1 for s in state.values() if s.get("audio"))
            print(f"bài {n}: ảnh {done_i} · audio {done_a}", flush=True)
    while do_i:
        try:
            if not collect_images():
                break
        except Exception as e:
            print("thu ảnh cuối lỗi, thử lại", str(e)[:80], flush=True)
        time.sleep(30)
    print("XONG", sum(1 for s in state.values() if s.get("image")), "ảnh,", sum(1 for s in state.values() if s.get("audio")), "audio")
