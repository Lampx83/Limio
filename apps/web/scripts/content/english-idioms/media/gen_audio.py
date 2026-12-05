"""Audio phát âm cho từng thành ngữ, QUA VIDGEN: đẩy hết lên hàng đợi /audio trước, thu dần khi xong.

  python3 gen_audio.py [--from 1] [--to 249]

Trạng thái ở astate.json (tách khỏi state.json vì gen_media.py chạy song song và ghi đè cả tệp đó).
Mục đã có audio trong state.json thì bỏ qua. Ra: out/<slug>.mp4 (chỉ tiếng, AAC). Cần ffmpeg.
GET /audio chỉ trả 50 mục mới nhất nên hỏi trạng thái từng mục bằng GET /audio/<id>.
"""
import json, os, subprocess, sys, time, urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from vidgen import call

OUT = os.path.join(HERE, "out")
BUSY = ("queued", "running", "processing", "pending")


def load(name):
    p = os.path.join(HERE, name)
    return json.load(open(p)) if os.path.exists(p) else {}


def save(state):
    tmp = os.path.join(HERE, "astate.json.tmp")
    with open(tmp, "w") as f:
        json.dump(state, f, ensure_ascii=False, indent=1)
    os.replace(tmp, os.path.join(HERE, "astate.json"))


def slugs(src, lo, hi):
    for n in range(lo, hi + 1):
        for i, it in enumerate(src.get(str(n), {}).get("lesson", {}).get("idioms", []), 1):
            yield f"l{n:03d}-{i}", it


def seed(state, old):
    """Mục đã gửi từ trước (ghi trong state.json) thì thu tiếp, không gửi lại."""
    for slug, s in old.items():
        if s.get("audio_id") and not s.get("audio") and slug not in state:
            state[slug] = {"audio_id": s["audio_id"]}


def submit(state, slug, it):
    text = f"{it['i']}. {it['e'][0][0]} {it['e'][1][0]}"
    r = call("POST", "/audio", {"text": text, "voice": "af_heart", "speed": 0.95, "language": "en"})
    state[slug] = {"audio_id": r["id"]}
    save(state)


def collect(state, order):
    """Thu các mục đã xong theo thứ tự gửi; hàng đợi vào trước ra trước nên gặp 3 mục còn chờ thì dừng. Trả về số mục còn chờ."""
    pending = [s for s in order if state.get(s, {}).get("audio_id") and not state[s].get("audio")]
    waiting = 0
    for slug in pending:
        aid = state[slug]["audio_id"]
        try:
            a = call("GET", f"/audio/{aid}")
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise
            state.pop(slug); save(state); continue
        if a.get("state") in BUSY:
            waiting += 1
            if waiting >= 3:
                break
            continue
        if a.get("state") != "done":
            state[slug] = {"err": a.get("error") or a.get("state")}; save(state); continue
        wav = os.path.join(OUT, f"{slug}.wav")
        with open(wav, "wb") as f:
            f.write(call("GET", f"/audio/{aid}/file", raw=True))
        tmp = os.path.join(OUT, f"{slug}.part.mp4")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-c:a", "aac", "-b:a", "64k", "-ac", "1",
                        "-movflags", "+faststart", tmp], check=True)
        os.replace(tmp, os.path.join(OUT, f"{slug}.mp4"))
        os.remove(wav)
        state[slug]["audio"] = f"{slug}.mp4"; save(state)
    return sum(1 for s in order if state.get(s, {}).get("audio_id") and not state[s].get("audio"))


def main():
    a = sys.argv
    lo = int(a[a.index("--from") + 1]) if "--from" in a else 1
    hi = int(a[a.index("--to") + 1]) if "--to" in a else 249
    os.makedirs(OUT, exist_ok=True)
    src, old, state = load("combined.json"), load("state.json"), load("astate.json")
    seed(state, old)
    items = [(s, it) for s, it in slugs(src, lo, hi) if not old.get(s, {}).get("audio")]
    order = [s for s, _ in items]
    pace = float(os.environ.get("PACE", "5"))
    sent = 0
    for slug, it in items:
        if state.get(slug, {}).get("audio") or state.get(slug, {}).get("audio_id"):
            continue
        try:
            submit(state, slug, it)
        except Exception as e:
            print("gửi audio lỗi", slug, type(e).__name__, str(e)[:120], flush=True)
            time.sleep(30)
            continue
        sent += 1
        if sent % 60 == 0:  # thu thưa để dồn lượt gọi API cho việc đẩy hết lên hàng đợi
            try:
                left = collect(state, order)
                print(f"đã gửi thêm {sent}, còn chờ {left}", flush=True)
            except Exception as e:
                print("thu audio lỗi", str(e)[:100], flush=True)
        time.sleep(pace)
    print("đã gửi hết lượt này:", sent, flush=True)
    while True:
        try:
            left = collect(state, order)
        except Exception as e:
            print("thu audio lỗi", str(e)[:100], flush=True); left = 1
        done = sum(1 for s in order if state.get(s, {}).get("audio"))
        print(f"audio xong {done}/{len(order)}, còn chờ {left}", flush=True)
        if not left:
            break
        time.sleep(60)
    return 0 if all(state.get(s, {}).get("audio") for s in order) else 1


if __name__ == "__main__":
    sys.exit(main())
