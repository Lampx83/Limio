#!/usr/bin/env python3
"""Sinh manifest khoá "English Idioms" cho `pnpm import:course`.

    python3 build.py [--out manifest.json]

Dữ liệu nguồn: data_ch01.py … data_ch10.py (mỗi file 5 bài, mỗi bài 4 thành ngữ).
Kiểm tra dữ liệu in cảnh báo ra stderr; có lỗi cứng thì thoát mã 1.
"""
import glob
import importlib.util
import json
import os
import random
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

CHANG = [
    "Người và đời sống thường ngày",
    "Cảm xúc, công việc, gia đình",
    "Thành bại, tiền bạc, lãnh đạo",
    "Thời gian, bí mật, hy vọng",
    "Học, nhớ, sức khoẻ, bạn bè",
    "Sở thích, giao tiếp, ứng xử",
    "Du lịch, vẻ ngoài, cơ thể",
    "Âm nhạc, thời tiết, động vật",
    "Quyết định, thiên nhiên, thể thao",
    "Thuyền, trái tim, giấc ngủ, sách, bánh",
]

MISCONCEPTIONS = [
    dict(code="confusable-idiom", name="Nhầm với thành ngữ khác cùng chủ đề",
         description="Chọn một thành ngữ cùng chủ đề nhưng khác nghĩa — chỉ nhớ hình ảnh chứ chưa đối chiếu nghĩa."),
    dict(code="idiom-misuse", name="Không nhận ra câu dùng sai hoặc đúng thành ngữ",
         description="Đọc thành ngữ theo từng chữ hoặc không kiểm tra câu có hợp nghĩa thật của thành ngữ không."),
    dict(code="meaning-mixup", name="Gán nghĩa của thành ngữ này cho thành ngữ kia",
         description="Nhớ được nghĩa nhưng gắn nhầm sang thành ngữ khác; cần ôn lại cặp thành ngữ–nghĩa."),
]
FEEDBACK = [
    dict(misconception="confusable-idiom", priority=60,
         body="Bạn đã chọn một thành ngữ cùng chủ đề nhưng khác nghĩa. Đọc lại phần nghĩa trong bài rồi tự hỏi: tình huống này đang khen, chê, hay mô tả một trạng thái?"),
    dict(misconception="idiom-misuse", priority=60,
         body="Với câu đúng/sai, đừng dịch từng chữ. Hỏi: nghĩa thật của thành ngữ có hợp với phần còn lại của câu không? Câu có mâu thuẫn với chính nó thì thường là dùng sai."),
    dict(misconception="meaning-mixup", priority=60,
         body="Bạn nhớ nghĩa nhưng gắn nhầm thành ngữ. Mở lại bảng Ôn nhanh của bài đó và đọc to từng cặp thành ngữ–nghĩa một lượt."),
]


def load_lessons():
    by_n = {}
    for f in sorted(glob.glob(os.path.join(HERE, "data_ch*.py"))):
        spec = importlib.util.spec_from_file_location(os.path.basename(f)[:-3], f)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        for les in mod.LESSONS:
            assert les["n"] not in by_n, f"bài {les['n']} trùng"
            by_n[les["n"]] = les
    return by_n


# ── Kiểm tra dữ liệu ──────────────────────────────────────────────────────────
def check(by_n):
    errs, warns = [], []
    seen_v = {}
    for n, les in sorted(by_n.items()):
        tag = f"bài {n}"
        if len(les["idioms"]) != 4:
            errs.append(f"{tag}: cần đúng 4 thành ngữ, có {len(les['idioms'])}")
        if len(les["sum"]) != 2:
            errs.append(f"{tag}: summary cần 2 ý")
        falses = 0
        vs = set()
        for it in les["idioms"]:
            t = f"{tag} / {it['i']}"
            if len(it["e"]) != 2:
                errs.append(f"{t}: cần 2 ví dụ")
            if "____" not in it["g"][0]:
                errs.append(f"{t}: câu điền thiếu ____")
            if not it["g"][1] or any("'" in a or "’" in a for a in it["g"][1]):
                errs.append(f"{t}: đáp án điền rỗng hoặc chứa dấu nháy")
            if it["v"] in vs:
                errs.append(f"{t}: nghĩa tiếng Việt trùng trong cùng bài")
            vs.add(it["v"])
            if len(it["v"]) > 75:
                warns.append(f"{t}: nghĩa Việt dài {len(it['v'])} ký tự")
            if it["k"][1] is False:
                falses += 1
            # tình huống không được chứa thành ngữ (làm lộ đáp án)
            core = [w for w in re.findall(r"[a-z]+", it["i"].lower()) if len(w) > 4 and w not in ("one's", "someone", "something")]
            for w in core:
                if w[:5] in it["c"].lower():
                    warns.append(f"{t}: tình huống có thể lộ đáp án ('{w}')")
                    break
            # ví dụ phải chứa thành ngữ (kiểm lỏng: từ nội dung đầu ≥4 ký tự, bỏ biến cách)
            if core:
                for en, _ in it["e"]:
                    low = en.lower()
                    if not any(w[:4] in low for w in core):
                        warns.append(f"{t}: ví dụ có thể thiếu thành ngữ: {en[:50]}")
        if falses < 1 or falses > 3:
            warns.append(f"{tag}: {falses}/4 câu đúng-sai là SAI (nên 1–3)")
    return errs, warns


