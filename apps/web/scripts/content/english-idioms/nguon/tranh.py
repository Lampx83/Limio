"""Vẽ một tranh cho mỗi hộp «Did you know?» / «Behind the words» (Lesson 6–177), chạy trên server 232, chạy lại tiếp được.

  python3 tranh.py [--toi-da N] [--tu-bai A --den-bai B]       # kết quả: $NGUON_OUT/tranh/anh/<slug>.webp, trạng thái tranh/state.json

Mỗi tranh: Qwen viết đề cảnh từ chính hộp (đề qua tranh_lib.scene_problems) → Vidgen /images (16:9, quality medium) → tải, đổi webp →
Qwen đọc ảnh soát (soat_tranh.look): chỉ «dat» mới nhận; hỏng hoặc phi thực tế thì viết đề khác kèm lỗi, tối đa TRIES lượt.
Từ lượt thứ ACCEPT_AFTER mà vẫn «phi-thuc-te» (không hỏng) thì nhận; «hong» hết TRIES lượt thì bỏ (hộp ở bài web không có tranh, ghi ở state là «bo»).
"""
import json, os, subprocess, sys, threading, time, urllib.error
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "film"), os.path.join(HERE, "..", "media")]
import tranh_lib as L
import thu

OUT = os.path.join(thu.OUT, "tranh")
DIR = os.path.join(OUT, "anh")
STATE = os.path.join(OUT, "state.json")
TRIES = 5                                                # hỏng thì vẽ tối đa chừng này lượt rồi bỏ
ACCEPT_AFTER = 3                                         # từ lượt này, tranh chỉ «phi thực tế» (không hỏng) thì nhận: máy soát khắt khe, đừng đốt GPU vì chi tiết nhỏ
MAXQ = int(os.environ.get("MAXQ", "8"))                  # số tranh cùng chờ trên Vidgen (thư viện ảnh dùng chung, tối đa 300)
BUSY = ("queued", "running", "processing", "pending")
STYLE = ("loose brown ink linework and flat watercolor washes on cream paper, clear natural colours with one small saturated accent, "
         "simple clean background of only a few light ink strokes, plenty of empty cream paper, edges of the painting fading softly into the paper, "
         "a few ink splatters, sharp focus, natural paper texture, wide 16:9 composition")
NEG = ("bokeh, depth of field, photographic blur, 3d render, smooth gradient, glow, photo, anime, chibi, black page border, book spine, notebook, frame, "
       "text, letters, words, numbers, caption, logo, signboard, sign, label, speech bubble")
lock = threading.Lock()


def load():
    return json.load(open(STATE)) if os.path.exists(STATE) else {}


def save(state):
    with lock:
        tmp = STATE + ".tmp"
        json.dump(state, open(tmp, "w"), ensure_ascii=False, indent=1)
        os.replace(tmp, STATE)


def make_scene(item, faults):
    import book_gen
    problems = []
    for _ in range(4):
        q = L.scene_prompt(item["idiom"], item["meaning"], item["origin"], (faults or []) + problems)
        scene = (book_gen.chat(q, temperature=0.8, max_tokens=300) or "").strip().strip('"').splitlines()
        scene = L.clean_scene(scene[0]) if scene else ""
        problems = L.scene_problems(scene)
        if not problems:
            return scene
    return None


def submit(item, st):
    if not st.get("scene"):
        st["scene"] = make_scene(item, st.get("faults"))
        if not st["scene"]:
            st["err"] = "không viết được đề tranh"; st.pop("scene"); return
    try:
        r = call("POST", "/images", {"prompt": f"{st['scene']}, {STYLE}", "ratio": "16:9", "count": 1, "quality": "medium", "negative_prompt": NEG})
        st["image_id"] = r["ids"][0]; st.pop("err", None)
    except urllib.error.HTTPError as e:
        body = e.read().decode()[:200]
        st["err"] = f"{e.code} {body}"
        if e.code in (400, 422):
            st.pop("scene", None); st.setdefault("faults", []).append("the prompt was rejected by the image service; avoid anything like text or captions")
        else:
            time.sleep(20)


def to_webp(png, webp):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", png, "-vf", "scale=1280:-2", "-c:v", "libwebp", "-quality", "82", webp], check=True, timeout=120)


