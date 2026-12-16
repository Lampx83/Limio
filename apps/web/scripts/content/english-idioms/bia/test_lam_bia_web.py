import unittest

import lam_bia_web as b


class Crop(unittest.TestCase):
    def test_portrait_cover_is_cut_to_the_shelf_ratio_and_keeps_full_width(self):
        left, top, right, bottom = b.crop_box(1024, 1365)
        self.assertEqual((left, right), (0, 1024))
        self.assertAlmostEqual((right - left) / (bottom - top), 900 / 1054, places=2)

    def test_cut_leans_towards_the_top(self):
        _, top, _, bottom = b.crop_box(1024, 1365)
        self.assertLess(top, 1365 - bottom)

    def test_a_picture_already_wider_than_the_ratio_is_cut_on_the_sides(self):
        left, top, right, bottom = b.crop_box(1600, 900)
        self.assertEqual((top, bottom), (0, 900))
        self.assertGreater(left, 0)


class Grade(unittest.TestCase):
    def test_grade_softens_saturation_and_warms_without_changing_size(self):
        from PIL import Image
        im = Image.new("RGB", (4, 4), (40, 120, 220))
        out = b.warm_grade(im)
        self.assertEqual(out.size, im.size)
        r, g, bl = out.getpixel((0, 0))
        self.assertGreater(r, 40)          # bớt xanh lạnh
        self.assertLess(bl - r, 220 - 40)  # bớt chênh sắc


if __name__ == "__main__":
    unittest.main()
