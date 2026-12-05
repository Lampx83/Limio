"""Lọc trùng thành ngữ toàn cục (50 bài cũ + 197 chủ đề mới) theo dạng chuẩn hoá, rồi báo bài còn thiếu."""
import json, re, sys
STOP = {"the", "a", "an", "one's", "someone's", "someone", "something", "somebody", "to", "your", "my", "his", "her", "their", "our", "its", "of"}

def norm(i):
    ws = [w for w in re.findall(r"[a-z]+", i.lower().replace("’", "'").replace("'s", "")) if w not in STOP]
    return " ".join(ws)

def tail(i):
    return " ".join(norm(i).split()[-2:])

