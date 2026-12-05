"""Chặng của khoá: mỗi chặng 5 bài; dư một bài thì chặng cuối nhận thêm."""
PART = 5


def parts(lessons):
    out = [lessons[i:i + PART] for i in range(0, len(lessons), PART)]
    if len(out) > 1 and len(out[-1]) == 1:
        out[-2:] = [out[-2] + out[-1]]
    return out
