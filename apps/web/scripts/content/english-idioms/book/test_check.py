"""Kiểm phần hình học của check.py: python3 -m unittest test_check"""
import unittest

from check import crowded


def box(x_mm, y_mm, side_mm=22.0):
    return {"x": x_mm / 190.5, "y": y_mm / 235, "w": side_mm / 190.5, "h": side_mm / 235}


class CrowdedTest(unittest.TestCase):
    def test_stacked_codes_2mm_apart_are_reported(self):
        # trang nguồn cũ: hai mã chồng nhau cách 2 mm, quét mã này nhầm ra mã kia (thầy 05/12)
        self.assertEqual(crowded([box(30, 40), box(30, 64)]), [(0, 1, 2.0)])

    def test_codes_far_apart_in_either_direction_pass(self):
        self.assertEqual(crowded([box(30, 40), box(30, 90), box(120, 40), box(120, 90)]), [])

    def test_diagonal_gap_is_measured_corner_to_corner(self):
        # lệch ngang 12 mm, lệch dọc 16 mm: góc cách góc 20 mm là vừa đủ; 9 và 12 mm thì chỉ 15 mm
        self.assertEqual(crowded([box(0, 0), box(34, 38)]), [])
        self.assertEqual(crowded([box(0, 0), box(31, 34)]), [(0, 1, 15.0)])


if __name__ == "__main__":
    unittest.main()
