"""Trang «Mỗi thành ngữ có gì» (thầy 09/12/2026): chọn Book, chọn thành ngữ, xem MỌI thứ đã sinh cho thành ngữ đó, thứ nào dùng chung thì đánh dấu.

Chạy trên 232 (có ffmpeg, khung phim, clip, chân dung). Đọc:
  - xem-lessons.json  bản xuất chỉ-đọc từ DB web (dump.sql): chữ, tiếng đọc, tranh, phim ráp, thẻ ôn, quiz của 33 Book đang trên web
  - film/             kịch bản phim (Book 1 trong book1.py, Book 2–35 trong books/bNN.json) và khung/clip/chân dung đã sinh
  - syllabus/         đề cương (Book 34–35 chưa lên web chỉ có ở đây)
Ghi ra OUT (mặc định ~/idiom-film/xem): xem.html, d/index.json, d/bNN.json (một Book một tệp), m/* (ảnh JPEG nhỏ, clip 480p).
Tên tệp theo luật của /read: một thư mục một cấp, chữ thường, tên chỉ gồm chữ, số, _ và -.

  python3 build_xem.py [--book 2] [--no-media]
"""
import glob, html as htmllib
import json
import os
import re
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.expanduser(os.environ.get("IDIOM_ROOT", "~/idiom-film"))
CODE = os.environ.get("FILM_CODE", os.path.join(ROOT, "code-b", "film"))
OUTS = [os.path.join(ROOT, "out-b"), os.path.join(ROOT, "out")]     # Book 2–35 ghi ở out-b, Book 1 ở out (chân dung dùng chung qua symlink)
OUT = os.path.expanduser(os.environ.get("XEM_OUT", os.path.join(ROOT, "xem")))
LESSONS = os.environ.get("XEM_LESSONS", os.path.join(ROOT, "xem-lessons.json"))
SYLL = os.path.join(CODE, "..", "syllabus")
FRAMES = ("den", "F", "T", "P")
# Tên cho người đọc là Cảnh 1–4; den, F, T, P chỉ là mã tệp bên trong (thầy 10/12/2026: đặt tên thống nhất, dễ hiểu)
FRAME_NAME = {"den": "1 · Nghĩa đen", "F": "2 · Giải nghĩa", "T": "3 · Dùng thành ngữ lần 1", "P": "4 · Dùng thành ngữ lần 2"}
G_TEXT, G_MEDIA, G_PRACTICE, G_SHARED = "A. Chữ trên trang thành ngữ", "B. Hình và phim", "C. Bài tập, luyện tập", "D. Phần chung"
MEDIA = "m"
NO_MEDIA_BUILD = "--no-media" in sys.argv


def clean(s):
    s = re.sub(r"<br\s*/?>|</(?:p|div|li|tr|td|th|h\d|aside|ul|ol|table|figure|span)>", " ", s)
    s = re.sub(r"<[^>]+>", "", s)
    return re.sub(r"\s+", " ", htmllib.unescape(s)).strip()


def comp(k, g, title, scope, kind, v=None, st="ok", note="", **extra):
    """Một thành phần. `st`: ok = đã có · wip = có kịch bản, ảnh/clip đang sinh · todo = chưa làm · na = không áp dụng · unk = chưa xác minh."""
    d = dict(k=k, g=g, t=title, scope=scope, kind=kind, v=v, st=st, note=note)
    d.update(extra)
    return d


# ———————————————————————— media (ffmpeg, chạy trên server) ————————————————————————

def find(rel):
    for base in OUTS:
        p = os.path.join(base, rel)
        if os.path.exists(p):
            return p
    return None


def media(kind, src, name):
    """Chuyển tệp gốc thành bản nhẹ ở OUT/m/<name>; trả đường dẫn tương đối hoặc None. Đã có bản mới hơn thì giữ.
    kind: img, video (phim ngang), tall (video dọc: giữ cao 960 để chữ còn đọc được), pingpong (không tiếng, chạy xuôi rồi ngược nên
    lặp lại không bị giật)."""
    dst = os.path.join(OUT, MEDIA, name)
    if not src or NO_MEDIA_BUILD:
        return f"{MEDIA}/{name}" if os.path.exists(dst) else None
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if not (os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src)):
        if kind == "img":
            cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-vf", "scale='min(960,iw)':-2", "-q:v", "5", dst]
        elif kind == "pingpong":
            cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-vf", "scale=-2:480,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0,format=yuv420p",
                   "-an", "-c:v", "libx264", "-crf", "31", "-preset", "veryfast", "-movflags", "+faststart", dst]
        else:
            cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-vf", f"scale=-2:{960 if kind == 'tall' else 480}", "-c:v", "libx264", "-crf", "31", "-preset", "veryfast",
                   "-c:a", "aac", "-b:a", "56k", "-movflags", "+faststart", dst]
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode:
            print("lỗi ffmpeg", src, r.stderr[-200:], file=sys.stderr)
            return None
    return f"{MEDIA}/{name}"



# ———————————————————————— tranh to trước trang «Did you know?» / «Behind the words» ————————————————————————

PLATE_DIRS = ["~/idiom-templates/assets/sach/b1-77/assets", "~/idiom-film/out/nguon-goc"]
LAYOUT = os.environ.get("XEM_LAYOUT", os.path.join(HERE, "..", "book", "layout.ts"))


def story_plates():
    """{tên thành ngữ (chữ thường, dấu ' thẳng): (khoá tranh, chú thích)} đọc từ book/layout.ts (STORY_PLATES và plate: trong CHAPTERS)."""
    try:
        t = open(LAYOUT, encoding="utf-8").read()
    except OSError:
        return {}
    out = {}
    for m in re.finditer(r'"([^"]+)":\s*\{\s*art:\s*"([^"]+)",\s*caption:\s*"([^"]*)"', t):
        out[m.group(1).lower().replace("\u2019", "'")] = (m.group(2), m.group(3))
    for m in re.finditer(r'"([^"]+)":\s*\{[^}\n]*plate:\s*\{\s*art:\s*"([^"]+)",\s*caption:\s*"([^"]*)"', t):
        out.setdefault(m.group(1).lower().replace("\u2019", "'"), (m.group(2), m.group(3)))
    return out


