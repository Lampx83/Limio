"""Chân dung, khung hình đầu và clip LTX có thoại, xếp qua hàng đợi chung của Vidgen (/jobs) rồi mới chạy trên 232.

  python3 worker.py cast                    # chân dung dàn nhân vật
  python3 worker.py frames [mã thành ngữ …]  # khung đầu mỗi cảnh (giữ mặt theo chân dung)
  python3 worker.py clips  [mã thành ngữ …]  # clip từ khung đầu
Mỗi mục là một việc `idiom-film` (thấy và kéo thả được ở trang Hàng đợi). Tiến trình này vừa tạo việc vừa làm thợ: xin việc theo thứ tự
Vidgen giao, đưa vào dịch vụ vidgen-genai trên 232 (nó giữ GPU.lock và chờ đúng chế độ ComfyUI), báo nhịp tim, tải kết quả về.
Làm lại một mục: RETAKE="A1:12,f-C2:13" (hạt giống mới).
Chạy ngay trên 232 (không phụ thuộc máy phát triển): GENAI_LOCAL=1 FILM_OUT=~/idiom-film/out, chép film/ và media/vidgen.py sang.
"""
import base64, json, os, signal, subprocess, sys, time, urllib.error
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "media")); sys.path.insert(0, HERE)
from vidgen import call
from samples import CAST, STYLE, IDIOMS
from options import OPTIONS, REAL, NEG, NEG_TOON
from films import FILMS
from series_cast import BY_KEY, KEEP_ONLY
from lessons import LESSON_FILMS, FRAMES, split
from sets import SETS, LOOK as SET_LOOK, NEG as SET_NEG

OUT = os.environ.get("FILM_OUT", "/Users/mac/Documents/Code/Limio/idiom-film-mau")
ST = os.path.join(OUT, "film.json")
st = json.load(open(ST)) if os.path.exists(ST) else {}
RETAKE = dict((a, int(b)) for a, b in (x.split(":") for x in os.environ.get("RETAKE", "").split(",") if x))
KIND, WORKER = "idiom-film", "limio-idiom-film"
SAME = {
    "11": ("stylised caricature 3d animation with exaggerated tall thin proportions, long expressive noses, painterly warm light",
           "a very tall thin old grandfather with a huge curly grey moustache, a flat brown tweed cap and a forest green jumper", "his tiny granddaughter with a curly dark blonde bob, a green headband, a red and white striped top and brown corduroy dungarees"),
    "13": ("very simple rounded preschool 2d animation, flat pastel colours, thick soft outlines, everything round",
           "a very round plump old grandfather fox with cream cheeks, round spectacles, a flat brown tweed cap and a forest green jumper, with tiny short legs", "his tiny round granddaughter fox with a green headband, a red and white striped top and brown dungarees"),
    "17": ("hand knitted wool puppet theatre, visible stitches, flat wooden button eyes, stitched yarn mouths, real miniature set with soft felt grass",
           "a hand knitted grandfather puppet with a grey yarn beard, a flat patchwork tweed cap and a forest green knitted jumper", "a small knitted granddaughter puppet with curly caramel yarn hair, a green headband, a red and white striped top and brown felt dungarees"),
}
HOLD_MAX = 900                    # giây một việc được đứng chờ máy sinh đổi chế độ khi đang giữ lượt GPU; quá thì trả lượt cho người khác


def rotate(on):
    """Vào hoặc rời vòng xoay GPU của Vidgen (gputurn.py). Trong lượt của mình, Vidgen ngừng cấp ảnh mới nên máy sinh rảnh và tự đổi
    sang chế độ video; không đăng ký thì clip đứng chờ mãi khi hàng ảnh không lúc nào cạn."""
    try: call("POST", "/jobs/ping", {"worker": WORKER, "rotate": on, "ready": True})
    except Exception as e: print("không đổi được vòng xoay:", e, flush=True)


def save():
    with open(ST + ".tmp", "w") as f: json.dump(st, f, indent=1)
    os.replace(ST + ".tmp", ST)


def prompt_for(s):
    who = s["who"][0]
    look, voice = CAST[who]
    subject = "the cat" if who == "mochi" else ("the man" if who in ("tom", "minh") else "the woman")
    p = f"Live-action comedy sitcom shot, static camera, sharp focus, bright daylight. {look}. {s['action']}"
    if s["en"]:
        p += f'. Voice of {voice}. The line spoken aloud, word for word: "{s["en"]}" Clear dialogue, lips in sync, expressive comic acting.'
    else:
        p += ". Lively natural sound, comic timing."
    return p + f" {subject.capitalize()} stays fully inside the frame."


