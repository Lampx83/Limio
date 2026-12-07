"""python3 -m unittest test_jobmeta (trong thư mục film). Không gọi ffprobe thật."""
import unittest

from jobmeta import meta


class MetaTest(unittest.TestCase):
    def test_size_machine_and_model(self):
        self.assertEqual(meta("x.mp4", "232", "cpu-anh4", probe=lambda p: (1920, 1080)),
                         {"machine": "232", "model": "cpu-anh4", "width": 1920, "height": 1080})

    def test_unreadable_file_still_reports_machine_and_model(self):
        def boom(p): raise OSError("hỏng")
        self.assertEqual(meta("x.mp4", "232", "cpu-anh4", probe=boom), {"machine": "232", "model": "cpu-anh4"})
        self.assertEqual(meta("x.mp4", "232", "cpu-anh4", probe=lambda p: (None, None)), {"machine": "232", "model": "cpu-anh4"})


if __name__ == "__main__":
    unittest.main()
