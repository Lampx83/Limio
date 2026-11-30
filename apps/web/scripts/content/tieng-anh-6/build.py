"""Dựng manifest khoá "Tiếng Anh 6 — Học cùng Global Success (Tập 1)" từ lessons/uNN-<loại>.json (do gen.py + Qwen soạn).

  python3 build.py [--units 1,2,3,4,5,6] [--out manifest.json] [--allow-unresolved]

Nhập: cd packages/core-lms && pnpm import:course -- --file <manifest> --owner <email> [--replace | --into <id>] [--dry-run]
"""
import json, os, random, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from syllabus import UNITS

KIND_TITLE = {"gs": "Mở đầu: hội thoại và từ khoá", "vp": "Từ vựng và phát âm", "p1": "Luyện tập từ vựng", "gr": "Ngữ pháp",
              "p2": "Luyện tập ngữ pháp", "cm": "Giao tiếp", "s1": "Đọc và nói", "s2": "Nghe và viết",
              "p3": "Luyện tập đọc và viết câu", "lb": "Ôn tập và dự án nhỏ"}
PK = ("p1", "p2", "p3")
KIND_MIN = {"gs": 25, "vp": 30, "gr": 30, "cm": 25, "s1": 30, "s2": 30, "lb": 35, "p1": 25, "p2": 25, "p3": 25}
KIND_MISC = {"gs": "detail-missed", "vp": "vocab-mixup", "gr": "grammar-form", "cm": "usage-situation", "s1": "detail-missed", "s2": "detail-missed", "lb": "vocab-mixup", "p1": "vocab-mixup", "p2": "grammar-form", "p3": "detail-missed"}
MISCONCEPTIONS = [
    dict(code="vocab-mixup", name="Nhầm nghĩa hoặc cách dùng từ", description="Chọn từ gần nghĩa hoặc gần dạng nhưng không đúng với ngữ cảnh của câu."),
    dict(code="grammar-form", name="Sai dạng ngữ pháp", description="Chia sai thì, thiếu -s/-es, sai trật tự từ hoặc dùng sai giới từ so với quy tắc đã học."),
    dict(code="detail-missed", name="Bỏ sót chi tiết khi đọc/nghe", description="Chọn theo ấn tượng chung thay vì tìm đúng chi tiết trong bài đọc hoặc bài nghe."),
    dict(code="usage-situation", name="Chọn mẫu câu chưa hợp tình huống", description="Biết mẫu câu nhưng chưa nhận ra khi nào dùng mẫu nào trong giao tiếp."),
    dict(code="sound-confusion", name="Nhầm các âm dễ lẫn", description="Chưa phân biệt được hai âm có cách phát âm gần nhau đã học trong unit."),
]
FEEDBACK = [
    dict(misconception="vocab-mixup", priority=60, body="Bạn chọn từ gần nghĩa nhưng chưa khớp ngữ cảnh. Quay lại bảng từ vựng của unit, đọc to câu ví dụ của từ đó rồi tự đặt một câu khác."),
    dict(misconception="grammar-form", priority=60, body="Dạng này sai theo quy tắc ngữ pháp của unit. Đọc lại phần Lỗi hay gặp và đối chiếu với chủ ngữ, thì và giới từ trong câu."),
    dict(misconception="detail-missed", priority=60, body="Đáp án nằm ở một chi tiết cụ thể trong bài. Đọc/nghe lại và gạch chân từ khoá của câu hỏi trước khi chọn."),
    dict(misconception="usage-situation", priority=60, body="Hãy tự hỏi: ai đang nói với ai, để làm gì? Chọn mẫu câu theo mục đích giao tiếp rồi mới xét từng đáp án."),
    dict(misconception="sound-confusion", priority=60, body="Hai âm này khác nhau ở vị trí lưỡi/môi hoặc độ dài. Nghe lại các cặp từ ở phần Phát âm và nhại theo từng cặp."),
]


def mc_options(opts, ans, misc):
    return [dict(label=str(o).strip(), isCorrect=(i == ans), **({} if i == ans else dict(misconception=misc))) for i, o in enumerate(opts)]


