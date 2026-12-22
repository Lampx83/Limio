"""Góp ý chấm ảnh, phim của trang «Duyệt nhanh» (xem/duyet.html), phần chạy trên 232 trong vòng của worker Book 2–35.

224 và 232 không gọi được nhau nên đi qua hàng đợi Vidgen: gop_y_224.py gửi mỗi góp ý một việc `idiom-review`; ở đây đọc việc đang chờ
(không claim: Vidgen chỉ giao việc theo lượt, góp ý sẽ nằm chờ rất lâu), đối chiếu mã băm
trong tên tệp đã chấm với SHA-1 của tệp hiện tại, rồi:
  [Đạt]        khoá lại: coi là đạt và không vẽ đè (kể cả khi khung nó dựng từ đó được làm lại);
  [Không đạt]  đổi hạt giống để vẽ lại, chêm lời chê vào lời tả; chê «không hợp trẻ em», hoặc chê đến bản thứ hai, thì đổi cả đề.
Vẽ xong bản mới (hoặc bản bị chê không còn) thì gửi việc `idiom-review-done` để 224 đánh dấu đã xử lý. Trạng thái ở out-b/gop-y.json."""
import hashlib
import os
import re
import time

import soat

KIND, DONE_KIND = "idiom-review", "idiom-review-done"
ROUND = 20                  # mỗi lượt nhận, báo tối đa chừng này góp ý: còn chừa lượt gọi Vidgen cho việc vẽ
EVERY = 60
KEEP_TAKEN = 2000
UNSAFE = "Không hợp trẻ em"
# Chỉ tả điều muốn thấy: câu phủ định làm mô hình vẽ ngược.
CHIP_HINTS = {
    "Thừa người, thú": "Only the named characters appear, each one exactly once, in an otherwise empty setting.",
    "Thiếu người, thú": "Every named character is fully visible in the frame.",
    "Sai tay, chân, mặt": "Each person has two natural hands with five fingers, two legs and a clear natural face.",
    "Chữ méo, biển": "All walls, signs and surfaces are plain, with simple coloured shapes.",
    "Sai nhân vật, quần áo": "Faces, hair and clothes match the reference pictures exactly.",
    "Không đúng mô tả": "The main action and objects of the scene are large, clear and exactly as described.",
    "Lệch cảnh trước": "The place, furniture and light match the first reference picture exactly.",
    "Giật, biến hình": "Smooth gentle motion; every character keeps the same shape, face and clothes.",
    "Sai hành động": "The characters perform exactly the described action, slowly and clearly.",
    "Sai lời, giọng": "The speaking character says the line clearly, word for word.",
}
ASK = ("A reviewer wrote in Vietnamese what is wrong with a picture or a short animated clip. Write ONE short English sentence (at most 25 words) "
       "that tells the illustrator what the picture must show instead. Describe only what should be seen, never what should be absent. "
       "No quotation marks. Answer with the sentence only.\nReviewer: ")
# Đề vẽ cấm chữ: lời chê kiểu «gói bánh không có hãng» dịch ra không được thành lời đòi chữ (606f-F, 13/12/2026)
TEXTY = re.compile(r"\b(?:brands?|logos?|text|words?|letters?|lettering|writing|written|labell?(?:s|ed)?|numbers?|digits?|captions?|slogans?)\b", re.I)
asked = {"at": 0.0}


def parse(text):
    """(đạt?, các nút lỗi đã chọn, ghi chú). Không phải kết quả chấm thì đạt là None."""
    if text.startswith("[Đạt]"):
        return True, [], ""
    m = re.match(r"\[Không đạt\]\s*(?:Lỗi (?:ảnh|phim): (?P<chips>[^.]*)\.)?\s*(?P<note>.*)", text, re.S)
    if not m:
        return None, [], ""
    return False, [c.strip() for c in (m.group("chips") or "").split(";") if c.strip()], m.group("note").strip()


def key_of(item):
    m = re.fullmatch(r"(bai\d{3}[a-f]):(?:frame-(den|F|T|P)|clip-([1-4]))", item or "")
    return f"{m.group(1)}-{m.group(2) or 'c' + m.group(3)}" if m else None


def hash_of(src):
    m = re.search(r"-([0-9a-f]{10})\.(?:jpg|mp4)$", src or "")
    return m.group(1) if m else None


def sha10(path):
    if not os.path.isfile(path):
        return None
    with open(path, "rb") as f:
        return hashlib.sha1(f.read()).hexdigest()[:10]


