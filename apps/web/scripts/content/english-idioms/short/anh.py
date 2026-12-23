"""Short loại ảnh (thầy 13/12/2026): thành ngữ Book 2 trở đi đủ 4 tranh cảnh máy soát đạt thì dựng ngay một video dọc
(thầy 15/12/2026: «Máy đạt, đăng hết», không chờ người bấm [Đạt]; clip phim thì vẫn chờ),
tranh thay cho clip, lời thoại đọc bằng giọng tiếng Anh của Vidgen (mỗi nhân vật một giọng). Bản phim làm sau, hai loại cùng tồn tại
(tên và id của bản ảnh có «-anh-»).

Trước khi thầy duyệt mẫu: chỉ dựng đúng MỘT bản mẫu, không đăng lên /shorts (video/fetch_shorts.py trên 224 đưa nó vào trang chỉ người
dạy xem được). Thầy đồng ý thì tạo tệp ~/idiom-shorts/dang-anh: từ đó dựng hàng loạt và đăng.

Chữ trên thẻ (tên, phiên âm, nghĩa, ví dụ, tranh) lấy từ bài học trên web: 224 (the/gui_224.py) gửi sang qua hàng đợi Vidgen.
auto_shorts.py gọi run_once() mỗi lượt.
"""
import glob
import hashlib
import io
import json
import os
import time
import urllib.request
import zipfile

import auto_shorts as s

CARDS_KIND = "idiom-shorts-cards"                                   # 224 → 232: chữ thẻ của mọi bài Book 2 trở đi
PREVIEW_KIND = "idiom-shorts-preview"                               # 232 → 224: bản mẫu chờ thầy xem
PUBLISH = os.path.join(s.BASE, "dang-anh")
STATE = os.path.join(s.BASE, "anh-state.json")
CARDS = os.path.join(s.BASE, "anh-cards.json")
BOOKS = os.path.join(s.FILM, "code-b", "film", "books")
OUT = os.path.join(s.FILM, "out-b")
WEB = "http://10.2.13.55:8004"                                      # web trên 224, gọi thẳng trong mạng nội bộ
VERSION = "a1"
LEAD, TAIL = 0.7, 1.4                                               # nghỉ trước câu nói và sau câu nói trong một cảnh

# mô tả giọng trong books/bNN.json → (giọng Vidgen, nâng hạ cao độ, tốc độ đọc). Không hai nhân vật nào trùng cả giọng lẫn cao độ.
VOICES = {
    "a cheerful little American girl, bright clear voice": ("af_sky", 1.24, 1.0),               # Rosie
    "a bold energetic eight-year-old American girl": ("af_jessica", 1.2, 1.05),                 # Tilly
    "a clever eleven-year-old American girl, precise confident voice": ("af_river", 1.14, 0.97),  # Ivy
    "a soft cheerful elderly American woman": ("af_sarah", 0.95, 0.9),                          # June
    "a shrill gossipy older American woman": ("af_alloy", 1.06, 1.05),
    "a calm authoritative older American woman": ("af_nicole", 0.94, 0.95),
    "a loud encouraging American woman, clipped sporty voice": ("af_bella", 1.0, 1.08),
    "a firm friendly American policewoman": ("af_kore", 0.98, 1.0),
    "a careful slightly anxious American woman": ("af_nova", 1.02, 0.95),
    "a calm kind American woman doctor": ("af_aoede", 1.0, 0.95),
    "a rapid eager American woman reporter": ("af_jessica", 1.0, 1.12),
    "a confident young American woman, lively voice": ("af_heart", 1.03, 1.02),
    "a brisk friendly American woman in her thirties": ("af_river", 1.0, 1.05),
    "a lively nine-year-old American boy, quick excited voice": ("am_puck", 1.3, 1.08),         # Oscar
    "a very small American boy, high sweet voice, simple words": ("am_liam", 1.45, 0.92),       # Alfie
    "a dry bored American teenage boy": ("am_echo", 1.12, 0.9),
    "a warm elderly American man, gentle gravelly voice": ("am_onyx", 0.93, 0.9),               # Arthur
    "a slow rumbling rural American man": ("am_eric", 0.88, 0.85),
    "a smooth boastful American man in his fifties": ("am_michael", 0.95, 0.97),
    "a laid-back low-voiced American man": ("am_adam", 0.94, 0.92),
    "a gentle deep-voiced American teacher": ("am_fenrir", 0.96, 0.95),
    "a hearty good-natured American man around forty": ("am_michael", 1.02, 1.03),
    "an eager young American man, quick slightly nervous voice": ("am_liam", 1.04, 1.12),
    "a booming cheerful American market trader": ("am_adam", 1.0, 1.08),
}
STYLE_NAMES = {"v01": "01 phim ở giữa", "v03": "03 lia máy theo người nói", "v05": "05 bốn khung cuộn lên", "v07": "07 đố ba đáp án"}


# ---------------------------------------------------------------- phần tính, không đụng máy chủ

