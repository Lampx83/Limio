"""Mặt nhân vật đi cùng Rosie, đặt vào vòng tròn trên cùng của trang thành ngữ trong sách (thầy 11/12/2026: «vòng tròn số trên để
nhân vật», nhân vật «xuất hiện cùng rosie trong bài đó»).

Chạy trên máy 232 (cần ffmpeg và container Qwen vllm-qwen35):
  python3 mat_nhan_vat.py <thư mục idiom-film> <thư mục assets của sách> [đầu mã phim…, ví dụ bai601 bai602]

Ra art-mat-<mã bài><a–f>.webp (vuông, trang sách bo tròn) cho mọi thành ngữ có kịch bản và có chân dung đúng trang phục của Book.
Chỗ đầu của mỗi chân dung do Qwen chỉ ra (chân dung đóng khung mỗi tấm một kiểu), hỏi một lần rồi nhớ trong <idiom-film>/mat-khung.json.
Thành ngữ nào không cắt được thì trang sách giữ hoạ tiết cũ. Không gọi Vidgen: chỉ cắt từ chân dung đã vẽ.
"""
import base64
import collections
import json
import os
import re
import struct
import subprocess
import sys
import urllib.request

PETS = ("marmalade", "biscuit", "pepper", "clover")
SIZE = 320
AIR = 1.18          # ô cắt rộng hơn đầu 18% để vòng tròn không lẹm tóc, mũ, râu
ASK = ("This is a portrait of one cartoon character (a person or an animal). Give the bounding box of its HEAD only: from the top of the "
       "hair, hat or ears down to the bottom of the chin or beard, and from the left edge of the hair or ears to the right edge. "
       'Answer with JSON only: {"box": [x1, y1, x2, y2]} with coordinates from 0 to 1000 relative to the image width and height.')


def base_of(who):
    return re.sub(r"_b\d+$", "", who)


def companion(film):
    """Người đi cùng Rosie trong phim: người trước thú cưng, rồi ai có mặt nhiều cảnh hơn, rồi ai xuất hiện trước."""
    shots = collections.Counter()
    order = []
    rosie = None
    for shot in film.get("shots", []):
        for who in shot.get("who", []):
            if base_of(who) == "rosie":
                rosie = who
                continue
            if who not in order:
                order.append(who)
            shots[who] += 1
    if not order:
        return rosie
    return min(order, key=lambda w: (base_of(w) in PETS, -shots[w], order.index(w)))


def parse_box(answer):
    """[x1, y1, x2, y2] (thang 0–1000) trong câu trả lời của máy, hoặc None nếu không ra hình một cái đầu."""
    found = re.search(r"\[\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\]", answer)
    if not found:
        return None
    x1, y1, x2, y2 = box = [int(v) for v in found.groups()]
    return box if x2 - x1 >= 40 and y2 - y1 >= 80 and x2 <= 1000 and y2 <= 1000 else None


def head_box(box, size):
    """Ô vuông quanh đầu, tính bằng điểm ảnh: (x, y, cạnh), không lòi ra ngoài ảnh."""
    width, height = size
    x1, y1, x2, y2 = box[0] * width / 1000, box[1] * height / 1000, box[2] * width / 1000, box[3] * height / 1000
    side = int(min(round(max(x2 - x1, y2 - y1) * AIR), width, height))
    x = int(min(max(round((x1 + x2 - side) / 2), 0), width - side))
    y = int(min(max(round((y1 + y2 - side) / 2), 0), height - side))
    return x, y, side


def png_size(path):
    with open(path, "rb") as f:
        return struct.unpack(">II", f.read(24)[16:24])


def ask_qwen(path):
    """Hỏi Qwen trên máy 232 xem đầu nhân vật nằm đâu."""
    jpeg = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vf", "scale=1024:-2", "-frames:v", "1", "-f", "image2pipe", "-c:v", "mjpeg", "-"],
                          capture_output=True, check=True, timeout=120).stdout
    with open(os.path.expanduser("~/.config/qwen232/key.env")) as f:
        key = next(line.split("=", 1)[1].strip() for line in f if line.startswith("QWEN_KEY="))
    ip = subprocess.run(["docker", "inspect", "vllm-qwen35", "--format", "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}"],
                        capture_output=True, text=True, check=True, timeout=60).stdout.split()[0]
    body = {"model": "qwen3.5-35b-a3b-int4", "temperature": 0, "max_tokens": 100, "chat_template_kwargs": {"enable_thinking": False},
            "messages": [{"role": "user", "content": [{"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + base64.b64encode(jpeg).decode()}},
                                                      {"type": "text", "text": ASK}]}]}
    request = urllib.request.Request(f"http://{ip}:8000/v1/chat/completions", data=json.dumps(body).encode(),
                                     headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=300) as r:
        return parse_box(json.loads(r.read())["choices"][0]["message"]["content"])


def make(home, assets, prefix="bai"):
    """Cắt mặt cho mọi phim có mã bắt đầu bằng `prefix` (một chuỗi hay một bộ chuỗi) vào `assets`. Trả (số mặt, chân dung chưa cắt được)."""
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "film"))
    from gia_dinh_web import load_books

    books, _ = load_books(home)
    memo_path = os.path.join(home, "mat-khung.json")
    try:
        with open(memo_path, encoding="utf-8") as f:
            memo = json.load(f)
    except (OSError, ValueError):
        memo = {}
    made, missing = 0, set()
    for _, films in sorted(books.items()):
        for key, film in sorted(films.items()):
            who = companion(film) if key.startswith(prefix) else None
            if not who:
                continue
            path = os.path.join(home, "out", "bo-nhan-vat", f"{who}.png")
            if not os.path.exists(path):                   # không lấy hình Book khác: sai trang phục
                missing.add(who)
                continue
            known = memo.get(who)
            if not known or known["bytes"] != os.path.getsize(path):          # chân dung vẽ lại thì dò lại
                try:
                    box = ask_qwen(path)
                except (OSError, subprocess.SubprocessError, ValueError, KeyError, IndexError, StopIteration) as e:
                    print("không hỏi được Qwen:", who, f"{type(e).__name__}: {e}"[:160], flush=True)
                    box = None
                if not box:
                    missing.add(who)
                    continue
                known = memo[who] = {"bytes": os.path.getsize(path), "box": box}
                with open(memo_path, "w", encoding="utf-8") as f:
                    json.dump(memo, f, indent=1)
            x, y, side = head_box(known["box"], png_size(path))
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", path, "-vf", f"crop={side}:{side}:{x}:{y},scale={SIZE}:{SIZE}:flags=lanczos",
                            "-frames:v", "1", "-c:v", "libwebp", "-quality", "88", os.path.join(assets, f"art-mat-{key[3:]}.webp")], check=True, timeout=120)
            made += 1
    return made, sorted(missing)


if __name__ == "__main__":
    count, lacking = make(sys.argv[1], sys.argv[2], tuple(sys.argv[3:]) or "bai")
    print(f"{count} mặt nhân vật" + (f"; chưa cắt được: {', '.join(lacking)}" if lacking else ""))