def genai(req):
    cmd = "docker exec -i vidgen-genai python3 -m vidgen.genai.stdio"
    via = cmd.split() if os.environ.get("GENAI_LOCAL") else ["ssh", "-o", "ConnectTimeout=20", "232", cmd]
    r = subprocess.run(via, input=json.dumps(req) + "\n", capture_output=True, text=True, timeout=600)
    lines = r.stdout.strip().splitlines()
    if not lines: raise RuntimeError("ssh 232: " + r.stderr.strip()[-200:])
    res = json.loads(lines[-1])
    if not res.get("ok"): raise RuntimeError(f"genai {res.get('code')}: {res.get('error')}")
    return res


def beat(job, progress, note):
    try: call("POST", f"/jobs/{job}/heartbeat", {"worker": WORKER, "progress": progress, "note": note[:120]})
    except urllib.error.HTTPError as e:
        if e.code == 409: raise RuntimeError("việc bị huỷ trên trang Hàng đợi")
        print("nhịp tim lỗi", e.code, flush=True)
    except OSError as e: print("nhịp tim lỗi mạng", e, flush=True)


def b64(path):
    return base64.b64encode(open(path, "rb").read()).decode()


def path_of(key):
    if key.startswith("bai"):                                      # Video nhà Rosie theo bài (lessons.py)
        return os.path.join(OUT, "clips", key + ".mp4") if split(key)[1][0] == "c" else os.path.join(OUT, "khung-bai", key + ".png")
    if key.startswith("nv_"): return os.path.join(OUT, "bo-nhan-vat", key[3:] + ".png")
    if key.startswith("set_"): return os.path.join(OUT, "tranh-nen", key[4:] + ".png")
    if key.startswith("ss_"): return os.path.join(OUT, "so-phong-cach", key[3:] + ".png")
    if key.startswith("opt"):
        if key[6] == "c": return os.path.join(OUT, "clips", key + ".mp4")   # opt01-c1
        return os.path.join(OUT, "phuong-an", key + ".png")                 # opt01-den | -F | -T | -P
    if key.startswith("cast-"): return os.path.join(OUT, "frames", key + ".png")
    if key.startswith("f-"): return os.path.join(OUT, "frames", key[2:] + ".png")
    return os.path.join(OUT, "clips", key + ".mp4")


def media_of(key):
    """Loại tệp việc này sẽ sinh ra; khai cho Vidgen (trường `media` của /jobs) để trang Hàng đợi xếp đúng tab Ảnh hay Video."""
    return "video" if path_of(key).endswith(".mp4") else "image"


def needs(key):
    """Khung phải có trước thì mới sinh được mục này (khung sửa dựa trên khung trước, clip dựa trên khung đầu cảnh)."""
    if key.startswith("bai"):
        film, part = split(key)
        if part[0] == "c": return f"{film}-{FRAMES[int(part[1:]) - 1]}"
        shot = LESSON_FILMS[film]["shots"][FRAMES.index(part)]
        deps = ([f"{film}-{shot['ref']}"] if shot["ref"] else []) + ["nv_" + w for w in shot["who"]]    # cả chân dung nhân vật phải có
        return next((d for d in deps if not os.path.exists(path_of(d))), None)
    if not key.startswith("opt") or key[6:] == "den": return None
    n, part = int(key[3:5]), key[6:]
    if part[0] == "c" and part[1:].isdigit(): return f"opt{n:02d}-{FILMS[n][int(part[1:]) - 1]['frame']}"
    return f"opt{n:02d}-{next(c for c in FILMS[n] if c['frame'] == part)['ref']}"


