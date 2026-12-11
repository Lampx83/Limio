"""Khung phim Vietnamese Idioms sinh trên FIT1 qua API ảnh của Vidgen (thầy 07/12/2026: «Ảnh nên tạo hết bằng máy fit1 kể cả ảnh cảnh
cho phim để đỡ mất thời gian chuyển mô hình»; GPU 232 để cho clip LTX của English).

Khác vi_film.py (gọi thẳng genai 232): ở đây mỗi khung là một ảnh thư viện Vidgen, POST /images {ratio "hd", reference: chân dung}.
Chân dung tải lên thư viện một lần (PUT /images), mã ảnh ghi ở film.json (khoá lib-<nhân vật>). Lời nhắc, đề âm dùng chung body_for của
vi_film.py; soát chữ và thừa tay chân bằng vi_soat.py (Qwen trên 232), hỏng thì gửi lại với lời nhắc y hệt (máy chọn hạt giống mới).
Ảnh tải xong thì xoá khỏi thư viện (giữ thư viện gọn), chân dung tham chiếu thì giữ.

  FILM_OUT=~/vi-film/out python3 vi_frames_api.py 2 3 …     # mặc định phim 2–30
Cần bản Vidgen có khổ «hd» (0.171 trở lên); bản cũ thì dừng ngay và báo.
"""
import http.client, json, os, subprocess, sys, time, urllib.error, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import vi_film
from vi_film import st, save, path_of, needs, body_for, expect_of, neg_for, OUT
from vi_soat import problems_of
from vidgen import call, BASE, KEY
from toi_luot import toi_luot

QUALITY = os.environ.get("QUALITY", "fast")     # «fast» = Lightning 4 bước, cách English đo trên FIT1: 246 s/ảnh 1920×1080, VRAM đỉnh 11,3/12 GB
BUSY = ("queued", "running")
TRIES = 3
SOAT_TRIES = 4          # 08/12: lượt đầu fast, soát hỏng thì 3 lượt medium có đề âm chặn nhân bản người (fast vẽ một nhân vật 2–3 lần)


def quality_for(key):
    """Lần đầu dùng QUALITY (fast, ~2 phút); khung đã bị soát loại thì lên medium (~18 phút, nhận đề âm). Thầy đã chốt ảnh quality medium; không dùng high."""
    return "medium" if st.get(key, {}).get("soat") and QUALITY == "fast" else QUALITY


def put_image(path, title):
    req = urllib.request.Request(f"{BASE}/images?title={urllib.request.quote(title)}&role=free", method="PUT", data=open(path, "rb").read(),
                                 headers={"Authorization": "Bearer " + KEY, "User-Agent": "curl/8.7.1", "Content-Type": "image/jpeg" if path.endswith(".jpg") else "image/png"})
    with urllib.request.urlopen(req, timeout=300) as r: return json.loads(r.read())["id"]


def portrait_id(w):
    k = "lib-" + w
    if not st.get(k):
        st[k] = put_image(path_of("nv_" + w), f"Vietnamese Idioms · chân dung {w}"); save(); print("tải chân dung", w, flush=True)
    return st[k]


def pair_id(a, b):
    """Hai chân dung ghép cạnh nhau thành một ảnh mẫu (08/12: cảnh 4 người, API nhận tối đa 3 ảnh mẫu nên v18-k1 cứ thiếu Bống)."""
    k = f"lib-pair-{a}-{b}"
    if not st.get(k):
        out = os.path.join(OUT, "nhan-vat", f"cap-{a}-{b}.jpg")     # JPEG 1280 px (~0,5 MB): PNG 6,5 MB tải lên bị đứt (SSLEOF 08/12)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path_of("nv_" + a), "-i", path_of("nv_" + b),
                        "-filter_complex", "[0]scale=-2:1280[x];[1]scale=-2:1280[y];[x][y]hstack", "-q:v", "3", out], check=True)
        st[k] = put_image(out, f"Vietnamese Idioms · chân dung {a} + {b}"); save(); print("tải cặp chân dung", a, b, flush=True)
    return st[k]


def frame_id(key):
    """Khung đã đạt đưa lên thư viện làm ảnh mẫu (JPEG nhỏ cho khỏi đứt mạng)."""
    k = "lib-" + key
    if not st.get(k):
        out = os.path.join(OUT, "nhan-vat", f"khung-{key}.jpg")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path_of(key), "-vf", "scale=1280:-2", "-q:v", "3", out], check=True)
        st[k] = put_image(out, f"Vietnamese Idioms · khung {key}"); save(); print("tải khung mẫu", key, flush=True)
    return st[k]


