"""Chân dung sống trong sách lật (thầy 08/12/2026: «di chuột vào mặt nhân vật thì cho nó chuyển động… không di chuột thì nhân vật
cũng tự chuyển động rồi lại quay lại trạng thái ban đầu»).

Ảnh vòm ở trang «Meet Rosie's family» (assets/<id>.jpg, 600×750) là một khung cắt từ chân dung nhân vật. Clip động fam-<id>-c2
(1280×704) sinh từ chính chân dung đó, nên tìm lại khung cắt bằng cách dò ảnh vòm trên khung hình đầu của clip, rồi cắt clip đúng
khung ấy: lúc clip hiện lên thay ảnh, mặt nhân vật không xê dịch.

  python3 live_faces.py <thư mục assets có <id>.jpg> <thư mục clip fam-*.mp4> <thư mục ra> [id …]

Ra live-<id>.mp4 (480×600, không tiếng, chạy xuôi rồi ngược để khung cuối trùng khung đầu) và live.json ghi khung cắt + độ khớp.
Chạy trong vidgen-render:1 (có ffmpeg, numpy, Pillow).
"""
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image

FACES = ["rosie", "arthur", "claire", "ben", "leo", "pike", "oscar", "alfie", "june", "joe", "biscuit", "marmalade"]
STEP = 4            # dò trên ảnh thu nhỏ 1/4, rồi dò tinh quanh chỗ tốt nhất ở cỡ thật
RATIO = 1.25        # cao / rộng của ảnh vòm (600×750)


def gray(img, w=None, h=None):
    if w:
        img = img.resize((max(1, round(w)), max(1, round(h))), Image.LANCZOS)
    return np.asarray(img.convert("L"), dtype=np.float64)


def ssd_map(src, tpl):
    """Tổng bình phương sai khác của tpl tại mọi vị trí trong src (FFT + ảnh tích phân), chia số điểm ảnh."""
    H, W = src.shape
    h, w = tpl.shape
    shape = (H + h, W + w)
    corr = np.fft.irfft2(np.fft.rfft2(src, shape) * np.conj(np.fft.rfft2(tpl, shape)), shape)[:H - h + 1, :W - w + 1]
    sq = np.pad(np.cumsum(np.cumsum(src ** 2, 0), 1), ((1, 0), (1, 0)))
    win = sq[h:, w:] - sq[:-h, w:] - sq[h:, :-w] + sq[:-h, :-w]
    return (win[:H - h + 1, :W - w + 1] - 2 * corr + (tpl ** 2).sum()) / tpl.size


def locate(frame, face):
    """(x, y, rộng, sai số) của ảnh vòm trên khung hình clip."""
    W, H = frame.size
    small = gray(frame, W / STEP, H / STEP)
    best = None
    for cw in range(160, int(min(W, H / RATIO)) + 1, 8):
        tpl = gray(face, cw / STEP, cw * RATIO / STEP)
        if tpl.shape[0] > small.shape[0] or tpl.shape[1] > small.shape[1]:
            continue
        m = ssd_map(small, tpl)
        y, x = np.unravel_index(np.argmin(m), m.shape)
        if best is None or m[y, x] < best[3]:
            best = (x * STEP, y * STEP, cw, m[y, x])
    # dò tinh ở cỡ thật quanh kết quả thô
    full = gray(frame)
    x0, y0, cw0, _ = best
    for cw in range(cw0 - 8, cw0 + 9, 2):
        tpl = gray(face, cw, cw * RATIO)
        ch = tpl.shape[0]
        xa, ya = max(0, x0 - 12), max(0, y0 - 12)
        xb, yb = min(W, x0 + cw + 12), min(H, y0 + ch + 12)
        if xb - xa < cw or yb - ya < ch:
            continue
        m = ssd_map(full[ya:yb, xa:xb], tpl)
        y, x = np.unravel_index(np.argmin(m), m.shape)
        if m[y, x] < best[3]:
            best = (xa + x, ya + y, cw, m[y, x])
    return best


def main(assets, clips, out, ids):
    os.makedirs(out, exist_ok=True)
    report = {}
    for who in ids:
        clip = os.path.join(clips, f"fam-{who}-c3.mp4" if who == "rosie" and os.path.exists(os.path.join(clips, "fam-rosie-c3.mp4")) else f"fam-{who}-c2.mp4")
        face = os.path.join(assets, f"{who}.jpg")
        if not (os.path.exists(clip) and os.path.exists(face)):
            print("chưa có", who, flush=True)
            continue
        first = os.path.join(out, f"first-{who}.png")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", clip, "-frames:v", "1", first], check=True)
        x, y, cw, err = locate(Image.open(first).convert("RGB"), Image.open(face).convert("RGB"))
        ch = round(cw * RATIO)
        report[who] = {"clip": os.path.basename(clip), "x": int(x), "y": int(y), "w": int(cw), "h": ch, "rmse": round(float(np.sqrt(max(err, 0))), 1)}
        print(who, report[who], flush=True)
        # ảnh vòm đã chỉnh sáng hơn clip: kéo màu clip theo ảnh (trung bình, độ lệch từng kênh) để lúc clip thay ảnh màu không nhảy
        crop = np.asarray(Image.open(first).convert("RGB").crop((x, y, x + cw, y + ch)).resize((240, 300)), dtype=np.float64)
        ref = np.asarray(Image.open(face).convert("RGB").resize((240, 300)), dtype=np.float64)
        lut = []
        for c, name in enumerate("rgb"):
            a = ref[..., c].std() / max(crop[..., c].std(), 1)
            b = ref[..., c].mean() - a * crop[..., c].mean()
            lut.append(f"{name}=clip(val*{a:.4f}+{b:.2f}\\,0\\,255)")
        report[who]["lut"] = lut
        dst = os.path.join(out, f"live-{who}.mp4")
        vf = (f"crop={cw}:{ch}:{x}:{y},lutrgb={':'.join(lut)},scale=480:600,setsar=1,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0,format=yuv420p")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", clip, "-filter_complex", vf, "-an", "-c:v", "libx264", "-preset", "slow",
                        "-crf", "24", "-movflags", "+faststart", dst], check=True)
    with open(os.path.join(out, "live.json"), "w") as f:
        json.dump(report, f, indent=1)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:] or FACES)
