"""Đo máy quay tiến sát bao nhiêu lần trong một clip: python3 phong.py <clip…> → mỗi dòng «tên số». Chạy trong docker vidgen-avatar:1 (có OpenCV).
1.0 là đứng yên; «?» là không so được hai khung. Ghép từng chặng ngắn vì so thẳng khung đầu với khung cuối hay thiếu điểm chung."""
import sys

STEPS = (0.02, 0.2, 0.4, 0.6, 0.8, 0.95)


def zoom(path):
    import cv2, numpy as np
    clip = cv2.VideoCapture(path); total = int(clip.get(cv2.CAP_PROP_FRAME_COUNT)); sift = cv2.SIFT_create(3000)
    def points(at):
        clip.set(cv2.CAP_PROP_POS_FRAMES, int(total * at)); ok, frame = clip.read()
        return sift.detectAndCompute(cv2.cvtColor(cv2.resize(frame, (960, 540)), cv2.COLOR_BGR2GRAY), None) if ok else ((), None)
    scale, seen = 1.0, [points(at) for at in STEPS]
    for (k1, d1), (k2, d2) in zip(seen, seen[1:]):
        if d1 is None or d2 is None: return None
        pairs = [p for p in cv2.BFMatcher().knnMatch(d1, d2, k=2) if len(p) == 2]
        same = [a for a, b in pairs if a.distance < 0.75 * b.distance]
        if len(same) < 12: return None
        move, _ = cv2.estimateAffinePartial2D(np.float32([k1[m.queryIdx].pt for m in same]), np.float32([k2[m.trainIdx].pt for m in same]), ransacReprojThreshold=4)
        if move is None: return None
        scale *= float(np.hypot(move[0, 0], move[0, 1]))
    return round(scale, 2)


if __name__ == "__main__":
    for path in sys.argv[1:]: print(path.split("/")[-1], zoom(path) or "?", flush=True)
