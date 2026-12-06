#!/usr/bin/env python3
"""Sinh manifest khoá "Vietnamese Idioms" cho `pnpm import:course` (Book 1).

    python3 build.py [--out manifest.json] [--check]

Dữ liệu nguồn (giả định tạm, chờ thầy chốt):
  book1.json       30 thành ngữ: nghĩa, nghĩa đen, loại, độ chắc (từ docs/hoc-lieu/vietnamese-idioms/02)
  nhan-vat.json    dàn nhân vật (cho bài mở đầu)
  lessons/bai-NN.json  phần soạn thêm của từng bài: truyện, ví dụ, mẹo, câu hỏi (6 thành ngữ một bài)
  intro.md         bài mở đầu
  config.json      cấu hình ngôn ngữ của khoá

Khuôn bài giống khoá English Idioms (đoán trước, 6 thành ngữ, ôn nhanh, nói thử, 19 câu luyện tập), chữ chính là tiếng Việt, nghĩa có thêm
một dòng tiếng Anh. Luật cứng: KHÔNG ghi nguồn gốc thành ngữ nào chưa xác minh (book1.json hiện không có mục nào xác minh), nên không có hộp nguồn gốc.
`--check` chỉ kiểm dữ liệu, không ghi tệp. Có lỗi cứng thì thoát mã 1.
"""
import glob
import json
import os
import random
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))

# Từ khoá không được xuất hiện trong chữ của bài (xem docs/hoc-lieu/vietnamese-idioms/03, mục B). Soát tự động, người bản ngữ soát sau.
BANNED = [
    "đảng", "nhà nước", "chính quyền", "quân đội", "công an", "chiến tranh", "biển đông", "chủ quyền", "biên giới", "lãnh tụ",
    "cờ bạc", "rượu", "thuốc lá", "bói", "vàng mã", "cúng", "tôn giáo", "thịt chó", "lì xì", "bắc kỳ", "nam kỳ",
]
# Luật «không bịa nguồn gốc»: chữ trong bài không được kể xuất xứ của thành ngữ.
ORIGIN_WORDS = ["nguồn gốc", "xuất xứ", "bắt nguồn", "có từ thời", "lý bạch", "trang tử", "ngày xưa có", "tích "]

MISCONCEPTIONS = [
    dict(code="vi-confusable-idiom", name="Nhầm với thành ngữ khác cùng chủ đề",
         description="Chọn một thành ngữ cùng chủ đề nhưng khác nghĩa: chỉ nhớ hình ảnh chứ chưa đối chiếu nghĩa."),
    dict(code="vi-idiom-misuse", name="Không nhận ra câu dùng sai hoặc đúng thành ngữ",
         description="Đọc thành ngữ theo từng chữ hoặc không kiểm tra câu có hợp nghĩa thật của thành ngữ không."),
    dict(code="vi-meaning-mixup", name="Gán nghĩa của thành ngữ này cho thành ngữ kia",
         description="Nhớ được nghĩa nhưng gắn nhầm sang thành ngữ khác; cần ôn lại cặp thành ngữ–nghĩa."),
]
FEEDBACK = [
    dict(misconception="vi-confusable-idiom", priority=60,
         body="Bạn đã chọn một thành ngữ cùng chủ đề nhưng khác nghĩa. Đọc lại phần nghĩa trong bài rồi tự hỏi: tình huống này đang khen, chê, hay mô tả một trạng thái?"),
    dict(misconception="vi-idiom-misuse", priority=60,
         body="Với câu đúng/sai, đừng dịch từng chữ. Hỏi: nghĩa thật của thành ngữ có hợp với phần còn lại của câu không? Câu tự mâu thuẫn thì thường là dùng sai."),
    dict(misconception="vi-meaning-mixup", priority=60,
         body="Bạn nhớ nghĩa nhưng gắn nhầm thành ngữ. Mở lại bảng Ôn nhanh của bài đó và đọc to từng cặp thành ngữ–nghĩa một lượt."),
]


def load_json(name):
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        return json.load(f)