def tkey(t):
    """Khoá so khớp tên thành ngữ như lib/ar/cards.ts termKey: chữ thường, dấu nháy cong thành thẳng, gọn khoảng trắng."""
    return re.sub(r"\s+", " ", t.lower().replace("\u2019", "'")).strip()


def ar_sources():
    """(tập khoá thành ngữ đã có tệp nhận diện tranh, {khoá: lời tả} hình 3D). Đọc ar/book-pictures.json và src/lib/ar/models3d.json."""
    pics, spins = set(), {}
    try:
        pics = {tkey(x["term"]) for x in json.load(open(os.environ.get("XEM_AR_PICS", os.path.join(HERE, "..", "ar", "book-pictures.json")), encoding="utf-8"))}
    except OSError:
        pass
    try:
        m = json.load(open(os.environ.get("XEM_AR_3D", os.path.join(HERE, "..", "..", "..", "..", "src", "lib", "ar", "models3d.json")), encoding="utf-8"))
        for x in m.get("english-idioms", []):
            spins[tkey(x["term"])] = "Mô hình 3D đứng trên tranh" if x.get("model") else f"Nhân vật 3D xoay trên tranh ({x['frames']} khung hình)"
    except OSError:
        pass
    return pics, spins


def ar_comp(name, vc, film, pics, spins):
    """Khi quét tranh trong sách bằng «Ống kính thành ngữ» (components/ar/IdiomLens.tsx), thầy chốt (09/12/2026): mỗi lần quét ra MỘT NHÂN VẬT 3D XOAY
    đè lên tranh, để người học thấy thú vị, ấn tượng và nhớ từ tốt hơn. Phim ráp hay thẻ nghĩa chỉ là thứ thay thế tạm khi chưa có nhân vật, nên không tính là đủ."""
    t = "Nhân vật 3D xoay hiện ra khi quét AR (chĩa camera vào tranh trong sách)"
    k = tkey(name)
    have = []
    if k not in pics:
        have.append("chưa có tệp nhận diện tranh nên quét chưa ra gì")
    if k in spins:
        under = "nghĩa" + (", ví dụ" if vc and vc.get("example") else "") + (", nút nghe đọc cụm" if vc and vc.get("audioUrl") else "")
        scan = "" if k in pics else " (nhưng chưa có tệp nhận diện tranh nên chưa quét được)"
        return comp("ar", G_TEXT, t, "idiom", "text", f"{spins[k]}; bên dưới hiện {under}.{scan}", "ok" if k in pics else "wip", scan.strip(" ()"))
    now = "phim ráp chạy đè lên tranh" if film else ("thẻ nghĩa" if vc and vc.get("meaning") else "không có gì")
    have.append(f"chưa dựng nhân vật 3D; nếu quét lúc này chỉ ra {now}")
    return comp("ar", G_TEXT, t, "idiom", "text", None, "todo", "Chưa có: " + "; ".join(have))


def plate_file(art):
    """Tệp tranh đã vẽ: art-<khoá>.webp trong tệp sách, hoặc bản mẫu PNG <bài>-<tên>.png ở out/nguon-goc."""
    short = art[3:] if art.startswith("og-") else art
    for d in PLATE_DIRS:
        d = os.path.expanduser(d)
        for name in (f"art-{art}.webp", f"art-{art}.png"):
            if os.path.exists(os.path.join(d, name)):
                return os.path.join(d, name)
        for g in glob.glob(os.path.join(d, f"*-{short}.png")):
            return g
    return None


# ———————————————————————— đọc bài web ————————————————————————

def read_sections(body_html):
    """Sáu mục thành ngữ của phần thân bài: [(tên, html mục)]."""
    out = []
    for s in re.split(r'(?=<h3 id="muc-\d-)', body_html)[1:]:
        s = re.split(r"<h2", s)[0]
        name = clean(re.search(r"<h3[^>]*>(.*?)</h3>", s).group(1))
        out.append((re.sub(r"^\d+\.\s*", "", name), s))
    return out


def parse_idiom(s):
    p = {}
    m = re.search(r"<p[^>]*data-ipa[^>]*>(.*?)</p>", s)
    p["ipa"] = clean(m.group(1)) if m else None
    m = re.search(r'<audio[^>]*src="([^"]+)"', s)
    p["audio"] = m.group(1) if m else None
    m = re.search(r"<video[^>]*>", s)
    if m:
        tag = m.group(0)

        def g(a):
            r = re.search(r'(?<![\w-])' + a + r'="([^"]+)"', tag)
            return r.group(1) if r else None
        p["film"] = dict(src=g("src"), poster=g("poster"), key=g("data-watch-key"), picture=g("data-picture"))
        t = re.search(r'<track[^>]*src="([^"]+)"', s)
        p["film"]["vtt"] = t.group(1) if t else None
    m = re.search(r'<img[^>]*src="([^"]+)"', s)
    p["picture"] = m.group(1) if m else (p.get("film") or {}).get("picture")
    m = re.search(r"<p[^>]*>\s*<strong>[^<]*</strong>\s*(?:—|&mdash;|-)\s*(.*?)</p>", s)
    p["meaning"] = clean(m.group(1)) if m else None
    m = re.search(r"Register:</strong>\s*<em>(.*?)</em>", s)
    p["register"] = clean(m.group(1)) if m else None
    ul = re.search(r"<ul[^>]*>(.*?)</ul>", s, re.S)
    p["examples"] = [clean(x) for x in re.findall(r"<li[^>]*>(.*?)</li>", ul.group(1), re.S)] if ul else []
    m = re.search(r"<aside[^>]*>\s*<div[^>]*>\s*💡[^<]*</div>\s*<div[^>]*>(.*?)</div>", s, re.S)
    p["tip"] = clean(m.group(1)) if m else None
    m = re.search(r"<aside[^>]*data-nguon-goc[^>]*>(.*?)</aside>", s, re.S)
    if m:
        a = m.group(1)
        title = re.search(r"<div[^>]*>(.*?)</div>", a, re.S)
        paras = [clean(x) for x in re.findall(r"<p[^>]*>(.*?)</p>", a, re.S)]
        links = re.findall(r'<a href="([^"]+)"[^>]*>(.*?)</a>', a)
        p["origin"] = dict(title=clean(title.group(1)) if title else "", paras=[x for x in paras if not x.startswith("Sources:")], links=[[u, clean(t)] for u, t in links])
    m = re.search(r'<p[^>]*data-parity="more"[^>]*>(.*?)</p>', s, re.S)
    p["more"] = [[u, clean(t)] for u, t in re.findall(r'<a href="([^"]+)"[^>]*>(.*?)</a>', m.group(1))] if m else []
    m = re.search(r'<p[^>]*data-parity="ar"[^>]*>(.*?)</p>', s, re.S)
    p["ar"] = clean(m.group(1)) if m else None
    return p


