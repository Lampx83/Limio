"""Chạy: python3 -m unittest test_fetch_book (trong thư mục video). Chọn bản sách nên đăng và giải nén an toàn; không gọi mạng."""
import io, os, sys, tarfile, tempfile, types, unittest

fake = types.ModuleType("vidgen")
fake.call = lambda *a, **k: None
sys.modules.setdefault("vidgen", fake)

import fetch_book as fb


def job(number, built, lessons, sig=None, file=True):
    return {"id": f"j{number}", "file": {"name": "x"} if file else None,
            "result": {"number": number, "built": built, "lessons": lessons, "sig": sig or {}, "name": f"sach-b1-{number}.tar", "sha256": "s"}}


class ChooseTest(unittest.TestCase):
    def test_newest_build_with_a_file_wins(self):
        got = fb.choose([job(20, 1, [602]), job(21, 2, [602, 603]), job(22, 3, [602, 603], file=False)], {})
        self.assertEqual(got["id"], "j21")

    def test_nothing_newer_than_what_is_published(self):
        self.assertIsNone(fb.choose([job(21, 2, [602, 603])], {"built": 2, "lessons": [602, 603]}))
        self.assertIsNone(fb.choose([], {}))

    def test_never_goes_back_to_a_book_missing_a_published_lesson(self):
        self.assertIsNone(fb.choose([job(22, 3, [602])], {"built": 2, "lessons": [602, 603]}))

    def test_a_remade_film_with_the_same_lessons_is_published(self):
        got = fb.choose([job(22, 3, [602, 603], {"602": "new"})], {"built": 2, "lessons": [602, 603], "sig": {"602": "old"}})
        self.assertEqual(got["id"], "j22")


def make_tar(path, entries):
    with tarfile.open(path, "w") as tar:
        for name, data in entries:
            info = tarfile.TarInfo(name)
            info.size = len(data)
            tar.addfile(info, io.BytesIO(data))


class UnpackTest(unittest.TestCase):
    def test_a_whole_book_unpacks(self):
        with tempfile.TemporaryDirectory() as d:
            make_tar(os.path.join(d, "b.tar"), [("index.html", b"i"), ("xem.html", b"x"), ("pages/p1.jpg", b"p")])
            root = fb.unpack(os.path.join(d, "b.tar"), os.path.join(d, "lat"))
            self.assertTrue(os.path.exists(os.path.join(root, "pages", "p1.jpg")))

    def test_paths_leaving_the_folder_are_refused(self):
        with tempfile.TemporaryDirectory() as d:
            make_tar(os.path.join(d, "b.tar"), [("../evil.txt", b"e"), ("index.html", b"i")])
            os.makedirs(os.path.join(d, "lat"))
            with self.assertRaises(RuntimeError):
                fb.unpack(os.path.join(d, "b.tar"), os.path.join(d, "lat"))
            self.assertFalse(os.path.exists(os.path.join(d, "evil.txt")))

    def test_a_book_without_pages_is_refused(self):
        with tempfile.TemporaryDirectory() as d:
            make_tar(os.path.join(d, "b.tar"), [("index.html", b"i"), ("xem.html", b"x")])
            os.makedirs(os.path.join(d, "lat"))
            with self.assertRaises(RuntimeError):
                fb.unpack(os.path.join(d, "b.tar"), os.path.join(d, "lat"))


if __name__ == "__main__":
    unittest.main()
