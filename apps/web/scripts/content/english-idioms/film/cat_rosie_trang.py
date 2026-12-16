"""Tách Rosie (và Biscuit) khỏi nền TRẮNG cho lời mời cuối trang /english-idioms.

Thầy 11/12/2026: «việc cắt ảnh png chưa ổn ở chỗ mái tóc rosie» và còn mảng trắng dưới chân. Bản cũ dùng grabCut nên nền trắng kẹt
giữa các lọn tóc. Nền gốc trắng đều, nên tính thẳng độ đục từ công thức pha màu C = a·F + (1 − a)·Trắng.

    python3 cat_rosie_trang.py rosie.png rosie-tech-v2.webp
"""
import sys

import cv2
import numpy as np

SIZE = (640, 1185)          # khung ảnh trang web đang chờ (aspect-[640/1185])
# Vị trí trong ảnh gốc rosie.png (752×1392): mặt (giữ lòng trắng mắt, răng) và đáy mái tóc (dưới đó là áo sọc trắng).
FACE = ((298, 300), (108, 128))
HAIR_BOTTOM = 442


def cut(img):
    """img BGR uint8 nền trắng → ảnh BGRA cùng cỡ."""
    h, w = img.shape[:2]
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    light = lab[..., 0] * 100 / 255
    chroma = np.hypot(lab[..., 1] - 128, lab[..., 2] - 128)
    yy = np.mgrid[0:h, 0:w][0] / h

    # 1) nền chắc chắn: vùng trắng nối liền mép ảnh; riêng sát đáy nhận cả bóng xám trên sàn
    white = (light > 93.5) & (chroma < 7)
    shadow = (yy > 0.86) & (light > 45) & (chroma < 7.5)
    n, lbl = cv2.connectedComponents((white | shadow).astype(np.uint8), connectivity=4)
    edge = np.unique(np.concatenate([lbl[0], lbl[-1], lbl[:, 0], lbl[:, -1]]))
    bg = np.isin(lbl, edge[edge > 0])

    # 2) nền kẹt giữa lọn tóc: mọi mảng sáng, nhạt màu nằm trong mái tóc, trừ khuôn mặt
    face = np.zeros((h, w), np.uint8)
    cv2.ellipse(face, FACE[0], FACE[1], 0, 0, 360, 1, -1)
    py, px = np.mgrid[0:h, 0:w]
    hairzone = ((py < HAIR_BOTTOM) | ((px < 190) & (py < HAIR_BOTTOM + 34))) & (face == 0)      # đuôi tóc bên trái dài hơn
    bg |= hairzone & (light > 74) & (chroma < 14)
    # và khoảng trắng bị vây kín ở nửa dưới (giữa chân Rosie và chú chó, giữa hai giày); mắt chó là mảng nhỏ ở cao nên được giữ
    n, lbl, stats, mid = cv2.connectedComponentsWithStats(((light > 82) & (chroma < 8) & (yy > 0.55) & ~bg).astype(np.uint8), 8)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] > (30 if mid[i][1] > 0.82 * h else 500):
            bg |= lbl == i
    bg |= (yy > 0.9) & (light > 55) & (chroma < 7)          # bóng xám còn sót dưới bụng chó

    fg = (~bg).astype(np.uint8)
    n, lbl, stats, _ = cv2.connectedComponentsWithStats(fg, 8)
    big = [i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] > 0.02 * h * w]
    fg = np.isin(lbl, big).astype(np.uint8)

    # 3) dải mép: độ đục theo mức pha trắng so với màu thật của vật ngay phía trong; tóc cần dải rộng hơn
    k = np.ones((3, 3), np.uint8)
    core = cv2.erode(fg, k, iterations=3)
    hair = hairzone
    core[hair] = (cv2.erode(fg, k, iterations=6) & (light < 62).astype(np.uint8))[hair] | cv2.erode(fg, k, iterations=14)[hair]
    col = img.astype(np.float32)
    weight = core.astype(np.float32)
    inner = np.zeros_like(col)
    done = np.zeros((h, w), bool)
    for r in (9, 17, 33, 65):                       # lấy màu trong gần nhất, nới dần cho điểm ở xa lõi
        wsum = cv2.blur(weight, (r, r))
        csum = cv2.blur(col * weight[..., None], (r, r))
        take = ~done & (wsum > 1e-3)
        inner[take] = csum[take] / wsum[take][:, None]
        done |= take
    inner[~done] = col[~done]
    to_white = 255.0 - inner
    a = ((255.0 - col) * to_white).sum(2) / np.maximum((to_white ** 2).sum(2), 1.0)
    a = np.clip((a - 0.06) / 0.9, 0, 1)

    alpha = fg.astype(np.float32)
    band = (fg > 0) & (core == 0)
    pale = np.sqrt((to_white ** 2).sum(2)) < 90      # chỗ vật vốn sáng (sọc áo, lông nhạt): giữ đặc, chỉ làm mềm mép
    alpha[band & ~pale] = a[band & ~pale]
    alpha = np.minimum(alpha, cv2.GaussianBlur(cv2.erode(fg, k).astype(np.float32), (3, 3), 0) + np.where(hair, a, 0))
    alpha = np.clip(cv2.GaussianBlur(alpha, (3, 3), 0.6), 0, 1)

    # 4) gỡ ánh trắng ở mép: thay màu pha bằng màu của chính vật
    mix = np.clip((1 - alpha) * 1.6, 0, 1)[..., None] * band[..., None]
    col = col * (1 - mix) + inner * mix
    halo = (alpha > 0) & (core == 0)
    col[halo] = np.minimum(col[halo], inner[halo] * 0.35 + col[halo] * 0.65)
    return np.dstack([np.clip(col, 0, 255), alpha * 255]).astype(np.uint8)


def frame(rgba, size=SIZE):
    """Cắt sát người rồi đặt vào khung, chân chạm đáy."""
    ys, xs = np.where(rgba[..., 3] > 8)
    body = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    k = min(size[0] / body.shape[1], size[1] / body.shape[0]) * 0.99
    body = cv2.resize(body, (round(body.shape[1] * k), round(body.shape[0] * k)), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
    out = np.zeros((size[1], size[0], 4), np.uint8)
    x, y = (size[0] - body.shape[1]) // 2, size[1] - body.shape[0] - 6
    out[y:y + body.shape[0], x:x + body.shape[1]] = body
    return out


if __name__ == "__main__":
    src, dst = sys.argv[1], sys.argv[2]
    cv2.imwrite(dst, frame(cut(cv2.imread(src))), [cv2.IMWRITE_WEBP_QUALITY, 92])
    print("ra", dst)