def lesson_parts(lesson):
    """Tách các khối của một bài web."""
    parts = dict(video=None, goals=None, body=None, tryit=None, summary=None, vocab=None)
    for it in lesson["items"]:
        if it["hidden"]:
            continue
        if it["type"] == "video" and not parts["video"]:
            parts["video"] = it["payload"]
        elif it["type"] == "vocab_list":
            parts["vocab"] = it["payload"]
        elif it["type"] == "richtext":
            h = it["payload"].get("html", "")
            t = clean(h)
            if 'id="muc-1-' in h:
                parts["body"] = h
            elif "Lesson goals" in t or 'aria-label="Mục tiêu bài học"' in h:
                parts["goals"] = t
            elif t.startswith("Summary") or "Summary" in t[:12]:
                parts["summary"] = t
            elif "Try speaking" in t:
                parts["tryit"] = t
    return parts


def quick_review(vocab):
    """«Quick review» của bài web là danh sách thẻ ôn (vocab_list): cụm → nghĩa."""
    return [[i.get("term", ""), i.get("meaning", "")] for i in (vocab or {}).get("items", [])]


def guess_first(body):
    """«Guess first»: câu dặn, sáu cụm cần nối và các nghĩa (đã xáo)."""
    m = re.search(r'id="muc-doan-truoc[^"]*"[^>]*>.*?</h2>(.*?)(?=<h2 id="muc-)', body, re.S)
    if not m:
        return None
    a = m.group(1)
    intro = re.search(r"<p[^>]*>(.*?)</p>", a, re.S)
    items = re.search(r"data-match-items[^>]*>(.*?)</ol>", a, re.S)
    choices = re.search(r"data-match-choices[^>]*>(.*?)</ol>", a, re.S)
    lis = lambda x: [clean(v) for v in re.findall(r"<li[^>]*>(.*?)</li>", x.group(1), re.S)] if x else []
    out = clean(intro.group(1)) if intro else ""
    return f"{out}\nCụm: " + "; ".join(lis(items)) + "\nNghĩa (xáo trộn): " + "; ".join(lis(choices))


# ———————————————————————— phim ————————————————————————

def load_soat():
    """Kết quả soát tự động từng khung (out-b/soat.json: {khoá: {ok, problems}}); không đọc được thì {} — khung ghi «chưa soát», không đoán."""
    for base in OUTS:
        p = os.path.join(base, "soat.json")
        if os.path.exists(p):
            try:
                with open(p, encoding="utf-8") as f:
                    return json.load(f)
            except (OSError, ValueError):
                return {}
    return {}


def redo_count(key):
    """Số lần khung bị loại rồi sinh lại: mỗi bản bị loại được cất thành <khoá>.bo<hạt giống>.png cạnh ảnh hiện tại."""
    src = find(f"khung-bai/{key}.png")
    if not src:
        return 0
    stem = os.path.basename(src)[:-4] + ".bo"
    return sum(1 for n in os.listdir(os.path.dirname(src)) if n.startswith(stem))


def frame_verdict(key, soat, has_img):
    """(ghi chú, trạng thái) của một khung: đạt / chưa đạt kèm lý do / chưa soát, và số lần làm lại."""
    if not has_img:
        return "", None
    n = redo_count(key)
    redo = f" · đã làm lại {n} lần" if n else ""
    v = soat.get(key)
    if v is None:
        return "Chưa soát" + redo, None
    if v.get("ok"):
        return "Đạt (máy soát)" + redo, None
    return "Chưa đạt: " + "; ".join(v.get("problems") or ["không rõ lý do"]) + redo, None


