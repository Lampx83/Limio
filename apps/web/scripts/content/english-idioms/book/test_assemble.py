"""Chạy: python3 -m unittest test_assemble (trong thư mục này)."""
import contextlib
import io
import json
import re
import tempfile
import unittest
from pathlib import Path

from assemble import main

FILMS = {"intro501": "Intro film", "bai501a": "make an appearance"}

class Edition(unittest.TestCase):
    """Trang trên Limio cho trình duyệt lưu đệm ảnh một giờ: đăng bản mới thì địa chỉ ảnh, phim phải đổi theo."""

    def build(self, root, page_two, ready=tuple(FILMS), stills=tuple(FILMS)):
        build, films = root / "build", root / "films"
        (build / "pages").mkdir(parents=True)
        (build / "assets").mkdir()
        films.mkdir()
        (build / "book.json").write_text(json.dumps({"width": 185, "height": 230, "pages": [{"n": 1}, {"n": 2}]}))
        (build / "quiz.json").write_text(json.dumps({"films": FILMS}))
        (build / "read.json").write_text(json.dumps(['<img src="assets/x.webp" alt="">', "<p>hai</p>"]))
        (build / "pages" / "01.jpg").write_bytes(b"mot")
        (build / "pages" / "02.jpg").write_bytes(page_two)
        (build / "assets" / "x.webp").write_bytes(b"x")
        for film in stills:
            (build / "assets" / f"phim-{film}.jpg").write_bytes(b"khung " + film.encode())
        for film in ready:
            (films / f"{film}.mp4").write_bytes(b"phim")
            (films / f"{film}.jpg").write_bytes(b"bia")
        with contextlib.redirect_stdout(io.StringIO()):
            main(build, films, root / "out")
        return (root / "out" / "xem.html").read_text(), (root / "out" / "index.html").read_text()

    def test_book_publishes_before_films_are_ready(self):
        """Thầy 05/12: chưa xong cũng đăng, phim có thì F5 là thấy. Phim thiếu thì ảnh chờ lấy khung hình trong sách."""
        with tempfile.TemporaryDirectory() as d:
            self.build(Path(d), b"hai", ready=("intro501",))
            out = Path(d) / "out"
            self.assertEqual(sorted(p.name for p in (out / "videos").iterdir()), ["intro501.mp4"])
            self.assertEqual((out / "posters" / "intro501.jpg").read_bytes(), b"bia")
            self.assertEqual((out / "posters" / "bai501a.jpg").read_bytes(), b"khung bai501a")

    def test_film_without_any_still_stops_the_build(self):
        with tempfile.TemporaryDirectory() as d, self.assertRaises(SystemExit) as stopped:
            self.build(Path(d), b"hai", ready=(), stills=("intro501",))
        self.assertIn("bai501a", str(stopped.exception))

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
        # chữ đã in sẵn trong khung phim 16:9, sách không chèn phụ đề đè lên nữa
        self.assertNotIn('"captions"', plain)


if __name__ == "__main__":
    unittest.main()
