#!/usr/bin/env python3
"""Dựng audio hội thoại theo quy ước HSK 4 (dialogue-whole-audio.ts trên origin/main).

  python3 build_dialogue.py <cấp>

Mỗi lượt: một MP3 (cắt lặng thừa hai đầu). Cả hội thoại: một MP3 ghép các lượt cách nhau 0.45 s; startSec làm tròn 0.1.
Lượt đã có audio trên prod (HSK 1) được tải về từ limio.vn để ghép, không đọc lại. Đầu vào: dialogues.jsonl (xuất từ prod).
Ra: out-dlg/h<cấp>/…mp3 + manifest.json. Chạy lại an toàn.
"""
import json, os, subprocess, sys, time, urllib.request, wave
from concurrent.futures import ThreadPoolExecutor
import numpy as np

D = os.path.dirname(os.path.abspath(__file__))
lv = int(sys.argv[1])
assert lv in (1, 2, 3, 5, 6, 7, 8, 9), 'không đụng HSK 4'
OUT = f'{D}/out-dlg/h{lv}'
OLD = f'{D}/out-dlg/prod-turns'
os.makedirs(OUT, exist_ok=True); os.makedirs(OLD, exist_ok=True)
RATE, GAP, THR, PAD, FADE = 24000, 0.45, 250, 0.03, 0.025


def decode(path):
    p = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-'], capture_output=True)
    if p.returncode: raise RuntimeError(f'{path}: {p.stderr.decode()[:200]}')
    return np.frombuffer(p.stdout, dtype=np.int16)


def trim(x):
    idx = np.where(np.abs(x.astype(np.int32)) >= THR)[0]
    if len(idx) < 2: raise RuntimeError('lượt gần như im lặng')
    k = int(RATE * PAD)
    y = x[max(0, idx[0] - k): idx[-1] + 1 + k].copy()
    n = min(len(y), int(RATE * FADE))
    y[-n:] = np.round(y[-n:] * np.linspace(1, 0, n)).astype(np.int16)
    return y


def mp3(x, path):
    if os.path.exists(path): return
    tmp = path + '.part.mp3'
    p = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-',
                        '-codec:a', 'libmp3lame', '-b:a', '64k', tmp], input=x.tobytes(), capture_output=True)
    if p.returncode: raise RuntimeError(p.stderr.decode()[:200])
    os.replace(tmp, path)


def fetch(url):
    path = f"{OLD}/{url.rsplit('/', 1)[-1]}"
    if os.path.exists(path): return path
    for i in range(5):
        try:
            r = urllib.request.Request('https://limio.vn' + url, headers={'User-Agent': 'curl/8.7.1'})
            with urllib.request.urlopen(r, timeout=60) as x: b = x.read()
            open(path + '.part', 'wb').write(b); os.replace(path + '.part', path); return path
        except Exception:
            if i == 4: raise
            time.sleep(5)


def one(b):
    turns = b['payload']['turns']
    clips, rows = [], []
    for t in turns:
        if t.get('audioUrl') and lv != 1:  # HSK 1: tệp cũ đã mất khỏi mọi kho, dùng WAV sinh lại
            clip, fn = trim(decode(fetch(t['audioUrl']))), None
        else:
            w = f"{D}/wav/h{lv}_{t['id']}_t.wav"
            if not os.path.exists(w): return b['cid'], None
            clip = trim(decode(w)); fn = f"{t['id']}.mp3"; mp3(clip, f'{OUT}/{fn}')
        clips.append(clip); rows.append({'id': t['id'], 'text': t['text'], 'file': fn})
    parts, pos = [], 0
    gap = np.zeros(round(RATE * GAP), dtype=np.int16)
    for n, c in enumerate(clips):
        if n: parts.append(gap); pos += len(gap)
        rows[n]['startSec'] = round(pos / RATE, 1)
        parts.append(c); pos += len(c)
    track = f"dlg-{b['cid']}.mp3"
    mp3(np.concatenate(parts), f'{OUT}/{track}')
    return b['cid'], {'lesson': b['lesson'], 'track': track, 'sec': round(pos / RATE, 1), 'turns': rows}


blocks = [b for b in (json.loads(l) for l in open(f'{D}/dialogues.jsonl') if l.startswith('{')) if b['lv'] == lv]
with ThreadPoolExecutor(8) as ex:
    res = list(ex.map(one, blocks))
man = {c: m for c, m in res if m}
json.dump(man, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1)
secs = [m['sec'] for m in man.values()]
print(f'HSK {lv}: dựng {len(man)}/{len(blocks)} hội thoại, {sum(len(m["turns"]) for m in man.values())} lượt; thời lượng {min(secs)}–{max(secs)} s')