def to_question(key, it, kind):
    misc = "sound-confusion" if kind in ("vp", "lb") and any(w in (it.get("q") or "").lower() for w in ("sound", "âm", "pronounc", "/")) else KIND_MISC[kind]
    why = it["why"].strip()
    t = it["type"]
    if t == "mcq":
        return dict(key=key, type="mcq", prompt=it["q"].strip(), options=mc_options(it["options"], it["answer"], misc), explanation=why)
    if t == "tf":
        ok = it["answer"]
        return dict(key=key, type="true_false", prompt="Đúng hay sai?\n" + it["q"].strip(),
                    options=[dict(label="Đúng", isCorrect=ok, **({} if ok else dict(misconception=misc))),
                             dict(label="Sai", isCorrect=not ok, **({"misconception": misc} if ok else {}))], explanation=why)
    if t == "fill":
        h = f"\n(Gợi ý: {it['hint'].strip()})" if (it.get("hint") or "").strip() else ""
        return dict(key=key, type="fill_in", prompt="Điền một từ vào chỗ trống:\n" + it["q"].strip() + h, answers=it["answers"], explanation=why)
    if t == "short":
        return dict(key=key, type="short_answer", prompt="Trả lời bằng một câu đầy đủ:\n" + it["q"].strip(), answers=[a.strip() for a in it["answers"]], explanation=why)
    if t == "order":
        q = dict(key=key, type="ordering", prompt="Sắp xếp các từ thành câu đúng.", sequence=[x.strip() for x in it["tokens"]], explanation=why)
        if it.get("alts"): q["altSequences"] = [[x.strip() for x in a] for a in it["alts"]]
        return q
    return dict(key=key, type="matching", prompt="Nối mỗi mục bên trái với mục tương ứng bên phải.",
                pairs=[dict(left=a.strip(), right=b.strip()) for a, b in it["pairs"]], explanation=why)


def table(head, rows):
    return "\n".join(["| " + " | ".join(head) + " |", "| " + " | ".join("---" for _ in head) + " |"] + ["| " + " | ".join(str(c).replace("|", "/").replace("\n", " ") for c in r) + " |" for r in rows])


def vocab_rows(u):
    return [(f"**{w}**", pos, f"`{ipa}`", vi) for w, pos, ipa, vi in u["vocab"]]


