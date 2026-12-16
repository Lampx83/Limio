import unittest

import book_keys
import books
import live_books
import worker
from series_cast import SERIES


class LiveBooks(unittest.TestCase):
    def test_moi_nhan_vat_co_net_dien(self):
        for c in SERIES:
            self.assertTrue(live_books.act_of(c["id"] + "_b2"), c["id"])
            self.assertTrue(live_books.subject_of(c["id"]).startswith("the "), c["id"])

    def test_mot_nhan_vat_qua_cac_book_khong_lap_cu_dong(self):
        # thầy 11/12/2026: «4 con vẹt này đều có chung một kiểu chuyển động… cử động các nhân vật cần phong phú»
        for c in SERIES:
            acts = [live_books.act_of(f"{c['id']}_b{n}") for n in range(2, 36)]
            self.assertEqual(len(set(acts)), len(acts), c["id"])
            mains = [live_books.parts_of(f"{c['id']}_b{n}")[0] for n in range(2, 13)]
            self.assertEqual(len(set(mains)), 11, c["id"])           # 11 Book liền nhau: 11 động tác chính khác hẳn

    def test_bon_con_vet_trong_anh_thay_gui_khac_nhau(self):
        self.assertEqual(len({live_books.parts_of(f"pepper_b{n}")[0] for n in (2, 6, 8, 10)}), 4)

    def test_nguoi_khong_cu_dong_ban_tay(self):
        for kind in ("girl", "boy", "woman", "man", "old woman", "old man"):
            for text in live_books.mains_of(kind) + live_books.tails_of(kind):
                self.assertNotRegex(text, r"\b(hand|hands|finger|fingers|wave|waves|clap|claps)\b")

    def test_nguoi_va_thu_dung_kho_rieng(self):
        for kind in ("woman", "parrot", "cat", "dog", "pony"):
            self.assertEqual(len(set(live_books.mains_of(kind))), 11, kind)
            self.assertEqual(len(set(live_books.tails_of(kind))), 7, kind)
        self.assertFalse(set(live_books.mains_of("cat")) & set(live_books.mains_of("dog")))

    def test_loai_nguoi(self):
        self.assertEqual(live_books.kind_of("june"), "old woman")
        self.assertEqual(live_books.kind_of("grace"), "woman")
        self.assertEqual(live_books.kind_of("alfie"), "boy")
        self.assertEqual(live_books.kind_of("tilly"), "girl")
        self.assertEqual(live_books.kind_of("dalton"), "man")
        self.assertEqual(live_books.kind_of("pepper"), "parrot")

    def test_film_clips_are_listed_after_every_picture(self):
        keys = book_keys.all_keys({2})
        clips = [i for i, k in enumerate(keys) if k.startswith("bai") and "-c" in k]
        pictures = [i for i, k in enumerate(keys) if k.startswith("bai") and "-c" not in k]
        self.assertEqual(len(clips), len(pictures))
        self.assertGreater(min(clips), max(pictures))

    def test_khoa_chan_dung_cu_dong_cua_moi_book(self):
        keys = book_keys.keys_of(7, {"cast": ["rosie", "pepper"], "films": {}})
        self.assertEqual(keys, ["nv_rosie_b7", "nv_pepper_b7", "fam-rosie_b7-c2", "fam-pepper_b7-c2"])
        self.assertEqual(worker.needs("fam-rosie_b7-c2"), "nv_rosie_b7")

    def test_giu_clip_thi_chi_con_anh(self):
        # thầy 11/12/2026: «Đợi vẽ tranh xong» rồi mới quay clip cử động mới
        load, books.load = books.load, lambda: {7: {"cast": ["rosie", "pepper"], "films": {"b7-01": {}}}}
        try:
            full, held = book_keys.all_keys({7}), book_keys.all_keys({7}, clips=False)
        finally:
            books.load = load
        self.assertIn("fam-pepper_b7-c2", full)
        self.assertEqual(held, ["nv_rosie_b7", "nv_pepper_b7", "b7-01-den", "b7-01-F", "b7-01-T", "b7-01-P"])

    def test_de_clip_dung_chan_dung_cua_book(self):
        worker.b64, old = (lambda path: path), worker.b64
        try:
            body = worker.body_for("fam-pepper_b7-c2", {})
            self.assertTrue(body["image"].endswith("pepper_b7.png"))
            self.assertIn("The parrot sits in the same spot", body["prompt"])
            self.assertIn("The little girl stays standing", worker.body_for("fam-rosie-c2", {})["prompt"])
        finally:
            worker.b64 = old


class KhongTaThuKhongCoTrongHinh(unittest.TestCase):
    """11/12 quay thử: «nhìn theo con ruồi tưởng tượng bay vòng» thì máy vẽ luôn vòng trắng; «xù thành quả bóng» thì mất cả mặt lẫn khăn."""

    def test_dong_tac_khong_nhac_thu_tuong_tuong_hay_vong_bay(self):
        moves = list(live_books.HUMAN) + [m for pool in live_books.PET.values() for m in pool]
        for m in moves:
            for word in ("imaginary", "circle", "full loop", "round ball"):
                self.assertNotIn(word, m)


if __name__ == "__main__":
    unittest.main()


class HeldProp(unittest.TestCase):
    """Thầy 12/12/2026 (live:tilly_b8): tay giơ lên mà quả bóng lơ lửng. Ai cầm vật trong chân dung thì lời tả buộc giữ vật suốt clip."""

    def test_nguoi_cam_vat_duoc_buoc_giu(self):
        act = live_books.act_of("tilly_b8")
        self.assertIn("soccer ball", act)
        self.assertIn("never let go", act)
        self.assertIn("arms stay down", act)

    def test_nguoi_khong_cam_gi_giu_nguyen_loi_ta(self):
        self.assertNotIn("never let go", live_books.act_of("rosie_b8"))
        self.assertFalse(live_books.act_of("rosie_b8").endswith("."))

    def test_vat_chi_buoc_khi_chan_dung_co_vat(self):
        # đặt vật không có trong ảnh thì LTX bịa thêm: jasper chỉ Book 9, 11 (đã soát clip), nina và hobbs chưa buộc
        self.assertTrue(live_books.hold_of("alfie_b3"))
        self.assertTrue(live_books.hold_of("jasper_b11"))
        self.assertEqual(live_books.hold_of("jasper_b4"), "")
        self.assertEqual(live_books.hold_of("nina_b6"), "")
