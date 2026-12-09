"""Trên 232: quét các clip Book 1 đã sinh tìm lỗi hình (soat.clip_faults: phụ đề hay chữ vẽ vào hình trên cả khung, người thừa tay), 07/12/2026.

  python3 quet_chu.py                 # quét, in danh sách clip có chữ, ghi out/quet-chu.json; không đổi gì
  python3 quet_chu.py --mark          # đọc out/quet-chu.json (lần quét trước), xoá kết quả soát của các clip đó trong out/soat.json
  python3 quet_chu.py --real [--mark] # chỉ soát phi thực tế (soat.unreal_in_clip, thầy 09/12/2026), lưu out/quet-that.json

Chỉ chạy --mark khi dịch vụ idiom-film đã dừng (worker giữ soat.json trong bộ nhớ và ghi đè). Clip bị xoá kết quả soát sẽ được worker
soát lại bằng bộ soát mới, thấy chữ thì đổi hạt giống và sinh lại như mọi lỗi khác. Không xoá tệp nào.
"""
import json, os, re, sys

import soat
from worker import OUT, path_of

FILMS = re.compile(r"bai60[1-5][a-f]-c[1-4]")


def clips():
    return sorted(f[:-4] for f in os.listdir(os.path.join(OUT, "clips")) if f.endswith(".mp4") and FILMS.fullmatch(f[:-4]))


def scan(keys, check=soat.clip_faults, log=print):
    found = []
    for key in keys:
        try:
            faults = check(path_of(key))
            if faults: found.append(key); log("lỗi:", key, faults)
        except Exception as e:  # noqa: BLE001 — máy soát lỗi ở một clip thì ghi lại, quét tiếp
            log("không soát được", key, f"{type(e).__name__}: {e}"[:160])
    return found


def mark(state, keys):
    """Xoá kết quả soát (md5, ok) để worker soát lại; giữ số lượt đã thử."""
    for key in keys:
        entry = state.setdefault(key, {})
        entry.update(ok=False, md5=None)
        entry.pop("review", None)
    return state


def main(argv):
    real = "--real" in argv
    saved = os.path.join(OUT, "quet-that.json" if real else "quet-chu.json")
    if "--mark" in argv:
        with open(saved, encoding="utf-8") as f: found = json.load(f)
        path = os.path.join(OUT, "soat.json")
        with open(path, encoding="utf-8") as f: state = json.load(f)
        with open(path + ".tmp", "w", encoding="utf-8") as f: json.dump(mark(state, found), f, ensure_ascii=False, indent=1)
        os.replace(path + ".tmp", path)
        print("đã xoá kết quả soát của", len(found), "clip:", found, flush=True)
        return
    check = (lambda path: [soat.REAL] if soat.unreal_in_clip(path) else []) if real else soat.clip_faults
    found = scan(clips(), check=check, log=lambda *a: print(*a, flush=True))
    with open(saved, "w", encoding="utf-8") as f: json.dump(found, f, indent=1)
    print(len(found), "clip có lỗi hình:", found, flush=True)


if __name__ == "__main__":
    main(sys.argv[1:])
