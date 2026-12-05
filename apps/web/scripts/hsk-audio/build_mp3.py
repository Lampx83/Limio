#!/usr/bin/env python3
"""Ghép WAV của Vidgen thành MP3 theo quy ước HSK 4 rồi ghi manifest để gắn lên prod.

  python3 build_mp3.py <cấp>            vd: python3 build_mp3.py 2

Từ vựng: mỗi từ MỘT mp3 = giọng nam, nghỉ 0.7 s, giọng nữ. Cả bảng từ của một khối: mp3 tổng hợp (các cặp nam–nữ nghỉ 1.4 s giữa từ),
item.trackStartSec = giây bắt đầu của từ trong tệp tổng hợp (làm tròn 0.1). Câu ví dụ: một giọng nữ, một tệp mp3.
Chỉ làm cho khối có ĐỦ cả cặp nam–nữ của mọi từ; khối còn thiếu thì bỏ qua (chạy lại sau khi Vidgen xong).
Ra: out/h<cấp>/…mp3 và out/h<cấp>/manifest.json
"""
import json, os, subprocess, sys, wave
import numpy as np

D = os.path.dirname(os.path.abspath(__file__))
lv = int(sys.argv[1])
OUT = f'{D}/out/h{lv}'
os.makedirs(OUT, exist_ok=True)
PAIR_GAP, TRACK_GAP = 0.7, 1.4


def rd(path):
    with wave.open(path) as w:
        sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
    return sr, x


def trim(x, sr, thr=250, keep=0.06):
    idx = np.where(np.abs(x) > thr)[0]
    if len(idx) == 0: return x
    k = int(sr * keep)
    return x[max(0, idx[0] - k): idx[-1] + k]


def silence(sr, sec): return np.zeros(int(sr * sec), dtype=np.int16)


def mp3(x, sr, path):
    p = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(sr), '-ac', '1', '-i', '-',
                        '-codec:a', 'libmp3lame', '-b:a', '64k', path], input=x.tobytes(), capture_output=True)
    if p.returncode: raise RuntimeError(p.stderr.decode()[:200])


def w(key): return f'{D}/wav/{key.replace(":", "_")}.wav'


manifest = {}
blocks = [json.loads(l) for l in open(f'{D}/khoi-vocab.jsonl') if l.startswith('{')]
blocks = [b for b in blocks if b['lv'] == lv]
done = skipped = 0
for b in blocks:
    ids = b['ids']
    need = [f'h{lv}:{i}:m' for i in ids] + [f'h{lv}:{i}:f' for i in ids]
    if not all(os.path.exists(w(k)) for k in need):
        skipped += 1; continue
    items, track, t, starts = {}, [], 0.0, {}
    sr0 = None
    for n, i in enumerate(ids):
        sr, m = rd(w(f'h{lv}:{i}:m')); _, f = rd(w(f'h{lv}:{i}:f')); sr0 = sr0 or sr
        pair = np.concatenate([trim(m, sr), silence(sr, PAIR_GAP), trim(f, sr)])
        fn = f'{i}.mp3'; mp3(pair, sr, f'{OUT}/{fn}')
        items[i] = {'audio': fn}
        if track: t += TRACK_GAP
        starts[i] = round(t, 1)
        track.append(pair); t += len(pair) / sr
        ek = f'h{lv}:{i}:e'
        if os.path.exists(w(ek)):
            sr2, e = rd(w(ek)); efn = f'{i}-e.mp3'; mp3(trim(e, sr2), sr2, f'{OUT}/{efn}'); items[i]['example'] = efn
    parts = []
    for n, p in enumerate(track):
        if n: parts.append(silence(sr0, TRACK_GAP))
        parts.append(p)
    tfn = f'blk-{b["cid"]}.mp3'; mp3(np.concatenate(parts), sr0, f'{OUT}/{tfn}')
    manifest[b['cid']] = {'lesson': b['lesson'], 'track': tfn, 'items': items, 'trackStart': starts}
    done += 1
json.dump(manifest, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1)
print(f'HSK {lv}: dựng {done} khối, bỏ qua {skipped} khối chưa đủ WAV')