def body(u, kind, d):
    o = [d["intro"].strip()]
    if kind == "gs":
        o += ["## Hội thoại", table(["Ai nói", "English", "Tiếng Việt"], [(x["who"], x["en"], f"*{x['vi']}*") for x in d["dialogue"]])]
        o.append("## Từ khoá trong bài")
        vm = {w: (pos, ipa, vi) for w, pos, ipa, vi in u["vocab"]}
        for i, k in enumerate(d["key"], 1):
            pos, ipa, vi = vm[k["w"]]
            o += [f"### {i}. {k['w']}", f"**{k['w']}** ({pos}) `{ipa}` — {vi}", f"- {k['ex'][0]} — *{k['ex'][1]}*"]
    elif kind == "vp":
        o += ["## Từ vựng của unit", table(["Từ", "Loại", "Phiên âm", "Nghĩa"], vocab_rows(u)), "## Ví dụ cho từng từ"]
        for x in d["examples"]:
            o.append(f"### {x['w']}")
            o.append(f"- {x['ex'][0]} — *{x['ex'][1]}*")
            if (x.get("tip") or "").strip(): o.append(f"> [!meo] {x['tip'].strip()}")
        p = d["pron"]
        o += [f"## Phát âm: {u['pron'][0]}", p["explain"].strip(),
              "**Nhóm 1:** " + ", ".join(f"*{w}*" for w in p["a"]), "**Nhóm 2:** " + ", ".join(f"*{w}*" for w in p["b"])]
        for t in p.get("tips") or []: o.append(f"> [!meo] {t.strip()}")
        o += ["**Câu luyện đọc nhanh:**", f"- {p['twister'][0]} — *{p['twister'][1]}*"]
    elif kind == "gr":
        for r in d["rules"]:
            o += [f"## {r['title'].strip()}", r["explain"].strip(), "\n".join(f"- {en} — *{vi}*" for en, vi in r["examples"])]
        o.append("## Lỗi hay gặp")
        for m in d["mistakes"]:
            o.append(f"> [!canh-bao] ✗ {m['wrong'].strip()}\n> ✓ **{m['right'].strip()}**\n> {m['why'].strip()}")
    elif kind == "cm":
        o += ["## Mẫu câu hữu ích", table(["English", "Tiếng Việt", "Dùng khi nào"], [(f"**{p['en']}**", p["vi"], p["use"]) for p in d["patterns"]]),
              "## Hội thoại mẫu", table(["Ai nói", "English", "Tiếng Việt"], [(x["who"], x["en"], f"*{x['vi']}*") for x in d["model"]]),
              "## Luyện nói theo cặp"]
        for i, t in enumerate(d["tasks"], 1):
            o.append(f"**Việc {i}.** {t['prompt'].strip()}\n\n> [!meo] **Gợi ý trả lời:** {t['answer'].strip()}")
    elif kind == "s1":
        pa = d["passage"]
        o += [f"## Đọc: {pa['title']}", "\n\n".join(pa["text"]), f"> [!ghi-nho] **Ý chính:** {d['gist'].strip()}",
              "## Từ cần biết", table(["Từ", "Nghĩa"], [(f"**{w['w']}**", w["vi"]) for w in d["words"]]),
              "## Nói", d["speak"]["task"].strip(), "**Cụm hữu ích:** " + "; ".join(f"*{x}*" for x in d["speak"]["useful"]),
              f"> [!meo] **Câu trả lời mẫu:** {d['speak']['model'].strip()}"]
    elif kind == "s2":
        o += ["## Nghe", "\n".join(f"- {t.strip()}" for t in d["listen_tips"]),
              "> [!luu-y] Hãy nghe và làm bài trước, đọc lời thoại bên dưới sau khi đã trả lời xong.",
              "## Lời nghe (đọc sau khi nghe)", table(["Ai nói", "English", "Tiếng Việt"], [(x["who"], x["en"], f"*{x['vi']}*") for x in d["script"]])]
        w = d["writing"]
        o += ["## Viết", w["task"].strip(), "**Dàn ý gợi ý**\n" + "\n".join(f"- {b.strip()}" for b in w["outline"]),
              f"> [!meo] **Bài viết mẫu:** {w['model'].strip()}", "**Tự kiểm tra trước khi nộp**\n" + "\n".join(f"- [ ] {c.strip()}" for c in w.get("checklist", []))]
    elif kind == "lb":
        pr = d["project"]
        o += ["## Nhắc lại những điều cần nhớ", "\n".join(f"- {x.strip()}" for x in d["recap"]),
              f"## Dự án nhỏ: {pr['title'].strip()}", pr["task"].strip(), "\n".join(f"{i}. {s.strip()}" for i, s in enumerate(pr["steps"], 1)),
              f"> [!meo] **Mẫu tham khảo:** {pr['model'].strip()}"]
    elif kind == "p1":
        o += ["## Hộp từ", "  ".join(f"`{w}`" for w in d["box"])]
    elif kind == "p2":
        o += ["## Nhắc nhanh trước khi làm"] + [f"- {t.strip()}" for t in d["tips"]]
    elif kind == "p3":
        pa = d["passage"]
        o += [f"## Bài đọc: {pa['title']}", "\n\n".join(pa["text"])]
    if kind in PK:
        o += ["## Các bài tập trong phiếu", "\n".join(f"{i}. {e['title'].strip()}" for i, e in enumerate(d["exercises"], 1)),
              "> [!luu-y] Làm lần lượt từng bài tập ở phần quiz bên dưới. Câu sai sẽ có lời giải thích ngay sau khi nộp."]
    return "\n\n".join(o)


def summary_for(u, kind, d):
    if kind == "lb": return [x.strip() for x in d["recap"][:4]]
    if kind == "gr": return [r["title"].strip() for r in d["rules"][:4]]
    return None


