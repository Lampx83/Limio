import json
import os
import tempfile
import unittest

import giong


class Span(unittest.TestCase):
    def test_lay_dung_doan_co_cau_thoai(self):
        heard = [(" Um", 0.1, 0.3), (" We", 3.0, 3.2), (" did", 3.2, 3.5), (" it!", 3.5, 4.0), (" yay", 7.0, 7.4)]
        start, end, match = giong.speech_span(heard, "We did it!")
        self.assertEqual((start, end, match), (3.0, 4.0, 1.0))

    def test_nghe_thieu_chu_thi_ti_le_thap_hon(self):
        self.assertEqual(giong.speech_span([(" We", 1.0, 1.2), (" it", 1.5, 1.8)], "We did it")[2], 2 / 3)

    def test_khong_nghe_ra_gi(self):
        self.assertIsNone(giong.speech_span([], "We did it"))
        self.assertIsNone(giong.speech_span([(" bark", 1.0, 1.2)], "We did it"))


class Voice(unittest.TestCase):
    SERIES = [{"id": "rosie", "voice": "a cheerful little American girl, bright clear voice"}]

    def test_giong_anh_va_giong_my_la_mot_nguoi(self):
        self.assertEqual(giong.voice_id("a cheerful little British girl, bright clear voice", self.SERIES), "rosie")

    def test_giong_la_thi_dat_ten_theo_cau_ta(self):
        self.assertEqual(giong.voice_id("a slow rumbling rural British man", self.SERIES), "a-slow-rumbling-rural-man")

    def test_ba_june_trong_book_1_ta_khac_van_la_june(self):
        self.assertEqual(giong.voice_id("a sweet elderly British grandmother, soft warm voice", self.SERIES), "june")


class Ghep(unittest.TestCase):
    """Ráp phim lấy tiếng từ bản đã đổi giọng chỉ khi bản đó còn đúng với clip gốc."""

    def setUp(self):
        self.w = tempfile.mkdtemp()
        os.makedirs(os.path.join(self.w, "ra"))
        self.source = os.path.join(self.w, "goc.mp4")
        self.new = os.path.join(self.w, "ra", "bai601a-c1.mp4")
        for path, body in ((self.source, b"clip goc"), (self.new, b"clip doi giong")):
            with open(path, "wb") as f:
                f.write(body)

    def stamp(self, **change):
        data = dict(nguon=giong.md5_of(self.source), cach=giong.RECIPE, dung=True)
        data.update(change)
        with open(os.path.join(self.w, "ra", "bai601a-c1.json"), "w") as f:
            json.dump(data, f)

    def chosen(self):
        return giong.chosen(self.w, "bai601a-c1", self.source)

    def test_dung_ban_da_doi(self):
        self.stamp()
        self.assertEqual(self.chosen(), self.new)

    def test_chua_doi_thi_dung_clip_goc(self):
        self.assertEqual(self.chosen(), self.source)

    def test_clip_goc_lam_lai_thi_ban_doi_cu_bo(self):
        self.stamp()
        with open(self.source, "wb") as f:
            f.write(b"clip moi")
        self.assertEqual(self.chosen(), self.source)

    def test_ban_doi_nghe_lech_chu_thi_giu_goc(self):
        self.stamp(dung=False)
        self.assertEqual(self.chosen(), self.source)

    def test_nguong_nghe_dung_chu(self):
        self.assertTrue(giong.usable(1.0, 0.89))
        self.assertFalse(giong.usable(1.0, 0.6))
        self.assertTrue(giong.usable(0.7, 0.7))           # gốc đã nghe không trọn thì chỉ cần không tệ hơn


if __name__ == "__main__":
    unittest.main()
