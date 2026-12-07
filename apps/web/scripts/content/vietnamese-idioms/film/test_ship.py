"""python3 -m unittest test_ship (trong thư mục film). Gửi tệp phim lên Vidgen để trang Hàng đợi xem được; không gọi mạng."""
import os
import tempfile
import unittest

import ship


class ShipTest(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.path = os.path.join(self.dir, "bai601f-c2.mp4")
        with open(self.path, "wb") as f: f.write(b"x" * 10)
        self.calls, self.puts = [], []
        self.call = lambda method, path, body=None: self.calls.append((method, path, body)) or {"url": "https://nas/put"}
        self.put = lambda url, path, kind: self.puts.append((url, os.path.basename(path), kind))

    def test_asks_for_a_link_puts_the_file_then_confirms(self):
        ship.upload(self.call, "J1", self.path, "W", put=self.put)
        self.assertEqual([c[1] for c in self.calls], ["/jobs/J1/upload", "/jobs/J1/uploaded"])
        self.assertEqual(self.calls[0][2], {"file": "bai601f-c2.mp4", "size": 10, "worker": "W"})
        self.assertEqual(self.calls[1][2], {"file": "bai601f-c2.mp4", "worker": "W"})
        self.assertEqual(self.puts, [("https://nas/put", "bai601f-c2.mp4", "video/mp4")])

    def test_portrait_is_named_by_its_key(self):
        png = os.path.join(self.dir, "bong.png")
        open(png, "wb").write(b"z")
        ship.upload(self.call, "J3", png, "W", put=self.put, name="cast-bong.png")
        self.assertEqual(self.calls[0][2]["file"], "cast-bong.png")

    def test_png_frame_is_sent_as_image(self):
        png = os.path.join(self.dir, "bai601f-F.png")
        open(png, "wb").write(b"y")
        ship.upload(self.call, "J2", png, "W", put=self.put)
        self.assertEqual(self.puts[0][2], "image/png")

    def test_network_trouble_never_raises_so_the_film_is_not_held_up(self):
        def boom(*a, **k): raise OSError("NAS không tới được")
        self.assertFalse(ship.upload(self.call, "J1", self.path, "W", put=boom))
        self.assertTrue(ship.upload(self.call, "J1", self.path, "W", put=self.put))

    def test_missing_file_is_skipped(self):
        self.assertFalse(ship.upload(self.call, "J1", os.path.join(self.dir, "none.mp4"), "W", put=self.put))
        self.assertEqual(self.calls, [])


if __name__ == "__main__":
    unittest.main()