def lesson_body(key, seed):
    film, part = split(key); o = OPTIONS[20]
    shots = LESSON_FILMS[film]["shots"]
    if part[0] == "c":
        i = int(part[1:]) - 1; c = shots[i]
        p = (f"Animated feature film shot, {o['style_en']}, smooth expressive animation. "
             f'The shot opens quietly, about three seconds with nobody speaking: {c["before"]}. '
             # lời thoại không để trong ngoặc kép: có ngoặc kép thì LTX vẽ luôn câu đó (sai chính tả) vào hình
             # không đặt lời dặn kiểu «Clear dialogue» ngay sau câu thoại: LTX đọc luôn chữ «Clear» (5/16 clip bài 1, 04/12)
             f'Natural acting, lips in sync. Only after that pause comes the voice of {c["voice"]}, saying aloud in English, just once and exactly, the words: {c["en"]} '
             f'After that nobody speaks again, and for the last two or three seconds {c["after"]}. The picture stays pure clean film footage from the first frame to the last.')
        return {"kind": "clip", "size": "16:9", "seconds": c["sec"], "seed": seed, "image": b64(path_of(f"{film}-{FRAMES[i]}")), "prompt": p}
    c = shots[FRAMES.index(part)]
    refs = ([path_of(f"{film}-{c['ref']}")] if c["ref"] else []) + [path_of("nv_" + w) for w in c["who"]]
    refs = refs[:3]
    keep = ("Keep the same characters, faces, hair, fur, clothes and art style as in the reference pictures" +
            (", keep the same place as in the first reference picture" if c["ref"] else ", and replace the plain studio backdrop with the new place"))
    body = {"kind": "ref", "size": "16:9", "seed": seed, "image": b64(refs[0]),
            "prompt": f"Animated feature film frame, widescreen cinematic composition, crisp sharp detail, strong readable character silhouettes, {o['style_en']}. {keep}. New scene: {c['img']}."}
    if refs[1:]: body["images"] = [b64(r) for r in refs[1:]]
    if os.environ.get("LESSON_QUALITY") == "high": body.update(quality="high", negative_prompt=NEG_TOON)   # "high" mất ~11 phút một khung
    return body


def body_for(key, shots):
    seed = RETAKE.get(key, 11)
    if key.startswith("bai"): return lesson_body(key, seed)
    if key.startswith("set_"):                                    # tranh nền khuôn video (sets.py); hạt giống nằm trong khoá
        name, n = key[4:].rsplit("-", 1)
        return {"kind": "image", "size": "16:9", "seed": int(n), "quality": "high", "negative_prompt": SET_NEG, "prompt": f"{SET_LOOK}. {SETS[name]}"}
    if key.startswith("ss_"):                                     # cùng một cảnh ông và Rosie vẽ theo từng phong cách thầy rút gọn (11, 13, 17)
        look, gpa, kid = SAME[key[3:]]
        return {"kind": "image", "size": "16:9", "seed": seed, "quality": "high", "negative_prompt": NEG_TOON,
                "prompt": f"Animation still, widescreen, {look}. In a sunny English cottage garden {gpa} stands soaking wet while one small grey rain cloud pours only on him; {kid} stands completely dry beside him and looks up in surprise."}
    if key.startswith("nv_"):                                     # chân dung dàn nhân vật của cả bộ phim, phong cách phương án 21
        c = BY_KEY[key]; o = OPTIONS[20]
        style = f"Animated feature film frame, widescreen cinematic composition, crisp sharp detail, strong readable character silhouettes, {o['style_en']}."
        shot = "Character portrait, one character alone, centred, shown from head to knees, friendly characteristic pose, facing the camera, plain soft warm studio backdrop, clear sky indoors, no cloud, no rain"
        if c["ref"]:
            return {"kind": "edit", "size": "16:9", "seed": seed, "quality": "high", "negative_prompt": NEG_TOON, "image": b64(path_of(c["ref"])), "prompt": KEEP_ONLY[c["id"]]}
        body = {"kind": "image", "size": "16:9", "seed": seed, "prompt": f"{style} {shot}: {c['look']}."}
        if o.get("quality"): body.update(quality=o["quality"], negative_prompt=NEG_TOON)
        return body
    if key.startswith("opt"):
        n, part = int(key[3:5]), key[6:]; o = OPTIONS[n - 1]; real = o["kind"] == "real"
        if part[0] == "c" and part[1:].isdigit():
            c = FILMS[n][int(part[1:]) - 1]
            p = (f"Cinematic live-action film shot, real people with real skin texture. {o.get('look', '')} " if real
                 else f"Animated feature film shot, {o['style_en']}, smooth expressive animation. ")
            if c["en"]:   # nhịp: im lặng dựng bối cảnh → một câu thoại → khoảng phản ứng (thầy, 03/12/2026)
                p += (f'The shot opens quietly, about three seconds with nobody speaking: {c.get("before") or c["action"]}. '
                      f'Only after that pause comes the voice of {c["voice"]}. The line spoken aloud once, word for word: "{c["en"]}" Clear dialogue, lips in sync, natural acting. '
                      f'After the line nobody speaks again, and for the last two or three seconds {c.get("after") or "the characters react silently as the scene keeps moving"}.')
            else:
                p += c["action"] + ". Rich natural sound."
            sec = max(c["sec"], 8) if c["en"] else c["sec"]
            return {"kind": "clip", "size": "16:9", "seconds": sec, "seed": seed, "image": b64(path_of(f"opt{n:02d}-{c['frame']}")), "prompt": p}
        if part == "den":
            text, ref = o["img_den"], None
        else:
            c = next(c for c in FILMS[n] if c["frame"] == part); text, ref = c["img"], c["ref"]
        style = f"{REAL} {o.get('look', '')}" if real else f"Animated feature film frame, widescreen cinematic composition, crisp sharp detail, strong readable character silhouettes, {o['style_en']}."
        if ref:
            body = {"kind": "ref" if part in ("T", "P") else "edit", "size": "16:9", "seed": seed, "image": b64(path_of(f"opt{n:02d}-{ref}")),   # T, P đổi cảnh nhiều: "edit" bắt giữ nguyên nên ra lại khung cũ
                    "prompt": f"{style} Keep the same characters, faces, hair, fur and art style as in the reference picture, and show a new scene: {text}."}
        else:
            body = {"kind": "image", "size": "16:9", "seed": seed, "prompt": f"{style} Scene: {text}."}
        if real: body.update(quality="high", negative_prompt=NEG)
        elif o.get("quality"): body.update(quality=o["quality"], negative_prompt=NEG_TOON)
        return body
    if key.startswith("cast-"):
        look = CAST[key[5:]][0]
        return {"kind": "image", "size": "9:16", "seed": seed, "prompt": f"{STYLE} Character portrait of {look}, friendly expression, facing the camera, plain bright pastel wall behind."}
    if key.startswith("f-"):
        s = shots[key[2:]]; who = s["who"][0]
        scene = s["frame"].format(**{k: v[0] for k, v in CAST.items()})
        keep = "the same cat" if who == "mochi" else "the same person with the same face, hair and clothes"
        return {"kind": "edit", "size": "9:16", "seed": seed, "image": b64(path_of("cast-" + who)),
                "prompt": f"{STYLE} Show {keep} as in the reference picture in a new scene: {scene}."}
    s = shots[key]
    return {"kind": "clip", "size": "9:16", "seconds": s["sec"], "seed": seed, "image": b64(path_of("f-" + key)), "prompt": prompt_for(s)}