def voice_for(description):
    if description not in VOICES:
        raise s.Skip(f"chưa chọn giọng cho nhân vật «{description}»")
    return VOICES[description]


def speed_at(speed, attempt):
    """Lần dựng sau đọc nhanh hay chậm hơn một chút: đọc y như cũ thì máy nghe lại ra y lỗi cũ (23/12/2026: 7 thành ngữ lặp hơn 20 lần)."""
    return round(speed * (1.0, 1.08, 0.92)[attempt % 3], 3)


def is_picture(data):
    """webp, jpg hoặc png: ba loại ảnh bài học đang dùng (trang lỗi HTML thì không)."""
    return (data[:4] == b"RIFF" and data[8:12] == b"WEBP") or data[:3] == b"\xff\xd8\xff" or data[:8] == b"\x89PNG\r\n\x1a\n"


def lesson_of(code):
    return int(code[:3]) - 600


def by_name(cards):
    return {(c["lesson"], c["name"].strip().lower()): c for c in cards}


def passed_frames(code, verdicts, film_out):
    """Đường dẫn bốn khung của một thành ngữ nếu khung nào cũng đạt đúng bản đang có (máy soát hay người duyệt); không thì None."""
    paths = []
    for part in ("den", "F", "T", "P"):
        entry = verdicts.get(f"bai{code}-{part}") or {}
        path = os.path.join(film_out, "khung-bai", f"bai{code}-{part}.png")
        if not (entry.get("ok") and os.path.exists(path) and entry.get("md5") == s.file_md5(path)):
            return None
        paths.append(path)
    return paths


def ready(films, cards, approved):
    """[(mã, phim, thẻ, dấu)] phim Book 2 trở đi (Book 1 đã có video dọc loại phim) có đủ 4 tranh đạt và đủ chữ thẻ.
    `approved(mã)`: dấu của bốn tranh dùng được, hoặc None."""
    out = []
    for key in sorted(films):
        code, film = key[3:], films[key]
        if lesson_of(code) < 6:
            continue
        card = cards.get((lesson_of(code), film["idiom"].strip().lower()))
        if not card or not card.get("meaning") or len(card.get("examples") or []) < 3 or not card.get("picture"):
            continue
        marks = approved(code)
        if not marks:
            continue
        said = [(x["en"], x["voice"]) for x in film["shots"]]
        text = json.dumps([VERSION, card["name"], card.get("ipa"), card["meaning"], card["examples"][:3], card["picture"], said, marks],
                          ensure_ascii=False)
        out.append((code, film, {**card, "code": code}, hashlib.md5(text.encode()).hexdigest()[:8]))
    return out


def to_build(found, state, publish, now):
    """Việc của lượt này. Chưa được đăng: đúng một bản mẫu (gửi rồi thì thôi). Được đăng: mọi thành ngữ chưa gửi bản đang có."""
    if not publish and (state.get("mau") or {}).get("sent"):
        return []
    out = [item for item in found if (state.get(item[0]) or {}).get("fp") != item[3] or s.due(state[item[0]], now)]
    return out if publish else out[:1]


def entry(card, code, fp, n):
    """Dòng trong danh sách /shorts. Không có `card`: trang gộp và thay theo thẻ, bản phim sau này không được thay mất bản ảnh."""
    base = f"{s.slug(card['name'])}-anh-{n}"
    return {"id": base, "title": card["name"], "meaning": card["meaning"], "video": f"{base}-{fp}.mp4", "poster": f"{base}-{fp}.jpg",
            "channel": s.CHANNEL}


def still_clip(frame, line, out, pitch=1.0):
    """Một cảnh: tranh đứng yên (máy quay của ba_kieu lo chuyển động), câu thoại vào sau LEAD giây, dứt rồi còn TAIL giây."""
    seconds = float(s.run("ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", line).strip())
    higher = f"rubberband=pitch={pitch}," if abs(pitch - 1) > 0.001 else ""
    s.run("ffmpeg", "-v", "error", "-y", "-loop", "1", "-framerate", "24", "-i", frame, "-i", line, "-filter_complex",
          "[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1024,format=yuv420p[v];"
          f"[1:a]{higher}aresample=48000,adelay={int(LEAD * 1000)}:all=1,apad=pad_dur={TAIL}[a]",
          "-map", "[v]", "-map", "[a]", "-t", f"{LEAD + seconds + TAIL:.3f}", "-c:v", "libx264", "-crf", "18", "-c:a", "aac", "-b:a", "192k", out)


# ---------------------------------------------------------------- trên 232