def film_comps(code, films, failed=None, soat=None, held=None):
    f = films.get(code)
    failed, soat = failed or {}, soat or {}
    comps = []
    if not f:
        why = failed.get(code)
        wait = (held or {}).get(code)
        if wait:
            comps.append(comp("script", G_MEDIA, "Kịch bản phim 4 cảnh", "idiom", "text", None, "todo", "Chưa làm phim: " + wait["reason"]))
        elif why:
            comps.append(comp("script", G_MEDIA, "Kịch bản phim 4 cảnh", "idiom", "text", None, "todo",
                              "Đã soạn nhưng chưa đạt: " + "; ".join(why)))
        else:
            comps.append(comp("script", G_MEDIA, "Kịch bản phim 4 cảnh", "idiom", "text", None, "todo", "Chưa có kịch bản (Qwen đang soạn hoặc chưa tới Book này)"))
    else:
        shots = [dict(frame=FRAMES[i], who=s["who"], line=s["en"], before=s["before"], after=s["after"], img=s["img"], ref=s["ref"]) for i, s in enumerate(f["shots"])]
        comps.append(comp("script", G_MEDIA, "Kịch bản phim 4 cảnh (lời thoại, hình, ai xuất hiện)", "idiom", "script",
                          dict(hl=f["hl"], sense=f["sense_en"], ask=f["ask_en"], shots=shots), "wip" if f.get("review") else "ok",
                          "Cần người xem lại (Qwen soát còn chê): " + "; ".join(f["review"]) if f.get("review") else ""))
    for fr in FRAMES:
        src = find(f"khung-bai/{code}-{fr}.png")
        rel = media("img", src, f"f-{code}-{fr}.jpg") if src else None
        note = frame_verdict(f"{code}-{fr}", soat, bool(rel))[0] if rel else ("Có kịch bản, đang đợi sinh ảnh" if f else "Chưa có kịch bản")
        comps.append(comp("frame-" + fr, G_MEDIA, "Ảnh cảnh " + FRAME_NAME[fr], "idiom", "image", rel, "ok" if rel else ("wip" if f else "todo"), note))
    for n in range(1, 5):
        src = find(f"clips/{code}-c{n}.mp4")
        rel = media("vid", src, f"c-{code}-{n}.mp4") if src else None
        comps.append(comp(f"clip-{n}", G_MEDIA, f"Clip cảnh {n} (8–10 giây, có giọng nói)", "idiom", "video", rel, "ok" if rel else "todo",
                          "" if rel else "Chưa làm: theo ý thầy, sinh clip sau khi ảnh của mọi Book xong"))
    return comps


# ———————————————————————— lắp từng Book ————————————————————————

def tally_comps(obj, T):
    """Cộng dồn {khoá thành phần: [số có (st=ok), tổng, số khung đạt, số khung chưa đạt]} từ dữ liệu một Book."""
    if isinstance(obj, dict):
        if "k" in obj and "st" in obj and "t" in obj:
            t = T.setdefault(obj["k"], [0, 0, 0, 0])
            t[1] += 1
            t[0] += obj["st"] == "ok"
            if obj["k"].startswith("frame-") and obj.get("v"):
                note = obj.get("note") or ""
                t[2] += note.startswith("Đạt")
                t[3] += note.startswith("Chưa đạt")
        for v in obj.values():
            tally_comps(v, T)
    elif isinstance(obj, list):
        for v in obj:
            tally_comps(v, T)


def lesson_song(n, songs=os.path.expanduser("~/song/out/lessons/sach")):
    """Video bài hát đã dựng của Lesson n (máy 232), chưa có thì None. Tên tệp đánh theo Book và số bài trong Book."""
    path = os.path.join(songs, f"book{(n - 1) // 5 + 1}-l{(n - 1) % 5 + 1}.mp4")
    return path if os.path.exists(path) else None


def live_faces(books=None):
    """Nhân vật đã có clip chân dung cử động (fam-<id>-cN.mp4). Chỉ tính tên đúng khuôn <tên> hoặc <tên>_b<N>: tệp sao lưu
    (fam-alfie-c5.bo-alfie.mp4…) không phải nhân vật. books: chỉ tính Book 1..books, để tử số cùng phạm vi với mẫu số n_books × 12
    (17/12/2026: trang ghi 434/420 vì đếm cả Book 36 và 2 tệp sao lưu)."""
    found = set()
    for o in OUTS:
        for p in glob.glob(os.path.join(o, "clips", "fam-*.mp4")):
            m = re.fullmatch(r"fam-([a-z]+(?:_b(\d+))?)-c\d+\.mp4", os.path.basename(p))
            if m and (books is None or int(m.group(2) or 1) <= books):
                found.add(m.group(1))
    return found


# Mô hình đang dùng: (tên, ngày phát hành, bản cụ thể, làm việc gì, tệp trên máy 232) (thầy 10/12/2026).
# Ngày cập nhật trên máy lấy từ tệp thật. Ngày phát hành gõ tay theo trang gốc, tra ngày 10/12/2026; thay mô hình thì sửa cả ngày này:
#   Qwen: README QwenLM/Qwen3.5 và QwenLM/Qwen-Image · LTX-2.5: docs.ltx.io/api-changelog/2026/8/11 · CosyVoice2: README FunAudioLLM/CosyVoice
#   (chỉ ghi tháng) · Whisper: CHANGELOG openai/whisper (v20231106) · ACE-Step 1.5: arXiv 2602.00744 nộp 31/01/2026, nguồn khác ghi 28/01 nên
#   chỉ ghi tháng · Kokoro: model card hexgrad/Kokoro-82M.
_M = "/data/data/models"
MODELS = [
    ("Qwen 3.5 35B", "24/02/2026", "Qwen3.5-35B-A3B, nén GPTQ Int4", "Viết kịch bản, bài học, mẹo nhớ; soát ảnh", f"{_M}/Qwen3.5-35B-A3B-GPTQ-Int4"),
    ("Qwen-Image-2512", "31/12/2025", "qwen_image_2512_fp8_e4m3fn", "Vẽ chân dung nhân vật và tranh mực", f"{_M}/genai/models/image/diffusion_models/qwen_image_2512_fp8_e4m3fn.safetensors"),
    ("Qwen-Image-Edit-2511", "23/12/2025", "qwen_image_edit_2511_fp8mixed", "Vẽ ảnh 4 cảnh theo chân dung, giữ mặt và trang phục", f"{_M}/genai/models/image/diffusion_models/qwen_image_edit_2511_fp8mixed.safetensors"),
    ("LTX-2.5 22B", "11/08/2026", "ltx-2.5-22b-distilled, nén int8", "Làm clip phim có lời thoại và chân dung cử động", f"{_M}/genai/models/video/diffusion_models/ltx-2.5-22b-distilled-transformer-comfy-int8-convrot.safetensors"),
    ("Whisper", "06/11/2023", "faster-whisper large-v3", "Nghe lại lời thoại, canh phụ đề", "~/vidgen-render/voiceclone/hf/whisper/models--Systran--faster-whisper-large-v3"),
    ("ACE-Step", "01/2026", "ACE-Step 1.5 (acestep-v15-turbo)", "Làm nhạc bài hát", "~/vidgen-render/music/ACE-Step-1.5/checkpoints/acestep-v15-turbo"),
    ("Kokoro", "27/01/2025", "Kokoro v1.0, giọng af_heart", "Đọc thành ngữ và câu ví dụ", f"{_M}/tts-router/hf/kokoro/kokoro-v1_0.pth"),
]


