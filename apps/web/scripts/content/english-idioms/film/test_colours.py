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


if __name__ == "__main__":
    unittest.main()