def load_all():
    """Trả về (book, lessons theo số bài). Mỗi thành ngữ của bài được ghép với dòng cùng số n trong book1.json."""
    book = load_json("book1.json")
    facts = {i["n"]: i for i in book["idioms"]}
    lessons = {}
    for path in sorted(glob.glob(os.path.join(HERE, "lessons", "bai-*.json"))):
        with open(path, encoding="utf-8") as f:
            les = json.load(f)
        assert les["n"] not in lessons, f"bài {les['n']} trùng"
        merged = []
        for it in les["idioms"]:
            fact = facts[it["n"]]
            merged.append({**fact, **it})
        les["idioms"] = merged
        lessons[les["n"]] = les
    return book, lessons


# ── Kiểm tra dữ liệu ──────────────────────────────────────────────────────────
def syllables(text):
    return re.findall(r"[^\W\d_]+", text.lower())


def leaks(situation, idiom):
    """Tình huống không được chứa luôn hai âm tiết liền nhau của thành ngữ (lộ đáp án)."""
    sit = " ".join(syllables(situation))
    s = syllables(idiom)
    return [f"{a} {b}" for a, b in zip(s, s[1:]) if f"{a} {b}" in sit]


def norm(text):
    return " ".join(syllables(text))


def check(book, lessons):
    errs, warns = [], []
    facts = {i["n"]: i for i in book["idioms"]}
    for n, les in sorted(lessons.items()):
        tag = f"bài {n}"
        want = [i["n"] for i in book["idioms"] if i["lesson"] == n]
        got = [i["n"] for i in les["idioms"]]
        if got != want:
            errs.append(f"{tag}: thành ngữ phải là {want} theo book1.json, có {got}")
        if len(les["summary"]) < 2:
            errs.append(f"{tag}: tổng kết cần ít nhất 2 ý")
        if not les.get("story") or not les.get("discuss"):
            errs.append(f"{tag}: thiếu truyện hoặc câu hỏi mở")
        story = norm(" ".join(les.get("story", [])))
        for it in les["idioms"]:
            if norm(it["idiom"]) not in story:
                errs.append(f"{tag} / {it['idiom']}: truyện không dùng thành ngữ này")
        if not 4 <= len(les.get("story", [])) <= 8:
            errs.append(f"{tag}: truyện cần 4–8 đoạn")
        falses = 0
        for it in les["idioms"]:
            t = f"{tag} / {it['idiom']}"
            idiom_n = norm(it["idiom"])
            if len(it["e"]) != 2:
                errs.append(f"{t}: cần 2 ví dụ")
            for vi, en in it["e"]:
                if idiom_n not in norm(vi):
                    errs.append(f"{t}: ví dụ thiếu thành ngữ nguyên dạng: {vi[:50]}")
                if not en.strip():
                    errs.append(f"{t}: ví dụ thiếu bản tiếng Anh")
            if "____" not in it["g"][0] or not it["g"][1]:
                errs.append(f"{t}: câu điền thiếu ____ hoặc đáp án")
            elif norm(it["g"][0].replace("____", it["g"][1][0])) != idiom_n:
                errs.append(f"{t}: câu điền không ghép lại thành đúng thành ngữ")
            sent, ok, why = it["k"]
            if not isinstance(ok, bool) or idiom_n not in norm(sent):
                errs.append(f"{t}: câu đúng/sai phải chứa thành ngữ nguyên dạng và có cờ true/false")
            falses += 0 if ok else 1
            lk = leaks(it["c"], it["idiom"])
            if lk:
                errs.append(f"{t}: tình huống lộ đáp án ({', '.join(lk)})")
            if not it["m_en"].strip():
                errs.append(f"{t}: thiếu nghĩa tiếng Anh")
        if not 2 <= falses <= 4:
            errs.append(f"{tag}: {falses}/6 câu đúng-sai là SAI (nên 2–4)")
        authored = {k: v for k, v in les.items() if k != "idioms" and not k.startswith("_")}
        authored["idioms"] = [{k: it[k] for k in ("m_en", "register", "e", "tip", "c", "k", "g")} for it in les["idioms"]]
        text = json.dumps(authored, ensure_ascii=False).lower()  # chỉ chữ do bài soạn; book1.json có ghi chú nguồn riêng, không đưa vào bài
        for w in BANNED:
            if re.search(rf"(?<![^\W\d_]){re.escape(w)}(?![^\W\d_])", text):
                errs.append(f"{tag}: có từ cần tránh «{w}»")
        for w in ORIGIN_WORDS:
            if w in text:
                errs.append(f"{tag}: kể nguồn gốc/xuất xứ («{w}») khi chưa xác minh")
    for i in book["idioms"]:
        if i["source"]["status"] not in ("khong_ro", "chua_xac_minh"):
            errs.append(f"book1 / {i['idiom']}: trạng thái nguồn không hợp lệ")
    return errs, warns