def collect(state):
    pend = {s["image_id"]: k for k, s in state.items() if s.get("image_id") and not s.get("file")}
    if not pend:
        return
    by = {i["id"]: i for i in (call("GET", "/images").get("items") or [])}
    for iid, k in pend.items():
        it = by.get(iid)
        if not it or it["state"] in BUSY:
            continue
        s = state[k]
        s.pop("image_id")
        if it["state"] not in ("done", "ready", "succeeded", "completed"):
            s["err"] = it.get("error") or it["state"]; continue
        png = os.path.join(DIR, k + ".png")
        open(png, "wb").write(call("GET", f"/images/{iid}/file", raw=True))
        to_webp(png, os.path.join(DIR, k + ".webp"))
        os.remove(png)
        s["file"] = k + ".webp"
        try: call("DELETE", f"/images/{iid}")
        except Exception: pass
    save(state)


def judge(state, items, server, look):
    todo = [i for i in items if state[i["slug"]].get("file") and not state[i["slug"]].get("verdict")]
    def one(i):
        try:
            return i, look(server, os.path.join(DIR, state[i["slug"]]["file"]), i["idiom"], i["meaning"])
        except Exception as e:
            print("không soát được", i["slug"], f"{type(e).__name__}: {e}"[:120], flush=True); return i, None
    with ThreadPoolExecutor(3) as pool:
        for i, r in pool.map(one, todo):
            s = state[i["slug"]]
            if r is None:
                continue
            s["tries"] = s.get("tries", 0) + 1
            if r["verdict"] == "dat" or (s["tries"] >= ACCEPT_AFTER and r["verdict"] != "hong"):
                s["verdict"] = "dat" if r["verdict"] == "dat" else "nhan-tam"; s["seen"] = r.get("seen", "")[:300]
            else:
                s.setdefault("faults", []).extend(f["what"] for f in r["faults"])
                s["faults"] = s["faults"][-4:]
                os.replace(os.path.join(DIR, s["file"]), os.path.join(DIR, f"{i['slug']}.loai{s['tries']}.webp"))
                s.pop("file"); s.pop("scene", None)
                if s["tries"] >= TRIES: s["bo"] = True
    save(state)


def main(argv):
    global call
    from vidgen import call
    import soat_tranh
    os.makedirs(DIR, exist_ok=True)
    data = json.load(open(os.environ.get("NGUON_DATA", os.path.join(thu.OUT, "hop-data.json"))))
    items = L.items(thu.idioms(), data)
    if "--tu-bai" in argv: items = [i for i in items if i["lesson"] >= int(argv[argv.index("--tu-bai") + 1])]
    if "--den-bai" in argv: items = [i for i in items if i["lesson"] <= int(argv[argv.index("--den-bai") + 1])]
    if "--toi-da" in argv: items = items[:int(argv[argv.index("--toi-da") + 1])]
    state = load()
    for i in items: state.setdefault(i["slug"], {})
    server = soat_tranh.qwen()
    print(f"{len(items)} tranh cần vẽ", flush=True)
    while True:
        try:
            collect(state)
            judge(state, items, server, soat_tranh.look)
            waiting = [i for i in items if not state[i["slug"]].get("verdict") and not state[i["slug"]].get("bo")]
            if not waiting:
                break
            flying = sum(1 for i in waiting if state[i["slug"]].get("image_id"))
            for i in waiting:
                s = state[i["slug"]]
                if flying >= MAXQ: break
                if s.get("image_id") or s.get("file"): continue
                submit(i, s); flying += 1 if s.get("image_id") else 0
                save(state)
            done = sum(1 for i in items if state[i["slug"]].get("verdict"))
            print(time.strftime("%H:%M"), f"xong {done}/{len(items)} · đang vẽ {flying} · bỏ {sum(1 for i in items if state[i['slug']].get('bo'))}", flush=True)
        except (OSError, urllib.error.URLError) as e:
            print("mạng lỗi, thử lại:", str(e)[:100], flush=True)
        time.sleep(25)
    print("XONG", sum(1 for i in items if state[i["slug"]].get("verdict")), "/", len(items))


if __name__ == "__main__":
    main(sys.argv[1:])
