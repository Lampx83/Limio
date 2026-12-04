"""Chạy: python3 -m unittest test_worker (trong thư mục film). Không gọi Vidgen: thay mô-đun vidgen bằng bản rỗng."""
import os, sys, tempfile, types, unittest

fake = types.ModuleType("vidgen")
fake.call = lambda *a, **k: None
sys.modules["vidgen"] = fake
os.environ["FILM_OUT"] = tempfile.mkdtemp()

from worker import media_of


class MediaTest(unittest.TestCase):
    """Một kind `idiom-film` gồm cả tranh lẫn clip: Vidgen cần mỗi việc tự khai `media` để xếp đúng tab hàng đợi."""

    def test_pictures_are_declared_as_image(self):
        for key in ("nv_ivy", "bai001a-den", "set_kitchen", "ss_ink", "opt01-F", "cast-lan", "f-D1"):
            self.assertEqual(media_of(key), "image", key)

    def test_clips_are_declared_as_video(self):
        for key in ("bai001a-c1", "opt01-c2", "D1"):
            self.assertEqual(media_of(key), "video", key)


if __name__ == "__main__":
    unittest.main()
