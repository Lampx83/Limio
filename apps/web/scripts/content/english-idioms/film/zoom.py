"""Zoom chậm một ảnh tĩnh cho video «4 ảnh», không rung.

Bản cũ dùng zoompan của ffmpeg: toạ độ cắt bị làm tròn về điểm ảnh nguyên nên khung nhảy lúc có lúc không (thầy chê rung,
04/12/2026). Ở đây mỗi khung được lấy mẫu lại với toạ độ lẻ (Pillow, tham số box), nên mép hình trôi đều.

Chạy trong ảnh vidgen-lesson:2 (có Pillow và ffmpeg); anh4.py tự gọi:
  python3 zoom.py <ảnh> <tiếng.wav> <ra.mp4> <giây im trước> <giây im sau> in|out
"""
import subprocess, sys, wave

DEPTH = 1.18                     # hết cảnh thì gần thêm 18% (bản cũ 8%)
OW, OH, FPS = 1920, 1038, 24


def box(k, n, w, h, ow, oh, out=False):
    """Vùng ảnh gốc (trái, trên, phải, dưới; số lẻ) đưa lên khung thứ k trong n khung."""
    base_w = min(w, h * ow / oh); base_h = base_w * oh / ow
    t = k / max(1, n - 1)
    if out: t = 1 - t
    z = 1 + (DEPTH - 1) * t
    cw, ch = base_w / z, base_h / z
    return ((w - cw) / 2, (h - ch) / 2, (w + cw) / 2, (h + ch) / 2)


def main(image, voice, target, lead, tail, direction):
    from PIL import Image
    with wave.open(voice) as f: speech = f.getnframes() / f.getframerate()
    n = int(round((lead + speech + tail) * FPS))
    picture = Image.open(image).convert("RGB")
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{OW}x{OH}", "-r", str(FPS), "-i", "-", "-i", voice,
                           "-filter_complex", f"[1:a]aresample=48000,adelay={int(lead * 1000)}:all=1,apad[a]", "-map", "0:v", "-map", "[a]", "-t", f"{n / FPS:.3f}",
                           "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", target], stdin=subprocess.PIPE)
    for k in range(n):
        ff.stdin.write(picture.resize((OW, OH), Image.LANCZOS, box=box(k, n, *picture.size, OW, OH, out=direction == "out")).tobytes())
    ff.stdin.close()
    if ff.wait(): raise SystemExit("ffmpeg lỗi")


if __name__ == "__main__":
    a = sys.argv[1:]
    main(a[0], a[1], a[2], float(a[3]), float(a[4]), a[5])
