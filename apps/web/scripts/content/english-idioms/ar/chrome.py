"""Chạy một trang trong Chromium không giao diện (của ảnh Playwright) và nhận kết quả trang gửi về. Chỉ dùng thư viện chuẩn.

Trang gửi `POST /result/<tên>`; gửi `done` khi xong, `error` kèm mô tả khi hỏng.
"""
import functools
import glob
import queue
import subprocess
import sys
import tempfile
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


def chromium():
    for pattern in ("/ms-playwright/chromium-*/chrome-linux*/chrome", "/ms-playwright/chromium_headless_shell-*/chrome*linux*/*headless*shell"):
        found = sorted(glob.glob(pattern))
        if found:
            return found[-1]
    sys.exit("không thấy Chromium trong ảnh")


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mind": "application/octet-stream"}

    def __init__(self, *args, page, roots, inbox, **kwargs):
        self.page, self.roots, self.inbox = page, roots, inbox
        super().__init__(*args, **kwargs)

    def translate_path(self, path):
        _, kind, *rest = path.split("?")[0].split("/") + [""]
        parts = [p for p in rest if p not in ("", ".", "..")]
        return str(self.roots.get(kind, Path("/nonexistent")).joinpath(*parts))

    def do_GET(self):
        if self.path == "/":
            self.send_response(200)
            self.send_header("content-type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(self.page.encode())
            return
        super().do_GET()

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("content-length", 0)))
        self.inbox.put((Path(self.path).name, body))
        self.send_response(204)
        self.end_headers()

    def log_message(self, *args):
        pass


def run_page(page, roots, on_result, timeout, flags=()):
    inbox = queue.Queue()
    server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, page=page, roots=roots, inbox=inbox))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    log = tempfile.TemporaryFile()
    browser = subprocess.Popen(
        [chromium(), "--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
         "--ignore-gpu-blocklist", f"--user-data-dir={tempfile.mkdtemp()}", *flags, f"http://127.0.0.1:{server.server_port}/"],
        stdout=log, stderr=log,
    )
    end = time.time() + timeout
    try:
        while True:
            try:
                name, body = inbox.get(timeout=5)
            except queue.Empty:
                if browser.poll() is not None or time.time() > end:
                    log.seek(0)
                    sys.exit("trình duyệt dừng hoặc quá giờ:\n" + log.read().decode(errors="replace")[-3000:])
                continue
            if name == "done":
                return
            if name == "error":
                sys.exit("lỗi trang: " + body.decode(errors="replace")[:3000])
            on_result(name, body)
    finally:
        browser.kill()
        server.shutdown()
