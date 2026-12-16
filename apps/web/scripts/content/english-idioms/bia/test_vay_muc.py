import unittest

import numpy as np
from PIL import Image

import vay_muc as v

PAPER = (244, 232, 205)


def canvas():
    a = np.zeros((400, 300, 3), np.uint8)
    a[:] = PAPER
    a[60:300, 60:240] = (190, 40, 40)  # mảng màu đỏ của tranh
    return a


def disc(a, cy, cx, r, colour=(15, 15, 15)):
    yy, xx = np.ogrid[: a.shape[0], : a.shape[1]]
    a[(yy - cy) ** 2 + (xx - cx) ** 2 <= r * r] = colour


class Splatter(unittest.TestCase):
    def test_a_black_drop_beside_a_red_area_turns_reddish_and_stays_a_drop(self):
        a = canvas()
        disc(a, 25, 150, 9)
        out = np.array(v.recolor_splatters(Image.fromarray(a)))
        r, g, b = (int(x) for x in out[25, 150])
        self.assertGreater(r, g + 40)
        self.assertGreater(r, b + 40)
        self.assertLess(int(out[25, 150].sum()), int(np.array(PAPER).sum()) - 100)  # vẫn là một giọt sẫm, không biến mất
        self.assertTrue((out[0, 0] == PAPER).all())

    def test_long_ink_lines_of_the_drawing_are_left_alone(self):
        a = canvas()
        a[20:30, 20:280] = (20, 20, 20)
        out = np.array(v.recolor_splatters(Image.fromarray(a)))
        self.assertTrue((out[25, 100] == (20, 20, 20)).all())

    def test_a_drop_with_no_coloured_area_near_it_takes_a_warm_brown(self):
        a = canvas()
        disc(a, 20, 20, 8)
        out = np.array(v.recolor_splatters(Image.fromarray(a)))
        r, g, b = (int(x) for x in out[20, 20])
        self.assertGreaterEqual(r, b)
        self.assertGreater(r + g + b, 3 * 15 + 30)

    def test_a_dark_spot_in_the_middle_of_the_picture_is_part_of_the_drawing_and_stays(self):
        a = canvas()
        disc(a, 200, 150, 9)
        out = np.array(v.recolor_splatters(Image.fromarray(a)))
        self.assertTrue((out[200, 150] == (15, 15, 15)).all())

    def test_picture_without_drops_is_unchanged(self):
        a = canvas()
        out = np.array(v.recolor_splatters(Image.fromarray(a)))
        self.assertTrue((out == a).all())


if __name__ == "__main__":
    unittest.main()