def objectives(u, kind):
    g = " ; ".join(u["grammar"])
    return {
        "gs": [f"Hiểu một hội thoại ngắn về chủ điểm {u['vi'].lower()}.", "Nhận biết và dùng 6 từ khoá của unit."],
        "vp": ["Nhớ nghĩa, phiên âm và cách dùng từ vựng của unit.", f"Phân biệt được âm {u['pron'][0]}."],
        "gr": [f"Nắm cách dùng: {g}.", "Nhận ra và sửa các lỗi thường gặp."],
        "cm": ["Dùng được các mẫu câu giao tiếp của unit.", "Hỏi đáp theo cặp về chủ điểm của unit."],
        "s1": [f"Luyện kỹ năng đọc: {u['skills']['reading']}.", f"Luyện kỹ năng nói: {u['skills']['speaking']}."],
        "s2": [f"Luyện kỹ năng nghe: {u['skills']['listening']}.", f"Luyện kỹ năng viết: {u['skills']['writing']}."],
        "lb": ["Củng cố từ vựng, phát âm và ngữ pháp của cả unit.", "Hoàn thành một dự án nhỏ vận dụng kiến thức vừa học."],
        "p1": ["Củng cố nghĩa, dạng và cách dùng từ vựng của unit.", "Làm quen các dạng bài từ vựng thường gặp trong phiếu bài tập."],
        "p2": [f"Luyện tập: {g}.", "Chọn, chia động từ, biến đổi và sắp xếp câu đúng ngữ pháp."],
        "p3": ["Đọc hiểu một đoạn ngắn và trả lời câu hỏi.", "Viết và sắp xếp câu hoàn chỉnh theo mẫu của unit."],
    }[kind]


SET_NAMES = [("Lượt 1 · Khởi động", "dễ"), ("Lượt 2 · Tăng tốc", "vừa"), ("Lượt 3 · Thử thách", "khó")]


def practice_sets(u, kind, d):
    """Chia bài luyện tập thành 3 lượt nhỏ, xếp từ dễ đến khó (theo `level` Qwen chấm, ổn định theo thứ tự soạn)."""
    rows = []
    for ei, e in enumerate(d["exercises"], 1):
        t = e["title"].strip()
        t = t.split("—", 1)[1].strip() if t.startswith("Bài tập") and "—" in t else t
        t = re.sub(r"\s*\([A-Za-z][A-Za-z /,'.-]*\)\s*$", "", t)
        for ii, it in enumerate(e["items"], 1): rows.append((it.get("level", 2), ei, ii, t, it))
    rows.sort(key=lambda r: (r[0], r[1], r[2]))
    n = len(rows); k = 3; cut = [0, round(n / k), round(2 * n / k), n]
    out = []
    for si in range(k):
        qs = []
        for j, (_, ei, ii, t, it) in enumerate(rows[cut[si]:cut[si + 1]], 1):
            q = to_question(f"u{u['n']}-{kind}-s{si + 1}{j:02d}", it, kind)
            q["prompt"] = t + "\n" + q["prompt"]
            qs.append(q)
        out.append(qs)
    return out


def lesson(u, kind, d):
    if kind in PK:
        res = []
        for si, qs in enumerate(practice_sets(u, kind, d)):
            nm, lv = SET_NAMES[si]
            b = body(u, kind, d)
            b = b.split("## Các bài tập trong phiếu")[0].rstrip()
            b += f"\n\n## Lượt luyện tập này\nMức **{lv}**, gồm {len(qs)} câu ngắn. Làm xong bạn sẽ thấy câu nào đúng, câu nào sai; hãy làm lại các câu sai rồi sang lượt tiếp theo."
            res.append(dict(title=f"Unit {u['n']} · {KIND_TITLE[kind]} — {nm}", description=d["intro"].strip(), durationMin=8,
                            objectives=objectives(u, kind), body=b,
                            quiz=dict(title=f"{KIND_TITLE[kind]} · {nm} (Unit {u['n']})", passThresholdPct=70, requireConfidence=False, questions=qs)))
        return res
    qs = [to_question(f"u{u['n']}-{kind}-{i:02d}", it, kind) for i, it in enumerate(d["quiz"], 1)]
    return [dict(title=f"Unit {u['n']} · {KIND_TITLE[kind]}", description=d["intro"].strip(), durationMin=KIND_MIN[kind],
                 objectives=objectives(u, kind), body=body(u, kind, d),
                 **({"summary": s} if (s := summary_for(u, kind, d)) else {}),
                 quiz=dict(title=f"Luyện tập · Unit {u['n']} — {KIND_TITLE[kind]}", passThresholdPct=70, requireConfidence=(kind == "lb"), questions=qs))]