def run(job, key, shots):
    t0 = time.time()
    g = genai({"op": "submit", "body": body_for(key, shots)})["view"]
    waited, held = None, True
    while g["state"] not in ("xong", "loi"):
        if g["state"] == "chay": waited = None
        elif waited is None: waited = time.time()
        elif held and time.time() - waited > HOLD_MAX:
            rotate(False); held = False; print("chờ quá lâu, trả lượt GPU:", key, g.get("note"), flush=True)
        time.sleep(25 if (key[:1].isupper() or "-c" in key) else 12)
        beat(job, 0.5 if g["state"] == "chay" else 0.1, g.get("note") or g["state"])
        g = genai({"op": "status", "id": g["id"]})["view"]
    if g["state"] == "loi": raise RuntimeError(g.get("error") or "lỗi sinh")
    data = base64.b64decode(genai({"op": "file", "id": g["id"]})["b64"])
    p = path_of(key)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p + ".part", "wb").write(data); os.replace(p + ".part", p)
    return p, time.time() - t0


def main():
    stage, names = sys.argv[1], sys.argv[2:] or list(IDIOMS)
    shots = {s["id"]: s for n in IDIOMS for s in IDIOMS[n]["shots"]}
    ids = [s["id"] for n in names for s in IDIOMS.get(n, {"shots": []})["shots"]]
    casts = ["cast-" + c for c in CAST]
    if stage == "cast": keys = casts
    elif stage == "frames": keys = casts + ["f-" + i for i in ids]  # chân dung còn thiếu đứng trước khung hình
    elif stage == "keys": keys = names                              # đúng danh sách, theo thứ tự (vd. A1 A2 f-D1)
    elif stage == "film-frames":
        full = [n for n in FILMS if len(FILMS[n]) == 4]
        first = [f"opt{n:02d}-den" for n in FILMS] + [f"opt{n:02d}-F" for n in FILMS if n not in full]   # đủ bảng chọn trước
        keys = first + [f"opt{n:02d}-{FILMS[n][i]['frame']}" for i in (1, 2, 3) for n in full]   # theo lớp: mọi khung mẫu có trước khung sửa
    elif stage == "film-clips": keys = [f"opt{n:02d}-c{i + 1}" for n in ([int(x) for x in names] if sys.argv[2:] else [m for m in FILMS if len(FILMS[m]) == 4]) for i in range(4)]
    else: keys = ids
    todo = [k for k in keys if k in RETAKE or not st.get(k, {}).get("file")]
    for k in todo:
        if k in RETAKE: st.pop(k, None)
    new = [k for k in todo if not st.get(k, {}).get("job")]
    if new:
        r = call("POST", "/jobs", {"jobs": [{"kind": KIND, "label": f"Idioms phim mẫu · {k}", "group": "idiom-film-mau", "group_label": "English Idioms: phim mẫu",
                                              "media": media_of(k), "params": {"key": k}, "est_seconds": 200 if (k[:1].isupper() or "-c" in k) else 80, "gpu_plan": "share",
                                              "dedupe_key": f"idiom-film:v5:{k}:{RETAKE.get(k, 11)}"} for k in new]})
        got = r.get("jobs") or [r.get("job") or r]
        for k, j in zip(new, got):
            st[k] = {"job": (j.get("job") or j)["id"]}
        save(); print("đã xếp", len(new), "việc", flush=True)
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(1))
    try:
        serve(stage, todo, shots)
    finally:
        rotate(False)
    print("XONG", stage, sum(1 for k in keys if st.get(k, {}).get("file")), "/", len(keys))


