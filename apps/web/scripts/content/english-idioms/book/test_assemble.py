"""Chạy: python3 -m unittest test_assemble (trong thư mục này)."""
import contextlib
import io
import json
import re
import tempfile
import unittest
from pathlib import Path

from assemble import FILMS, cues, main

VTT = """WEBVTT

00:00:02.000 --> 00:00:06.760
Grandpa, look!

00:01:07.510 --> 00:01:09.674
smart cookie

00:01:12.874 --> 00:01:16.458
Guess the meaning before you go on
"""


class Cues(unittest.TestCase):
    def test_reads_times_and_text(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "a.vtt"
            p.write_text(VTT)
            self.assertEqual(cues(p), [[2.0, 6.76, "Grandpa, look!"], [67.51, 69.674, "smart cookie"], [72.874, 76.458, "Guess the meaning before you go on"]])

    def test_missing_file_gives_none(self):
        self.assertEqual(cues(Path("/khong/co.vtt")), [])


class Edition(unittest.TestCase):
    """Trang trên Limio cho trình duyệt lưu đệm ảnh một giờ: đăng bản mới thì địa chỉ ảnh, phim phải đổi theo."""

    def build(self, root, page_two):
        build, films = root / "build", root / "films"
        (build / "pages").mkdir(parents=True)
        (build / "assets").mkdir()
        films.mkdir()
        (build / "book.json").write_text(json.dumps({"width": 185, "height": 230, "pages": [{"n": 1}, {"n": 2}]}))
        (build / "quiz.json").write_text("{}")
        (build / "read.json").write_text(json.dumps(['<img src="assets/x.webp" alt="">', "<p>hai</p>"]))
        (build / "pages" / "01.jpg").write_bytes(b"mot")
        (build / "pages" / "02.jpg").write_bytes(page_two)
        for name in ("1", "2", "3", "4", "x"):
            (build / "assets" / f"{name}.webp").write_bytes(name.encode())
        for film in FILMS:
            (films / f"{film}.mp4").write_bytes(b"phim")
            (films / f"{film}.jpg").write_bytes(b"bia")
            (films / f"{film}.vtt").write_text(VTT)
        with contextlib.redirect_stdout(io.StringIO()):
            main(build, films, root / "out")
        return (root / "out" / "xem.html").read_text(), (root / "out" / "index.html").read_text()

    def test_published_page_stamps_assets_per_edition(self):
        with tempfile.TemporaryDirectory() as d:
            (first, plain), (same, _), (changed, _) = (self.build(Path(d) / n, b) for n, b in (("a", b"hai"), ("b", b"hai"), ("c", b"hai moi")))
        stamp = lambda html: re.search(r'window\.BOOK = .*?"v": "([0-9a-f]*)"', html).group(1)
        self.assertRegex(stamp(first), r"^[0-9a-f]{10}$")
        self.assertEqual(stamp(first), stamp(same))
        self.assertNotEqual(stamp(first), stamp(changed))
        self.assertIn(f"art/x.webp?v={stamp(first)}", first)
        # bản artifact có phiên bản riêng của nó, giữ đường dẫn trơn
        self.assertEqual(stamp(plain), "")
        self.assertNotIn("art/x.webp?v=", plain)


if __name__ == "__main__":
    unittest.main()
