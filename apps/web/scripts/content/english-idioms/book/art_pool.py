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


def main(tranh_dir, assets_dir, per=PER):
    """python3 art_pool.py <thư mục tranh hộp nguồn gốc (tranh.py)> <thư mục ảnh của sách>: ghi art-<tên>-v1…v<per>.webp. Cần Pillow."""
    from pathlib import Path

    from PIL import Image

    from art_prep import paper_white

    src, out = Path(tranh_dir), Path(assets_dir)
    pool = {p.stem: p for p in src.glob("*.webp") if ".loai" not in p.name}
    chosen = pick_variants(list(pool), NAMES, per)
    for name, slugs in chosen.items():
        for k, slug in enumerate(slugs, 1):
            paper_white(Image.open(pool[slug])).save(out / f"art-{name}-v{k}.webp", quality=90, method=6)
        print(name, slugs)


if __name__ == "__main__":
    import sys

    main(*sys.argv[1:3])
