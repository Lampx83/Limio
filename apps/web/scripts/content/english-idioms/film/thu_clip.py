"""Trên 232: quay thử vài clip chân dung cử động vào thư mục riêng cho thầy duyệt, không đè clip đang dùng.

  GENAI_LOCAL=1 FILM_OUT=~/idiom-film/out-b FILM_WORKER=limio-idiom-thu python3 thu_clip.py fam-pepper_b2-c2 fam-pepper_b6-c2

Clip ra ở ~/idiom-film/thu-vet/<mã>.mp4. Mã nào đã có tệp thì bỏ qua; lỗi thì thử lại đến khi xong.
"""
import base64
import os
import sys
import time

OUT = os.path.join(os.path.expanduser("~"), "idiom-film", "thu-vet")
WAIT = 20


def film(key, w, out=OUT, sleep=time.sleep):
    """Sinh một clip, trả đường dẫn. `w` là worker.py: body_for, genai, rotate."""
    path = os.path.join(out, key + ".mp4")
    if os.path.exists(path):
        return path
    body = w.body_for(key, {})
    while True:
        try:
            w.rotate(True)                                  # xin lượt GPU cho video; phải nhắc lại trong lúc chờ
            g = w.genai({"op": "submit", "body": body})["view"]
            while g["state"] not in ("xong", "loi"):
                sleep(WAIT)
                w.rotate(True)
                g = w.genai({"op": "status", "id": g["id"]})["view"]
            if g["state"] == "loi":
                raise RuntimeError(g.get("error") or "lỗi sinh")
            data = base64.b64decode(w.genai({"op": "file", "id": g["id"]})["b64"])
            break
        except Exception as e:  # noqa: BLE001 — máy sinh đang đổi chế độ hay mạng chập chờn: đợi rồi làm lại
            print("lỗi, thử lại sau 1 phút:", key, f"{type(e).__name__}: {e}"[:200], flush=True)
            sleep(60)
    os.makedirs(out, exist_ok=True)
    with open(path + ".part", "wb") as f:
        f.write(data)
    os.replace(path + ".part", path)
    return path


def main(keys):
    import worker  # noqa: PLC0415 — đọc biến môi trường lúc import
    try:
        for key in keys:
            print("xong", film(key, worker), flush=True)
    finally:
        worker.rotate(False)


if __name__ == "__main__":
    main(sys.argv[1:])
