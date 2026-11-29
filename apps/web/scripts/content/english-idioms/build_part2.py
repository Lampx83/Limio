"""Phần 2 của khoá English Idioms: bài 51–250 (do Qwen soạn, xem qwen/), xuất manifest chỉ gồm module
để nối vào khoá đang có bằng `import-course --into <courseId>`.

  python3 build_part2.py --out manifest-part2.json [--lessons qwen/lessons_qwen.json] [--from 51 --to 250]

Chặng 11+ (5 bài + 1 bài Ôn tập), cứ 50 bài (10 chặng) có một bài Kiểm tra làm chủ riêng.
Bài Ôn tập vẫn lấy câu từ các bài trước (kể cả phần 1) để ôn cách quãng.
"""
import json, os, random, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build as B
from lib import I, L


def load_part2(path, lo, hi):
    raw = json.load(open(path, encoding="utf-8"))
    out = {}
    for k, v in raw.items():
        les = v["lesson"]
        n = int(k)
        if not (lo <= n <= hi):
            continue
        les["idioms"] = [dict(i) for i in les["idioms"]]
        les["e"] = None
        out[n] = les
    return out


def block_exam(lessons, no):
    rng = random.Random(500 + no)
    allits = [it for les in lessons for it in les["idioms"]]
    qs, pos = [], 0
    for les in lessons:
        it = les["idioms"][rng.randrange(4)]
        pool = [o for l2 in lessons if l2 is not les for o in l2["idioms"]]
        qs.append(B.q_meaning(f"p{no}-m{les['n']:03d}", it, rng.sample(pool, 3), pos))
        pos += 1
    for c in range(len(lessons) // 5):
        grp = lessons[c * 5:(c + 1) * 5]
        les = grp[rng.randrange(len(grp))]
        qs.append(B.q_tf(f"p{no}-t{c+1:02d}", les["idioms"][rng.randrange(4)]))
    for c in range(len(lessons) // 5):
        grp = lessons[c * 5:(c + 1) * 5]
        les = grp[rng.randrange(len(grp))]
        qs.append(B.q_gap(f"p{no}-g{c+1:02d}", les["idioms"][rng.randrange(4)]))
    a, b = lessons[0]["n"], lessons[-1]["n"]
    body = "\n\n".join([
        "## Bài kiểm tra này đo gì",
        f"{len(qs)} câu rải đều các bài {a}–{b}: {len(lessons)} câu chọn nghĩa của thành ngữ (mỗi bài một câu), "
        f"{len(lessons)//5} câu đúng/sai về cách dùng và {len(lessons)//5} câu điền phần còn thiếu của thành ngữ.",
        "## Mức làm chủ",
        "| Điểm | Nhận xét |\n| --- | --- |\n| 90% trở lên | Làm chủ: nhận ra, nhớ nguyên dạng và dùng đúng. |\n| 80–89% | Vững: ôn lại những bài có câu sai rồi làm lại. |\n| Dưới 80% | Quay lại bài Ôn tập của chặng yếu nhất, làm lại, rồi thi lần nữa. |",
    ])
    return dict(
        title=f"Kiểm tra làm chủ · bài {a}–{b}",
        description=f"Bài kiểm tra {len(qs)} câu trải đều các bài {a}–{b}.",
        durationMin=40,
        objectives=[f"Chứng tỏ bạn nhớ nghĩa và nguyên dạng thành ngữ của các bài {a}–{b}."],
        body=body,
        quiz=dict(title=f"Kiểm tra làm chủ {a}–{b}", passThresholdPct=80, requireConfidence=True, questions=qs),
    )


def build(lessons_path, lo=51, hi=250):
    part1 = B.load_lessons()
    part2 = load_part2(lessons_path, lo, hi)
    by_n = {**part1, **part2}
    errs, warns = B.check(part2)
    for w in warns:
        print("CẢNH BÁO:", w, file=sys.stderr)
    for e in errs:
        print("LỖI:", e, file=sys.stderr)
    if errs:
        sys.exit(1)
    modules, exam_group = [], []
    ns = sorted(part2)
    first = ns[0]
    for start in range(first, ns[-1] + 1, 5):
        group = [part2[n] for n in range(start, start + 5) if n in part2]
        if not group:
            continue
        c = (start - 1) // 5 + 1  # số chặng toàn khoá
        lessons = [B.topic_lesson(les) for les in group]
        if len(group) == 5:
            lessons.append(B.review_lesson(c, group, by_n))
        names = ", ".join(l["topic"] for l in group)
        modules.append(dict(title=f"Chặng {c} · {names}", description=f"Bài {group[0]['n']}–{group[-1]['n']} · {4*len(group)} thành ngữ.", lessons=lessons))
        exam_group += group
        if len(exam_group) == 50:
            modules.append(dict(title=f"Kiểm tra làm chủ · bài {exam_group[0]['n']}–{exam_group[-1]['n']}",
                                description="Bài thi tổng hợp của 10 chặng vừa học.",
                                lessons=[block_exam(exam_group, exam_group[0]["n"])]))
            exam_group = []
    return dict(modules=modules), len(part2)


if __name__ == "__main__":
    out = sys.argv[sys.argv.index("--out") + 1] if "--out" in sys.argv else "manifest-part2.json"
    src = sys.argv[sys.argv.index("--lessons") + 1] if "--lessons" in sys.argv else os.path.join(HERE, "qwen", "lessons_qwen.json")
    lo = int(sys.argv[sys.argv.index("--from") + 1]) if "--from" in sys.argv else 51
    hi = int(sys.argv[sys.argv.index("--to") + 1]) if "--to" in sys.argv else 250
    m, n = build(src, lo, hi)
    base = json.load(open(os.path.join(HERE, "manifest.json"), encoding="utf-8"))
    m = {"course": base["course"], "misconceptions": base.get("misconceptions", []), "feedbackTemplates": base.get("feedbackTemplates", []), **m}
    json.dump(m, open(out, "w"), ensure_ascii=False, indent=1)
    nl = sum(len(x["lessons"]) for x in m["modules"])
    nq = sum(len(l.get("quiz", {}).get("questions", [])) for x in m["modules"] for l in x["lessons"])
    print(f"{n} bài chủ đề · {len(m['modules'])} module · {nl} bài · {nq} câu hỏi → {out}")
