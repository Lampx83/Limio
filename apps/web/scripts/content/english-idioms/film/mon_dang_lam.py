"""Máy đang làm đúng món gì, ở Bộ, Book, Lesson nào (thầy 11/12/2026: «Nói là đang làm hay đang vẽ thì phải nói rõ là đang
làm bài hay đang vẽ cái gì chương mấy sách mấy tập mấy»).

Hàm thuần: nhận dữ liệu đã đọc sẵn, trả {mã bước: {state, label, short, items, note}} cho trang quy trình
(xem/xem.html). 232 gọi qua workers232.py; 224 gọi qua video/tien_do_224.py cho tranh mực.
  state: run = đang làm; wait = chờ; paused = tạm dừng; error = lỗi; auto = không có việc, máy tự chạy khi có.
  short: vài chữ cho ô trên sơ đồ. items: từng món, ghi đủ vị trí. note: vì sao chờ hoặc lỗi.
"""
import datetime
import re

NAMES = {
    "arthur": "ông Arthur", "june": "bà June", "rosie": "Rosie", "claire": "Claire", "ben": "Ben", "leo": "Leo", "maya": "Maya",
    "harper": "cô Harper", "pike": "ông Pike", "biscuit": "chó Biscuit", "oscar": "Oscar", "ivy": "Ivy", "marmalade": "mèo Marmalade",
    "alfie": "Alfie", "tilly": "Tilly", "jasper": "Jasper", "dalton": "thầy Dalton", "dani": "huấn luyện viên Dani",
    "amara": "bác sĩ Amara", "grace": "cảnh sát Grace", "joe": "bác Joe", "pennington": "bà Pennington", "pepper": "vẹt Pepper",
    "clover": "ngựa Clover", "nina": "Nina", "marcus": "Marcus", "penny": "Penny", "hobbs": "ông Hobbs",
}
SCENES = {"den": 1, "F": 2, "T": 3, "P": 4}          # ảnh đầu cảnh nào (lessons.FRAMES)
SHOW = 4                                            # tối đa bấy nhiêu món một bước, còn lại ghi «và N món nữa»


VN = datetime.timezone(datetime.timedelta(hours=7))


def at_text(epoch):
    """«11:45 ngày 17/12» giờ Việt Nam, từ mốc thời gian (giây)."""
    return datetime.datetime.fromtimestamp(epoch, VN).strftime("%H:%M ngày %d/%m")


def hm_vn(epoch):
    return datetime.datetime.fromtimestamp(epoch, VN).strftime("%H:%M")


def to_epoch(value):
    """Mốc thời gian dạng số (giây) hoặc chuỗi ISO → giây; không đọc được thì None."""
    if isinstance(value, (int, float)):
        return float(value)
    try:
        return datetime.datetime.fromisoformat(str(value).replace("Z", "+00:00")).timestamp()
    except (TypeError, ValueError):
        return None