# ── Dựng câu hỏi ──────────────────────────────────────────────────────────────
def mc_options(correct_label, wrong_labels, pos, misc):
    opts = [dict(label=w, isCorrect=False, misconception=misc) for w in wrong_labels]
    opts.insert(pos % (len(opts) + 1), dict(label=correct_label, isCorrect=True))
    return opts


def q_match(key, lesson_items, prompt="Nối từng thành ngữ với nghĩa của nó."):
    return dict(key=key, type="matching", prompt=prompt,
                pairs=[dict(left=it["i"], right=it["v"]) for it in lesson_items],
                explanation="Xem lại bảng Ôn nhanh trong bài để đối chiếu từng cặp.")


def q_situation(key, it, others, pos):
    return dict(key=key, type="mcq",
                prompt=f"Tình huống: “{it['c']}” — thành ngữ nào mô tả đúng nhất?",
                options=mc_options(it["i"], [o["i"] for o in others], pos, "confusable-idiom"),
                explanation=f"Đáp án: “{it['i']}” — {it['v']}. ({it['m']}.)")


def q_tf(key, it):
    sent, ok, why = it["k"]
    return dict(key=key, type="true_false",
                prompt=f"Câu sau dùng thành ngữ “{it['i']}” có đúng nghĩa không?\n“{sent}”",
                options=[dict(label="Đúng", isCorrect=ok, **({} if ok else dict(misconception="idiom-misuse"))),
                         dict(label="Sai", isCorrect=not ok, **({"misconception": "idiom-misuse"} if ok else {}))],
                explanation=f"{why} “{it['i']}” nghĩa là: {it['v']}.")


def q_gap(key, it):
    stem, ans = it["g"]
    return dict(key=key, type="fill_in",
                prompt=f"Điền phần còn thiếu của thành ngữ (một từ, không cần viết hoa):\n{stem}",
                answers=ans,
                explanation=f"Dạng đầy đủ: “{it['i']}” — {it['v']}.")


def q_meaning(key, it, wrong_its, pos, context=None):
    if context:
        prompt = f"Trong câu: “{context}” — thành ngữ “{it['i']}” có nghĩa là gì?"
    else:
        prompt = f"Thành ngữ “{it['i']}” có nghĩa là gì?"
    return dict(key=key, type="mcq", prompt=prompt,
                options=mc_options(it["v"], [w["v"] for w in wrong_its], pos, "meaning-mixup"),
                explanation=f"“{it['i']}” = {it['v']}. ({it['m']}.)")


# ── Thân bài ──────────────────────────────────────────────────────────────────
def tip_block(t):
    if t.startswith("!"):
        return f"> [!canh-bao] {t[1:].strip()}"
    if t.startswith("~"):
        return f"> [!luu-y] **Ghi chú:**\n> {t[1:].strip()}"
    return f"> [!meo] **Cách nhớ:**\n> {t.replace('Cách nhớ:', '').strip()}"


# Chuyện nguồn gốc đã đọc nguồn (nguon-goc.json); thành ngữ chưa tra thì không có hộp, không đoán.
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "nguon-goc.json"), encoding="utf-8") as _f:
    ORIGINS = json.load(_f)


def origin_block(o):
    src = "; ".join(f"[{name}]({url})" for name, url in o["nguon"])
    return "\n".join([f"> [!luu-y] **Nguồn gốc: {o['nhan']}**"] + [f"> {p}" for p in o["doan"]] + [f"> Nguồn: {src}"])


