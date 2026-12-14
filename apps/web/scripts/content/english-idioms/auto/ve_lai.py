"""Vẽ lại mọi tranh mực cũ thành cảnh đời thực (thầy 11/12/2026: «Duyệt, vẽ lại hết»).

  python3 ve_lai.py <thư mục>                   # làm việc PHUT phút rồi thoát (ve-lai.sh gọi, cron 15 phút trên 224)
  python3 ve_lai.py <thư mục> --da-gan <tệp>    # ghi những tranh trong tệp là đã gắn vào bài

<thư mục>/danh-sach.json: [{id, book, i, m, old}] xếp theo thứ tự làm (Book 1 trước). <thư mục>/giu.json: [số Book] phải có người
xem bằng mắt, tranh đạt cũng chưa tự gắn. Qwen viết cảnh và soát (như ve_tranh.py), Vidgen vẽ; tranh không đạt được đổi tên
(không xoá) rồi vẽ cảnh khác. Ra <id>.webp, state.json, và cho-gan.json cho thay-tranh.ts.
"""
import json
import os
import sys
import time

import ve_tranh as v

AT_ONCE = 6                      # số tranh chờ trên Vidgen cùng lúc: hàng đợi dùng chung với HSK
MINUTES = 13
BATCH = 40                       # mỗi lượt gắn tối đa bấy nhiêu tranh
LOST = 12 * 3600                 # gửi lâu thế mà không thấy hình thì coi như mất, gửi lại


def read(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except OSError:
        return default


def to_draw(wanted, state, now, room):
    """Những tranh gửi vẽ tiếp theo: chưa gắn, chưa có hình, chưa gửi, không đang nghỉ vì hỏng nhiều lần."""
    out = []
    for w in wanted:
        if len(out) >= room:
            break
        s = state.get(w["id"]) or {}
        if s.get("attached") or s.get("image") or s.get("image_id") or not v.may_draw(s, now):
            continue
        out.append(w)
    return out


def to_attach(wanted, state, held, folder):
    """Tranh đạt, chưa gắn, không thuộc Book đang chờ người xem."""
    out = []
    for w in wanted:
        s = state.get(w["id"]) or {}
        if s.get("ok") and not s.get("attached") and w["book"] not in held and os.path.exists(os.path.join(folder, w["id"] + ".webp")):
            out.append({"id": w["id"], "code": w["id"], "i": w["i"], "old": w["old"]})
    return out[:BATCH]


def forget_lost(state, now):
    """Bỏ mã việc đã gửi quá lâu mà không về, để gửi lại. Trả danh sách mã tranh."""
    lost = [k for k, s in state.items() if s.get("image_id") and not s.get("image") and now - s.get("sent_at", now) > LOST]
    for k in lost:
        state[k].pop("image_id")
    return lost


def flying(state):
    return sum(1 for s in state.values() if s.get("image_id") and not s.get("image"))


def summary(wanted, state):
    done = sum(1 for w in wanted if (state.get(w["id"]) or {}).get("attached"))
    ready = sum(1 for w in wanted if (s := state.get(w["id"]) or {}).get("ok") and not s.get("attached"))
    return f"đã thay {done}/{len(wanted)} tranh, đạt chờ gắn {ready}, đang vẽ {flying(state)}"


def judge(path, w, s, wanted, look=None, guessed=None):
    """Lý do loại tranh; rỗng là đạt. Chỉ lần chấm đầu tiên còn bắt máy đoán mù ra nghĩa (thầy 14/12/2026: «Đoán 1 lần»),
    đã trượt một lần thì thôi, kẻo nghĩa trừu tượng không bao giờ có tranh mới."""
    bad = v.failures((look or v.look)(path, v.JUDGE.format(name=w["i"], meaning=w["m"])))
    if not bad and not s.get("tries") and not s.get("rounds"):
        pool = [x["m"] for x in wanted if x["i"] != w["i"]]
        if not (guessed or v.guessed)(path, w["m"], w["id"], pool):
            bad = ["đoán không ra nghĩa"]
    return bad


def one_round(gm, wanted, folder):
    """Nhận tranh vẽ xong, soát, gửi thêm."""
    state = gm.state
    forget_lost(state, time.time())
    gm.collect_images()
    for w in wanted:
        s = state.get(w["id"]) or {}
        path = os.path.join(folder, w["id"] + ".webp")
        if not s.get("image") or s.get("ok") or s.get("attached") or not os.path.exists(path):
            continue
        bad = judge(path, w, s, wanted)
        if not bad:
            s["ok"] = True
            print("đạt:", f"Book {w['book']}", w["i"], flush=True)
        else:
            s["tries"] = s.get("tries", 0) + 1
            s["why"] = bad
            if s["tries"] >= v.TRIES:
                s["rested_at"] = int(time.time())
            os.replace(path, os.path.join(folder, f"{w['id']}.bo{s.get('rounds', 0)}-{s['tries']}.webp"))
            for key in ("image", "image_id", "scene"):
                s.pop(key, None)
            print("vẽ lại:", f"Book {w['book']}", w["i"], "—", ", ".join(bad), flush=True)
        gm.save()
    for w in to_draw(wanted, state, time.time(), AT_ONCE - flying(state)):
        s = state.setdefault(w["id"], {})
        s["scene"] = v.write_scene({"name": w["i"], "meaning": w["m"]}, w["id"], why=s.get("why") or ())
        gm.submit_image(w["id"], {"i": w["i"], "m": w["m"]})
        if s.get("image_id"):
            s["sent_at"] = int(time.time())
        gm.save()


def main(folder, attached_file=None):
    import gen_media as gm
    gm.OUT, gm.STATE_F = folder, os.path.join(folder, "state.json")
    gm.state = read(gm.STATE_F, {})
    wanted = read(os.path.join(folder, "danh-sach.json"), None)
    if wanted is None:
        raise SystemExit("thiếu danh-sach.json")
    if attached_file:
        for e in read(attached_file, []):
            gm.state.setdefault(e["id"], {})["attached"] = True
        gm.save()
    else:
        until = time.time() + MINUTES * 60
        while True:
            try:
                one_round(gm, wanted, folder)
            except OSError as e:                # mạng đứt, Vidgen hay Qwen bận: lát nữa thử lại
                print(time.strftime("%H:%M"), "lỗi, thử lại:", f"{type(e).__name__}: {e}"[:200], flush=True)
            if time.time() >= until or all((gm.state.get(w["id"]) or {}).get("ok") or (gm.state.get(w["id"]) or {}).get("attached") for w in wanted):
                break
            time.sleep(60)
    ready = to_attach(wanted, gm.state, set(read(os.path.join(folder, "giu.json"), [])), folder)
    with open(os.path.join(folder, "cho-gan.json"), "w", encoding="utf-8") as f:
        json.dump(ready, f, ensure_ascii=False)
    print(time.strftime("%H:%M"), summary(wanted, gm.state), flush=True)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[sys.argv.index("--da-gan") + 1] if "--da-gan" in sys.argv else None)
