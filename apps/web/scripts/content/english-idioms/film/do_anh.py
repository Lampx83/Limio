"""Đo ảnh khung phim từ nhật ký máy phim (13/12/2026, đo trước và sau khi sửa đề). Chỉ đọc.

  python3 do_anh.py ~/idiom-film/books-film.log            # cả nhật ký
  python3 do_anh.py ~/idiom-film/books-film.log 10500      # chỉ từ dòng 10500 (đo «sau»)
"""
import collections
import re
import sys

REVIEW = re.compile(r"^soát (\S+?)-(den|F|T|P) (.+)$")
REASONS = (("người:", "thừa/thiếu người"), ("con vật:", "sai số con vật"), ("trẻ em", "trẻ em nguy hiểm"), ("thừa tay", "thừa tay"),
           ("chữ", "chữ trong hình"), ("phụ đề", "chữ trong hình"), ("Arthur", "mũ, tóc ông Arthur"), ("phi thực tế", "phi thực tế"))


def measure(lines):
    seen, passed, reviews, first, reasons, fails = set(), 0, 0, 0, collections.Counter(), collections.Counter()
    for line in lines:
        m = REVIEW.match(line.strip())
        if not m:
            continue
        key, verdict = f"{m[1]}-{m[2]}", m[3]
        ok = verdict == "đạt"
        reviews += 1
        passed += ok
        if key not in seen:
            seen.add(key)
            first += ok
        if not ok:
            fails[key] += 1
            reasons.update({name for mark, name in REASONS if any(p.startswith(mark) or mark in p for p in verdict.split("; "))})
    return dict(reviews=reviews, passed=passed, frames=len(seen), first_time=first, reasons=dict(reasons),
                worst=fails.most_common(), over5=sum(1 for n in fails.values() if n >= 5))


def main():
    path, start = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1
    with open(path, encoding="utf-8", errors="replace") as f:
        lines = f.read().splitlines()
    r = measure(lines[start - 1:])
    pct = lambda a, b: f"{100 * a / b:.0f}%" if b else "—"
    print(f"dòng {start}–{len(lines)} · {r['reviews']} lượt soát · đạt {pct(r['passed'], r['reviews'])} · {r['frames']} khung, "
          f"đạt ngay lần đầu {pct(r['first_time'], r['frames'])} · {r['over5']} khung trượt từ 5 lần")
    print("trượt vì:", ", ".join(f"{k} {v}" for k, v in sorted(r["reasons"].items(), key=lambda x: -x[1])))
    print("trượt nhiều nhất:", ", ".join(f"{k} ×{v}" for k, v in r["worst"][:8]))


if __name__ == "__main__":
    main()