def lesson_body(les):
    its = les["idioms"]
    out = []
    out.append("## Đoán trước (1 phút)")
    out.append(les["hook"])
    out.append("\n".join(f"- **{it['i']}**" for it in its))
    out.append("Chưa cần đúng — đoán sai rồi mới thấy đáp án thường nhớ lâu hơn là đọc thẳng.")
    out.append("## Bốn thành ngữ")
    for k, it in enumerate(its, 1):
        out.append(f"### {k}. {it['i']}")
        out.append(f"**{it['i']}** — {it['m']}.")
        out.append(f"**Tiếng Việt:** {it['v']}  ·  *{it['r']}*")
        ex = "\n".join(f"- {en} — *{vi}*" for en, vi in it["e"])
        out.append("**Ví dụ**\n" + ex)
        out.append(tip_block(it["t"]))
        if it["i"] in ORIGINS:
            out.append(origin_block(ORIGINS[it["i"]]))
    out.append("## Ôn nhanh")
    rows = ["| Thành ngữ | Nghĩa tiếng Việt |", "| --- | --- |"]
    rows += [f"| **{it['i']}** | {it['v']} |" for it in its]
    out.append("\n".join(rows))
    out.append("## Nói thử, viết thử")
    out.append(f"> [!meo] **Thử thách 3 phút:**\n> {les['speak'][0]}")
    out.append(f"Viết hoặc nói câu trả lời của bạn trước, rồi mới so với gợi ý: *{les['speak'][1]}*")
    return "\n\n".join(out)


def topic_lesson(les):
    n, its = les["n"], les["idioms"]
    rng = random.Random(n)
    qs = [q_match(f"l{n:02d}-match", its)]
    for j, it in enumerate(its):
        others = [o for o in its if o is not it]
        qs.append(q_situation(f"l{n:02d}-s{j+1}", it, others, (n + j) % 4))
    for j, it in enumerate(its):
        qs.append(q_tf(f"l{n:02d}-t{j+1}", it))
    for j, it in enumerate(its):
        qs.append(q_gap(f"l{n:02d}-g{j+1}", it))
    names = ", ".join(it["i"] for it in its)
    return dict(
        title=f"Bài {n} · {les['topic']} — {les['vi']}",
        description=les["hook"],
        durationMin=20,
        objectives=[
            f"Giải thích được nghĩa của 4 thành ngữ: {names}.",
            "Nhận ra thành ngữ nào hợp với một tình huống cho trước.",
            "Phân biệt câu dùng đúng và dùng sai từng thành ngữ.",
            "Nhớ nguyên dạng (không thêm bớt từ) khi nói và viết.",
        ],
        body=lesson_body(les),
        summary=les["sum"],
        quiz=dict(title=f"Luyện tập · Bài {n}: {les['topic']}", passThresholdPct=70,
                  requireConfidence=False, questions=qs),
    )


def review_lesson(c, group, by_n):
    """c = số phần (1..10); group = list các bài của phần."""
    rng = random.Random(7000 + c)
    flat = [(les, it) for les in group for it in les["idioms"]]
    qs = []
    pick = rng.sample(flat, 6)
    qs.append(dict(key=f"r{c:02d}-match", type="matching",
                   prompt="Nối từng thành ngữ với nghĩa của nó.",
                   pairs=[dict(left=it["i"], right=it["v"]) for _, it in pick],
                   explanation="Xem bảng tra nhanh ở đầu bài để đối chiếu."))
    pos = 0
    for les in group:
        for idx in rng.sample(range(4), 2):
            it = les["idioms"][idx]
            pool = [o for l2, o in flat if o is not it and l2 is not les]
            wrong = rng.sample(pool, 3)
            qs.append(q_meaning(f"r{c:02d}-b{les['n']:02d}{idx}", it, wrong, pos, context=it["e"][1][0]))
            pos += 1
    if c > 1:
        earlier = [les for les in by_n.values() if les["n"] < group[0]["n"]]
        for les in rng.sample(earlier, min(6, len(earlier))):
            it = les["idioms"][rng.randrange(4)]
            wrong = [o for o in les["idioms"] if o is not it]
            qs.append(q_meaning(f"r{c:02d}-x{les['n']:02d}", it, wrong, pos, context=it["e"][0][0]))
            pos += 1
    for les in group:
        it = les["idioms"][rng.randrange(4)]
        qs.append(q_gap(f"r{c:02d}-g{les['n']:02d}", it))
    rows = ["| Bài | Thành ngữ | Nghĩa tiếng Việt |", "| --- | --- | --- |"]
    for les in group:
        for it in les["idioms"]:
            rows.append(f"| {les['n']} · {les['topic']} | **{it['i']}** | {it['v']} |")
    body = "\n\n".join([
        "## Cách ôn bài này",
        "Làm quiz **trước**, mở bảng tra sau. Quiz trộn thành ngữ của phần này"
        + (" với thành ngữ của các phần trước (ôn cách quãng)" if c > 1 else "")
        + ", và có chấm độ tự tin — hãy chọn thật: đoán mò đúng khác với biết chắc.",
        "> [!meo] **Gặp câu sai thì sao?**\n> Mở lại bài có thành ngữ đó, đọc to phần Ví dụ, rồi tự đặt một câu của riêng bạn. Làm lại quiz sau một ngày.",
        "## Bảng tra nhanh 20 thành ngữ của phần",
        "\n".join(rows),
    ])
    return dict(
        title=f"Ôn tập {c}",
        description=f"Ôn lại 20 thành ngữ của phần {c}" + (" và xen kẽ thành ngữ các phần trước." if c > 1 else "."),
        durationMin=25,
        objectives=[
            f"Nhớ lại nghĩa của 20 thành ngữ ở phần {c} mà không cần xem bài.",
            "Phân biệt các thành ngữ dễ nhầm giữa các chủ đề khác nhau.",
        ] + (["Giữ lại thành ngữ của các phần trước nhờ ôn cách quãng."] if c > 1 else []),
        body=body,
        quiz=dict(title=f"Ôn tập {c}", passThresholdPct=80, requireConfidence=True, questions=qs),
    )


