"""Tự dựng phim Vietnamese Idioms bằng CPU khi đủ 4 khung (thầy duyệt phim mẫu 1 ngày 07/12/2026: «Ok»).

Cứ CHU_KY giây: phim nào đủ khung/vNN-k1..k4.png mà chưa có out-vi-b<BOOK>-full/rosie-vNN.mp4 (hoặc khung mới hơn phim) thì chạy
vi_anh4.py rồi `sh run.sh rosie …` trên 232. Đủ 30 phim hoặc quá HAN giây thì tự thoát. Không dùng GPU.

  FILM_OUT=~/vi-film/out setsid nohup python3 -u vi_auto_dung.py >> ~/vi-film/auto-dung.log 2>&1 < /dev/null &
"""
import os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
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


def build(n):
    subprocess.run([sys.executable, "-u", os.path.join(HERE, "vi_anh4.py"), str(n)], check=True, cwd=HERE)
    subprocess.run(["sh", "run.sh", "rosie", f"assets/rosie/vi-b{BOOK}", OUT_DIR, "--only", f"v{n:02d}", "--full"], check=True, cwd=TEMPLATES)
    print(time.strftime("%H:%M"), "dựng xong", f"v{n:02d}", flush=True)


def main():
    t0 = time.time()
    while time.time() - t0 < HAN:
        for n in range(1, N + 1):
            if due(n):
                try: build(n)
                except subprocess.CalledProcessError as e: print(time.strftime("%H:%M"), "lỗi dựng", n, e, flush=True)
        done = sum(os.path.exists(film(n)) for n in range(1, N + 1))
        if done >= N: print("XONG", done, "/", N, flush=True); return
        time.sleep(CHU_KY)
    print("hết hạn, mới có", sum(os.path.exists(film(n)) for n in range(1, N + 1)), "/", N, flush=True)


if __name__ == "__main__":
    main()
