"""Phim Vietnamese Idioms: khung đầu Full HD cho từng cảnh rồi clip LTX có thoại tiếng Việt, theo khuôn english-idioms/film/worker.py.

  python3 vi_film.py cast   [id nhân vật …]     # chân dung dọc Full HD (hd-dọc), ghi vào $FILM_OUT/nhan-vat/<id>.png
  python3 vi_film.py frames [số thành ngữ …]   # khung đầu 4 cảnh mỗi phim (giữ mặt theo chân dung), khổ hd 1920×1088
  python3 vi_film.py clips  [số thành ngữ …]   # ĐÃ TẮT: thầy 07/12 không dùng LTX GPU cho bản Việt (đặt VI_LTX=1 mới chạy)
  python3 vi_film.py prompt <khoá>             # in lời nhắc, không sinh (vd. v01-k1, v01-c1)

Luật (docs/hoc-lieu/idioms-quy-dinh-chung.md): cảnh 1 và 2 cùng cặp nhân vật (kiểm ở phim_book1.py); một bộ đồ và một kiểu tóc
cho cả Book (look trong ../nhan-vat.json, tóc theo ../toc.json); không chữ trong hình; lời thoại không để trong ngoặc kép.
Tranh trang sách = khung cảnh 1 (thầy chốt 07/12/2026), nên khung là sản phẩm chính, clip làm sau.
Mỗi mục là một việc `vi-idiom-film` trên hàng đợi Vidgen (/jobs), rồi mới vào dịch vụ vidgen-genai trên 232 (GPU.lock, đổi chế độ).
Chạy trên 232: GENAI_LOCAL=1 FILM_OUT=~/vi-film/out python3 vi_film.py frames 1; chân dung ở $FILM_OUT/nhan-vat/<id>.png.
"""
import base64, json, os, re, subprocess, sys, time, urllib.error
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
sys.path.insert(0, os.path.join(HERE, "..", "media"))
from vidgen import call
from toi_luot import toi_luot
from vi_soat import problems_of
import ship
from jobmeta import meta

OUT = os.path.expanduser(os.environ.get("FILM_OUT", "~/vi-film/out"))
ST = os.path.join(OUT, "film.json")
BOOK = int(os.environ.get("BOOK", "1"))
FRAME_SIZE = os.environ.get("FRAME_SIZE", "hd")    # Full HD (thầy 07/12); "16:9" là 1664×928
CLIP_SIZE = os.environ.get("CLIP_SIZE", "hd")
SEED = int(os.environ.get("SEED", "71"))
KIND, WORKER = "vi-idiom-film", "limio-vi-idiom-film"
FILMS = json.load(open(os.path.join(HERE, f"phim-book{BOOK}.json")))
CAST = {c["id"]: c for c in json.load(open(os.path.join(ROOT, "nhan-vat.json")))["nhan_vat"]}
TOC = json.load(open(os.path.join(ROOT, "toc.json")))
# Nhãn ngắn trong lời nhắc khung: mặt, tóc, quần áo đã có ở ảnh chân dung tham chiếu; chép đủ look làm lời nhắc 2000–2800 ký tự, genai chỉ nhận 1500 (07/12)
TAG = {"bong": "side braid, thin lemon-yellow sweater, grey trousers", "bach": "silver hair, moustache, glasses, blue-grey waistcoat, checked scarf",
       "ut": "undercut hair, navy hoodie, headphones round his neck", "quan": "buzz cut, indigo T-shirt, cream apron",
       "thao": "low ponytail, round glasses, moss-green jacket", "tam": "permed reddish-brown hair, flower-print cardigan, purple shawl",
       "tu": "short curly grey hair, padded dark-green jacket, checked scarf", "com": "small fluffy cream-and-tan dog, one floppy ear, pale green bandana"}
WHO = {"bong": "the teenage girl", "bach": "the old man", "ut": "the young man", "quan": "the father", "thao": "the mother",
       "tam": "the neighbour woman", "tu": "the grandmother", "com": "the dog"}
# Hà Nội mùa đông lạnh, xám, mưa phùn nhưng không có tuyết (08-trang-phuc-theo-mua-va-su-kien.md); khung đầu thử 07/12 ra tuyết và mái chùa kiểu nước khác
SETTING = ("a real Vietnamese family home in Hanoi in winter: a simple kitchen with a tabletop gas stove, a rice cooker, a tiled wall, plastic stools, "
           "a wooden table; the window shows a narrow alley of tall thin pale-yellow tube houses with balconies, green shutters and motorbikes; "
           "grey misty sky, no snow, no pagoda roofs")