def final_exam(by_n):
    rng = random.Random(99)
    lessons = [by_n[n] for n in sorted(by_n)]
    allits = [it for les in lessons for it in les["idioms"]]
    qs, pos = [], 0
    for les in lessons:
        it = les["idioms"][rng.randrange(4)]
        pool = [o for l2 in lessons if l2 is not les for o in l2["idioms"]]
        qs.append(q_meaning(f"f-m{les['n']:02d}", it, rng.sample(pool, 3), pos))
        pos += 1
    for c in range(10):
        grp = lessons[c * 5:(c + 1) * 5]
        les = grp[rng.randrange(5)]
        qs.append(q_tf(f"f-t{c+1:02d}", les["idioms"][rng.randrange(4)]))
    for c in range(10):
        grp = lessons[c * 5:(c + 1) * 5]
        les = grp[rng.randrange(5)]
        qs.append(q_gap(f"f-g{c+1:02d}", les["idioms"][rng.randrange(4)]))
    body = "\n\n".join([
        "## Bài kiểm tra này đo gì",
        "70 câu rải đều 10 phần: 50 câu chọn nghĩa của thành ngữ (mỗi bài một câu), 10 câu đúng/sai về cách dùng và 10 câu điền phần còn thiếu của thành ngữ.",
        "## Mức làm chủ",
        "| Điểm | Nhận xét |\n| --- | --- |\n| 90% trở lên | Làm chủ: nhận ra, nhớ nguyên dạng và dùng đúng. |\n| 80–89% | Vững: ôn lại những bài có câu sai rồi làm lại. |\n| Dưới 80% | Quay lại bài Ôn tập của phần yếu nhất, làm lại, rồi thi lần nữa. |",
        "> [!meo] **Làm lại bao nhiêu lần cũng được**\n> Câu hỏi được chọn cố định; điều quan trọng là xem lại phần giải thích ở mỗi câu sai, không phải điểm lần đầu.",
    ])
    return dict(
        title="Kiểm tra làm chủ · bài 1–50",
        description="Bài kiểm tra 70 câu trải đều bài 1–50.",
        durationMin=40,
        objectives=["Chứng tỏ bạn nhớ nghĩa và nguyên dạng các thành ngữ đã học ở mọi phần."],
        body=body,
        quiz=dict(title="Kiểm tra làm chủ", passThresholdPct=80, requireConfidence=True, questions=qs),
    )