def model_list():
    out = []
    for name, released, detail, use, path in MODELS:
        p = os.path.expanduser(path)
        day = time.strftime("%d/%m/%Y", time.localtime(os.path.getmtime(p))) if os.path.exists(p) else None
        out.append(dict(name=name, released=released, detail=detail, use=use, day=day))
    return out


def live_clips():
    """Bản nhẹ clip chân dung cử động của từng nhân vật, để xem ngay trên trang."""
    out = []
    for who in sorted(live_faces()):
        src = (who == "rosie" and find("clips/fam-rosie-c3.mp4")) or find(f"clips/fam-{who}-c2.mp4")
        v = media("pingpong", src, f"live2-{who}.mp4") if src else None     # đổi tên tệp để trình duyệt không dùng bản cũ đã lưu
        if v:
            out.append(dict(id=who, v=v))
    return out


# ———————————————————————— sản phẩm đi kèm: thẻ flashcard, mô hình 3D, video dọc (thầy 10/12/2026) ————————————————————————

CARDS_DIR = os.environ.get("XEM_CARDS", os.path.expanduser("~/idiom-film/the-book1"))     # the.json + png/ do the/render_cards.py dựng
SHORTS_DIR = os.environ.get("XEM_SHORTS", os.path.expanduser("~/idiom-film/video-doc"))   # *.mp4 + ten.json {tên tệp: tên hiện trên trang}


def card_list():
    path = os.path.join(CARDS_DIR, "the.json")
    if not os.path.exists(path):
        return []
    out = []
    for c in json.load(open(path, encoding="utf-8")):
        sides = []
        for side in ("truoc", "sau"):
            src = os.path.join(CARDS_DIR, "png", f"{c['number']:02d}-{c['code']}-{side}.png")
            sides.append(media("img", src, f"the-{c['code']}-{side}.jpg") if os.path.exists(src) else None)
        out.append(dict(code=c["code"], book=c["book"], n=c["number"], name=c["name"], front=sides[0], back=sides[1]))
    return out


def short_list():
    out = []
    titles = os.path.join(SHORTS_DIR, "ten.json")
    titles = json.load(open(titles, encoding="utf-8")) if os.path.exists(titles) else {}
    for f in sorted(os.listdir(SHORTS_DIR)) if os.path.isdir(SHORTS_DIR) else []:
        if f.endswith(".mp4"):
            v = media("tall", os.path.join(SHORTS_DIR, f), f"doc-{f}")
            if v:
                out.append(dict(name=titles.get(f[:-4], f[:-4].replace("-", " ")), v=v))
    return out


def model3d_list():
    path = os.environ.get("XEM_AR_3D", os.path.join(HERE, "..", "..", "..", "..", "src", "lib", "ar", "models3d.json"))
    if not os.path.exists(path):
        return []
    return [dict(id=m["id"], name=m["term"], meaning=m["meaning"], img=m.get("poster") or f"{m['base']}/00.{m['ext']}") for m in json.load(open(path, encoding="utf-8")).get("english-idioms", [])]


def model_prompts():
    """Nguyên văn câu lệnh gửi mô hình ở từng bước (cau_lenh.py, chạy riêng vì nó nạp cả mã dây chuyền)."""
    try:
        script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cau_lenh.py")
        got = subprocess.run([sys.executable, script], capture_output=True, text=True, timeout=300, check=True)
        return json.loads(got.stdout)
    except (OSError, ValueError, subprocess.SubprocessError) as e:
        print("không lấy được câu lệnh:", type(e).__name__, flush=True)
        return {}


SHORTS_STATES = (os.path.expanduser("~/idiom-shorts/state.json"), os.path.expanduser("~/idiom-shorts/anh-state.json"))


def shorts_made(paths=SHORTS_STATES, books=35):
    """Số thành ngữ đã dựng và gửi video dọc: loại 4 video của Book 1 (state.json) cộng loại ảnh của Book 2 trở đi (anh-state.json),
    mỗi mã cụm tính một lần, chỉ Book 1..books (bản mẫu «mau» không tính). Tệp chính không đọc được thì None, không đoán."""
    codes = set()
    for i, path in enumerate(paths):
        try:
            with open(path, encoding="utf-8") as f:
                data = json.load(f)
        except (OSError, ValueError):
            if i == 0:
                return None
            continue
        for code, v in data.items():
            m = re.fullmatch(r"(\d{3})[a-z]", code)
            if m and isinstance(v, dict) and v.get("sent") and 1 <= (int(m.group(1)) - 600 - 1) // 5 + 1 <= books:
                codes.add(code)
    return len(codes)


