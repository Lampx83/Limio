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
PER = 6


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

    main(*sys.argv[1:3])