# 08/12: cảnh ngoài ngõ (v13, v14…) bị ép vào bếp nên máy vẽ người trong bếp rồi vẽ thêm lần nữa ngoài cửa sổ
SETTING_OUT = ("outdoors in Hanoi in winter, near tall thin pale-yellow tube houses with balconies, green shutters, open doorways "
               "and parked motorbikes; grey misty sky, no snow, no pagoda roofs")
OUTDOOR = re.compile(r"\b(alley|street|market|stall|garden|moonlit|gate|tree|doorway|platform|station|well)\b")
EXTRA = re.compile(r"\b(seller|vendor|customer|boy|child|children|stranger|guest|someone|classmates|friends)\b")   # 08/12: người không tên có trong kịch bản (v20-k4, v23-k1)
CROWD = re.compile(r"\b(everyone|whole table|family and neighbours|crowd|busy)\b")     # cảnh cố ý có thêm người: không đếm, không dặn «nobody else»
LYING = re.compile(r"\b(lies|lying|asleep|sleeping|hammock|sofa)\b")
STYLE = ("stylized 3D animated family-film look, soft rounded character design, expressive large eyes, smooth skin shading, "
         "warm cinematic lighting, rich but gentle colours, crisp sharp detail")
st = json.load(open(ST)) if os.path.exists(ST) else {}


MAX_PROMPT = 1500                                   # giới hạn mô tả của genai
SOAT_STEP, SOAT_TRIES = 10, 3                       # khung/clip có chữ vẽ vào hình hoặc thừa tay chân: đổi hạt giống +10, tối đa 3 lượt rồi để người xem


def seed_of(key):
    return st.get(key, {}).get("seed_next", SEED)


def save():
    os.makedirs(OUT, exist_ok=True)
    with open(ST + ".tmp", "w") as f: json.dump(st, f, ensure_ascii=False, indent=1)
    os.replace(ST + ".tmp", ST)


MAT = json.load(open(os.path.join(ROOT, "nhan-vat.json")))["mat_viet"]    # nét người Việt (thầy 07/12: khung thử ra giống người Trung Quốc)
NEG = ("Chinese style, Japanese style, Korean style, pagoda roof, temple roof, snow, snowflakes, yellowish skin, tanned skin, flat nose, western kitchen range, "
       "text, letters, watermark, tongue out, blurry, bokeh, "
       "extra arms, extra hands, extra fingers, extra limbs, deformed hands, fused fingers, duplicated body parts")   # thầy 07/12: clip English "bị 4 tay"
BODY_OK = "Every person has exactly two arms, two hands with five fingers each and two legs."
CLONES = ", twins, clone, duplicate person, the same person twice"                  # 08/12: máy fast vẽ một nhân vật 2–3 lần


def neg_for(key):
    """Đề âm cho khung (chỉ có tác dụng từ quality medium): thêm chặn nhân bản người; cảnh không đông thì chặn cả người lạ."""
    h = shot(key)[2]["hinh"]; crowd = CROWD.search(h) or EXTRA.search(h)
    return NEG + CLONES + ("" if crowd else ", extra people, bystanders")


def once_line(c):
    """Mỗi nhân vật chỉ một lần; cảnh không đông thì không ai khác; người nằm/ngủ vẽ một lần ở dáng nằm (không thêm bản đứng theo ảnh mẫu)."""
    s = "Each of them appears only once in the picture"
    if not CROWD.search(c["hinh"]) and not EXTRA.search(c["hinh"]): s += ", and nobody else is in it, not even outside the window"
    s += "."
    if LYING.search(c["hinh"]): s += " Anyone asleep is drawn once, lying down, not also standing."
    if len(c["ai"]) == 1 and not CROWD.search(c["hinh"]) and not EXTRA.search(c["hinh"]):           # 08/12: cảnh một người ra 2–3 bản sao cả ở medium; khung cận không còn chỗ
        s += f" Medium close-up of one single {WHO[c['ai'][0]].removeprefix('the ')}, filling most of the frame."
    return s


def look(w):
    lk = CAST[w]["look"] + ("" if w == "com" else ", " + MAT)
    return lk.replace(TOC["goc"], TOC["kieu"][TOC["bong_theo_book"][str(BOOK)]]) if w == "bong" else lk


