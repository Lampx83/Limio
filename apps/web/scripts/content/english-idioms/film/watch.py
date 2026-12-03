"""Canh phim: phim nào đủ clip mà chưa dựng (hoặc bản dựng cũ hơn clip) thì dựng rồi THOÁT, in đường dẫn để gửi thầy.
Cũng thoát khi worker đã dừng hoặc có việc hỏng hẳn mới. Chạy lại sau mỗi lần thoát."""
import glob, json, os, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from films import FILMS
OUT = os.environ.get("FILM_OUT", "/Users/mac/Documents/Code/Limio/idiom-film-mau")
SEEN = os.path.join(OUT, "watch-errors.json")


def ready():
    for n in FILMS:
        if len(FILMS[n]) != 4: continue
        clips = [os.path.join(OUT, "clips", f"opt{n:02d}-c{i + 1}.mp4") for i in range(4)]
        if not all(os.path.exists(c) for c in clips): continue
        final = glob.glob(os.path.join(OUT, "final", f"{n:02d}-*.mp4"))
        if not final or os.path.getmtime(final[0]) < max(map(os.path.getmtime, clips)): yield n


while True:
    done = list(ready())
    if done:
        for n in done: subprocess.run([sys.executable, os.path.join(HERE, "assemble.py"), str(n)], check=True)
        break
    seen = json.load(open(SEEN)) if os.path.exists(SEEN) else []
    try: st = json.load(open(os.path.join(OUT, "film.json")))
    except ValueError: st = {}
    bad = [k for k, v in st.items() if v.get("err") and k not in seen]
    if bad:
        for k in bad: print("hỏng hẳn:", k, st[k]["err"][:200])
        json.dump(seen + bad, open(SEEN, "w")); break
    if subprocess.run(["pgrep", "-f", "worker.py keys"], capture_output=True).returncode:
        print("worker đã dừng"); break
    time.sleep(60)
