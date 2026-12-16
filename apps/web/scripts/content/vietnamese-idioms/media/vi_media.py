"""Sinh ảnh nhân vật và ảnh minh hoạ 30 thành ngữ cho khoá Vietnamese Idioms QUA VIDGEN (không tự chạy mô hình).

  python3 vi_media.py chars            gửi 8 ảnh nhân vật (đứng, nền trơn) -> out/char-<id>.webp
  python3 vi_media.py scenes [n ...]   gửi ảnh cảnh thành ngữ (mặc định tất cả 30) -> out/s<NN>.webp
  python3 vi_media.py collect          tải ảnh đã xong, đổi webp, xoá khỏi thư viện Vidgen
  python3 vi_media.py status

Nguyên tắc: không chữ trong hình; nhân vật luôn dùng đúng `look` trong ../nhan-vat.json (tuổi, trang phục cố định);
không nêu tên hãng phim hay nhân vật có bản quyền trong đề. Trạng thái ở state.json (chạy lại tiếp được).
Khoá Vidgen ở ~/.config/vidgen/limio-hsk-api.env (không in).
"""
import json, os, subprocess, sys, time, urllib.error
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from vidgen import call
from toi_luot import toi_luot

OUT = os.path.join(HERE, "out"); os.makedirs(OUT, exist_ok=True)
STATE_F = os.path.join(HERE, "state.json")
state = json.load(open(STATE_F)) if os.path.exists(STATE_F) else {}
CAST = {c["id"]: c for c in json.load(open(os.path.join(HERE, "..", "nhan-vat.json")))["nhan_vat"]}
SCENES = json.load(open(os.path.join(HERE, "scenes.json")))
TOC = json.load(open(os.path.join(HERE, "..", "toc.json")))
BOOK = int(os.environ.get("BOOK", "1"))   # kiểu tóc của Bống theo phim (một phim một kiểu)
BUSY = ("queued", "running", "processing", "pending")
QUALITY = os.environ.get("QUALITY", "max")

STYLE = ("stylized 3D animated family-film look, soft rounded character design, expressive large eyes, smooth skin shading, "
         "warm cinematic lighting, rich but gentle colours, sharp focus, clean uncluttered composition")
NEG = ("text, letters, words, numbers, caption, logo, signboard, label, watermark, photo, photorealistic, anime, chibi, "
       "extra fingers, deformed hands, extra limbs, cropped head, multiple copies of the same person")
# tên riêng trong đề cảnh -> mô tả ngắn, để mô hình không tưởng là chữ cần vẽ
NAMES = {"Ong Bach": "the old man", "Chu Ut": "the young man", "Ba Tu": "the grandmother", "Ba Tam": "the neighbour woman",
         "Bo Quan": "the father", "Me Thao": "the mother", "Com": "the dog", "Bong": "the girl"}


def save():
    tmp = STATE_F + ".tmp"
    with open(tmp, "w") as f:
        json.dump(state, f, ensure_ascii=False, indent=1)
    os.replace(tmp, STATE_F)


def char_prompt(cid):
    c = CAST[cid]
    return (f"character design sheet, one {c['look']}, full body standing in a relaxed friendly neutral pose, facing slightly to the side "
            f"toward the viewer, plain soft light-grey studio background with empty space around, {STYLE}"), "3:4"


def look_of(w, n):
    look = CAST[w]["look"]
    if w == "bong":   # một kiểu tóc cho cả Book (thầy 07/12); n là số thành ngữ, Book 1 là 1–30
        look = look.replace(TOC["goc"], TOC["kieu"][TOC["bong_theo_book"][str(BOOK)]])
    return look


def scene_prompt(n):
    sc = SCENES[str(n)]
    txt = sc["p"]
    for k in sorted(NAMES, key=len, reverse=True):
        txt = txt.replace(k, NAMES[k])
    who = "; ".join(f"{NAMES.get(CAST[w]['ten'].replace('Ông','Ong').replace('Bà','Ba').replace('Chú','Chu').replace('Bố','Bo').replace('Mẹ','Me').replace('Cốm','Com').replace('Bống','Bong').replace('Tư','Tu').replace('Tám','Tam').replace('Út','Ut').replace('Quân','Quan').replace('Thảo','Thao').replace('Bách','Bach'), '')}: {look_of(w, n)}" for w in sc["who"])
    outfit = "; ".join(sc.get("outfit", {}).values())   # trang phục riêng của cảnh (docs/.../08-trang-phuc-theo-mua-va-su-kien.md)
    return (f"{txt}. {('Characters: ' + who + '. ') if who else ''}{('Clothing for this scene: ' + outfit + '. ') if outfit else ''}Vietnamese family setting in Hanoi in winter, {STYLE}, wide 16:9 composition"), "16:9"


def submit(key, prompt, ratio):
    s = state.setdefault(key, {})
    if s.get("image") or s.get("image_id"):
        return
    mon = "portraits" if key.startswith("char-") else "pictures"
    if not toi_luot("vietnamese-idioms", mon):     # admin chưa cho làm món này: không gửi việc mới, vẫn thu ảnh đã gửi
        return
    try:
        r = call("POST", "/images", {"prompt": prompt, "ratio": ratio, "count": 1, "quality": QUALITY, "negative_prompt": NEG})
        s["image_id"] = r["ids"][0]; s["prompt"] = prompt; s.pop("err", None)
    except urllib.error.HTTPError as e:
        s["err"] = f"{e.code} {e.read().decode()[:200]}"
        print("bị từ chối:", key, s["err"], flush=True)
    save()


def collect():
    pend = {s["image_id"]: k for k, s in state.items() if s.get("image_id") and not s.get("image")}
    if not pend:
        return 0
    by = {i["id"]: i for i in call("GET", "/images").get("items", [])}
    left = 0
    for iid, k in pend.items():
        it = by.get(iid)
        if not it or it["state"] in BUSY:
            left += 1; continue
        if it["state"] != "done":
            state[k].pop("image_id"); state[k]["err"] = it.get("error") or it["state"]; save(); continue
        png = os.path.join(OUT, f"{k}.png")
        open(png, "wb").write(call("GET", f"/images/{iid}/file", raw=True))
        subprocess.run(["cwebp", "-quiet", "-q", "86", png, "-o", os.path.join(OUT, f"{k}.webp")], check=True)
        state[k]["image"] = f"{k}.webp"; save()
        try: call("DELETE", f"/images/{iid}")
        except Exception: pass
    return left


if __name__ == "__main__":
    a = sys.argv[1:]
    cmd = a[0] if a else "status"
    if cmd == "chars":
        for cid in CAST:
            submit(f"char-{cid}", *char_prompt(cid)); time.sleep(float(os.environ.get("PACE", "3")))
    elif cmd == "scenes":
        ns = [int(x) for x in a[1:]] or range(1, 31)
        for n in ns:
            submit(f"s{n:02d}", *scene_prompt(n)); time.sleep(float(os.environ.get("PACE", "3")))
    elif cmd == "collect":
        print("còn chờ:", collect())
    elif cmd == "prompt":
        print(scene_prompt(int(a[1]))[0] if a[1].isdigit() else char_prompt(a[1])[0]); sys.exit()
    done = sum(1 for s in state.values() if s.get("image")); pend = sum(1 for s in state.values() if s.get("image_id") and not s.get("image"))
    print(f"xong {done} · đang chờ {pend} · lỗi {sum(1 for s in state.values() if s.get('err'))}")