# ── Dựng câu hỏi ──────────────────────────────────────────────────────────────
def mc_options(correct, wrong, pos, misc):
    opts = [dict(label=w, isCorrect=False, misconception=misc) for w in wrong]
    opts.insert(pos % (len(opts) + 1), dict(label=correct, isCorrect=True))
    return opts


def meaning_en_line(it):
    return f"({it['m_en']})"


def q_match(key, its):
    return dict(key=key, type="matching", prompt="Nối từng thành ngữ với nghĩa của nó.",
                pairs=[dict(left=it["idiom"], right=it["meaning_vi"]) for it in its],
                explanation="Xem lại bảng Ôn nhanh trong bài để đối chiếu từng cặp.")


def q_situation(key, it, others, pos):
    return dict(key=key, type="mcq", prompt=f"Tình huống: {it['c']}",
                options=mc_options(it["idiom"], [o["idiom"] for o in others], pos, "vi-confusable-idiom"),
                explanation=f"Đáp án: «{it['idiom']}»: {it['meaning_vi'].rstrip('.')}. {meaning_en_line(it)}")


def q_tf(key, it):
    sent, ok, why = it["k"]
    return dict(key=key, type="true_false",
                prompt=f"Câu sau dùng thành ngữ «{it['idiom']}» có đúng nghĩa không?\n«{sent}»",
                options=[dict(label="Đúng", isCorrect=ok, **({} if ok else dict(misconception="vi-idiom-misuse"))),
                         dict(label="Sai", isCorrect=not ok, **({"misconception": "vi-idiom-misuse"} if ok else {}))],
                explanation=f"{why} «{it['idiom']}» nghĩa là: {it['meaning_vi'].rstrip('.')}.")


def q_gap(key, it):
    stem, answers = it["g"]
    return dict(key=key, type="fill_in",
                prompt=f"Điền phần còn thiếu của thành ngữ (một từ):\n{stem}",
                answers=answers,
                explanation=f"Dạng đầy đủ: «{it['idiom']}»: {it['meaning_vi'].rstrip('.')}.")


def q_meaning(key, it, wrong_its, pos, context=None):
    prompt = (f"Trong câu: «{context}», thành ngữ «{it['idiom']}» có nghĩa là gì?" if context
              else f"Thành ngữ «{it['idiom']}» có nghĩa là gì?")
    return dict(key=key, type="mcq", prompt=prompt,
                options=mc_options(it["meaning_vi"], [w["meaning_vi"] for w in wrong_its], pos, "vi-meaning-mixup"),
                explanation=f"«{it['idiom']}»: {it['meaning_vi'].rstrip('.')}. {meaning_en_line(it)}")


# ── Thân bài ──────────────────────────────────────────────────────────────────
def tip_block(t):
    if t.startswith("!"):
        return f"> [!canh-bao] {t[1:].strip()}"
    if t.startswith("~"):
        return f"> [!luu-y] **Ghi chú:**\n> {t[1:].strip()}"
    t = re.sub(r"^Cách nhớ:\s*", "", t)
    return f"> [!meo] **Cách nhớ:**\n> {t}"


def kind_label(it):
    return "Tục ngữ" if it["type"] == "TgN" else "Thành ngữ"


def lesson_body(les):
    its = les["idioms"]
    out = ["## Đoán trước (1 phút)", les["hook"], "\n".join(f"- **{it['idiom']}**" for it in its),
           "Chưa cần đúng: đoán sai rồi mới thấy đáp án thường nhớ lâu hơn là đọc thẳng."]
    out.append("## Chuyện trong ngõ")
    out += les["story"]
    out.append(f"## Sáu câu của bài")
    for k, it in enumerate(its, 1):
        out.append(f"### {k}. {it['idiom']}")
        out.append(f"**{it['idiom']}**: {it['meaning_vi'].rstrip('.')}.")
        eq = "Gần nghĩa, không phải câu tương đương chính thức. " if it.get("near") else ""
        out.append(f"**English:** {eq}{it['m_en']}  ·  *{it['register']}*")
        out.append(f"**Nghĩa đen:** {it['literal_vi'].rstrip('.')}.")
        out.append("**Ví dụ**\n" + "\n".join(f"- {vi} *({en})*" for vi, en in it["e"]))
        out.append(tip_block(it["tip"]))
    out.append("## Ôn nhanh")
    rows = ["| Thành ngữ | Loại | Nghĩa |", "| --- | --- | --- |"]
    rows += [f"| **{it['idiom']}** | {kind_label(it)} | {it['meaning_vi']} |" for it in its]
    out.append("\n".join(rows))
    out.append("## Nói thử, viết thử")
    out.append(f"> [!meo] **Thử thách 3 phút:**\n> {les['speak'][0]}")
    out.append(f"Viết hoặc nói câu trả lời của bạn trước, rồi mới so với gợi ý: *{les['speak'][1]}*")
    out.append("## Để bạn nghĩ")
    out.append(f"> [!ghi-nho] **Câu hỏi mở (không có đáp án đúng sai):**\n> {les['discuss']}")
    return "\n\n".join(out)


