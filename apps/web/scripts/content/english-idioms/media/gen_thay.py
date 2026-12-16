"""Ảnh và tiếng đọc cho các thành ngữ thay thế (syllabus/thay-the.json), qua Vidgen, cùng phong cách và giọng với cả khoá.

    python3 gen_thay.py                                                       # 14 cụm thay thế → thay/
    python3 gen_thay.py ../syllabus/book34-35-media.json book34-35            # tranh Book 34–35 → book34-35/
    python3 gen_thay.py ../syllabus/ve-lai-38.json ve-lai-38                  # vẽ lại tranh lỗi (mục không có ví dụ thì không đọc tiếng)

Chạy trong container limio-idiom-media trên server 224, chạy lại được. Ra <thư mục>/<mã>.webp, <mã>.mp4; trạng thái ở <thư mục>/state.json (tách khỏi state.json mà idiom-gen đang ghi).
"""
import json
import os
import sys
import time

import gen_media as gm

HERE = os.path.dirname(os.path.abspath(__file__))
ENTRIES = os.path.join(HERE, sys.argv[1] if len(sys.argv) > 1 else "../syllabus/thay-the.json")
gm.OUT = os.path.join(HERE, sys.argv[2] if len(sys.argv) > 2 else "thay")
os.makedirs(gm.OUT, exist_ok=True)
gm.STATE_F = os.path.join(gm.OUT, "state.json")
gm.state = json.load(open(gm.STATE_F)) if os.path.exists(gm.STATE_F) else {}


def main():
    entries = json.load(open(ENTRIES))
    if isinstance(entries, dict):                              # Book 34–35: mã tm-* là cụm thay thế, đã vẽ ở thư mục thay/
        entries = [e for k, e in entries.items() if not k.startswith("tm-")]
    for e in entries:
        gm.state.setdefault(e["id"], {}).setdefault("scene", e["scene"])
    item = lambda e: {"i": e["i"], "m": e["m"], "e": [[x] for x in e["examples"]]}
    for _ in range(2880):                                     # tối đa 24 giờ: hàng đợi ảnh chung có lúc vài phút mới xong một ảnh
        try:
            for e in entries:                                 # gửi vẽ hết trước (ảnh lỗi thì gửi lại), tiếng đọc làm sau, từng cái
                gm.submit_image(e["id"], item(e))
            for e in entries:
                if e["examples"] and not gm.state[e["id"]].get("audio"):
                    gm.do_audio(e["id"], item(e))
                    print(e["id"], e["i"], "| tiếng:", bool(gm.state[e["id"]].get("audio")), flush=True)
            left = gm.collect_images()
        except OSError as err:                                # mạng đứt giữa chừng (URLError, SSL): chờ rồi hỏi lại, không chết
            print(time.strftime("%H:%M"), "lỗi mạng:", err, flush=True)
            time.sleep(60)
            continue
        have = sum(1 for e in entries if gm.state[e["id"]].get("image"))
        voiced = sum(1 for e in entries if gm.state[e["id"]].get("audio") or not e["examples"])
        print(time.strftime("%H:%M"), f"ảnh {have}/{len(entries)}, tiếng {voiced}/{len(entries)}, còn chờ {left}", flush=True)
        if have == len(entries) and voiced == len(entries):
            return
        time.sleep(30)


if __name__ == "__main__":
    main()
