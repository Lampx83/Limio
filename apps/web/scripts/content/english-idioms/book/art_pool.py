"""Chọn tranh làm biến thể cho các tranh đầu trang dùng chung của sách (thầy 16/12/2026: «đừng dùng đi dùng lại vài ảnh»).

Mỗi tranh đầu trang (openbook, lantern…) có thêm `per` biến thể art-<tên>-v<k>.webp lấy từ tranh mực của khoá; layout.ts chọn biến thể theo số bài
nên trong một Book năm bài không trang nào lặp tranh. Hàm thuần: cùng đầu vào cho cùng kết quả (sắp xếp trước khi chọn), không tranh nào dùng hai lần."""
import random


def pick_variants(pool, names, per, exclude=()):
    free = sorted(set(pool) - set(exclude))
    need = len(names) * per
    if len(free) < need:
        raise ValueError(f"cần {need} tranh làm biến thể, chỉ có {len(free)}")
    chosen = random.Random("art-pool-2026").sample(free, need)
    return {name: chosen[i * per:(i + 1) * per] for i, name in enumerate(sorted(names))}


NAMES = ["openbook", "lantern", "watch", "road", "inkwell", "slumber", "taildog", "tailapple", "tailcheese", "tailcookie", "tailpotato", "basket", "magnifier"]  # = SPOTS trong layout.ts
PER = 6                                         # bộ chung cho Book 1 và bộ tĩnh cũ (main)
PER_BOOK = 24                                   # bộ riêng mỗi Book từ Book 2: khớp ART_VARIANTS trong layout.ts


def parse_urls(rows):
    """Dòng «tiêu đề bài|đường dẫn ảnh» (xuất từ bảng ContentItem của khoá): giữ tranh trong bài từ Lesson 6 trở đi, mỗi tranh một lần; khoá chỉ dùng tên tệp."""
    import re

    out = {}
    for row in rows:
        title, _, url = row.strip().partition("|")
        m = re.match(r"Lesson (\d+)\b", title)
        if m and int(m.group(1)) >= 6 and url.startswith("/api/lesson-media/images/"):
            out[url.rsplit("/", 1)[1].rsplit(".", 1)[0]] = url
    return out


def parse_rows(rows):
    """Như parse_urls nhưng giữ số bài: {khoá: (số bài, đường dẫn)}; tranh nằm ở nhiều bài thì lấy bài đầu tiên gặp."""
    import re

    out = {}
    for row in rows:
        title, _, url = row.strip().partition("|")
        m = re.match(r"Lesson (\d+)\b", title)
        if m and int(m.group(1)) >= 6 and url.startswith("/api/lesson-media/images/"):
            out.setdefault(url.rsplit("/", 1)[1].rsplit(".", 1)[0], (int(m.group(1)), url))
    return out


def pick_for_book(number, rows, names, per, own, have):
    """Bộ biến thể riêng của Book `number` (17/12/2026): bốc từ tranh của các bài KHÔNG thuộc Book này (own = số bài của Book) và đã có trong đệm
    (have); cùng Book thì cùng kết quả, Book khác thì bộ khác; không tranh nào dùng hai lần trong một Book."""
    free = sorted(k for k, (lesson, _) in rows.items() if lesson not in own and k in have)
    need = len(names) * per
    if len(free) < need:
        raise ValueError(f"Book {number}: cần {need} tranh làm biến thể, chỉ có {len(free)}")
    chosen = random.Random(f"art-pool-book-{number}").sample(free, need)
    return {name: chosen[i * per:(i + 1) * per] for i, name in enumerate(sorted(names))}


def build_for_book(number, urls_file, own, cache, assets, per=PER_BOOK):
    """Ghi art-<tên>-v1…v<per>.webp vào thư mục ảnh của Book từ đệm tranh (chạy trong container có Pillow: art_prep.paper_white)."""
    from pathlib import Path

    from PIL import Image

    from art_prep import paper_white

    rows = parse_rows(open(urls_file, encoding="utf-8"))
    have = {p.stem for p in Path(cache).glob("*.webp")}
    chosen = pick_for_book(number, rows, NAMES, per, set(own), have)
    for name, slugs in chosen.items():
        for k, slug in enumerate(slugs, 1):
            paper_white(Image.open(Path(cache) / f"{slug}.webp")).save(Path(assets) / f"art-{name}-v{k}.webp", quality=90, method=6)
    return chosen


def main(urls_file, assets_dir, per=PER, host="https://limio.vn"):
    """python3 art_pool.py <tệp urls.txt> <thư mục ảnh của sách>: tải tranh mực của bài trên web, ghi art-<tên>-v1…v<per>.webp. Cần Pillow.

    urls.txt xuất từ 224: select distinct l.title, m[1] từ ContentItem richtext, regexp_matches(html, '<img[^>]*src="([^"]+)"', 'g')."""
    import io
    import urllib.request
    from pathlib import Path

    from PIL import Image

    from art_prep import paper_white

    out = Path(assets_dir)
    pool = parse_urls(open(urls_file, encoding="utf-8"))
    chosen = pick_variants(list(pool), NAMES, per)
    for name, slugs in chosen.items():
        for k, slug in enumerate(slugs, 1):
            with urllib.request.urlopen(host + pool[slug], timeout=120) as r:
                im = Image.open(io.BytesIO(r.read()))
            paper_white(im).save(out / f"art-{name}-v{k}.webp", quality=90, method=6)
        print(name, slugs)


if __name__ == "__main__":
    import sys

    if sys.argv[1] == "--book":     # python3 art_pool.py --book N urls.txt 6,7,8,9,10 <đệm> <thư mục ảnh của Book>
        done = build_for_book(int(sys.argv[2]), sys.argv[3], [int(x) for x in sys.argv[4].split(",")], sys.argv[5], sys.argv[6])
        print(f"Book {sys.argv[2]}: {sum(len(v) for v in done.values())} tranh dùng chung mới")
    else:
        main(*sys.argv[1:3])