def flashcards(les):
    items = []
    for it in les["idioms"]:
        card = dict(term=it["idiom"], meaning=it["meaning_vi"].rstrip("."))
        card["example"], card["exampleMeaning"] = it["e"][0][0], it["e"][0][1]
        card["note"] = it["m_en"]
        items.append(card)
    return dict(title=f"Thẻ ghi nhớ · Bài {les['n']}", items=items)


def topic_lesson(les):
    n, its = les["n"], les["idioms"]
    qs = [q_match(f"vn{n:02d}-match", its)]
    for j, it in enumerate(its):
        qs.append(q_situation(f"vn{n:02d}-s{j + 1}", it, _wrong3(its, j, n), n + j))
    for j, it in enumerate(its):
        qs.append(q_tf(f"vn{n:02d}-t{j + 1}", it))
    for j, it in enumerate(its):
        qs.append(q_gap(f"vn{n:02d}-g{j + 1}", it))
    names = ", ".join(f"«{it['idiom']}»" for it in its)
    return dict(
        title=f"Bài {n} · {les['topic']}: {les['vi']}",
        description=les["hook"],
        durationMin=30,
        objectives=[
            f"Giải thích được nghĩa của sáu câu: {names}.",
            "Nhận ra câu nào hợp với một tình huống cho trước.",
            "Phân biệt câu dùng đúng và dùng sai từng thành ngữ.",
            "Nhớ nguyên dạng (không thêm bớt chữ) khi nói và viết.",
        ],
        body=lesson_body(les),
        flashcards=flashcards(les),
        summary=les["summary"],
        quiz=dict(title=f"Luyện tập · Bài {n}: {les['topic']}", passThresholdPct=70, requireConfidence=False, questions=qs),
    )


def _wrong3(its, j, n):
    others = [o for k, o in enumerate(its) if k != j]
    return random.Random(n * 10 + j).sample(others, 3)


def review_lesson(c, group):
    """c = số Book; group = các bài của Book (đủ 5 bài mới có bài ôn)."""
    rng = random.Random(7000 + c)
    flat = [(les, it) for les in group for it in les["idioms"]]
    pick = rng.sample(flat, 6)
    qs = [dict(key=f"vr{c:02d}-match", type="matching", prompt="Nối từng thành ngữ với nghĩa của nó.",
               pairs=[dict(left=it["idiom"], right=it["meaning_vi"]) for _, it in pick],
               explanation="Xem bảng tra nhanh ở cuối bài để đối chiếu.")]
    pos = 0
    for les in group:
        for idx in rng.sample(range(6), 2):
            it = les["idioms"][idx]
            pool = [o for l2, o in flat if l2 is not les]
            qs.append(q_meaning(f"vr{c:02d}-b{les['n']:02d}{idx}", it, rng.sample(pool, 3), pos, context=it["e"][1][0]))
            pos += 1
    for les in group:
        it = les["idioms"][rng.randrange(6)]
        qs.append(q_gap(f"vr{c:02d}-g{les['n']:02d}", it))
    rows = ["| Bài | Thành ngữ | Nghĩa |", "| --- | --- | --- |"]
    for les in group:
        for it in les["idioms"]:
            rows.append(f"| {les['n']} · {les['topic']} | **{it['idiom']}** | {it['meaning_vi']} |")
    body = "\n\n".join([
        "## Cách ôn bài này",
        "Làm quiz **trước**, mở bảng tra sau. Quiz có chấm độ tự tin: hãy chọn thật, vì đoán mò mà đúng khác với biết chắc.",
        "> [!meo] **Gặp câu sai thì sao?**\n> Mở lại bài có thành ngữ đó, đọc to phần Ví dụ, rồi tự đặt một câu của riêng bạn. Làm lại quiz sau một ngày.",
        f"## Bảng tra nhanh {len(flat)} câu của Book {c}",
        "\n".join(rows),
    ])
    return dict(title=f"Ôn tập Book {c}", description=f"Ôn lại {len(flat)} câu của Book {c}.", durationMin=25,
                objectives=[f"Nhớ lại nghĩa của {len(flat)} câu trong Book {c} mà không cần xem bài.",
                            "Phân biệt các câu dễ nhầm giữa các bài khác nhau."],
                body=body, quiz=dict(title=f"Ôn tập Book {c}", passThresholdPct=80, requireConfidence=True, questions=qs))


