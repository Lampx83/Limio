import unittest

import book_keys
import books
import live_books
import worker
from series_cast import SERIES


class LiveBooks(unittest.TestCase):
    def test_moi_nhan_vat_co_net_dien(self):
        for c in SERIES:
            self.assertTrue(live_books.act_of(c["id"], worker.FAMILY_MOVE), c["id"])
            self.assertTrue(live_books.subject_of(c["id"]).startswith("the "), c["id"])

    def test_loai_nguoi(self):
        self.assertEqual(live_books.kind_of("june"), "old woman")
        self.assertEqual(live_books.kind_of("grace"), "woman")
        self.assertEqual(live_books.kind_of("alfie"), "boy")
        self.assertEqual(live_books.kind_of("tilly"), "girl")
        self.assertEqual(live_books.kind_of("dalton"), "man")
        self.assertEqual(live_books.kind_of("pepper"), "parrot")

    def test_khoa_chan_dung_cu_dong_cua_moi_book(self):
        keys = book_keys.keys_of(7, {"cast": ["rosie", "pepper"], "films": {}})
        self.assertEqual(keys, ["nv_rosie_b7", "nv_pepper_b7", "fam-rosie_b7-c2", "fam-pepper_b7-c2"])
        self.assertEqual(worker.needs("fam-rosie_b7-c2"), "nv_rosie_b7")

    def test_de_clip_dung_chan_dung_cua_book(self):
        worker.b64, old = (lambda path: path), worker.b64
        try:
            body = worker.body_for("fam-pepper_b7-c2", {})
            self.assertTrue(body["image"].endswith("pepper_b7.png"))
            self.assertIn("The parrot sits in the same spot", body["prompt"])
            self.assertIn("The little girl stays standing", worker.body_for("fam-rosie-c2", {})["prompt"])
        finally:
            worker.b64 = old


if __name__ == "__main__":
    unittest.main()