def review(no, units_done, loaded):
    rng = random.Random(900 + no)
    qs, rows = [], []
    for n in units_done:
        pool = [(k, it) for k in ("vp", "gr", "lb") if (n, k) in loaded for it in loaded[(n, k)]["quiz"] if it["type"] != "match"]
        for j, (k, it) in enumerate(rng.sample(pool, min(6, len(pool)))):
            qs.append(to_question(f"r{no}-u{n}-{j+1:02d}", it, k))
        u = UNITS[n - 1]
        rows.append((f"Unit {n} · {u['en'].title()}", u["pron"][0], "; ".join(g.split(":")[0] for g in u["grammar"])))
    uu = ", ".join(str(n) for n in units_done)
    b = "\n\n".join([f"Bài này ôn lại Unit {uu}. Làm quiz **trước**, xem bảng tóm tắt sau; chọn mức tự tin thật để thấy phần nào cần ôn thêm.",
                     "## Tóm tắt trọng tâm", table(["Unit", "Âm đã học", "Ngữ pháp"], rows),
                     "> [!meo] **Gặp câu sai thì sao?**\n> Mở lại bài Từ vựng hoặc Ngữ pháp của unit đó, đọc to các ví dụ rồi làm lại quiz sau một ngày."])
    return dict(title=f"Review {no}", description=f"Ôn tập tổng hợp Unit {uu}.", durationMin=30,
                objectives=[f"Ôn lại từ vựng, phát âm và ngữ pháp của Unit {uu}."], body=b,
                quiz=dict(title=f"Review {no}", passThresholdPct=75, requireConfidence=True, questions=qs))


INTRO = """## Khoá học này dành cho ai
Dành cho học sinh lớp 6 (và người mới học) đang học **Tiếng Anh 6** theo chương trình Global Success, tập 1. Khoá giúp bạn học trước, học lại và luyện thêm: mỗi unit có cùng chủ điểm, từ vựng, âm và ngữ pháp như trong sách, nhưng bài giảng, hội thoại, bài đọc, bài nghe và bài tập đều là nội dung mới do Limio soạn, có giải thích bằng tiếng Việt.

> [!luu-y] **Về nguồn nội dung**
> Khung chương trình (chủ điểm, danh sách từ vựng, âm, ngữ pháp, kỹ năng) bám theo sách giáo khoa *Tiếng Anh 6, tập một* (Nhà xuất bản Giáo dục Việt Nam – Pearson). Khoá này là học liệu bổ trợ của Limio, không phải ấn phẩm của nhà xuất bản và không thay thế sách giáo khoa; bạn nên học song song với sách và với giáo viên của mình.

## Mỗi unit gồm gì
| Bài | Nội dung |
| --- | --- |
| Mở đầu | Hội thoại ngắn và 6 từ khoá |
| Từ vựng và phát âm | Bảng từ có phiên âm, ví dụ, và cặp âm cần phân biệt |
| Ngữ pháp | Quy tắc, ví dụ và lỗi hay gặp |
| Giao tiếp | Mẫu câu và luyện nói theo cặp |
| Đọc và nói | Bài đọc ngắn rồi nói theo gợi ý |
| Nghe và viết | Bài nghe có câu hỏi, rồi viết đoạn văn theo dàn ý |
| Ôn tập và dự án nhỏ | Quiz tổng hợp và một việc nhỏ để vận dụng |

Sau Unit 3 và Unit 6 có bài **Review** ôn tập tổng hợp.

## Cách học một bài trong khoảng 25 phút
1. Đọc phần giải thích, **đọc to** mọi ví dụ tiếng Anh.
2. Nghe audio (nếu bài có) rồi nhại lại từng câu.
3. Làm quiz ở cuối bài; câu sai thì đọc lại phần giải thích ngay dưới câu đó.
4. Tự đặt một câu của riêng bạn với mỗi từ hoặc mẫu câu mới.

> [!meo] **Học đều tay**
> Mỗi ngày một bài sẽ xong 6 unit trong khoảng hai tháng. Học ít mà đều tốt hơn học dồn.
"""

