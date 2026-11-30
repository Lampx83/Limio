"""Sinh media (ảnh từ khoá, audio từ/ví dụ, audio hội thoại, video giải thích) cho MỘT bài của khoá Tiếng Anh 6, QUA VIDGEN.

  python3 gen_lesson_media.py --lesson 1-gs [--steps audio,image,video]

Nguồn: ../lessons/uNN-<loại>.json (Qwen soạn). Ra: out/<lesson>/…  ; trạng thái: state-<lesson>.json (chạy lại tiếp được).
Audio: giọng af_heart (nữ) / am_michael (nam) theo giới tính nhân vật; ghép các câu hội thoại bằng ffmpeg.
Ảnh: Qwen viết đề cảnh → Vidgen /images → webp → xoá khỏi thư viện Vidgen. Video: Vidgen /videos kind=explainer.
"""
import json, os, subprocess, sys, time, urllib.error
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, ROOT); sys.path.insert(0, os.path.join(ROOT, "..", "english-idioms", "qwen"))
from vidgen import call
from qwenlib import chat
import gen
from syllabus import UNITS

a = sys.argv
LES = a[a.index("--lesson") + 1]; un, kind = LES.split("-"); un = int(un)
STEPS = a[a.index("--steps") + 1].split(",") if "--steps" in a else ["audio", "image", "video"]
VER = a[a.index("--ver") + 1] if "--ver" in a else "1"
U = next(u for u in UNITS if u["n"] == un)
D = json.load(open(os.path.join(ROOT, "lessons", f"u{un:02d}-{kind}.json")))["data"]
OUT = os.path.join(HERE, "out", LES); os.makedirs(OUT, exist_ok=True)
SF = os.path.join(HERE, f"state-{LES}-{'+'.join(STEPS)}.json") if "--own-state" in a else os.path.join(HERE, f"state-{LES}.json")
st = json.load(open(SF)) if os.path.exists(SF) else {}
def save(): json.dump(st, open(SF, "w"), ensure_ascii=False, indent=1)
BUSY = ("queued", "running", "processing", "pending")
GENDER = {}
c = gen.CASTS[(un * 5 + gen.KIND_ORDER.index(kind) * 3) % len(gen.CASTS)]
GENDER[c[0]] = c[1]; GENDER[c[2]] = c[3]
VOICE = {"girl": "af_heart", "boy": "am_michael"}

# ── audio ─────────────────────────────────────────────────────────────────────
def audio_jobs():
    jobs = {}
    for i, k in enumerate(D.get("key", []), 1):
        jobs[f"w{i}"] = (k["w"], "af_heart")
        jobs[f"e{i}"] = (k["ex"][0], "af_heart")
    for i, x in enumerate(D.get("dialogue", []), 1):
        jobs[f"d{i:02d}"] = (x["en"], VOICE[GENDER.get(x["who"], "girl")])
    return jobs

def run_audio():
    jobs = audio_jobs(); s = st.setdefault("audio", {})
    for key, (text, voice) in jobs.items():
        if key in s and (s[key].get("file") or s[key].get("id")): continue
        r = call("POST", "/audio", {"text": text, "voice": voice, "speed": 0.95, "language": "en"}); s[key] = {"id": r["id"]}; save(); time.sleep(0.3)
    for _ in range(120):
        lst = call("GET", "/audio?limit=200"); items = {i["id"]: i for i in lst.get("items", [])}
        left = 0
        for key, v in s.items():
            if v.get("file"): continue
            it = items.get(v["id"])
            if not it or it["state"] in BUSY: left += 1; continue
            if it["state"] != "done": print("audio lỗi", key, it.get("error")); s[key] = {}; left += 1; continue
            wav = os.path.join(OUT, f"{key}.wav")
            open(wav, "wb").write(call("GET", f"/audio/{v['id']}/file", raw=True)); v["file"] = f"{key}.wav"; save()
        if not left: break
        time.sleep(4)
    # từ + ví dụ → một clip mp4 AAC cho mỗi từ khoá (từ, ngắt 0.6 s, câu ví dụ)
    sil = os.path.join(OUT, "sil.wav")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", "0.6", sil], check=True)
    for i in range(1, len(D.get("key", [])) + 1):
        w, e = s.get(f"w{i}", {}).get("file"), s.get(f"e{i}", {}).get("file")
        if not (w and e): continue
        lst = os.path.join(OUT, f"k{i}.txt")
        open(lst, "w").write(f"file '{os.path.join(OUT, w)}'\nfile '{sil}'\nfile '{os.path.join(OUT, e)}'\n")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-ar", "24000", "-ac", "1", "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", os.path.join(OUT, f"k{i}.mp4")], check=True)
    ds = sorted(k for k in s if k[0] == "d" and s[k].get("file"))
    if ds:
        lst = os.path.join(OUT, "list.txt")
        open(lst, "w").write("".join(f"file '{os.path.join(OUT, s[k]['file'])}'\nfile '{sil}'\n" for k in ds))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-ar", "24000", "-ac", "1", "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", os.path.join(OUT, "dialogue.mp4")], check=True)
    print("audio xong:", sum(1 for v in s.values() if v.get("file")), "/", len(jobs))

