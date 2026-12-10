"""Chạy: python3 -m unittest test_book_rules (trong thư mục film). Mỗi câu hỏng dưới đây là câu Qwen đã viết thật (soát 10/12/2026)."""
import unittest

import book_rules as r

OK = ["The cake really took the cake!", "He is the most shocking one.", "That takes the cake, Ben!", "You really take the cake."]


def lines(i, text):
    out = list(OK)
    out[i] = text
    return out


class Lines(unittest.TestCase):
    def check(self, ls, speakers=("rosie", "ben", "rosie", "ben"), idiom="take the cake"):
        return r.line_problems(ls, speakers, idiom)

    def test_cau_tot_thi_qua_ke_ca_dong_tu_bat_quy_tac(self):
        self.assertEqual(self.check(OK), [])

    def test_doc_nguyen_chu_giu_cho(self):
        self.assertTrue(self.check(lines(2, "We must take one's cake.")))

    def test_con_ky_hieu_nhan_vat(self):
        self.assertTrue(self.check(lines(3, "{C} takes the cake.")))

    def test_nguoi_noi_tu_goi_ten_minh(self):
        self.assertTrue(self.check(lines(0, "rosie says take the cake")))

    def test_hai_cau_trung_nhau(self):
        self.assertTrue(self.check(lines(3, OK[2])))

    def test_canh_3_va_4_phai_noi_du_thanh_ngu(self):
        got = self.check(["The clock is ticking!", "We have little time.", "The pie is ticking.", "Hurry, the clock is ticking!"], idiom="the clock is ticking")
        self.assertEqual(len(got), 1)

    def test_tuc_ngu_dai_duoc_noi_tat_mot_nua(self):
        ls = ["The early bird catches the worm!", "Start soon and you win.", "You are the early bird!", "Be an early bird tomorrow."]
        self.assertEqual(self.check(ls, idiom="the early bird catches the worm"), [])

    def test_chu_cua_chinh_thanh_ngu_thi_duoc_noi(self):
        # «bite the bullet»: câu buộc phải có «bullet», không được coi là không hợp trẻ em
        ls = ["I must bite the bullet!", "I will just be brave now.", "Time to bite the bullet.", "She bit the bullet today."]
        self.assertEqual(self.check(ls, idiom="bite the bullet"), [])


class Safety(unittest.TestCase):
    def test_canh_nguy_hiem_bi_chan(self):
        for text in ("the girl holds a lit match near the dog", "she stands completely naked in the mud", "he pours beer into a glass",
                     "she ties a rope around the dog's neck", "she presses a hot iron to his collar", "the boy swings a big knife"):
            self.assertTrue(r.unsafe(text), text)

    def test_tu_thuong_khong_bi_bat_nham(self):
        for text in ("they watch a soccer match", "a wine red sweater", "she holds an iron key", "they sit on a matching rug"):
            self.assertEqual(r.unsafe(text), [], text)


if __name__ == "__main__":
    unittest.main()
