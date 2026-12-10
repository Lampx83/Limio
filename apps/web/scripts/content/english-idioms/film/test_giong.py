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


if __name__ == "__main__":
    unittest.main()
