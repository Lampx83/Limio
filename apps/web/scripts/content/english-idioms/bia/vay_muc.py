"""Vẩy mực của bìa theo màu tranh (thầy 16/12/2026: «vẩy mực ok nhưng nên tự nhiên hơn, và tranh màu gì thì nên vẩy mực màu đó»).

Bìa vẽ theo bìa Book 1 nên có những giọt mực đen quanh mép giấy loang. Ở đây mỗi giọt (mảng sẫm nhỏ, tròn, đứng riêng) được nhuộm bằng màu
của vùng tranh gần nó nhất; nét mực dài của hình vẽ (mảng sẫm kéo dài hay lớn) giữ nguyên. Giọt không có màu nào quanh thì lấy nâu ấm.

    python3 vay_muc.py <thư mục PNG> <thư mục ra>     # mọi bia-*.png / book-*.png
"""
import colorsys
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

DARK = 100  # kênh sáng nhất dưới mức này là lõi giọt mực; viền mềm lấy thêm bằng giãn vài điểm ảnh
MAX_AREA, MIN_AREA, MAX_ELONG, MIN_FILL = 4000, 3, 3.5, 0.3
PAPER = np.array([244.0, 232.0, 205.0])  # màu giấy kem của bìa: không tính là «màu tranh»
EDGE = 0.2  # giọt mực chỉ nằm quanh mép tranh: tâm giọt cách mép không quá 20% bề rộng/cao; đốm sẫm ở giữa là nét vẽ (hạt bóng, mắt, mỏ chim)
RING = 45  # giọt nhìn quanh bao xa để lấy màu tranh
BROWN = np.array([120.0, 72.0, 42.0])


def _deepen(rgb):
    """Màu mực: cùng sắc với màu tranh nhưng đậm và bão hoà hơn, như giọt màu nước thật (không nhạt hơn nền)."""
    h, sat, val = colorsys.rgb_to_hsv(*(float(c) / 255 for c in rgb))
    return np.array(colorsys.hsv_to_rgb(h, min(1.0, sat * 1.6 + 0.3), val * 0.62)) * 255


def _drop_colours(rgb, mask_box, y0, x0):
    """(màu mực, màu nền) quanh giọt. Màu mực: màu tranh gần nhất (bầu trời, cỏ, tường…) đậm lên; không có màu nào quanh thì nâu ấm.
    Màu nền: giá trị giữa của điểm ảnh sáng sát giọt, dùng để tách phần mực khỏi nền."""
    dist = ndimage.distance_transform_edt(~mask_box)
    patch = rgb[y0:y0 + mask_box.shape[0], x0:x0 + mask_box.shape[1]].astype(float)
    near = patch[(dist > 4) & (dist <= 14) & (patch.max(axis=2) >= 150)]
    bg = np.median(near, axis=0) if len(near) else PAPER
    px = patch[(dist > 3) & (dist <= RING)]
    if len(px):
        # màu tranh: không phải giấy kem, không phải nét mực sẫm (bầu trời xanh nhạt, cỏ, tường đỏ đều tính)
        keep = (np.linalg.norm(px - PAPER, axis=1) > 45) & (px.max(axis=1) >= 110)
        if keep.sum() >= 40:
            return _deepen(px[keep].mean(axis=0)), bg
    return _deepen(BROWN), bg


def recolor_splatters(image):
    rgb = np.array(image.convert("RGB"))
    out = rgb.astype(float)
    maxc = rgb.max(axis=2)
    labels, count = ndimage.label(maxc < DARK)
    boxes = ndimage.find_objects(labels)
    h, w = maxc.shape
    for i, box in enumerate(boxes, 1):
        if box is None:
            continue
        sy, sx = box
        bh, bw = sy.stop - sy.start, sx.stop - sx.start
        cy, cx = (sy.start + sy.stop) / 2, (sx.start + sx.stop) / 2
        if min(cy, h - cy) > EDGE * h and min(cx, w - cx) > EDGE * w:
            continue
        comp = labels[box] == i
        area = int(comp.sum())
        if not (MIN_AREA <= area <= MAX_AREA) or max(bh, bw) / max(1, min(bh, bw)) > MAX_ELONG or area / (bh * bw) < MIN_FILL:
            continue
        y0, x0 = max(0, sy.start - RING), max(0, sx.start - RING)
        y1, x1 = min(h, sy.stop + RING), min(w, sx.stop + RING)
        local = np.zeros((y1 - y0, x1 - x0), bool)
        local[sy.start - y0:sy.stop - y0, sx.start - x0:sx.stop - x0] = comp
        colour, bg = _drop_colours(rgb, local, y0, x0)
        region = ndimage.binary_dilation(local, iterations=4)    # viền mềm của giọt
        lum = out[y0:y1, x0:x1].mean(axis=2)
        bg_lum = float(bg.mean())
        cover = np.clip((bg_lum - lum) / max(1.0, bg_lum - 40), 0, 1) * region      # phần điểm ảnh là mực (tách khỏi nền)
        patch = out[y0:y1, x0:x1]
        patch[:] = np.where(region[..., None], bg * (1 - cover[..., None]) + colour * cover[..., None], patch)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def main(src, dest):
    Path(dest).mkdir(parents=True, exist_ok=True)
    for path in sorted(Path(src).glob("*.png")):
        recolor_splatters(Image.open(path)).save(Path(dest) / path.name)
        print(path.name)


if __name__ == "__main__":
    main(*sys.argv[1:3])
