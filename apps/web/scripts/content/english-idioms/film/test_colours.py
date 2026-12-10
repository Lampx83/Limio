"""Chạy: python3 -m unittest test_colours (trong thư mục film)."""
import unittest

import book_gen as g
import books

CAST = ["rosie", "ben", "claire", "nina", "hobbs", "pennington", "ivy", "alfie", "june", "biscuit", "joe", "tilly"]


class Colours(unittest.TestCase):
    def test_trong_mot_book_khong_ai_trung_mau_chinh(self):
        for book in range(2, 36):
            colour = g.colours_for(book, CAST)
            self.assertEqual(len({c[0] for c in colour.values()}), len(CAST), book)

    def test_chay_lai_ra_nhu_cu_va_moi_book_mot_kieu(self):
        self.assertEqual(g.colours_for(2, CAST), g.colours_for(2, CAST))
        self.assertNotEqual(g.colours_for(2, CAST), g.colours_for(3, CAST))

class Portrait(unittest.TestCase):
    def test_loi_dan_ve_chan_dung_khong_nhac_rau_kinh(self):
        # nhắc tới là máy vẽ thêm, kể cả khi viết «giữ nguyên» (10/12/2026: trẻ con và phụ nữ mọc râu)
        for word in ("beard", "glasses", "mustache"):
            self.assertNotIn(word, books.portrait_prompt("a red dress").lower())

class LineLength(unittest.TestCase):
    def test_thanh_ngu_ngan_thi_cau_toi_da_8_tu(self):
        self.assertEqual(g.max_words("break a leg"), 8)

    def test_thanh_ngu_dai_thi_duoc_them_cho(self):
        # «have eyes in the back of one's head» đã 8 từ, câu nói nó không thể gói trong 8 từ
        self.assertEqual(g.max_words("have eyes in the back of one's head"), 11)

class NamesInPicture(unittest.TestCase):
    def film(self, pair, action):
        shots = [{"action": action, "speaker": "A"} for _ in range(4)]
        return g.repair({"pair": pair, "extra": None, "hl": "break a leg", "core": "leg", "shots": shots}, pair, "break a leg")

    def test_goi_ten_nhan_vat_thi_doi_thanh_ky_hieu_khong_ve_them_nguoi(self):
        # 10/12/2026: Qwen viết «rosie turns… arthur watches», máy nối thêm «while {A} stands nearby» nên hình tả bốn người
        f = self.film(["rosie", "arthur"], "Rosie waves while arthur watches")
        self.assertEqual(f["shots"][0]["action"], "{A} waves while {B} watches")

    def test_ten_trung_voi_do_vat_thi_giu_nguyen(self):
        f = self.film(["rosie", "biscuit"], "{A} holds a biscuit while {B} watches")
        self.assertEqual(f["shots"][0]["action"], "{A} holds a biscuit while {B} watches")


if __name__ == "__main__":
    unittest.main()