def refs_for(who, key=None):
    """Mã ảnh mẫu: tối đa 3. Cảnh 4 người: nếu cảnh kia của cặp cảnh 1–2 (cùng dàn) đã đạt thì lấy khung đó làm ảnh mẫu đầu
    (đủ 4 người đúng trang phục) cộng chân dung hai người làm chính (08/12: ghép cặp chân dung vẫn mất cô Thảo, ông mặc áo cô).
    Không có thì người thứ 3 và 4 ghép chung một ảnh."""
    if len(who) <= 3: return [portrait_id(w) for w in who]
    other = key and key[4:] in ("k1", "k2") and key[:4] + ("k2" if key.endswith("k1") else "k1")
    if other and st.get(other, {}).get("file") and os.path.exists(path_of(other)):
        return [frame_id(other), portrait_id(who[0]), portrait_id(who[1])]
    return [portrait_id(who[0]), portrait_id(who[1]), pair_id(who[2], who[3])]


def submit(key):
    b = body_for(key)
    if key.startswith("cast-"):                       # chân dung dọc Full HD, không ảnh mẫu
        req = {"prompt": b["prompt"], "ratio": "hd-dọc", "quality": QUALITY, "negative_prompt": b["negative_prompt"], "count": 1}
    else:
        refs = refs_for([d[3:] for d in needs(key) if d.startswith("nv_")], key)
        q = quality_for(key)
        req = {"prompt": b["prompt"], "ratio": "hd", "reference": refs, "quality": q, "negative_prompt": neg_for(key), "count": 1}
    if req["quality"] == "fast": req.pop("negative_prompt")   # Vidgen: «fast» bỏ qua đề âm và từ chối nếu gửi; lỗi tay chân, chữ do vi_soat bắt
    try: r = call("POST", "/images", req)
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors="ignore")
        if e.code in (400, 422) and ("ratio" in body or "khổ" in body): sys.exit(f"Vidgen chưa có khổ hd: từ chối {req['ratio']} ({body[:200]}); chờ bản 0.171.")
        sys.exit(f"Vidgen từ chối {key}: {e.code} {body[:300]}")
    st[key] = {**st.get(key, {}), "image_id": r["ids"][0], "via": "fit1-api", "quality": req["quality"]}; save(); print("gửi", key, flush=True)


def fetch(key, iid):
    p = path_of(key); os.makedirs(os.path.dirname(p), exist_ok=True)
    raw = p + ".tai"
    open(raw, "wb").write(call("GET", f"/images/{iid}/file", raw=True))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", raw, p], check=True); os.replace(raw, p + ".goc")   # ảnh thư viện có thể là JPEG: đổi sang PNG
    try: call("DELETE", f"/images/{iid}")
    except Exception: pass
    return p


def mon_cua(key):
    """Món trên bảng «Chọn việc cho máy»: chân dung là nhân vật; khung hình dùng cho cả phim lẫn tranh bài, tích một trong hai là làm."""
    return ("portraits",) if key.startswith("cast-") else ("film", "pictures")


def step(todo):
    """Một vòng: gửi mục chưa gửi, nhận mục đã xong. Trả số mục còn dở."""
    new = [k for k in todo if not any(st.get(k, {}).get(f) for f in ("file", "image_id", "err"))]
    duoc = {m: toi_luot("vietnamese-idioms", *m) for m in {mon_cua(k) for k in new}}
    gui = [k for k in new if duoc[mon_cua(k)]]
    for k in gui: submit(k)
    wait = len(new) - len(gui)                       # món chưa được tích: không gửi việc mới, vẫn nhận ảnh đã gửi
    pend = {st[k]["image_id"]: k for k in todo if st.get(k, {}).get("image_id") and not st[k].get("file")}
    if not pend: return wait
    by = {i["id"]: i for i in call("GET", "/images").get("items", [])}
    left = 0
    for iid, k in pend.items():
        it = by.get(iid)
        if it is None or it["state"] in BUSY: left += 1; continue
        if it["state"] != "done":
            n = st[k].get("tries", 0) + 1
            st[k] = {"tries": n, **({"soat": st[k]["soat"]} if st[k].get("soat") else {}), **({"err": it.get("error") or it["state"]} if n >= TRIES else {})}; save(); print("lỗi", k, it.get("error"), flush=True); continue
        p = fetch(k, iid)
        try: bad = problems_of(k, p, expect=expect_of(k)) if not k.startswith("cast-") else []
        except Exception as e: bad = []; print("chưa soát được", k, e, flush=True)
        if bad:
            old = os.path.join(OUT, "ban-cu-soat"); os.makedirs(old, exist_ok=True)
            n = st[k].get("soat", 0) + 1
            os.replace(p, archive_name(old, k))
            st[k] = {"soat": n, "loi_soat": bad, **({"err": "cần người xem: " + ", ".join(bad)} if n >= SOAT_TRIES else {})}
            save(); print("soát", k, ":", ", ".join(bad), flush=True); left += 1; continue
        st[k] = {"file": p, "via": "fit1-api", "quality": st[k].get("quality", QUALITY)}; save(); print("xong", k, flush=True)
    return left + wait