def flow_progress(T, books_onweb, n_books, idioms_onweb, cards=0, shorts=None, models=()):
    """Mức đã làm của từng bước quy trình (xem.html, kiểu xem «Quy trình»). Mỗi mục: khoá, đã có, tổng, đơn vị, ghi chú.
    Số đếm theo thành phần mà trang này đã đo; bước nào trang chưa đo riêng thì không có số (done = None), không đoán."""
    g = lambda k: T.get(k, [0, 0, 0, 0])
    frames = [g(f"frame-{f}") for f in FRAMES]
    f_have, f_tot = sum(x[0] for x in frames), sum(x[1] for x in frames)
    f_pass, f_bad = sum(x[2] for x in frames), sum(x[3] for x in frames)
    clips = [g(f"clip-{n}") for n in range(1, 5)]
    names = ", ".join(m["name"] for m in models)
    out = [
        dict(k="cards", done=cards, total=n_books * 30, unit="thẻ đã dựng file in"),
        dict(k="shorts", done=shorts, total=None if shorts is None else n_books * 30, unit="thành ngữ đã có video dọc", note="Book 1 có 4 video mỗi cụm; Book 2 trở đi có 1 video loại ảnh mỗi cụm"),
        dict(k="models3d", done=None, total=None, unit="mô hình", note=f"{len(models)} mô hình xem 360° trên web ({names}); chưa có bản in 3D"),
        dict(k="idioms", done=g("meaning")[1], total=n_books * 30, unit="thành ngữ đã chọn và xếp bài"),
        dict(k="script", done=g("script")[0], total=g("script")[1], unit="kịch bản"),
        dict(k="portraits", done=g("portraits")[0], total=g("portraits")[1], unit="Book đủ chân dung"),
        dict(k="frames", done=f_have, total=f_tot, unit="ảnh khung", note=f"trong đó {f_pass} đạt máy soát, {f_bad} chưa đạt, phần còn lại (Book 1) chưa soát"),
        dict(k="clips", done=sum(x[0] for x in clips), total=sum(x[1] for x in clips), unit="clip"),
        dict(k="assemble", done=None, total=None, unit="phim", note="trang này chưa đo riêng bước ráp; xem bước 7"),
        dict(k="publish", done=g("film")[0], total=g("film")[1], unit="phim đã trên bài web"),
        dict(k="flipbook", done=g("flipbook")[0], total=g("flipbook")[1], unit="Book có sách lật"),
        dict(k="web", done=idioms_onweb, total=g("meaning")[1], unit="thành ngữ có bài trên web", note=f"{books_onweb}/{n_books} Book đã có bài trên web"),
        dict(k="pictures", done=g("picture")[0], total=g("picture")[1], unit="tranh mực"),
        dict(k="audio", done=g("audio")[0], total=g("audio")[1], unit="thành ngữ có tiếng đọc"),
        dict(k="ipa", done=g("ipa")[0], total=g("ipa")[1], unit="thành ngữ có IPA trên web", note=f"mẹo nhớ trên web: {g('tip')[0]}/{g('tip')[1]}"),
        dict(k="song", done=g("lsong")[0] + g("song")[0], total=g("lsong")[1] + g("song")[1], unit="bài hát",
             note=f"bài của Lesson {g('lsong')[0]}/{g('lsong')[1]} · bài của Book {g('song')[0]}/{g('song')[1]}"),
        dict(k="ar", done=g("ar")[0], total=g("ar")[1], unit="thành ngữ có nhân vật AR"),
        dict(k="live", done=len(live_faces(n_books)), total=n_books * 12, unit="nhân vật có chân dung cử động (cả 35 Book)"),
    ]
    return out