def take_cards():
    """Lấy bản chữ thẻ mới nhất 224 gửi (nếu mới hơn bản đang có) rồi trả {(bài, tên): thẻ}."""
    from vidgen import call
    have = s.read(CARDS, {"built": 0, "cards": []})
    jobs = call("GET", f"/jobs?state=done&group={CARDS_KIND}&limit=50").get("jobs", [])
    newer = sorted((j for j in jobs if j.get("file") and (j.get("result") or {}).get("built", 0) > have["built"]),
                   key=lambda j: j["result"]["built"])
    if newer:
        result = newer[-1]["result"]
        link = call("GET", f"/jobs/{newer[-1]['id']}/file")
        with urllib.request.urlopen(link["url"], timeout=600) as r:
            data = r.read()
        if hashlib.sha256(data).hexdigest() != result["sha256"]:
            raise RuntimeError("tệp chữ thẻ tải về sai nội dung")
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            have = {"built": result["built"], "cards": json.loads(z.read("the-bai.json"))}
        s.save(CARDS, have)
        print(time.strftime("%H:%M"), "nhận chữ của", len(have["cards"]), "thẻ từ 224", flush=True)
    return by_name(have["cards"])


def art_of(card, work):
    """Tranh của thẻ (tải từ web), lưu thành tranh.webp cho trang chốt."""
    with urllib.request.urlopen(WEB + card["picture"], timeout=60) as r:
        data = r.read()
    if not is_picture(data):
        raise RuntimeError(f"không tải được tranh của thẻ: {card['picture']}")
    with open(os.path.join(work, "tranh.webp"), "wb") as f:                  # ba_kieu mở theo nội dung, không theo đuôi
        f.write(data)


def make(code, film, card, fp, attempt=0):
    """Dựng video ảnh của một thành ngữ. Trả (gói zip để gửi, kiểu dựng, tên tệp video)."""
    from build import tts
    work = os.path.join(s.BASE, "work", f"anh-{code}-{fp}")
    os.makedirs(work, exist_ok=True)
    frames = passed_frames(code, s.read(os.path.join(OUT, "soat.json"), {}), OUT)
    if not frames:
        raise s.Skip("tranh vừa đổi, chờ soát lại")
    for i, (shot, frame) in enumerate(zip(film["shots"], frames), 1):
        voice, pitch, speed = voice_for(shot["voice"])
        line = os.path.join(work, f"line-{i}.wav")
        tts(shot["en"], voice, speed_at(speed, attempt), line)
        still_clip(frame, line, os.path.join(work, f"bai{code}-c{i}.mp4"), pitch)
    art_of(card, work)
    style, n = s.style_of(code)
    row = entry(card, code, fp, n)
    package = s.assemble(work, code, card, film["shots"], ((style, n),), [row], f"shorts-anh-{code}-{fp}.zip", known=True)
    return package, style, row["video"]


def run_once(go=lambda: True):
    from vidgen import call                                          # noqa: F401 - thiếu khoá Vidgen thì dừng ngay ở đây
    cards = take_cards()
    films = {}
    for path in sorted(glob.glob(os.path.join(BOOKS, "b*.json"))):
        films.update(s.read(path, {}).get("films", {}))
    verdicts = s.read(os.path.join(OUT, "soat.json"), {})

    def marks(code):
        frames = passed_frames(code, verdicts, OUT)
        return frames and [s.file_md5(p) for p in frames]

    publish = os.path.exists(PUBLISH)
    state = s.read(STATE, {})
    for code, film, card, fp in to_build(ready(films, cards, marks), state, publish, time.time()):
        if not go():
            return
        done = state.get(code) or {}
        if done.get("fp") != fp:
            done = {"fp": fp, "tries": 0}
        done.pop("skip", None)
        try:
            if not (done.get("zip") and os.path.exists(done["zip"])):
                print(time.strftime("%H:%M"), "dựng short ảnh", code, card["name"], flush=True)
                package, style, video = make(code, film, card, fp, done.get("skips", 0))
                done.update(zip=package, built=int(time.time()), style=style, video=video)
                state[code] = done
                s.save(STATE, state)
            kind = s.KIND if publish else PREVIEW_KIND
            extra = {} if publish else {"title": card["name"], "style": STYLE_NAMES[done["style"]], "video": done["video"]}
            if s.send(code, done, kind, extra):
                print(time.strftime("%H:%M"), "đã gửi short ảnh" if publish else "đã gửi BẢN MẪU", code, card["name"], flush=True)
                os.replace(done["zip"], os.path.join(s.BASE, "gui", "da-gui.zip"))
                done.pop("error", None)
                if publish:
                    done["sent"] = True
                else:
                    state["mau"] = {"code": code, "fp": fp, "sent": True}
                    done = {"fp": "", "tries": 0}                    # được đăng rồi thì dựng lại bản công khai
        except s.Skip as e:
            done.update(skip=str(e), skips=done.get("skips", 0) + 1, failed_at=int(time.time()))
            print("bỏ qua short ảnh", code, e, flush=True)
        except Exception as e:  # noqa: BLE001 - một thành ngữ hỏng không chặn các thành ngữ sau
            done.update(tries=done.get("tries", 0) + 1, failed_at=int(time.time()))
            done["error"] = f"{type(e).__name__}: {e} {getattr(e, 'stderr', '') or ''}"[:600]
            print("lỗi short ảnh", code, done["error"], flush=True)
        state[code] = done
        s.save(STATE, state)
