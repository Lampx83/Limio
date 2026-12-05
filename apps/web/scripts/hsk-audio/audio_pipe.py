#!/usr/bin/env python3
"""Gửi việc audio HSK vào hàng đợi Vidgen và tải WAV về (chạy lại an toàn, có thể dừng bất cứ lúc nào).

  python3 audio_pipe.py <cấp,cấp,…> <loại,loại,…>      vd: python3 audio_pipe.py 2,3 term,example
  loại: term (nam zm_yunxi + nữ zf_xiaoxiao, 2 việc/từ), example (nữ zf_xiaoxiao), turn (cần bảng giọng --voices file.json)

Trạng thái ở state.json (khoá → id việc Vidgen), WAV ở wav/<khoá>.wav. Không gửi lại việc đã có id (Vidgen 0.125 chưa chống trùng).
Giữ hàng chờ <= INFLIGHT; hỏi trạng thái bằng 1 lần GET /audio mỗi vòng (hạn mức 120 yêu cầu/phút/khoá).
"""
import json, os, sys, time, urllib.request, urllib.error

D = os.path.dirname(os.path.abspath(__file__))
os.makedirs(f'{D}/wav', exist_ok=True)
env = {}
for l in open(os.path.expanduser('~/.config/vidgen/limio-hsk-api.env')):
    if '=' in l:
        k, v = l.rstrip('\n').split('=', 1); env[k] = v.strip('"\'')
BASE, KEY = env['VIDGEN_API_BASE'].rstrip('/'), env['VIDGEN_API_KEY']
H = {'Authorization': 'Bearer ' + KEY, 'User-Agent': 'curl/8.7.1', 'Content-Type': 'application/json'}
INFLIGHT = 100
MALE, FEMALE = 'zm_yunxi', 'zf_xiaoxiao'


def req(m, p, body=None, raw=False):
    r = urllib.request.Request(BASE + p, method=m, data=None if body is None else json.dumps(body).encode(), headers=H)
    try:
        with urllib.request.urlopen(r, timeout=90) as x:
            b = x.read(); return b if raw else json.loads(b or b'{}')
    except urllib.error.HTTPError as e:
        if e.code == 429:
            time.sleep(int(e.headers.get('Retry-After', '10')))
        return {'_err': e.code, '_body': e.read().decode()[:200]}
    except Exception as e:
        return {'_err': 'net', '_body': str(e)[:200]}


levels = {int(x) for x in sys.argv[1].split(',')}
kinds = set(sys.argv[2].split(','))
voices = json.load(open(sys.argv[4])) if len(sys.argv) > 4 and sys.argv[3] == '--voices' else {}
SF = f"{D}/{os.environ.get('STATE','state.json')}"
state = json.load(open(SF)) if os.path.exists(SF) else {}


def save():
    json.dump(state, open(SF + '.tmp', 'w')); os.replace(SF + '.tmp', SF)


todo = []  # (khoá, văn bản, giọng)
for l in open(f"{D}/{os.environ.get('JOBS','thieu-audio.jsonl')}"):
    if not l.startswith('{'): continue
    r = json.loads(l)
    if r['lv'] not in levels or r['kind'] not in kinds or not (r.get('text') or '').strip(): continue
    k = f"h{r['lv']}:{r['id']}"
    if r['kind'] == 'term':
        todo += [(k + ':m', r['text'], MALE), (k + ':f', r['text'], FEMALE)]
    elif r['kind'] == 'example':
        todo.append((k + ':e', r['text'], FEMALE))
    else:
        v = voices.get(r['speaker'])
        if v: todo.append((k + ':t', r['text'], v))
todo = [t for t in todo if t[0] not in state]
print('cần gửi', len(todo), 'việc; đã có', len(state), flush=True)
infl = {k: v for k, v in state.items() if not os.path.exists(f'{D}/wav/{k.replace(":", "_")}.wav') and v.get('state') != 'failed'}
fails = []
last = 0
while todo or infl:
    while todo and len(infl) < INFLIGHT:
        k, tx, v = todo.pop(0)
        r = req('POST', '/audio', {'text': tx, 'voice': v, 'language': 'zh'})
        if r.get('id'):
            state[k] = {'id': r['id'], 'voice': v}; infl[k] = state[k]
        else:
            print('SUBMIT-ERR', k, str(r)[:160], flush=True)
            if r.get('_err') == 400: fails.append(k)  # đề bị từ chối: bỏ qua, ghi lại
            else: todo.insert(0, (k, tx, v)); time.sleep(15); break
        time.sleep(0.6)
    save()
    time.sleep(8)
    g = req('GET', '/audio')
    if '_err' in g:
        print('LIST-ERR', str(g)[:100], flush=True); time.sleep(20); continue
    st = {i['id']: i for i in g.get('items', [])}
    for k, v in list(infl.items()):
        x = st.get(v['id'])
        if not x:
            x = req('GET', f"/audio/{v['id']}")
            if '_err' in x: continue
        if x.get('state') == 'done':
            b = req('GET', f"/audio/{v['id']}/file", raw=True)
            if isinstance(b, bytes) and len(b) > 500:
                open(f'{D}/wav/{k.replace(":", "_")}.wav', 'wb').write(b); del infl[k]
        elif x.get('state') in ('failed', 'error'):
            print('FAIL', k, x.get('error'), flush=True); v['state'] = 'failed'; fails.append(k); del infl[k]
    if time.time() - last > 120:
        n = len([f for f in os.listdir(f'{D}/wav')])
        print(time.strftime('%H:%M:%S'), 'wav', n, 'chờ', len(infl), 'còn gửi', len(todo), flush=True); last = time.time()
save()
print('XONG; lỗi =', fails, flush=True)