COURSE_DESC = ("Khoá học bổ trợ cho học sinh lớp 6 theo chương trình Tiếng Anh 6 (Global Success), tập một: 6 unit và 2 bài Review. "
               "Mỗi unit có hội thoại, từ vựng kèm phiên âm, phát âm, ngữ pháp, giao tiếp, đọc, nghe, nói, viết và quiz có giải thích bằng tiếng Việt. "
               "Nội dung do Limio soạn mới bám khung chương trình, không phải ấn phẩm của nhà xuất bản và không thay thế sách giáo khoa.")


def build(units, allow_unresolved, kinds=None):
    loaded, raw = {}, {}
    for u in UNITS:
        if u["n"] not in units: continue
        for kind in (kinds or KIND_TITLE):
            f = os.path.join(HERE, "lessons", f"u{u['n']:02d}-{kind}.json")
            if not os.path.exists(f): continue
            r = json.load(open(f))
            if r["unresolved"] and not allow_unresolved:
                print(f"BỎ u{u['n']}-{kind}: còn lỗi {r['unresolved'][:2]}", file=sys.stderr); continue
            loaded[(u["n"], kind)] = r["data"]
    modules = [dict(title="Bắt đầu · Cách học khoá này", description="Đọc bài này trước khi vào Unit 1.",
                    lessons=[dict(title="Bài mở đầu · Cách học khoá này", description="Khoá dành cho ai, gồm những gì và cách học một bài.", durationMin=8,
                                  objectives=["Biết cấu trúc của mỗi unit.", "Biết cách học một bài hiệu quả."], body=INTRO)])]
    done = []
    for u in UNITS:
        if u["n"] not in units: continue
        ls = [x for k in KIND_TITLE if (u["n"], k) in loaded for x in lesson(u, k, loaded[(u["n"], k)])]
        if not ls: continue
        modules.append(dict(title=f"Unit {u['n']} · {u['en'].title()} — {u['vi']}", description=u["theme"].capitalize() + ".", lessons=ls))
        done.append(u["n"])
        if u["n"] in (3, 6) and all(x in done for x in ((1, 2, 3) if u["n"] == 3 else (4, 5, 6))):
            grp = (1, 2, 3) if u["n"] == 3 else (4, 5, 6)
            modules.append(dict(title=f"Review {1 if u['n'] == 3 else 2}", description=f"Ôn tập Unit {grp[0]}–{grp[-1]}.",
                                lessons=[review(1 if u["n"] == 3 else 2, grp, loaded)]))
    return dict(course=dict(title="Tiếng Anh 6 — Học cùng Global Success (Tập 1)", slug="tieng-anh-6-tap-1", description=COURSE_DESC,
                            language="en", level="beginner", category="English", personalizationEnabled=True),
                misconceptions=MISCONCEPTIONS, feedbackTemplates=FEEDBACK, modules=modules)


if __name__ == "__main__":
    a = sys.argv
    units = [int(x) for x in a[a.index("--units") + 1].split(",")] if "--units" in a else [1, 2, 3, 4, 5, 6]
    out = a[a.index("--out") + 1] if "--out" in a else os.path.join(HERE, "manifest.json")
    kinds = a[a.index("--kinds") + 1].split(",") if "--kinds" in a else None
    m = build(units, "--allow-unresolved" in a, kinds)
    json.dump(m, open(out, "w"), ensure_ascii=False, indent=1)
    nl = sum(len(x["lessons"]) for x in m["modules"]); nq = sum(len(l.get("quiz", {}).get("questions", [])) for x in m["modules"] for l in x["lessons"])
    print(f"{len(m['modules'])} module · {nl} bài · {nq} câu hỏi → {out}")