INTRO_BODY = """## Khoá học này dành cho ai
Bạn đã đọc và nghe được tiếng Anh cơ bản, nhưng vẫn "đứng hình" khi gặp những câu như *It's a piece of cake* hay *Break a leg!*. Khoá này giúp bạn **tự học thật nhiều thành ngữ thông dụng**, chia theo chủ đề, mỗi chủ đề 4 thành ngữ. Không cần giáo viên đi kèm: mọi giải thích và đáp án đều nằm ngay trong bài.

> [!ghi-nho] **"Làm chủ" nghĩa là gì?**
> Với mỗi thành ngữ, bạn đạt đủ bốn mức: (1) nhận ra khi nghe hoặc đọc; (2) giải thích được bằng tiếng Việt; (3) nhớ đúng nguyên dạng; (4) dùng đúng trong câu của chính mình. Các bài luyện tập kiểm tra cả bốn mức này.

__NHA_ROSIE__

## Thành ngữ là gì, và vì sao khó
Thành ngữ (idiom) là cụm từ mà nghĩa thật **không suy ra được từ nghĩa của từng chữ**. Khó vì ba lẽ: nghĩa bóng, dạng cố định (không thêm bớt tuỳ ý), và sắc thái hoặc vùng miền.

| Thành ngữ | Dịch từng chữ | Nghĩa thật |
| --- | --- | --- |
| a piece of cake | một miếng bánh | việc rất dễ |
| break a leg | gãy chân | chúc may mắn trước khi biểu diễn |
| spill the beans | làm đổ đậu | lỡ tiết lộ bí mật |

> [!canh-bao] Dịch từng chữ cho ra nghĩa đen. Gặp một cụm nghe vô lý, hãy nghĩ ngay: có thể đây là thành ngữ.

## Cách học một bài (khoảng 20 phút)
1. **Đoán trước (1 phút):** nhìn bốn thành ngữ, đoán nghĩa. Sai cũng không sao.
2. **Đọc từng thành ngữ (8 phút):** nghĩa, ví dụ, và hộp Cách nhớ hoặc Bẫy.
3. **Ôn nhanh (1 phút):** bảng thành ngữ và nghĩa.
4. **Nói thử, viết thử (3 phút):** tự đặt một câu về chính bạn. Không bỏ qua bước này.
5. **Luyện tập (7 phút):** 13 câu có đáp án và giải thích ngay.
6. **Ôn lại:** hôm sau và một tuần sau, đọc lại bảng Ôn nhanh hoặc làm lại quiz.

> [!meo] **Quy tắc vàng**
> Cố nhớ ra câu trả lời **trước**, xem đáp án **sau**. Cố nhớ mà sai vẫn nhớ lâu hơn là chỉ đọc lại.

## Lộ trình và lịch học
| Phần | Nội dung |
| --- | --- |
| Bài mở đầu | Bài này |
| Phần | Mỗi phần 5 bài chủ đề (20 thành ngữ) và 1 bài Ôn tập |
| Kiểm tra làm chủ | Cứ 10 phần (50 bài) có một bài kiểm tra tổng hợp |

Nhịp gợi ý: **một bài mỗi ngày** thì mỗi khối 10 phần xong trong khoảng hai tháng; **ba bài mỗi tuần** thì khoảng bốn tháng. Khoá có thể được bổ sung thêm bài mới theo thời gian. Bài Ôn tập trộn cả thành ngữ của các phần trước để ôn cách quãng, nên đừng bỏ qua. Mức đạt của bài ôn tập và bài kiểm tra là 80%.

## Dùng thành ngữ cho đúng
- **Đừng nhồi.** Một đoạn văn dùng một hai thành ngữ đúng chỗ tự nhiên hơn nhiều so với năm sáu cái.
- **Nhìn nhãn sắc thái** dưới mỗi thành ngữ: *thân mật*, *trang trọng*, *Anh-Anh*, *Anh-Mỹ*, *hơi cũ*. Trong email công việc hay bài thi viết, ưu tiên cụm trung tính.
- **Giữ nguyên dạng.** Chỉ đổi những chỗ được phép (đại từ sở hữu, thì của động từ, số nhiều), như the apple of *my* eye.
- **Cẩn thận với cụm nhắc đến quốc tịch** (Bài 12): hiểu để nhận ra khi đọc, nhưng cân nhắc trước khi dùng.

> [!luu-y] **Về nguồn nội dung**
> Danh mục và thứ tự chủ đề của bài 1–50 lấy theo chương trình *Topic Conversation for Idioms* của QQEnglish (chương trình đó thiết kế cho giáo viên dạy kèm 1-1). Các bài từ 51 trở đi do Limio chọn thêm theo chủ đề và đối chiếu với từ điển mở Wiktionary. Toàn bộ giải thích, ví dụ, mẹo nhớ và câu hỏi trong khoá này do Limio soạn lại cho người tự học; một số cụm được ghi lại theo dạng chuẩn hoặc bổ sung chú thích vùng miền.
"""


