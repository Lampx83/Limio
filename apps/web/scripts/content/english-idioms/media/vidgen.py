"""Gọi API Vidgen (khoá ở ~/.config/vidgen/limio-hsk-api.env, không in)."""
import http.client, io, json, os, subprocess, time, urllib.error, urllib.request
from course_tag import with_course
env = {}
for l in open(os.path.expanduser("~/.config/vidgen/limio-hsk-api.env")):
    l = l.strip()
    if "=" in l and not l.startswith("#"):
        k, v = l.split("=", 1); env[k] = v.strip().strip('"').strip("'")
BASE, KEY = env["VIDGEN_API_BASE"], env["VIDGEN_API_KEY"]
COURSE = os.environ.get("LIMIO_COURSE") or "english-idioms"      # mã giáo trình gắn vào việc gửi Vidgen để xếp ưu tiên GPU theo giáo trình (course_tag.py)

# Đường vòng (13/12/2026): từ 232 tới vidgen.vn mất 17–55% gói ở chặng Viettel, gửi 700 KB thẳng treo, qua proxy WARP cùng máy 0,4 giây.
# Chỉ đi vòng khi gọi thẳng đứt. Máy không có VIDGEN_PROXY lẫn container WARP thì chạy như cũ.
DIRECT_TIMEOUT = 60                             # giây cho mỗi thao tác mạng khi đi thẳng
STICKY = 600                                    # đã phải đi vòng thì đi luôn đường đó chừng này giây rồi mới thử lại đường thẳng
NETWORK = (OSError, http.client.HTTPException)
_via = {"url": None, "until": 0}
clock = time.time

def proxy_url():
    if os.environ.get("VIDGEN_PROXY"):
        return os.environ["VIDGEN_PROXY"]
    try:                                        # IP container đổi khi khởi động lại nên hỏi lúc cần
        ip = subprocess.run(["docker", "inspect", "-f", "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}",
                             os.environ.get("VIDGEN_PROXY_CONTAINER", "vidgen-warp")], capture_output=True, text=True, timeout=10).stdout.split()
    except (OSError, subprocess.SubprocessError):
        return None
    return f"http://{ip[0]}:1080" if ip else None

def fetch(req, timeout, proxy=None):
    opened = (urllib.request.build_opener(urllib.request.ProxyHandler({"http": proxy, "https": proxy})).open if proxy else urllib.request.urlopen)
    with opened(req, timeout=timeout) as r:
        return r.read()

def send(make):
    """Gửi một yêu cầu (`make()` dựng mới mỗi lần, vì đi proxy làm đổi đối tượng). Máy chủ đã trả lời (HTTPError) thì không gửi lại."""
    if clock() < _via["until"]:
        try:
            return fetch(make(), 180, _via["url"])
        except urllib.error.HTTPError:
            raise
        except NETWORK:
            _via["until"] = 0                   # đường vòng cũng đứt: quay lại đường thẳng
    try:
        return fetch(make(), DIRECT_TIMEOUT)
    except urllib.error.HTTPError:
        raise
    except NETWORK as e:
        proxy = proxy_url()
        if not proxy:
            raise
        data = fetch(make(), 180, proxy)
        print("gọi thẳng Vidgen đứt, đi đường vòng:", str(e)[:100], flush=True)
        _via.update(url=proxy, until=clock() + STICKY)
        return data

def call(method, path, body=None, raw=False, tries=10):
    """Vượt giới hạn số lượt gọi mỗi phút (429) thì chờ 60 giây rồi thử lại; lỗi khác ném ngay, thân lỗi vẫn đọc được."""
    body = with_course(method, path, body, COURSE)
    for i in range(tries):
        raw_body = isinstance(body, (bytes, bytearray))                 # PUT /images: thân là nguyên tệp ảnh
        data = bytes(body) if raw_body else json.dumps(body).encode() if body is not None else None
        def make():
            return urllib.request.Request(BASE + path, method=method, data=data,
                headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/octet-stream" if raw_body else "application/json", "User-Agent": "curl/8.7.1"})
        try:
            d = send(make)
            return d if raw else json.loads(d or b"{}")
        except urllib.error.HTTPError as e:
            text = e.read()
            if e.code == 429 and "trong một phút" in text.decode(errors="ignore") and i < tries - 1:
                time.sleep(60); continue
            raise urllib.error.HTTPError(e.url, e.code, e.msg, e.hdrs, io.BytesIO(text))