def main():
    only = int(sys.argv[sys.argv.index("--book") + 1]) if "--book" in sys.argv else None
    sys.path.insert(0, CODE)
    os.chdir(CODE)
    import lessons as filmlib  # noqa: PLC0415   (nạp Book 1 và books/bNN.json vào LESSON_FILMS)
    import books as bookslib   # noqa: PLC0415
    films = filmlib.LESSON_FILMS
    bdata = bookslib.load()
    soat = load_soat()

    plates = story_plates()
    ar_pics, ar_spins = ar_sources()
    web = json.load(open(LESSONS, encoding="utf-8"))
    syl = json.load(open(os.path.join(SYLL, "syllabus.json"), encoding="utf-8"))
    names = json.load(open(os.path.join(SYLL, "module_names.json"), encoding="utf-8"))
    syl_by_n = {l["n"]: l for l in syl["lessons"]}
    web_by_book = {}
    for l in web:
        m = re.match(r"Book (\d+):", l["module"])
        if not m:
            continue
        e = web_by_book.setdefault(int(m.group(1)), {"start": None, "lessons": {}})
        n = re.match(r"Lesson (\d+) ·", l["title"])
        if n:
            e["lessons"][int(n.group(1))] = l
        elif l["title"].startswith("Start here"):
            e["start"] = l

    T = {}
    index = dict(updated=subprocess.run(["date", "-u", "+%Y-%m-%d %H:%M UTC"], capture_output=True, text=True).stdout.strip(), books=[])
    os.makedirs(os.path.join(OUT, "d"), exist_ok=True)
    index["series"] = [
        comp("series-rosie", G_SHARED, "Nhà Rosie: nhân vật gốc, giọng nói, bối cảnh Mỹ", "series", "text",
             "Mọi phim dùng chung bộ 28 nhân vật của khoá. Mỗi Book đổi trang phục nhưng giữ mặt và dáng. Phim giữ nguyên giọng do LTX tạo trong clip.", "ok"),
        comp("series-rules", G_SHARED, "Luật làm phim", "series", "text",
             "Cảnh 1–2 cùng một cặp nhân vật; cảnh 3 ở lại chỗ cảnh 2; mỗi câu thoại tối đa 8 từ; trong hình không có chữ; Full HD; ông Arthur luôn đội mũ lưỡi trai; "
             "mỗi Book một bộ trang phục và không đổi trong Book.", "ok"),
    ]
    total = 0
    for b in range(1, 36):
        if only and b != only:
            continue
        w = web_by_book.get(b)
        lesson_ns = sorted(w["lessons"]) if w else list(range(5 * b - 4, 5 * b + 1))
        bd = bdata.get(b)
        if bd:
            cast_ids = [f"{c}_b{b}" for c in bd["cast"]]
        else:
            cast_ids = []
            for n in lesson_ns:
                for i in range(6):
                    f = films.get(f"bai{600 + n}{'abcdef'[i]}")
                    for s in (f["shots"] if f else []):
                        for x in s["who"]:
                            if x not in cast_ids:
                                cast_ids.append(x)
        portraits = []
        for pid in cast_ids:
            src = find(f"bo-nhan-vat/{pid}.png")
            rel = media("img", src, f"p-{pid}.jpg") if src else None
            base = pid.rsplit("_b", 1)[0] if re.search(r"_b\d+$", pid) else pid
            portraits.append(dict(id=pid, name=base, img=rel, outfit=((bd or {}).get("outfits", {}).get(base) or {}).get("outfit")))
        have = sum(1 for p in portraits if p["img"])
        bc = [comp("portraits", G_SHARED, f"Dàn nhân vật của Book {b} (chân dung, trang phục riêng của Book)", "book", "portraits", portraits,
                   "ok" if portraits and have == len(portraits) else ("wip" if portraits else "todo"),
                   f"{have}/{len(portraits)} chân dung đã có ảnh" if portraits else "Chưa chọn dàn nhân vật")]
        cover = find("bia/b1-art.jpg") if b == 1 else find(f"bia/book-{b}.png")
        rel = media("img", cover, f"cover-{b}.jpg") if cover else None
        bc.append(comp("cover", G_SHARED, "Bìa Book", "book", "image", rel, "ok" if rel else "unk", "" if rel else "Chưa xác minh: chưa thấy tệp bìa của Book này"))
        if w and w["start"]:
            vis = [i for i in w["start"]["items"] if not i["hidden"] and i["type"] == "richtext"]
            bc.append(comp("start", G_SHARED, "Bài «Start here» của Book", "book", "text", clean(vis[0]["payload"]["html"])[:700] if vis else None, "ok" if vis else "todo"))
        else:
            bc.append(comp("start", G_SHARED, "Bài «Start here» của Book", "book", "text", None, "todo", "Book chưa lên web"))
        bc.append(comp("flipbook", G_SHARED, "Sách lật (Hear it, Dictation, Song studio, PDF in)", "book", "links",
                       [["/read/english-idioms/index.html", "Mở sách lật Book 1"]] if b == 1 else [], "ok" if b == 1 else "todo", "" if b == 1 else "Chưa dựng sách lật cho Book này"))
        bc.append(comp("song", G_SHARED, "Bài hát cả Book (Song studio: điền từ, karaoke)", "book", "text", "«Leo's First Week»" if b == 1 else None,
                       "ok" if b == 1 else "todo", "" if b == 1 else "Chưa làm bài hát cho Book này"))

        lessons_out = []
        for n in lesson_ns:
            wl = (w or {}).get("lessons", {}).get(n)
            sl = syl_by_n.get(n)
            if not sl:
                continue
            parts = lesson_parts(wl) if wl else {}
            body = parts.get("body")
            sections = read_sections(body) if body else []
            parsed = {nm.lower(): parse_idiom(s) for nm, s in sections}
            lc = []
            v = parts.get("video")
            lc.append(comp("lvideo", G_SHARED, "Video mở bài (giới thiệu cả bài)", "lesson", "video", v.get("url") if v else None, "ok" if v else "todo",
                           f"{v.get('durationSec', '?')} giây" if v else "Bài chưa có video mở bài"))
            # mỗi Lesson một bài hát (thầy chốt 10/12/2026: 175 bài của Lesson + 35 bài của Book = 210)
            song = lesson_song(n)
            lc.append(comp("lsong", G_SHARED, "Bài hát của Lesson (hình ghép từ clip phim)", "lesson", "video",
                           media("video", song, f"lsong-{n}.mp4") if song else None, "ok" if song else "todo", "" if song else "Chưa làm bài hát cho Lesson này"))
            lc.append(comp("goals", G_PRACTICE, "Mục tiêu bài học", "lesson", "text", parts.get("goals"), "ok" if parts.get("goals") else "todo"))
            lc.append(comp("guess", G_PRACTICE, "«Guess first»: nối thành ngữ với nghĩa", "lesson", "text", guess_first(body) if body else None, "ok" if body else "todo"))
            qr = quick_review(parts.get("vocab"))
            lc.append(comp("qr", G_PRACTICE, "«Quick review»: danh sách thẻ ôn thành ngữ – nghĩa", "lesson", "table", qr, "ok" if qr else "todo"))
            qs = []
            for q in (wl or {}).get("quizzes", []):
                if not q["hidden"]:
                    qs += q["questions"]
            lc.append(comp("quiz", G_PRACTICE, f"Quiz của bài ({len(qs)} câu)", "lesson", "quiz", qs, "ok" if qs else "todo"))
            lc.append(comp("try", G_PRACTICE, "«Try speaking, try writing» (Rosie nhận xét câu người học)", "lesson", "text", parts.get("tryit"), "ok" if parts.get("tryit") else "todo"))
            lc.append(comp("summary", G_PRACTICE, "Summary cuối bài", "lesson", "text", parts.get("summary"), "ok" if parts.get("summary") else "todo"))
            vocab = {(i.get("term") or "").lower(): i for i in (parts.get("vocab") or {}).get("items", [])}

            idioms = []
            for idx, si in enumerate(sl["idioms"]):
                name = si["i"]
                code = f"bai{600 + n}{'abcdef'[idx]}"
                p = parsed.get(name.lower()) or {}
                if not p and len(sections) == len(sl["idioms"]):
                    p = parsed.get(sections[idx][0].lower(), {})
                ok = lambda x: "ok" if x else "todo"
                cs = [comp("name", G_TEXT, "Idiom (tên cụm)", "idiom", "text", name, "ok", f"mức {si.get('level', '?')} · họ chủ đề «{sl.get('family', '')}» (đề cương)"),
                      comp("ipa", G_TEXT, "IPA giọng Mỹ", "idiom", "text", p.get("ipa"), ok(p.get("ipa")), "" if p.get("ipa") else "Chưa có IPA trên bài web"),
                      comp("audio", G_TEXT, "Tiếng đọc cụm (nút «Hear it»)", "idiom", "audio", p.get("audio"), ok(p.get("audio"))),
                      comp("meaning", G_TEXT, "Nghĩa", "idiom", "text", p.get("meaning") or si.get("m"), "ok"),
                      comp("register", G_TEXT, "Register (sắc thái)", "idiom", "text", p.get("register"), ok(p.get("register"))),
                      comp("examples", G_TEXT, "Ví dụ", "idiom", "list", p.get("examples"), ok(p.get("examples")), f"{len(p.get('examples') or [])} câu"),
                      comp("tip", G_TEXT, "Mẹo nhớ (Practice tip)", "idiom", "text", p.get("tip"), ok(p.get("tip")))]
                o = p.get("origin")
                cs.append(comp("origin", G_TEXT, "Chuyện nguồn gốc kèm nguồn tra cứu", "idiom", "origin", o, "ok" if o else "na", "" if o else "Không có: chỉ làm khi tìm được nguồn thật, không bịa"))
                pl = plates.get(name.lower().replace("\u2019", "'"))
                if not o:
                    cs.append(comp("og-art", G_TEXT, "Tranh to trước trang chuyện nguồn gốc (sách lật)", "idiom", "image", None, "na", "Không có chuyện nguồn gốc nên không có tranh này"))
                else:
                    pf = plate_file(pl[0]) if pl else None
                    url = media("img", pf, f"og-{pl[0]}.jpg") if pf else None
                    if url:
                        cs.append(comp("og-art", G_TEXT, "Tranh to trước trang chuyện nguồn gốc (sách lật)", "idiom", "image", url, "ok", pl[1]))
                    elif pl:
                        cs.append(comp("og-art", G_TEXT, "Tranh to trước trang chuyện nguồn gốc (sách lật)", "idiom", "image", None, "wip", f"Đã khai trong sách («{pl[1]}») nhưng tệp tranh chưa vẽ xong"))
                    else:
                        cs.append(comp("og-art", G_TEXT, "Tranh to trước trang chuyện nguồn gốc (sách lật)", "idiom", "image", None, "todo", "Chưa vẽ: sách đang dùng tranh trang trí chung cho trang này"))
                cs.append(comp("more", G_TEXT, "Đọc thêm: liên kết từ điển", "idiom", "links", p.get("more"), ok(p.get("more"))))
                vc = vocab.get(name.lower())
                cs.append(ar_comp(name, vc, p.get("film"), ar_pics, ar_spins))
                cs.append(comp("vocab", G_PRACTICE, "Thẻ ôn từ (lật thẻ: nghĩa, ví dụ, tình huống)", "idiom", "vocab",
                               dict(meaning=vc.get("meaning"), example=vc.get("example"), situation=vc.get("situation"), audio=vc.get("audioUrl")) if vc else None, ok(vc)))
                cs.append(comp("picture", G_MEDIA, "Tranh mực (một tranh dùng cả trên bài web và trong sách lật, cũng là tranh quét AR)", "idiom", "image", p.get("picture"), ok(p.get("picture"))))
                fm = p.get("film")
                cs.append(comp("film", G_MEDIA, "Phim ráp hoàn chỉnh của thành ngữ (đang trên bài web)", "idiom", "video", fm["src"] if fm else None, "ok" if fm else "todo",
                               "" if fm else "Bài web chưa gắn phim ráp cho thành ngữ này", poster=(fm or {}).get("poster"), vtt=(fm or {}).get("vtt")))
                cs += film_comps(code, films, (bd or {}).get("failed"), soat, (bd or {}).get("held"))
                mine = []
                for q in qs:
                    txt = (q["prompt"] + " " + " ".join(x["label"] for x in q["options"])).lower()
                    hit = [x["i"] for x in sl["idioms"] if x["i"].lower() in txt]
                    if hit == [name]:
                        mine.append(q)
                cs.append(comp("myquiz", G_PRACTICE, "Câu quiz chỉ nhắc thành ngữ này", "idiom", "quiz", mine, "ok" if mine else "na", "" if mine else "Không có câu nào chỉ nhắc riêng thành ngữ này"))
                idioms.append(dict(i=idx + 1, name=name, level=si.get("level"), code=code, comps=cs))
                total += 1
            lessons_out.append(dict(n=n, title=(wl["title"] if wl else f"Lesson {n} · {sl['title']}"), onweb=bool(wl), comps=lc, idioms=idioms))

        n_idioms = sum(len(l["idioms"]) for l in lessons_out)
        data = dict(book=b, name=names.get(str(b), ""), onweb=bool(w), comps=bc, lessons=lessons_out)
        tally_comps(data, T)
        json.dump(data, open(os.path.join(OUT, "d", f"b{b:02d}.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        own = {}
        tally_comps(data, own)      # số có / tổng của riêng Book này, để bảng xem nhanh tô màu từng Book
        index["books"].append(dict(book=b, name=names.get(str(b), ""), onweb=bool(w), lessons=len(lessons_out), idioms=n_idioms,
                                   t={k: v[:2] for k, v in own.items()}))
        print(f"Book {b}: {n_idioms} thành ngữ", flush=True)

    if not only:
        index["models"] = model_list()
        index["live"] = live_clips()
        index["cards"] = card_list()
        index["shorts"] = short_list()
        index["models3d"] = model3d_list()
        index["flow"] = flow_progress(T, sum(1 for x in index["books"] if x["onweb"]), len(index["books"]), sum(x["idioms"] for x in index["books"] if x["onweb"]),
                                      cards=len(index["cards"]), shorts=shorts_made(), models=index["models3d"])
        index["prompts"] = model_prompts()
        json.dump(index, open(os.path.join(OUT, "d", "index.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    page = os.path.join(HERE, "xem.html")
    if os.path.exists(page):
        open(os.path.join(OUT, "xem.html"), "w", encoding="utf-8").write(open(page, encoding="utf-8").read())
    print("xong", total, "thành ngữ →", OUT)


if __name__ == "__main__":
    main()
