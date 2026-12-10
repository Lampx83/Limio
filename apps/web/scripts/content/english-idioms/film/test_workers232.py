"""Chạy: python3 -m unittest test_workers232 (trong thư mục film)."""
import unittest

import workers232 as w


class State(unittest.TestCase):
    def test_vua_ghi_nhat_ky_la_dang_lam(self):
        self.assertEqual(w.state_of(True, 1000, 1000 + 60, True), "busy")

    def test_bat_ma_lau_khong_ghi_la_ranh(self):
        self.assertEqual(w.state_of(True, 1000, 1000 + 3600, True), "idle")

    def test_dich_vu_tat(self):
        self.assertEqual(w.state_of(False, 1000, 1001, True), "off")

    def test_dich_vu_bao_cao_chi_can_biet_bat_hay_tat(self):
        self.assertEqual(w.state_of(True, None, 5, False), "on")


class Line(unittest.TestCase):
    def test_lay_dong_cuoi_bo_duong_dan_va_cat_ngan(self):
        self.assertEqual(w.last_line("a\ngửi https://x.y/z?token=abc xong\n\n"), "gửi … xong")
        self.assertEqual(len(w.last_line("x" * 300)), 80)
        self.assertEqual(w.last_line(""), "")


class Rows(unittest.TestCase):
    def test_moi_dich_vu_mot_dong_co_ten_tep(self):
        rows = w.collect(now=0, active=lambda name: name != "idiom-book", home="/khong/co")
        self.assertEqual([r["name"] for r in rows], [x[0] for x in w.WORKERS])
        self.assertEqual(rows[0]["file"], "film/worker.py")
        self.assertEqual(next(r for r in rows if r["name"] == "idiom-book")["state"], "off")


if __name__ == "__main__":
    unittest.main()