# ── ảnh ───────────────────────────────────────────────────────────────────────
STYLE = ("friendly children's textbook illustration, clean warm-brown ink outlines and soft flat watercolor colours on cream paper, "
         "cheerful simple scene, single clear subject, a few light background strokes, lots of empty cream paper, sharp focus, wide 16:9 composition")
NEG = "bokeh, depth of field, photographic blur, 3d render, glow, photo, anime, text, letters, words, numbers, caption, logo, sign, label, frame, border"

def scene_prompt(word, vi, sent):
    q = f"""Write ONE image prompt (English, 25-40 words) for a simple textbook illustration of the English word "{word}" ({vi}); example sentence: "{sent}".
Show one clear, easy-to-recognise scene with a single main subject (object, place or a child using it), friendly cheerful mood, uncluttered.
Rules: no text, letters, numbers, signs or speech bubbles; no brand names; children are ordinary Vietnamese schoolchildren in school uniform when a person appears.
Output only the prompt text, no quotes."""
    return chat(q, temperature=0.6, max_tokens=300).strip().strip('"').splitlines()[0].strip()

def run_image():
    s = st.setdefault("image", {}); vm = {w: vi for w, pos, ipa, vi in U["vocab"]}
    for i, k in enumerate(D.get("key", []), 1):
        e = s.setdefault(str(i), {})
        if e.get("file") or e.get("id"): continue
        e["scene"] = e.get("scene") or scene_prompt(k["w"], vm[k["w"]], k["ex"][0])
        r = call("POST", "/images", {"prompt": f"{e['scene']}, {STYLE}", "ratio": "16:9", "count": 1, "quality": "max", "negative_prompt": NEG})
        e["id"] = r["ids"][0]; save(); print("gửi ảnh", i, k["w"], flush=True)
    for _ in range(400):
        lst = call("GET", "/images"); by = {x["id"]: x for x in lst.get("items", [])}; left = 0
        for i, e in s.items():
            if e.get("file"): continue
            it = by.get(e["id"])
            if not it or it["state"] in BUSY: left += 1; continue
            if it["state"] not in ("done", "ready", "succeeded", "completed"): print("ảnh lỗi", i, it.get("error", it["state"])); e.pop("id"); left += 1; continue
            png = os.path.join(OUT, f"img{i}.png"); open(png, "wb").write(call("GET", f"/images/{e['id']}/file", raw=True))
            subprocess.run(["cwebp", "-quiet", "-q", "82", "-resize", "1280", "0", png, "-o", os.path.join(OUT, f"img{i}.webp")], check=True); os.remove(png)
            e["file"] = f"img{i}.webp"; save(); print("ảnh xong", i, flush=True)
            try: call("DELETE", f"/images/{e['id']}")
            except Exception: pass
        if not left: break
        time.sleep(30)

# ── video ─────────────────────────────────────────────────────────────────────
def run_video():
    s = st.setdefault("video", {})
    if not s.get("id"):
        src = [f"Unit {un}: {U['en']} — {U['vi']}. Bài: Mở đầu — hội thoại và từ khoá.", ""]
        src += [f"{x['who']}: {x['en']} ({x['vi']})" for x in D["dialogue"]]
        src += [""] + [f"- {k['w']}: {k['ex'][0]} — {k['ex'][1]}" for k in D["key"]]
        body = {"kind": "explainer", "name": f"Tiếng Anh 6 - Unit {un} Mở đầu", "brief": f"Giới thiệu hội thoại và 6 từ khoá của Unit {un} ({U['vi']}) cho học sinh lớp 6 tự học tiếng Anh: " + ", ".join(k["w"] for k in D["key"]),
                "source": "\n".join(src), "format": "long", "layout": "long", "quality": "1080", "lang": "vi", "voice": "neu", "seconds": 60,
                "look": "motion", "style": "kids", "cinema": "clean", "external_id": f"tieng-anh-6-u{un:02d}-{kind}-v{VER}"}
        r = call("POST", "/videos", body); s["id"] = r.get("id") or (r.get("video") or {}).get("id"); save(); print("gửi video", s["id"], flush=True)
    for _ in range(240):
        v = {x["id"]: x for x in call("GET", "/videos?limit=500").get("videos", [])}.get(s["id"])
        if v and v["status"] == "done":
            open(os.path.join(OUT, "video.mp4"), "wb").write(call("GET", f"/videos/{s['id']}/video", raw=True)); s["file"] = "video.mp4"; save(); print("video xong"); return
        if v and v["status"] in ("failed", "error"): print("video lỗi", v.get("error")); return
        time.sleep(30)

if __name__ == "__main__":
    for step in STEPS:
        {"audio": run_audio, "image": run_image, "video": run_video}[step]()
