"""Chạy: python3 -m unittest test_do_anh."""
import unittest

import do_anh

LOG = """gửi hàng Vidgen (FIT1) bai609a-den x
soát bai609a-den người: thấy 4, kịch bản 2; con vật: thấy 10, kịch bản 1
sinh lại bai609a-den hạt giống 21
soát bai609a-den đạt
soát bai609a-F đạt
soát bai610a-den trẻ em trong cảnh nguy hiểm; thừa tay (một người có hơn hai bàn tay)
soát bai610a-den-c1 nghe không đúng câu thoại: «x»
soát bai610a-den người: thấy 3, kịch bản 2
không soát được bai610b-den RuntimeError
"""


class Measure(unittest.TestCase):
    def test_counts_reviews_first_tries_and_reasons(self):
        r = do_anh.measure(LOG.splitlines())
        self.assertEqual((r["reviews"], r["passed"], r["frames"], r["first_time"]), (5, 2, 3, 1))
        self.assertEqual(r["reasons"], {"thừa/thiếu người": 2, "sai số con vật": 1, "trẻ em nguy hiểm": 1, "thừa tay": 1})
        self.assertEqual(r["worst"][0], ("bai610a-den", 2))

    def test_clips_are_left_out(self):
        self.assertNotIn("bai610a-den-c1", dict(do_anh.measure(LOG.splitlines())["worst"]))


if __name__ == "__main__":
    unittest.main()
