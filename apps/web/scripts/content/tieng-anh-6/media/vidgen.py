"""Gọi API Vidgen (khoá ở ~/.config/vidgen/limio-hsk-api.env, không in)."""
import json, os, urllib.request
env = {}
for l in open(os.path.expanduser("~/.config/vidgen/limio-hsk-api.env")):
    l = l.strip()
    if "=" in l and not l.startswith("#"):
        k, v = l.split("=", 1); env[k] = v.strip().strip('"').strip("'")
BASE, KEY = env["VIDGEN_API_BASE"], env["VIDGEN_API_KEY"]

def call(method, path, body=None, raw=False):
    req = urllib.request.Request(BASE + path, method=method, data=(json.dumps(body).encode() if body is not None else None),
        headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/json", "User-Agent": "curl/8.7.1"})
    with urllib.request.urlopen(req, timeout=180) as r:
        d = r.read()
        return d if raw else json.loads(d or b"{}")
