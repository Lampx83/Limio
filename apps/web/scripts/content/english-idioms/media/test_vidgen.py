"""Đường vòng khi gọi thẳng vidgen.vn bị đứt (13/12/2026: từ 232 gửi 700 KB thẳng treo, qua proxy WARP 0,4 giây)."""
import importlib.util
import io
import os
import tempfile
import unittest
import urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))


def load():
    """Nạp vidgen.py với khoá giả, không đụng khoá thật."""
    home = tempfile.mkdtemp()
    os.makedirs(os.path.join(home, ".config/vidgen"))
    with open(os.path.join(home, ".config/vidgen/limio-hsk-api.env"), "w") as f:
        f.write("VIDGEN_API_BASE=https://vidgen.test/api\nVIDGEN_API_KEY=gia\n")
    old, os.environ["HOME"] = os.environ.get("HOME"), home
    try:
        spec = importlib.util.spec_from_file_location("vidgen_thu", os.path.join(HERE, "vidgen.py"))
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
    finally:
        os.environ["HOME"] = old
    return module


class Fallback(unittest.TestCase):
    def setUp(self):
        self.vg = load()
        self.sent, self.down, self.now = [], {"direct"}, 1000.0

        def fetch(req, timeout, proxy=None):
            route = "proxy" if proxy else "direct"
            self.sent.append((route, req.get_method(), req.full_url, req.data))
            if route in self.down:
                raise urllib.error.URLError("The write operation timed out")
            return b'{"ok": true}'

        self.vg.fetch = fetch
        self.vg.proxy_url = lambda: "http://172.0.0.2:1080"
        self.vg.clock = lambda: self.now

    def routes(self):
        return [s[0] for s in self.sent]

    def test_a_broken_direct_call_goes_through_the_proxy_with_the_same_request(self):
        self.assertEqual(self.vg.call("PUT", "/images", b"anh"), {"ok": True})
        self.assertEqual(self.routes(), ["direct", "proxy"])
        self.assertEqual(self.sent[0][1:], self.sent[1][1:])

    def test_it_stays_on_the_proxy_for_a_while_then_tries_direct_again(self):
        self.vg.call("GET", "/images")
        self.now += self.vg.STICKY - 1
        self.vg.call("GET", "/images")
        self.assertEqual(self.routes(), ["direct", "proxy", "proxy"])
        self.now += 2
        self.down = set()
        self.vg.call("GET", "/images")
        self.assertEqual(self.routes()[-1], "direct")

    def test_a_broken_proxy_falls_back_to_the_direct_road(self):
        self.vg.call("GET", "/images")
        self.down = {"proxy"}
        self.vg.call("GET", "/images")
        self.assertEqual(self.routes(), ["direct", "proxy", "proxy", "direct"])

    def test_without_a_proxy_the_network_error_is_raised_as_before(self):
        self.vg.proxy_url = lambda: None
        with self.assertRaises(urllib.error.URLError):
            self.vg.call("GET", "/images")
        self.assertEqual(self.routes(), ["direct"])

    def test_an_answer_from_the_server_is_never_sent_twice(self):
        def refuse(req, timeout, proxy=None):
            self.sent.append(("direct",))
            raise urllib.error.HTTPError(req.full_url, 400, "Bad Request", {}, io.BytesIO(b"sai"))
        self.vg.fetch = refuse
        with self.assertRaises(urllib.error.HTTPError) as caught:
            self.vg.call("POST", "/images", {"prompt": "p"})
        self.assertEqual(caught.exception.read(), b"sai")
        self.assertEqual(len(self.sent), 1)


if __name__ == "__main__":
    unittest.main()