def intro_lesson(cast):
    with open(os.path.join(HERE, "intro.md"), encoding="utf-8") as f:
        body = f.read()
    people = [f"## Nhà Bống ở ngõ Cây Sấu",
              "Chuyện kể về một gia đình ở Hà Nội, sống trên tầng của quán **Phở Ngõ Nhỏ**. Tên ngõ, tên quán và các nhân vật đều là hư cấu. Mỗi Book kể một mùa; Book 1 là **năm tuần trước Tết**.",
              ""]
    for n in cast["nhan_vat"]:
        catch = (n.get("cau_cua_mieng") or [""])[0]
        age = n["tuoi"] if "chó" in n["tuoi"] else f"{n['tuoi']} tuổi"
        people.append(f"- **{n['ten']}** ({age}): {n['vai']}" + (f". Câu cửa miệng: «{catch}»" if catch else ""))
    body = body.replace("__DAN_NHAN_VAT__", "\n".join(people))
    return dict(title="Bài mở đầu · Cách tự học thành ngữ Việt", durationMin=10, hideMeta=True,
                description="Khoá này dành cho ai, thành ngữ và tục ngữ là gì, gặp gia đình nhà Bống và cách học một bài.",
                body=body,
                summary=["Học theo thứ tự: đoán trước, đọc chuyện, đọc từng câu, nói thử, luyện tập, rồi ôn lại sau một ngày và một tuần.",
                         "Cố nhớ trước, xem đáp án sau; giữ nguyên dạng thành ngữ; chú ý nhãn sắc thái, nhất là những câu có giọng chê."])


def build(only=None):
    book, lessons = load_all()
    errs, warns = check(book, lessons)
    for w in warns:
        print("CẢNH BÁO:", w, file=sys.stderr)
    for e in errs:
        print("LỖI:", e, file=sys.stderr)
    if errs:
        sys.exit(1)
    cfg = load_json("config.json")
    cast = load_json("nhan-vat.json")
    ns = sorted(lessons)
    out_lessons = [intro_lesson(cast)] + [topic_lesson(lessons[n]) for n in ns]
    if ns == [1, 2, 3, 4, 5]:
        out_lessons.append(review_lesson(1, [lessons[n] for n in ns]))
    vol = book["volume"]["name"].split(" (")[0]
    manifest = dict(
        course=dict(title=cfg["courseTitle"], slug=cfg["courseSlug"], description=cfg["description"], language=cfg["language"],
                    level="intermediate", category=cfg["category"], personalizationEnabled=True),
        misconceptions=MISCONCEPTIONS, feedbackTemplates=FEEDBACK,
        modules=[dict(title=f"Book {book['volume']['number']}: {vol}",
                      description=f"Bài {ns[0]}–{ns[-1]} · {6 * len(ns)} câu.", lessons=out_lessons)],
    )
    return manifest, ns


if __name__ == "__main__":
    manifest, ns = build()
    if "--check" in sys.argv:
        print(f"dữ liệu hợp lệ: bài {ns}")
        sys.exit(0)
    out = sys.argv[sys.argv.index("--out") + 1] if "--out" in sys.argv else "manifest.json"
    with open(out, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1)
    lessons = [l for m in manifest["modules"] for l in m["lessons"]]
    nq = sum(len(l.get("quiz", {}).get("questions", [])) for l in lessons)
    print(f"bài {ns} · {len(lessons)} bài trong khoá · {nq} câu hỏi → {out}")