def serve(stage, todo, shots):
    while True:
        pending = [k for k in todo if not st.get(k, {}).get("file") and not st.get(k, {}).get("err")]
        if not pending: break
        # Chỉ vào vòng xoay khi việc kế tiếp là clip. Vòng xoay khiến Vidgen ngừng cấp ảnh và máy sinh ở chế độ video, nên giữ nó
        # trong lúc chờ khung hình thì khung đứng mãi (sáng 04/12: 20 phút không vẽ được ảnh nào).
        rotate(path_of(pending[0]).endswith(".mp4"))
        try: c = call("POST", "/jobs/claim", {"worker": WORKER, "kinds": [KIND]})
        except OSError as e:                                     # mạng chập chờn (gồm HTTPError): đợi rồi xin lại, đừng chết
            print("xin việc lỗi, thử lại:", e, flush=True); time.sleep(60); continue
        j = c.get("job")
        if not j:
            print("chưa có việc:", c.get("reason"), flush=True); time.sleep(45); continue
        key = (j.get("params") or {}).get("key")
        if not key or " " in key:
            call("POST", f"/jobs/{j['id']}/fail", {"worker": WORKER, "error": "thiếu hoặc sai params.key", "retry": False}); continue
        if stage == "keys" and key not in todo:                      # chỉ làm đúng danh sách: video chờ thầy duyệt khung, khung khác chờ ảnh bài học xong
            call("POST", f"/jobs/{j['id']}/release", {"worker": WORKER, "note": "đang tạm nhường GPU cho ảnh bài học"}); time.sleep(60); continue
        dep = needs(key)
        if dep and not os.path.exists(path_of(dep)):
            call("POST", f"/jobs/{j['id']}/release", {"worker": WORKER, "note": f"chờ khung {dep}"}); print("chờ khung", dep, "cho", key, flush=True); time.sleep(60); continue
        try:
            p, dt = run(j["id"], key, shots)
            st[key] = {"job": j["id"], "file": p}; save(); print("xong", key, f"{dt:.0f}s", flush=True)
            for attempt in range(5):                             # tệp đã có; báo xong lỗi mạng thì thử lại, không sinh lại
                try: call("POST", f"/jobs/{j['id']}/done", {"worker": WORKER, "gpu_seconds": int(dt), "result": {"key": key}}); break
                except OSError as e: print("báo xong lỗi:", e, flush=True); time.sleep(30)
        except Exception as e:
            msg = f"{type(e).__name__}: {e}"[:300]
            print("lỗi", key, msg, flush=True)
            if "Không gọi được ComfyUI" in msg or "ssh 232" in msg:      # máy sinh đang khởi động lại để đổi chế độ, không phải lỗi của việc
                try: call("POST", f"/jobs/{j['id']}/release", {"worker": WORKER, "note": "chờ máy sinh sẵn sàng"})
                except Exception as e2: print("trả việc không được", e2, flush=True)
                time.sleep(45); continue
            n = st.get(key, {}).get("tries", 0) + 1
            try: call("POST", f"/jobs/{j['id']}/fail", {"worker": WORKER, "error": msg, "retry": n < 3})
            except Exception as e2: print("báo lỗi không được", e2, flush=True)
            st[key] = {"job": j["id"], "tries": n, **({"err": msg} if n >= 3 else {})}; save(); time.sleep(30)


if __name__ == "__main__":
    main()