# Mục giới thiệu dàn nhân vật (nha-rosie.json). Nhập mới thì là danh sách chữ; bản có chân dung do them-nha-rosie.ts đặt vào sau khi nhập.
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "nha-rosie.json"), encoding="utf-8") as _f:
    NHA_ROSIE = json.load(_f)
INTRO_BODY = INTRO_BODY.replace("__NHA_ROSIE__", "\n".join(
    [f"## {NHA_ROSIE['tieu_de']}", *NHA_ROSIE["doan"], ""]
    + [f"- **{c['ten']}** ({c['tuoi']}): {c['vai']}" for c in NHA_ROSIE["nhan_vat"]]))


def intro_lesson():
    return dict(
        title="Bài mở đầu · Cách tự học thành ngữ",
        description="Khoá này dành cho ai, thành ngữ là gì, cách học một bài trong 20 phút và lộ trình.",
        durationMin=10,
        # Bài mở đầu không có khung mục tiêu, cũng không có dải "n phút · n phần" (thầy, 04/12/2026).
        hideMeta=True,
        body=INTRO_BODY,
        summary=[
            "Học theo thứ tự: đoán trước, đọc, nói thử/viết thử, luyện tập, rồi ôn lại sau một ngày và một tuần.",
            "Cố nhớ trước, xem đáp án sau; giữ nguyên dạng thành ngữ; chú ý nhãn sắc thái.",
        ],
    )


COURSE_DESC = (
    "Khoá tự học thành ngữ tiếng Anh thông dụng, chia theo chủ đề (mỗi chủ đề 4 thành ngữ) và gom thành các phần. "
    "Mỗi bài chủ đề cho bạn nghĩa tiếng Việt, ví dụ có dịch, mẹo nhớ hoặc cảnh báo lỗi hay gặp, rồi 13 câu luyện tập "
    "(nối nghĩa, chọn theo tình huống, đúng/sai về cách dùng, điền phần còn thiếu) có đáp án và giải thích ngay. "
    "Cuối mỗi phần có bài Ôn tập trộn cả thành ngữ các phần trước để ôn cách quãng, và cứ 50 bài có một bài Kiểm tra làm chủ. "
    "Dành cho người đã có nền tiếng Anh cơ bản, muốn nghe hiểu và dùng được thành ngữ tự nhiên mà không cần giáo viên đi kèm."
)


def build():
    by_n = load_lessons()
    missing = [n for n in range(1, 51) if n not in by_n]
    errs, warns = check(by_n)
    if missing and len(by_n) == 50:
        errs.append(f"thiếu bài: {missing}")
    for w in warns:
        print("CẢNH BÁO:", w, file=sys.stderr)
    for e in errs:
        print("LỖI:", e, file=sys.stderr)
    if errs:
        sys.exit(1)
    partial = len(by_n) < 50
    ns = sorted(by_n)
    modules = []
    for c in range(1, 11):
        group = [by_n[n] for n in range((c - 1) * 5 + 1, c * 5 + 1) if n in by_n]
        if not group:
            continue
        lessons = [topic_lesson(les) for les in group]
        if len(group) == 5:
            lessons.append(review_lesson(c, group, by_n))
        if c == 1:
            lessons.insert(0, intro_lesson())  # bài mở đầu nằm đầu phần 1, không có module riêng
        if c == 10 and not partial:
            lessons.append(final_exam(by_n))  # bài kiểm tra nằm cuối phần 10, không có module riêng
        modules.append(dict(
            title=f"{CHANG[c-1]}",
            description=f"Bài {group[0]['n']}–{group[-1]['n']} · 20 thành ngữ.",
            lessons=lessons))
    return dict(
        course=dict(title="English Idioms — Làm chủ thành ngữ tiếng Anh", slug="english-idioms",
                    description=COURSE_DESC, language="en", level="intermediate",
                    category="English", personalizationEnabled=True),
        misconceptions=MISCONCEPTIONS, feedbackTemplates=FEEDBACK, modules=modules,
    ), len(by_n)


if __name__ == "__main__":
    out = "manifest.json"
    if "--out" in sys.argv:
        out = sys.argv[sys.argv.index("--out") + 1]
    manifest, n = build()
    with open(out, "w") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1)
    nq = sum(len(l.get("quiz", {}).get("questions", [])) for m in manifest["modules"] for l in m["lessons"])
    nl = sum(len(m["lessons"]) for m in manifest["modules"])
    print(f"{n} bài chủ đề · {len(manifest['modules'])} module · {nl} bài · {nq} câu hỏi → {out}")
