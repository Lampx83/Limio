"""Gọi API Vidgen (khoá ở ~/.config/vidgen/limio-hsk-api.env, không in)."""
import io, json, os, time, urllib.error, urllib.request
from course_tag import with_course
env = {}
for l in open(os.path.expanduser("~/.config/vidgen/limio-hsk-api.env")):
    l = l.strip()
    if "=" in l and not l.startswith("#"):
        k, v = l.split("=", 1); env[k] = v.strip().strip('"').strip("'")
BASE, KEY = env["VIDGEN_API_BASE"], env["VIDGEN_API_KEY"]
COURSE = os.environ.get("LIMIO_COURSE") or "english-idioms"      # mã giáo trình gắn vào việc gửi Vidgen để xếp ưu tiên GPU theo giáo trình (course_tag.py)

def call(method, path, body=None, raw=False, tries=10):
    """Vượt giới hạn số lượt gọi mỗi phút (429) thì chờ 60 giây rồi thử lại; lỗi khác ném ngay, thân lỗi vẫn đọc được."""
    body = with_course(method, path, body, COURSE)
    for i in range(tries):
        raw_body = isinstance(body, (bytes, bytearray))                 # PUT /images: thân là nguyên tệp ảnh
        req = urllib.request.Request(BASE + path, method=method, data=(bytes(body) if raw_body else json.dumps(body).encode() if body is not None else None),
            headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/octet-stream" if raw_body else "application/json", "User-Agent": "curl/8.7.1"})
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                d = r.read()
                return d if raw else json.loads(d or b"{}")
        except urllib.error.HTTPError as e:
            text = e.read()
            if e.code == 429 and "trong một phút" in text.decode(errors="ignore") and i < tries - 1:
                time.sleep(60); continue
            raise urllib.error.HTTPError(e.url, e.code, e.msg, e.hdrs, io.BytesIO(text))