def path_of(key):
    if key.startswith("nv_"): return os.path.join(OUT, "nhan-vat", key[3:] + ".png")
    if key.startswith("cast-"): return os.path.join(OUT, "nhan-vat", key[5:] + ".png")     # chân dung sinh mới ghi đè đúng chỗ khung dùng
    n, part = key[1:3], key[4:]
    return os.path.join(OUT, "clips" if part[0] == "c" else "khung", key + (".mp4" if part[0] == "c" else ".png"))


def cast_body(w):
    """Chân dung dọc Full HD (hd-dọc 1088×1920, thầy 07/12: chân dung phân giải cao hơn), quality high để dùng đề âm."""
    return {"kind": "image", "size": "hd-dọc", "seed": SEED, "quality": "high", "negative_prompt": NEG,
            "prompt": f"{STYLE}. Full-body character portrait of {look(w)}, a pleasant natural expression with the mouth closed, standing relaxed and "
                      f"facing the camera, plain soft light-grey studio background with empty space around. No text."}


def shot(key):
    n, i = str(int(key[1:3])), int(key[5:]) - 1
    return n, i, FILMS[n][i]


def expect_of(key):
    """(số người, số chó) phải thấy trong khung theo kịch bản; None cho clip và chân dung."""
    if key.startswith("cast-") or key[4:5] != "k": return None
    c = shot(key)[2]; ai = c["ai"]
    people = None if CROWD.search(c["hinh"]) or EXTRA.search(c["hinh"]) else sum(w != "com" for w in ai)       # cảnh đông: chỉ bắt vẽ trùng, không đếm người
    return people, int("com" in ai)


def needs(key):
    if key.startswith("cast-"): return []
    n, i, c = shot(key)
    if key[4] == "c": return [f"v{int(n):02d}-k{i + 1}"]
    # 07/12: đưa khung cảnh 1 làm ảnh tham chiếu thì khung cảnh 2 ra gần y hệt (cùng dáng, hình gắt); cùng phòng nhờ lời tả SETTING
    deps = ["nv_" + w for w in c["ai"]]
    return deps


def body_for(key):
    if key.startswith("cast-"): return cast_body(key[5:])
    n, i, c = shot(key)
    if key[4] == "c":     # clip: lời không trong ngoặc kép (LTX vẽ chữ), không để lời dặn ngay sau câu thoại (LTX đọc luôn)
        voice = CAST[c["noi"]].get("giong") or CAST[c["noi"]].get("voice") or WHO[c["noi"]]
        loi = re.sub(r"[!?]+", ".", c["loi"]).strip()
        p = (f"Animated feature film shot, {STYLE}, smooth expressive animation. The shot opens quietly, about two seconds with nobody speaking: {c['hinh']}. "
             f"Natural acting, lips in sync. {BODY_OK} Only after that pause comes the voice of {WHO[c['noi']]}, {voice}, saying aloud in Vietnamese, just once and exactly, the words: {loi} "
             f"After that nobody speaks again, and for the last second everyone simply keeps still and smiles. The picture stays pure clean film footage from the first frame to the last, "
             f"with no subtitles, no captions and no words or letters drawn on the screen: the line is only heard, never written.")
        # thầy 07/12: LTX không được vẽ phụ đề (clip English ra phụ đề sai chính tả); genai không nhận đề âm cho clip nên soát sau (vi_soat.py)
        return {"kind": "clip", "size": CLIP_SIZE, "seconds": 8, "seed": seed_of(key), "image": b64(path_of(needs(key)[0])), "prompt": p}
    deps = needs(key)                     # chân dung đứng trước, khung cảnh 1 (nếu có) đứng cuối: để khung trước làm ảnh đầu thì máy chép y nguyên
    deps = deps[:3]                                   # genai nhận tối đa 3 ảnh tham chiếu
    refs = [path_of(d) for d in deps]
    people = ", ".join(f"{WHO[w]} ({TAG[w]})" for w in c["ai"])
    keep = "Keep every face, hairstyle, outfit and the art style exactly as in the reference pictures; replace the plain studio backdrop with the new place"
    body = {"kind": "ref", "size": FRAME_SIZE, "seed": seed_of(key), "image": b64(refs[0]), "quality": "high", "negative_prompt": NEG,
            "prompt": f"Animated film frame, widescreen, {STYLE}. {keep}. "
                      f"New scene, {SETTING_OUT if OUTDOOR.search(c['hinh']) else SETTING}: {c['hinh']}. "
                      f"{len(c['ai'])} named character{'s' if len(c['ai']) > 1 else ''}, each exactly like their reference picture, with Vietnamese faces, fair skin: {people}. "
                      f"{once_line(c)} Mouths closed or softly smiling, no tongue out. {BODY_OK} No text, no letters, no signs."}
    if refs[1:]: body["images"] = [b64(r) for r in refs[1:]]
    if len(body["prompt"]) > MAX_PROMPT: raise ValueError(f"lời nhắc {key} dài {len(body['prompt'])} ký tự, genai nhận tối đa {MAX_PROMPT}")
    return body


