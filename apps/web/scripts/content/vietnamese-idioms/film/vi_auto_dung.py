"""Tự dựng phim Vietnamese Idioms bằng CPU khi đủ 4 khung (thầy duyệt phim mẫu 1 ngày 07/12/2026: «Ok»).

Cứ CHU_KY giây: phim nào đủ khung/vNN-k1..k4.png mà chưa có out-vi-b<BOOK>-full/rosie-vNN.mp4 (hoặc khung mới hơn phim) thì chạy
vi_anh4.py rồi `sh run.sh rosie …` trên 232. Đủ 30 phim hoặc quá HAN giây thì tự thoát. Không dùng GPU.

  FILM_OUT=~/vi-film/out setsid nohup python3 -u vi_auto_dung.py >> ~/vi-film/auto-dung.log 2>&1 < /dev/null &
"""
import os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, "..", "media"))
from vidgen import call  # noqa: E402
from jobmeta import meta  # noqa: E402
import ship  # noqa: E402
from toi_luot import toi_luot  # noqa: E402

KIND, WORKER = "vi-idiom-phim", "limio-vi-idiom-phim"     # phim dựng bằng CPU, hiện trên trang Hàng đợi (Vidgen 0.173: kèm khổ, máy, cách dựng)
OUT = os.path.expanduser(os.environ.get("FILM_OUT", "~/vi-film/out"))
TEMPLATES = os.path.expanduser(os.environ.get("TEMPLATES", "~/idiom-templates"))
BOOK = int(os.environ.get("BOOK", "1"))
N = int(os.environ.get("SO_PHIM", "30"))
CHU_KY, HAN = 900, 4 * 86400


def frames(n):
    return [os.path.join(OUT, "khung", f"v{n:02d}-k{i}.png") for i in range(1, 5)]


OUT_DIR = f"out-vi-b{BOOK}-full"      # tràn khung 16:9, lời thoại đè lên đáy ảnh, không dải chữ ở trên (thầy 07/12)


def film(n):
    return os.path.join(TEMPLATES, OUT_DIR, f"rosie-v{n:02d}.mp4")


def due(n):
    fs = frames(n)
    if not all(os.path.exists(f) for f in fs): return False
    return not os.path.exists(film(n)) or os.path.getmtime(film(n)) < max(map(os.path.getmtime, fs))


def start(n):
    """Xếp và nhận việc «phim vNN» trên trang Hàng đợi Vidgen để thầy thấy phim đang dựng. Hàng đợi lỗi thì vẫn dựng, chỉ không báo."""
    key = f"v{n:02d}"
    try:
        call("POST", "/jobs", {"jobs": [{"kind": KIND, "label": f"Vietnamese Idioms · phim {key}", "group": "vi-idiom-film", "group_label": "Vietnamese Idioms: phim",
                                         "media": "video", "params": {"key": key}, "est_seconds": 240, "gpu_plan": "none", "dedupe_key": f"{KIND}:{key}:{int(time.time())}"}]})
        c = call("POST", "/jobs/claim", {"worker": WORKER, "kinds": [KIND]})
        j = c.get("job")
        if not j: print("Hàng đợi chưa giao việc phim", key, ":", c.get("reason"), flush=True)   # 07/12: thiếu gpu_plan none thì «turn», phim kẹt ở hàng chờ
        if j and (j.get("params") or {}).get("key") == key: return j["id"]
        if j: call("POST", f"/jobs/{j['id']}/release", {"worker": WORKER, "note": "nhận nhầm phim, trả lại"})
    except Exception as e: print("không báo được Hàng đợi:", e, flush=True)
    return None


def finish(job, n, secs, error=None):
    if not job: return
    try:
        if error: call("POST", f"/jobs/{job}/fail", {"worker": WORKER, "error": error[:300], "retry": False}); return
        ship.upload(call, job, film(n), WORKER, name=f"vi-b{BOOK}-v{n:02d}.mp4")         # tệp lên trước rồi mới báo xong
        call("POST", f"/jobs/{job}/done", {"worker": WORKER, "gpu_seconds": 0,
                                           "result": {"key": f"v{n:02d}", **meta(film(n), "232", "cpu-anh4")}})
    except Exception as e: print("không báo được Hàng đợi:", e, flush=True)


def build(n):
    job, t0 = start(n), time.time()
    try:
        subprocess.run([sys.executable, "-u", os.path.join(HERE, "vi_anh4.py"), str(n)], check=True, cwd=HERE)
        subprocess.run(["sh", "run.sh", "rosie", f"assets/rosie/vi-b{BOOK}", OUT_DIR, "--only", f"v{n:02d}", "--full"], check=True, cwd=TEMPLATES)
    except subprocess.CalledProcessError as e:
        finish(job, n, time.time() - t0, error=str(e)); raise
    finish(job, n, time.time() - t0)
    print(time.strftime("%H:%M"), "dựng xong", f"v{n:02d}", flush=True)


def main():
    t0 = time.time()
    while time.time() - t0 < HAN:
        for n in range(1, N + 1):
            if due(n) and toi_luot("vietnamese-idioms", "film"):
                try: build(n)
                except subprocess.CalledProcessError as e: print(time.strftime("%H:%M"), "lỗi dựng", n, e, flush=True)
        done = sum(os.path.exists(film(n)) for n in range(1, N + 1))
        if done >= N: print("XONG", done, "/", N, flush=True); return
        time.sleep(CHU_KY)
    print("hết hạn, mới có", sum(os.path.exists(film(n)) for n in range(1, N + 1)), "/", N, flush=True)


if __name__ == "__main__":
    main()