def recheck(ns):
    """Soát lại khung đã nhận bằng bộ soát mới (đếm người, chó, một người vẽ hai lần; thêm 07/12 sau v02-k4).
    Khung hỏng cất vào ban-cu-soat, xoá dấu «xong» để lượt chạy sau gửi lại."""
    for k in [f"v{n:02d}-k{i}" for n in ns for i in range(1, 5)]:
        p = st.get(k, {}).get("file")
        if not p or not os.path.exists(p): continue
        bad = problems_of(k, p, expect=expect_of(k))
        if not bad: continue
        old = os.path.join(OUT, "ban-cu-soat"); os.makedirs(old, exist_ok=True)
        n = st[k].get("soat", 0) + 1
        os.replace(p, archive_name(old, k))
        st[k] = {"soat": n, "loi_soat": bad}; save(); print("soát lại", k, ":", ", ".join(bad), flush=True)


def archive_name(folder, key):
    """Tên chưa dùng trong ban-cu-soat (08/12: mở lại lượt soát làm trùng số, os.replace đè mất bản cũ)."""
    n = 1
    while os.path.exists(os.path.join(folder, f"{key}-api{n}.png")): n += 1
    return os.path.join(folder, f"{key}-api{n}.png")


def safe_step(todo):
    """Đứt mạng giữa chừng (Vidgen đóng kết nối, hết giờ) thì đợi vòng sau, không chết cả lô; mã ảnh đã gửi nằm trong film.json nên không gửi lại."""
    try: return step(todo)
    except (urllib.error.URLError, ConnectionError, TimeoutError, http.client.HTTPException) as e:
        print(time.strftime("%H:%M"), "mạng chập chờn, thử lại sau:", repr(e)[:160], flush=True); return 1


def main(ns):
    ratios = [r["id"] for r in call("GET", "/images").get("ai", {}).get("ratios", [])]
    if "hd" not in ratios: print(f"danh sách khổ chưa ghi hd (có: {', '.join(ratios)}); gửi thử, máy từ chối thì dừng", flush=True)   # 0.171 nhận hd mà chưa liệt kê
    keys = [f"v{n:02d}-k{i}" for n in ns for i in range(1, 5)]
    missing = sorted({d[3:] for k in keys for d in needs(k) if d.startswith("nv_") and not os.path.exists(path_of(d))})
    cast = [f"cast-{w}" for w in missing]               # chân dung còn thiếu (chó Cơm) vẽ trước; khung cần nó chờ tới khi có
    for c in cast:
        if st.get(c, {}).get("file") and not os.path.exists(path_of(c)): st[c].pop("file")
    while any(not os.path.exists(path_of(c)) and not st.get(c, {}).get("err") for c in cast):
        safe_step(cast); time.sleep(30)
    still = [c for c in cast if not os.path.exists(path_of(c))]
    if still: sys.exit("chân dung lỗi: " + ", ".join(still))
    todo = [k for k in keys if not st.get(k, {}).get("file")]
    while True:
        left = safe_step(todo)
        if not any(not st.get(k, {}).get("file") and not st.get(k, {}).get("err") for k in todo): break
        time.sleep(60 if left else 5)
    print("XONG", sum(1 for k in keys if st.get(k, {}).get("file")), "/", len(keys), flush=True)


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] == ["soat-lai"]: recheck([int(x) for x in a[1:]] or list(range(1, 31)))
    else: main([int(x) for x in a] or list(range(2, 31)))