def b64(path):
    return base64.b64encode(open(path, "rb").read()).decode()


def genai(req):
    cmd = "docker exec -i vidgen-genai python3 -m vidgen.genai.stdio"
    via = cmd.split() if os.environ.get("GENAI_LOCAL") else ["ssh", "-o", "ConnectTimeout=20", "232", cmd]
    r = subprocess.run(via, input=json.dumps(req) + "\n", capture_output=True, text=True, timeout=600)
    lines = r.stdout.strip().splitlines()
    if not lines: raise RuntimeError("ssh 232: " + r.stderr.strip()[-200:])
    res = json.loads(lines[-1])
    if not res.get("ok"): raise RuntimeError(f"genai {res.get('code')}: {res.get('error')}")
    return res


def rotate(on):
    try: call("POST", "/jobs/ping", {"worker": WORKER, "rotate": on, "ready": True})
    except Exception as e: print("không đổi được vòng xoay:", e, flush=True)


def beat(job, progress, note):
    try: call("POST", f"/jobs/{job}/heartbeat", {"worker": WORKER, "progress": progress, "note": note[:120]})
    except urllib.error.HTTPError as e:
        if e.code == 409: raise RuntimeError("việc bị huỷ trên trang Hàng đợi")
    except OSError: pass


def run(job, key):
    t0 = time.time()
    g = genai({"op": "submit", "body": body_for(key)})["view"]
    while g["state"] not in ("xong", "loi"):
        time.sleep(25 if key[4:5] == "c" else 12)
        beat(job, 0.5 if g["state"] == "chay" else 0.1, g.get("note") or g["state"])
        g = genai({"op": "status", "id": g["id"]})["view"]
    if g["state"] == "loi": raise RuntimeError(g.get("error") or "lỗi sinh")
    p = path_of(key); os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p + ".part", "wb").write(base64.b64decode(genai({"op": "file", "id": g["id"]})["b64"])); os.replace(p + ".part", p)
    return p, time.time() - t0


def model_of(key):
    """Tên cách sinh ghi lên trang Hàng đợi: genai trên 232 theo loại việc (clip LTX, ảnh có ảnh mẫu, ảnh thường)."""
    return "genai-" + body_for(key)["kind"]


def enqueue(keys):
    new = [k for k in keys if not st.get(k, {}).get("job") and not st.get(k, {}).get("file")]
    if not new: return
    r = call("POST", "/jobs", {"jobs": [{"kind": KIND, "label": f"Vietnamese Idioms · {k}", "group": "vi-idiom-film", "group_label": "Vietnamese Idioms: phim",
                                          "media": "video" if k[4:5] == "c" else "image", "params": {"key": k}, "est_seconds": 330 if k[4:5] == "c" else 300,
                                          "gpu_plan": "share", "dedupe_key": f"vi-idiom-film:v2:{k}:{seed_of(k)}"} for k in new]})
    for k, j in zip(new, r.get("jobs") or [r.get("job") or r]):
        st[k] = {**st.get(k, {}), "job": (j.get("job") or j)["id"]}
    save(); print("đã xếp", len(new), "việc", flush=True)


