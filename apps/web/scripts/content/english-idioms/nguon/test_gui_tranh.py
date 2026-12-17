"""Chạy: python3 -m unittest test_gui_tranh (trong thư mục nguon)."""
import json, os, tempfile, unittest, zipfile

import gui_tranh as g


class Pending(unittest.TestCase):
    ITEMS = [{"slug": "001-a", "key": "a b"}, {"slug": "002-b", "key": "b c"}, {"slug": "003-c", "key": "c d"}]

    def test_only_machine_passed_pictures_with_a_file_count(self):
        state = {"001-a": {"verdict": "dat"}, "002-b": {"verdict": "dat"}, "003-c": {"bo": True, "tries": 5}}      # 003 bị bỏ: không verdict
        ok = g.passed(state, self.ITEMS, exists=lambda p: "002" not in p)                                           # 002 chưa có tệp
        self.assertEqual(ok, {"001-a": "a b"})

    def test_pictures_already_sent_are_not_sent_again_and_the_batch_is_capped(self):
        ok = {f"{n:03d}": f"k{n}" for n in range(1, 8)}
        self.assertEqual(g.pending(ok, {"001": 1, "002": 1}, limit=3), ["003", "004", "005"])
        self.assertEqual(g.pending(ok, {s: 1 for s in ok}), [])


class Package(unittest.TestCase):
    def test_zip_has_map_and_every_picture(self):
        with tempfile.TemporaryDirectory() as d:
            for s in ("001-a", "002-b"): open(os.path.join(d, s + ".webp"), "wb").write(b"webp-" + s.encode())
            out = g.package(["001-a", "002-b"], {"001-a": "a b", "002-b": "b c"}, folder=d, out=os.path.join(d, "x.zip"))
            with zipfile.ZipFile(out) as z:
                self.assertEqual(sorted(z.namelist()), ["001-a.webp", "002-b.webp", "map.json"])
                self.assertEqual(json.loads(z.read("map.json")), {"001-a": "a b", "002-b": "b c"})
                self.assertEqual(z.read("002-b.webp"), b"webp-002-b")

    def test_the_name_has_an_extension_vidgen_accepts(self):
        """17/12/2026: Vidgen trả 400 cho .tar; chỉ nhận mp4, webm, mp3, wav, png, jpg, jpeg, zip."""
        self.assertTrue(g.package.__doc__.startswith("Zip"))
        with tempfile.TemporaryDirectory() as d:
            open(os.path.join(d, "a.webp"), "wb").write(b"x")
            g.HOME = d; os.makedirs(os.path.join(d, "tranh"))
            self.assertTrue(g.package(["a"], {"a": "k"}, folder=d).endswith(".zip"))


if __name__ == "__main__":
    unittest.main()
