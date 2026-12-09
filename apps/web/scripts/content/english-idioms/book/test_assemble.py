"""Chạy: python3 -m unittest test_assemble (trong thư mục này)."""
import contextlib
import io
import json
import re
import tempfile
import unittest
from pathlib import Path

from assemble import main, spoken_lines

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


VTT = """WEBVTT

00:00:02.000 --> 00:00:07.580
Rosie, practice makes perfect, even with pancakes all over the floor!

00:00:08.630 --> 00:00:11.007
practice makes perfect

00:00:16.007 --> 00:00:18.927
Play it again and again. You'll get better.

00:00:34.087 --> 00:00:37.875
practice makes perfect: Try, try again
"""


class Dictation(unittest.TestCase):
    """Tab nghe chép: chỉ câu nhân vật nói, không có thẻ tên thành ngữ và thẻ nghĩa do sách chèn."""

    def test_only_spoken_sentences_with_their_times(self):
        self.assertEqual(spoken_lines(VTT), [
            {"start": 2.0, "end": 7.58, "text": "Rosie, practice makes perfect, even with pancakes all over the floor!"},
            {"start": 16.01, "end": 18.93, "text": "Play it again and again. You'll get better."}])

    def test_countdown_card_of_the_framed_version_is_dropped_and_minutes_are_read(self):
        vtt = "WEBVTT\n\n00:01:02.500 --> 00:01:04.000\nGuess the meaning before you go on\n\n00:01:05.000 --> 00:01:06.000\nHello there\n\n00:01:07.000 --> 00:01:08.000\nlend a hand: to help\n"
        self.assertEqual(spoken_lines(vtt), [{"start": 65.0, "end": 66.0, "text": "Hello there"}])

    def test_without_the_meaning_card_nothing_is_guessed(self):
        self.assertEqual(spoken_lines("WEBVTT\n\n00:00:02.000 --> 00:00:03.000\nHello there\n"), [])
        self.assertEqual(spoken_lines("WEBVTT\n"), [])

    def test_assembly_writes_the_dictation_file_only_for_lesson_films_with_captions(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            Edition().build(root, b"hai")
            (root / "films" / "bai501a.vtt").write_text(VTT)
            (root / "films" / "intro501.vtt").write_text(VTT)
            with contextlib.redirect_stdout(io.StringIO()):
                main(root / "build", root / "films", root / "out2")
            names = sorted(p.name for p in (root / "out2" / "videos").iterdir())
            self.assertIn("bai501a-dictation.json", names)
            self.assertNotIn("intro501-dictation.json", names)
            self.assertEqual(len(json.loads((root / "out2" / "videos" / "bai501a-dictation.json").read_text())["lines"]), 2)
