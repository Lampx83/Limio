"""Chạy: python3 -m unittest test_zoom (trong thư mục film)."""
import unittest

from zoom import DEPTH, box

W, H, OW, OH = 1392, 752, 1920, 1038


def size(b):
    return b[2] - b[0], b[3] - b[1]


class BoxTest(unittest.TestCase):
    def test_zoom_in_goes_from_the_whole_picture_to_the_full_depth(self):
        first, last = box(0, 150, W, H, OW, OH), box(149, 150, W, H, OW, OH)
        self.assertAlmostEqual(size(first)[0] / size(last)[0], DEPTH, places=6)
        self.assertGreaterEqual(DEPTH, 1.18)

    def test_zoom_out_is_the_same_path_backwards(self):
        self.assertEqual(box(0, 150, W, H, OW, OH, out=True), box(149, 150, W, H, OW, OH))

    def test_every_frame_keeps_the_output_shape_and_stays_inside_the_picture(self):
        for k in range(150):
            b = box(k, 150, W, H, OW, OH)
            self.assertAlmostEqual(size(b)[0] / size(b)[1], OW / OH, places=6)
            self.assertTrue(b[0] >= -1e-6 and b[1] >= -1e-6 and b[2] <= W + 1e-6 and b[3] <= H + 1e-6)

    def test_edges_move_by_the_same_small_step_every_frame(self):
        """Rung là do toạ độ bị làm tròn về điểm ảnh nguyên: bước phải đều, không lúc đứng lúc nhảy."""
        left = [box(k, 150, W, H, OW, OH)[0] for k in range(150)]
        steps = [b - a for a, b in zip(left, left[1:])]
        self.assertGreater(min(steps), 0)
        self.assertLess(max(steps) / min(steps), 1.45)


if __name__ == "__main__":
    unittest.main()