def hint_for(chips, note, ask):
    parts = [CHIP_HINTS[c] for c in chips if c in CHIP_HINTS]
    if note and ask:
        try:
            line = re.sub(r"[\"“”«»\n]+", " ", ask(ASK + note[:600])).strip()[:200]
            if line and line.isascii() and not TEXTY.search(line) and not re.search(r"\b(no|not|without|never|don't)\b", line, re.I):
                parts.append(line)
        except Exception as e:                                     # Qwen bận: vẫn vẽ lại, chỉ thiếu câu dịch ghi chú
            print("không dịch được ghi chú", type(e).__name__, str(e)[:120], flush=True)
    return " ".join(parts)


def handle(p, w, data, ask):
    """Một góp ý {note, item, hash, text}. Trả "accepted" | "redraw" | "stale" | "ignored"."""
    key = key_of(p.get("item"))
    ok, chips, note = parse(p.get("text", ""))
    # chỉ phim Book 2–35: trang duyệt dựng từ đó, phim Book 1 do thợ khác giữ
    if not key or ok is None or int(key[3:6]) < 601 or key.partition("-")[0] not in w.LESSON_FILMS:
        return "ignored"
    data.setdefault("closed", [])
    if sha10(w.path_of(key)) != p.get("hash"):
        if not ok:
            data["closed"].append(p["note"])
        return "stale"
    entry = w.verdicts.setdefault(key, {})
    entry.pop("review", None)
    if ok:
        entry.update(ok=True, md5=w.md5(key), problems=[], human=True)
        data["hints"].pop(key, None)
        return "accepted"
    reason = "người duyệt chê: " + "; ".join(chips + ([note] if note else []))
    seen = sorted(set(data["hints"].get(key, {}).get("seen", [])) | {p["hash"]})
    data["hints"][key] = {"hint": hint_for(chips, note, ask), "seen": seen}
    entry.pop("human", None)
    entry.update(ok=False, problems=[reason])
    data["waiting"][p["note"]] = {"key": key, "hash": p["hash"]}
    entry.pop("bo_qua", None)
    if key.partition("-")[2][0] == "c":                            # người yêu cầu thì đếm lại từ đầu, kể cả clip máy đã thôi quay
        entry.pop("fails", None); entry["tries"] = 0
    if key.partition("-")[2][0] != "c" and (UNSAFE in chips or len(seen) >= 2):
        w.rewrite_for_reviewer(key, reason, UNSAFE in chips)
    soat._redraw(w.verdicts, w.seeds, key, {k for k in w.st if w.st[k].get("file")}, include_self=True, by_person=True)
    return "redraw"


def settle(w, data):
    """Góp ý chê được đóng khi bản mới đã về."""
    data.setdefault("closed", [])
    for note, e in list(data["waiting"].items()):
        cur = sha10(w.path_of(e["key"]))
        if cur and cur != e["hash"]:
            data["closed"].append(note)
            del data["waiting"][note]


def take(w, call, ask, data, save, now=None):
    """Một lượt, không quá mỗi EVERY giây: nhận góp ý mới, đóng góp ý đã làm xong. `save()` ghi mọi trạng thái xuống đĩa."""
    now = time.time() if now is None else now
    if now - asked["at"] < EVERY:
        return
    asked["at"] = now
    data.setdefault("hints", {}); data.setdefault("waiting", {}); data.setdefault("closed", [])
    taken = data.setdefault("taken", [])                           # huỷ việc không được thì lượt sau chỉ huỷ, không xử lại
    try:
        jobs = (call("GET", f"/jobs?state=queued&group={KIND}&limit=500") or {}).get("jobs") or []
        jobs.sort(key=lambda j: str((j.get("params") or {}).get("at", "")))
        for job in jobs[:ROUND]:
            p = job.get("params") or {}
            if p.get("note") not in taken:
                got = handle(p, w, data, ask)
                taken.append(p.get("note")); del taken[:-KEEP_TAKEN]
                save()                                             # ghi trước khi huỷ việc: chết giữa chừng thì đọc lại được
                print("góp ý", p.get("item"), "→", got, flush=True)
            call("DELETE", f"/jobs/{job['id']}")
        settle(w, data)
        for note in data["closed"][:ROUND]:
            call("POST", "/jobs", {"jobs": [{"kind": DONE_KIND, "label": f"Idioms góp ý đã xử lý · {note[:8]}", "group": DONE_KIND,
                                             "group_label": "English Idioms: góp ý đã xử lý", "media": "image", "params": {"note": note},
                                             "est_seconds": 1, "gpu_plan": "none", "dedupe_key": f"{DONE_KIND}:{note}"}]})
            data["closed"].remove(note)
            save()
        save()
    except OSError as e:
        print("không nhận được góp ý, lượt sau thử lại:", e, flush=True)
