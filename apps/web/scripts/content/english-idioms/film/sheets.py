"""Canh khung đầu: đủ một lô (21–26, 17–20, 1–10, 11–16 vẽ lại) thì ghép bảng rồi THOÁT, in đường dẫn để gửi thầy. Chạy lại cho lô sau."""
import glob, json, os, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("FILM_OUT", "/Users/mac/Documents/Code/Limio/idiom-film-mau")
SENT = os.path.join(OUT, "sheets-sent.json")
BATCHES = [(21, 26), (17, 20), (1, 10), (11, 16)]
while True:
    sent = json.load(open(SENT)) if os.path.exists(SENT) else []
    left = [b for b in BATCHES if f"{b[0]}-{b[1]}" not in sent]
    if not left: print("đã đủ mọi lô"); break
    ready = [b for b in left if all(os.path.exists(os.path.join(OUT, "phuong-an", f"opt{n:02d}-den.png")) for n in range(b[0], b[1] + 1))]
    if ready:
        for lo, hi in ready:
            subprocess.run([sys.executable, os.path.join(HERE, "preview.py"), str(lo), str(hi)], check=True); sent.append(f"{lo}-{hi}")
        json.dump(sent, open(SENT, "w")); break
    if subprocess.run(["pgrep", "-f", "worker.py keys"], capture_output=True).returncode: print("worker đã dừng"); break
    time.sleep(45)