def next_quarter(now):
    """Lượt chạy kế của việc đặt lịch 15 phút một lần (phút 00, 15, 30, 45), giờ Việt Nam."""
    return hm_vn((int(now) // 900 + 1) * 900)


def alive(seen, every=""):
    """Bằng chứng máy còn sống cho máy chạy liên tục: dịch vụ bật từ lúc nào, bao lâu xét một lần, nhật ký ghi lần cuối lúc nào.
    seen: {"since": giây, "at": giây}. Nhật ký chỉ ghi khi có việc nên «ghi lần cuối» lâu không có nghĩa là máy chết."""
    seen = seen or {}
    bits = []
    if seen.get("since"):
        bits.append(f"dịch vụ đang bật từ {at_text(seen['since'])}")
    if every:
        bits.append(f"xét lại mỗi {every}")
    if seen.get("at"):
        bits.append(f"nhật ký ghi lần cuối {at_text(seen['at'])}")
    return "; ".join(bits)


def book_of(lesson):
    return (lesson - 1) // 5 + 1


def place(book=None, lesson=None):
    """«Bộ 3 · Book 14» hoặc «Bộ 1 · Book 1 · Lesson 4». Món gắn với cả Book thì không ghi Lesson."""
    if lesson:
        book = book_of(lesson)
    out = f"Bộ {(book - 1) // 5 + 1} · Book {book}"
    return f"{out} · Lesson {lesson}" if lesson else out


def item(key, idiom_of):
    """Một mã việc → {step, text (đủ vị trí), short}; không nhận ra thì None. idiom_of(mã phim) → thành ngữ hoặc None."""
    m = re.fullmatch(r"(?:nv_([a-z]+?)(?:_b(\d+))?)|(?:fam-([a-z]+?)(?:_b(\d+))?-[vc]\d+)", key)
    if m:
        who, book, step, what = (m[1], m[2], "portraits", "chân dung") if m[1] else (m[3], m[4], "live", "chân dung cử động")
        name, book = NAMES.get(who, who.capitalize()), int(book or 1)
        return {"step": step, "text": f"{what} {name} · {place(book=book)}", "short": f"{name} · Book {book}"}
    m = re.fullmatch(r"(bai(\d{3})[a-z])-(den|F|T|P|c[1-4])", key)
    if not m:
        return None
    film, lesson, part = m[1], int(m[2]) - 600, m[3]
    if lesson < 1:
        return None
    clip = part.startswith("c")
    scene = int(part[1]) if clip else SCENES[part]
    idiom = idiom_of(film)
    named = f" «{idiom}»" if idiom else ""
    return {"step": "clips" if clip else "frames", "text": f"{'clip' if clip else 'ảnh'} cảnh {scene}{named} · {place(lesson=lesson)}",
            "short": f"cảnh {scene} · Book {book_of(lesson)}"}


def wait_text(seconds):
    if not seconds or seconds <= 0:
        return ""
    if seconds < 90 * 60:
        return f"khoảng {max(5, round(seconds / 300) * 5)} phút"
    return f"khoảng {round(seconds / 3600)} giờ"


def step_info(state, label, items=(), note="", short=""):
    items = list(items)
    more = len(items) - SHOW
    shown = items[:SHOW] + ([f"và {more} món nữa"] if more > 0 else [])
    return {"state": state, "label": label, "short": short, "items": shown, "note": note}


def images(flying, rows, label_run="Đang vẽ"):
    """Ảnh đã gửi sang máy vẽ (Vidgen) mà chưa về. flying: [(món, mã ảnh)], món như item() trả; rows: {mã ảnh: dòng GET /images}.
    Trả {bước: thông tin}. Có ảnh đang được vẽ thì ghi ảnh đó; chưa thì ghi đang xếp hàng, còn bao nhiêu ảnh phía trước."""
    by_step = {}
    for it, image_id in flying:
        by_step.setdefault(it["step"], []).append((it, rows.get(image_id) or {}))
    out = {}
    for step, pairs in by_step.items():
        running = [it for it, r in pairs if r.get("state") == "running"]
        began = next((to_epoch(r.get(k)) for it, r in pairs if r.get("state") == "running" for k in ("started_at", "created_at") if r.get(k)), None)
        queued = sorted(((it, r) for it, r in pairs if r.get("state") == "queued"), key=lambda p: p[1].get("position") or 10 ** 6)
        if running:
            note = "; ".join(x for x in ((f"bắt đầu lúc {hm_vn(began)}" if began else ""), (f"{len(queued)} ảnh nữa đã gửi, đang xếp hàng" if queued else "")) if x)
            out[step] = step_info("run", label_run, [it["text"] for it in running], note, running[0]["short"])
        elif queued:
            first = queued[0][1]
            ahead = (first.get("position") or 1) - 1
            eta = wait_text(first.get("eta_seconds"))
            note = "đã gửi sang máy vẽ (Vidgen)" + (f", còn {ahead} ảnh xếp trước" if ahead > 0 else ", sắp tới lượt") + (f", {eta} nữa tới lượt" if eta and ahead > 0 else "")
            out[step] = step_info("wait", "Đang xếp hàng", [it["text"] for it, _ in queued], note, queued[0][0]["short"])
        else:
            out[step] = step_info("wait", "Đang nhận ảnh", [it["text"] for it, _ in pairs], "máy vẽ đã trả lời, đang chờ lấy ảnh về", pairs[0][0]["short"])
    return out


PAUSED = "hàng video đang tạm dừng ở Vidgen để làm ảnh trước"


def videos(running_keys, paused_kinds, worker_log, idiom_of, review, books_log="", held=""):
    """Bước clip và chân dung cử động. running_keys: mã việc video đang chạy; paused_kinds: loại việc đang bị tạm dừng;
    worker_log: đuôi nhật ký thợ Book 1; review: {mã ảnh: lỗi} những ảnh máy soát bỏ, chờ người xem; books_log: đuôi nhật ký thợ Book 2–35; held: lý do đang giữ clip chân dung."""
    out = {}
    for key in running_keys:
        it = item(key, idiom_of)
        if it and it["step"] in ("clips", "live"):
            out[it["step"]] = step_info("run", "Đang quay", [it["text"]], "", it["short"])
    if "clips" not in out:
        lines = [x for x in worker_log.splitlines() if x.strip()]
        m = re.fullmatch(r"chờ khung (\S+) cho (\S+)", lines[-1].strip()) if lines else None
        frame, clip = (item(m[1], idiom_of), item(m[2], idiom_of)) if m else (None, None)
        paused = "idiom-film" in paused_kinds
        if frame and clip:
            why = f"chờ {frame['text'].split(' · ')[0]}"
            if m[1] in review:
                why += f": ảnh bị máy soát loại ({review[m[1]]}), chờ người xem"
            note = why + (f". Các clip khác: {PAUSED}" if paused else "")
            out["clips"] = step_info("wait", "Đang chờ ảnh", [clip["text"]], note, clip["short"])
        elif paused:
            out["clips"] = step_info("paused", "Tạm dừng", note=PAUSED)
    if "live" not in out and held:
        out["live"] = step_info("paused", "Tạm dừng", note=held)
    if "live" not in out and "idiom-film-b" in paused_kinds:
        out["live"] = step_info("paused", "Tạm dừng", note=PAUSED)
    if "live" not in out:   # thầy 11/12/2026: «đang làm dần là sao???» — giữa hai clip vẫn phải ghi tên người
        done = [it for key in re.findall(r"^xong (fam-\S+)", books_log, re.M) if (it := item(key, idiom_of))]
        if done:
            out["live"] = step_info("wait", "Đang chờ lượt", [done[-1]["text"]], "clip vừa quay xong gần nhất; máy xen kẽ với việc vẽ chân dung", done[-1]["short"])
    return out


def clock(hm):
    """Giờ ghi trong nhật ký trên server (UTC) → giờ Việt Nam."""
    h, m = hm.split(":")
    return f"{(int(h) + 7) % 24:02d}:{m}"


IDLE_SHORTS = "chưa thấy cụm nào cần dựng trong nhật ký gần đây: máy bật, đợi có clip hoặc tranh mới"


def shorts(log, fresh, idiom_of, seen=None):
    """Video dọc, đọc nhật ký auto_shorts.py (loại 4 video của Book 1: «dựng 605a …») và anh.py (loại ảnh của Book 2 trở đi:
    «dựng short ảnh 756c …»). fresh: nhật ký vừa được ghi."""
    def named(code, idiom=None, kind=""):
        film = "bai" + code
        idiom = idiom_of(film) or idiom
        lesson = int(code[:3]) - 600
        return f"video dọc{kind}{f' «{idiom}»' if idiom else ''} · {place(lesson=lesson)}", f"Book {book_of(lesson)} · Lesson {lesson}"
    last = sent = skipped = None
    skipped_codes = set()
    for line in log.splitlines():
        m = re.match(r"(\d\d:\d\d) (dựng|đã gửi) (short ảnh )?(\d{3}[a-z])\b ?(.*)", line)
        if m:
            last = (m[2], m[4], m[3] and " loại ảnh", m[5].strip())
            if m[2] == "đã gửi":
                sent = (m[1], m[4], m[3] and " loại ảnh", m[5].strip())
            continue
        m = re.match(r"(bỏ qua|lỗi) (short ảnh )?(\d{3}[a-z])\b(.*)", line)
        if m:
            last = (m[1], m[3], m[2] and " loại ảnh", "")
            skipped = (m[3], m[4].strip(" :"), m[2] and " loại ảnh")
            skipped_codes.add(m[3])
    if last and last[0] == "dựng" and fresh:
        text, short = named(last[1], last[3] or None, last[2] or "")
        return step_info("run", "Đang dựng", [text], "", short)
    notes = []
    if sent:
        notes.append(f"video gửi gần nhất: {named(sent[1], sent[3] or None, sent[2] or '')[0]}, lúc {clock(sent[0])}")
    if skipped and last and last[0] in ("bỏ qua", "lỗi"):
        reason = "không nghe ra đúng câu thoại trong clip" if "không nghe ra" in skipped[1] else "lỗi khi dựng"
        notes.append(f"đang vướng: {named(skipped[0], None, skipped[2] or '')[0]} ({reason})")
        if len(skipped_codes) > 1:
            notes.append(f"{len(skipped_codes)} cụm trong nhật ký gần đây bị bỏ qua vì {reason}; máy thử lại khi clip đổi")
    return step_info("auto", "Không dựng gì", note=join("; ".join(notes) or IDLE_SHORTS, alive(seen, "10 phút")))


def flipbook(log, fresh, seen=None):
    """Sách lật Book 1, đọc nhật ký auto_book.py: lượt nào cũng in «chạy: …», lỗi thì «lượt này lỗi: …»."""
    lines = [x for x in log.splitlines() if x.strip()]
    errors = [i for i, x in enumerate(lines) if x.startswith("lượt này lỗi:")]
    why = ""
    if errors:
        before = "\n".join(lines[max(0, errors[-1] - 3):errors[-1]])
        m = re.search(r"tràn chữ: \[\('\w+', (\d+),", before)
        why = f"chữ tràn khỏi trang {m[1]}" if m else "một bước dựng bị lỗi"
    text = f"sách lật cả cuốn · {place(book=1)}"
    failed = bool(errors) and errors[-1] == len(lines) - 1
    if failed:
        return step_info("error", "Dựng bị lỗi", [text], f"lượt vừa rồi hỏng vì {why}; máy tự thử lại", "Book 1")
    if fresh and lines and not lines[-1].startswith(("đã gửi", "dựng xong", "XONG")):
        return step_info("run", "Đang dựng", [text], f"lượt trước hỏng vì {why}" if why else "", "Book 1")
    return step_info("auto", "Mỗi đêm dựng một lần", note=join("có phim, bài hát hay tranh mới thì sau 1 giờ sáng tự dựng lại sách Book 1", alive(seen)))


def assemble(log, fresh, seen=None):
    lines = [x for x in log.splitlines() if x.strip()]
    done = [int(m[1]) - 600 for x in lines for m in [re.match(r"ráp xong bài (\d{3})", x)] if m]
    if fresh and lines and lines[-1].startswith("chạy:"):
        m = re.search(r"(?:bai|/l)(6\d\d)", lines[-1])
        lesson = int(m[1]) - 600 if m else None
        text = f"ráp phim · {place(lesson=lesson) if lesson else place(book=1)}"
        return step_info("run", "Đang ráp", [text], "", f"Book 1 · Lesson {lesson}" if lesson else "Book 1")
    notes = [f"ráp xong gần nhất: {place(lesson=done[-1])}"] if done else ["chưa thấy lượt ráp nào trong nhật ký gần đây"]
    notes.append("máy ráp này làm phim Book 1; chạy lại khi có clip mới được soát đạt")
    notes.append(alive(seen, "10 phút"))
    return step_info("auto", "Đang đợi đủ clip", note=join(*notes))


def song_name(song_id):
    m = re.fullmatch(r"book(\d+)(?:-l(\d+))?", song_id)
    if not m:
        return f"bài hát {song_id}", song_id
    if m[2]:
        lesson = (int(m[1]) - 1) * 5 + int(m[2])
        return f"bài hát của Lesson · {place(lesson=lesson)}", f"Book {m[1]} · Lesson {lesson}"
    return f"bài hát chung cả Book · {place(book=int(m[1]))}", f"Book {m[1]}"


def join(*parts):
    return "; ".join(x for x in parts if x)


def when(hm, day=""):
    """«15:22» hoặc «15:22 ngày 12/12» (giờ Việt Nam). Nhật ký chỉ ghi giờ, ngày lấy từ lần ghi cuối của tệp."""
    return clock(hm) + (f" ngày {day}" if day else "")


def vn_day(epoch):
    """Ngày giờ Việt Nam «dd/mm» của một mốc thời gian (giây)."""
    import datetime
    return (datetime.datetime.fromtimestamp(epoch, datetime.timezone.utc) + datetime.timedelta(hours=7)).strftime("%d/%m")


SONG_SCOPE = "máy bài hát chỉ làm 6 bài của Book 1 (5 bài Lesson, 1 bài cả Book) và dựng lại khi clip nền đổi; Book 2–35 chưa có lời, nhạc và công cụ dựng"
CARDS_SCOPE = "máy thẻ chỉ dựng bộ thẻ Book 1 (tranh, mã QR và nguồn chữ đặt cứng cho Book 1); Book 2–35 chưa có công cụ dựng thẻ, nên không tự làm tiếp khi tranh mực đủ"


def song(log, day="", seen=None):
    events = [m for x in log.splitlines() for m in [re.match(r"(\d\d:\d\d) (dựng lại bài hát|xong bài hát|bài) (\S+)(.*)", x)] if m]
    if events:
        at, what, song_id, rest = events[-1].groups()
        text, short = song_name(song_id)
        if what == "dựng lại bài hát":
            return step_info("run", "Đang dựng", [text], f"bắt đầu lúc {clock(at)}", short)
        if what == "bài" and "chưa dựng được" in rest:
            return step_info("error", "Dựng bị lỗi", [text], "máy tự thử lại", short)
        if what == "xong bài hát":
            return step_info("auto", "Chỉ làm Book 1", note=join(f"dựng xong gần nhất: {text}, lúc {when(at, day)}", SONG_SCOPE, alive(seen, "15 phút")))
    return step_info("auto", "Chỉ làm Book 1", note=join("nhật ký chưa ghi lượt dựng nào gần đây", SONG_SCOPE, alive(seen, "15 phút")))


def cards(log, day="", seen=None):
    events = [m for x in log.splitlines() for m in [re.match(r"(\d\d:\d\d) (dựng lại (\d+) thẻ|xong bộ thẻ mới|chưa dựng được)", x)] if m]
    if events:
        at, what, count = events[-1].groups()
        if what.startswith("dựng lại"):
            return step_info("run", "Đang dựng", [f"{count} thẻ flashcard · {place(book=1)}"], f"bắt đầu lúc {clock(at)}", "Book 1")
        if what == "chưa dựng được":
            return step_info("error", "Dựng bị lỗi", [f"bộ thẻ flashcard · {place(book=1)}"], f"lỗi lúc {clock(at)}, máy tự thử lại", "Book 1")
        return step_info("auto", "Chỉ làm Book 1", note=join(f"bộ thẻ Book 1 dựng xong gần nhất lúc {when(at, day)}", CARDS_SCOPE, alive(seen, "10 phút")))
    return step_info("auto", "Chỉ làm Book 1", note=join("nhật ký chưa ghi lượt dựng nào gần đây", CARDS_SCOPE, alive(seen, "10 phút")))


QUIET_BEAT = 45 * 60      # máy ghi nhịp mỗi lượt cron (15 phút): im quá 45 phút là mất tín hiệu
QUIET_LOG = 2 * 3600      # chỉ có nhật ký thì chờ lâu hơn: cron bỏ lượt không ghi gì (16/12 từng im 90 phút mà máy vẫn sống)


def pictures(wanted, state, rows, lesson_of, beat=None, now=None):
    """Tranh mực (224, auto/ve_tranh.py). wanted: thieu.json; state: state.json; rows: {mã ảnh: dòng GET /images}.
    Số Lesson lấy từ tên bài trên web (`lessonTitle`); tệp cũ chưa có thì hỏi lesson_of(thành ngữ).
    beat: {"at": giây, "exact": True nếu là nhịp do tranh-tu-dong.sh ghi, False nếu chỉ có mtime nhật ký}: lần cuối cron chạy.
    Ba kết quả tách bạch: đang vẽ (run), đang rảnh (auto, ghi lần cuối và lượt kế), không thấy máy báo (error)."""
    flying = []
    for w in wanted:
        s = state.get(f"{w['lessonId']}-{w['n']}") or {}
        if not w.get("picture") or not s.get("image_id") or s.get("image"):
            continue
        titled = re.match(r"Lesson (\d+)", w.get("lessonTitle") or "")
        lesson = int(titled[1]) if titled else lesson_of(w["name"])
        where = place(lesson=lesson) if lesson else "chưa rõ Book"
        flying.append(({"step": "pictures", "text": f"tranh mực «{w['name']}» · {where}",
                        "short": f"Book {book_of(lesson)} · Lesson {lesson}" if lesson else w["name"]}, s["image_id"]))
    left = sum(bool(w.get("picture")) for w in wanted)
    got = images(flying, rows).get("pictures")
    if got:
        got["note"] = "; ".join(x for x in (got["note"], f"còn {left} thành ngữ chưa có tranh") if x)
        return got
    what = "không còn thành ngữ nào thiếu tranh" if not left else f"còn {left} thành ngữ thiếu tranh nhưng chưa có tranh nào đang vẽ (nghỉ chờ vẽ lại hoặc chưa tới lượt gửi)"
    at = (beat or {}).get("at")
    if not at:
        return step_info("error", "Không thấy máy báo", note=f"chưa thấy máy vẽ tranh báo lần nào; {what}")
    quiet = QUIET_BEAT if beat.get("exact") else QUIET_LOG
    if now is not None and now - at > quiet:
        return step_info("error", "Không thấy máy báo", note=f"không thấy máy vẽ tranh báo từ {at_text(at)}; lịch là 15 phút một lượt; {what}")
    next_run = f", lượt kế lúc {next_quarter(now)}" if now is not None else ""
    return step_info("auto", "Đang rảnh", note=f"{what}; máy báo lần cuối lúc {at_text(at)}; lịch 15 phút một lượt{next_run}")
