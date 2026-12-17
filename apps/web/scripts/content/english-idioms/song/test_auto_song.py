"""Chạy: python3 -m unittest test_auto_song (trong thư mục song). Không dựng video."""
import hashlib, os, tempfile, unittest

import auto_song as a


def write(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(data)


class Clips(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        for name in ("bai601a-c1", "bai601a-c2", "bai601b-c1"):
            write(os.path.join(self.dir, name + ".mp4"), name.encode())

    def verdict(self, name, ok=True, md5=None):
        return {"ok": ok, "md5": md5 or hashlib.md5(name.encode()).hexdigest()}

    def test_only_clips_that_passed_in_their_current_version_count(self):
        verdicts = {"bai601a-c1": self.verdict("bai601a-c1"), "bai601a-c2": self.verdict("bai601a-c2", ok=False),
                    "bai601b-c1": self.verdict("bai601b-c1", md5="ban cu")}
        self.assertEqual(list(a.passed(["bai601a", "bai601b"], self.dir, verdicts)), ["bai601a-c1"])

    def test_every_idiom_needs_at_least_one_good_clip(self):
        self.assertTrue(a.enough(["bai601a", "bai601b"], {"bai601a-c1": "x", "bai601b-c4": "y"}))
        self.assertFalse(a.enough(["bai601a", "bai601b"], {"bai601a-c1": "x"}))


class Due(unittest.TestCase):
    def test_rebuilds_when_the_clips_changed_but_not_more_than_every_few_hours(self):
        self.assertTrue(a.due({}, "moi", 1000))
        self.assertFalse(a.due({"stamp": "moi", "at": 0}, "moi", 10**9))
        self.assertFalse(a.due({"stamp": "cu", "at": 1000}, "moi", 1060))
        self.assertTrue(a.due({"stamp": "cu", "at": 1000}, "moi", 1000 + a.REST))

    def test_speech_is_scanned_again_only_for_replaced_clips(self):
        self.assertEqual(a.changed({"c1": "a", "c2": "b2"}, {"c1": "a", "c2": "b"}), ["c2"])


class Install(unittest.TestCase):
    def test_new_files_take_the_old_places_and_old_ones_are_kept(self):
        base = tempfile.mkdtemp()
        write(os.path.join(base, "moi", "bg.mp4"), b"moi")
        write(os.path.join(base, "out", "bg.mp4"), b"cu")
        a.swap([(os.path.join(base, "moi", "bg.mp4"), os.path.join(base, "out", "bg.mp4"))], os.path.join(base, "cu"))
        with open(os.path.join(base, "out", "bg.mp4"), "rb") as f:
            self.assertEqual(f.read(), b"moi")
        with open(os.path.join(base, "cu", "bg.mp4"), "rb") as f:
            self.assertEqual(f.read(), b"cu")


class Songs(unittest.TestCase):
    def test_the_book_song_uses_all_thirty_idioms(self):
        book = [s for s in a.songs(tempfile.mkdtemp()) if s["id"] == "book1"][0]
        self.assertEqual((len(book["films"]), book["films"][0], book["films"][-1]), (30, "bai601a", "bai605f"))


class LessonSongs(unittest.TestCase):
    def test_lessons_of_later_books_are_found_once_their_config_exists(self):
        root = tempfile.mkdtemp()
        write(os.path.join(root, "in/lessons/book2-l3.json"), b'{"idioms": [{"film": "bai608a"}, {"film": "bai608b"}]}')
        self.assertNotIn("b2l3", {s["id"] for s in a.songs(root)})            # chưa có nhạc: chưa dựng
        write(os.path.join(root, "in/lessons/book2-l3.mp3"), b"x")
        write(os.path.join(root, "out/lessons/book2-l3.words.json"), b"{}")
        found = {s["id"]: s for s in a.songs(root)}
        s = found["b2l3"]
        self.assertEqual((s["films"], s["audio"], s["words"]), (["bai608a", "bai608b"], "in/lessons/book2-l3.mp3", "out/lessons/book2-l3.words.json"))
        self.assertEqual((s["bg"], s["small"], s["studio"]), ("out/lessons/book2-l3.bg.mp4", "out/lessons/sach/book2-l3", "song2-l3"))
        self.assertNotIn("b2l1", found)

    def test_book_one_keeps_its_old_ids(self):
        root = tempfile.mkdtemp()
        write(os.path.join(root, "in/lessons/book1-l2.json"), b'{"idioms": [{"film": "bai602a"}]}')
        self.assertIn("l2", {s["id"] for s in a.songs(root)})


if __name__ == "__main__":
    unittest.main()
