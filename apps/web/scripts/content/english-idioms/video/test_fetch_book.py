"""Chạy: python3 -m unittest test_fetch_book (trong thư mục video). Chọn bản sách nên đăng và giải nén an toàn; không gọi mạng."""
import os, sys, tempfile, types, unittest, zipfile

fake = types.ModuleType("vidgen")
fake.call = lambda *a, **k: None
sys.modules.setdefault("vidgen", fake)

import fetch_book as fb


def job(number, built, lessons, sig=None, file=True):
    return {"id": f"j{number}", "file": {"name": "x"} if file else None,
            "result": {"number": number, "built": built, "lessons": lessons, "sig": sig or {}, "name": f"sach-b1-{number}.zip", "sha256": "s"}}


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


def make_zip(path, entries):
    with zipfile.ZipFile(path, "w") as z:
        for name, data in entries:
            z.writestr(name, data)


class UnpackTest(unittest.TestCase):
    def test_a_whole_book_unpacks(self):
        with tempfile.TemporaryDirectory() as d:
            make_zip(os.path.join(d, "b.zip"), [("index.html", b"i"), ("xem.html", b"x"), ("pages/p1.jpg", b"p")])
            root = fb.unpack(os.path.join(d, "b.zip"), os.path.join(d, "lat"))
            self.assertTrue(os.path.exists(os.path.join(root, "pages", "p1.jpg")))

    def test_paths_leaving_the_folder_are_refused(self):
        with tempfile.TemporaryDirectory() as d:
            make_zip(os.path.join(d, "b.zip"), [("../evil.txt", b"e"), ("index.html", b"i")])
            os.makedirs(os.path.join(d, "lat"))
            with self.assertRaises(RuntimeError):
                fb.unpack(os.path.join(d, "b.zip"), os.path.join(d, "lat"))
            self.assertFalse(os.path.exists(os.path.join(d, "evil.txt")))

    def test_a_book_without_pages_is_refused(self):
        with tempfile.TemporaryDirectory() as d:
            make_zip(os.path.join(d, "b.zip"), [("index.html", b"i"), ("xem.html", b"x")])
            os.makedirs(os.path.join(d, "lat"))
            with self.assertRaises(RuntimeError):
                fb.unpack(os.path.join(d, "b.zip"), os.path.join(d, "lat"))


if __name__ == "__main__":
    unittest.main()


class RebuildTest(unittest.TestCase):
    def test_ban_dung_lai_vi_doi_khuon_duoc_dang_du_phim_khong_doi(self):
        same = {"built": 2, "lessons": [602, 603], "sig": {"602": "x"}}
        plain = job(22, 3, [602, 603], {"602": "x"})
        self.assertIsNone(fb.choose([plain], same))
        self.assertIsNotNone(fb.choose([plain], same, force=True))
        flagged = job(23, 4, [602, 603], {"602": "x"})
        flagged["result"]["rebuild"] = True
        self.assertIsNotNone(fb.choose([flagged], same))
        self.assertIsNone(fb.choose([flagged], {**same, "built": 9}))   # không đăng bản cũ hơn bản đã đăng