def take(todo):
    try: c = call("POST", "/jobs/claim", {"worker": WORKER, "kinds": [KIND]})
    except OSError as e: print("xin việc lỗi:", e, flush=True); time.sleep(15); return False
    j = c.get("job")
    if not j: print("chưa có việc:", c.get("reason"), flush=True); return False
    key = (j.get("params") or {}).get("key")
    have = st.get(key, {}).get("file")
    if have and os.path.exists(have):                 # đã sinh ở việc khác: gửi tệp đó lên rồi mới báo xong (thầy 07/12: xong là phải xem được)
        ship.upload(call, j["id"], have, WORKER, name=key + os.path.splitext(path_of(key))[1])
        call("POST", f"/jobs/{j['id']}/done", {"worker": WORKER, "gpu_seconds": 0, "result": {"key": key, **meta(have, "232", model_of(key))}}); return True
    if key not in todo:                               # không thuộc lượt chạy này: trả về hàng, không báo xong khi chưa có tệp
        call("POST", f"/jobs/{j['id']}/release", {"worker": WORKER, "note": "chờ lượt chạy có mục này"}); time.sleep(60); return True
    dep = next((d for d in needs(key) if not os.path.exists(path_of(d))), None)
    if dep:
        call("POST", f"/jobs/{j['id']}/release", {"worker": WORKER, "note": f"chờ {dep}"}); print("chờ", dep, "cho", key, flush=True); time.sleep(60); return True
    try:
        p, dt = run(j["id"], key)
        seed = seed_of(key)
        try: bad = problems_of(key, p, expect=expect_of(key)) if key[4:5] in ("c", "k") else []
        except Exception as e:                        # máy soát hỏng: giữ clip, ghi chưa soát để soát lại sau
            bad = []; st[key] = {"chua_soat": f"{type(e).__name__}: {e}"[:200]}; print("chưa soát được", key, e, flush=True)
        ship.upload(call, j["id"], p, WORKER, name=key + os.path.splitext(path_of(key))[1])   # tệp lên trước rồi mới done (cả bản soát hỏng, để xem được)
        call("POST", f"/jobs/{j['id']}/done", {"worker": WORKER, "gpu_seconds": int(dt), "result": {"key": key, "seed": seed, **meta(p, "232", model_of(key)), **({"loi_soat": bad} if bad else {})}})
        if bad:                                      # cất bản hỏng (không xoá), xếp lại với hạt giống khác
            old = os.path.join(OUT, "ban-cu-soat"); os.makedirs(old, exist_ok=True)
            os.replace(p, os.path.join(old, f"{key}-s{seed}" + os.path.splitext(p)[1]))
            n = st.get(key, {}).get("soat", 0) + 1
            st[key] = {"soat": n, "seed_next": seed + SOAT_STEP, "loi_soat": bad,
                       **({"err": "cần người xem: " + ", ".join(bad)} if n >= SOAT_TRIES else {})}
            save(); print("soát", key, "hạt", seed, ":", ", ".join(bad), flush=True)
            if n < SOAT_TRIES: enqueue([key])
            return True
        st[key] = {"job": j["id"], "file": p, "seed": seed, **{k: v for k, v in st.get(key, {}).items() if k == "chua_soat"}}
        save(); print("xong", key, f"{dt:.0f}s", flush=True)
    except Exception as e:
        msg = f"{type(e).__name__}: {e}"[:300]; print("lỗi", key, msg, flush=True)
        n = st.get(key, {}).get("tries", 0) + 1
        try: call("POST", f"/jobs/{j['id']}/fail", {"worker": WORKER, "error": msg, "retry": n < 3})
        except Exception: pass
        st[key] = {"job": j["id"], "tries": n, **({"err": msg} if n >= 3 else {})}; save(); time.sleep(30)
    return True


def main():
    stage, names = sys.argv[1], sys.argv[2:]
    if stage == "prompt":
        global b64
        b64 = lambda path: path    # chỉ in, không đọc ảnh
        b = body_for(names[0]); print(b["prompt"]); print({k: v for k, v in b.items() if k not in ("prompt", "image", "images")}); return
    if stage == "clips" and not os.environ.get("VI_LTX"):
        sys.exit("Thầy 07/12: cuốn tiếng Việt chỉ tạo ảnh rồi dựng phim từ ảnh bằng CPU (Vidgen), không dùng LTX GPU, để GPU cho quyển tiếng Anh.")
    if stage == "cast":
        keys = ["cast-" + w for w in (names or [c for c in CAST])]
    else:
        ns = [int(x) for x in names] or [int(n) for n in FILMS]
        part = "c" if stage == "clips" else "k"
        keys = [f"v{n:02d}-{part}{i}" for n in ns for i in range(1, 5)]
    missing = sorted({d for k in keys for d in needs(k) if d.startswith("nv_") and not os.path.exists(path_of(d))})
    if missing: sys.exit("thiếu chân dung: " + ", ".join(missing))
    todo = [k for k in keys if not st.get(k, {}).get("file")]
    enqueue(todo)
    try:
        while any(not st.get(k, {}).get("file") and not st.get(k, {}).get("err") for k in todo):
            mon = {"cast": ("portraits",), "clips": ("film",)}.get(stage, ("film", "pictures"))
            if not toi_luot("vietnamese-idioms", *mon):    # admin chưa cho làm món này: trả GPU, đợi
                rotate(False); time.sleep(60); continue
            rotate(stage == "clips")
            if not take(todo): time.sleep(45)
    finally:
        rotate(False)
    print("XONG", stage, sum(1 for k in keys if st.get(k, {}).get("file")), "/", len(keys))


if __name__ == "__main__":
    main()
