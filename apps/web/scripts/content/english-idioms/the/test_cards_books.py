"""Chạy: python3 -m unittest test_cards_books (trong thư mục the). Không chạy docker."""
import os, tempfile, unittest

import cards_books as c


def touch(path, data=b"x"):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(data)


CARD = {"code": "606a", "book": 2, "number": 1, "picture": "/api/lesson-media/images/abc.webp"}


class Plan(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        self.pics, self.qr = os.path.join(self.d, "pics"), os.path.join(self.d, "qr")

    def test_card_with_picture_and_qr_is_ready(self):
        touch(os.path.join(self.pics, "abc.webp")), touch(os.path.join(self.qr, "ec606a.png"))
        ready, missing = c.plan([CARD], self.pics, self.qr)
        self.assertEqual((len(ready), missing), (1, []))
        self.assertEqual(ready[0][1], os.path.join(self.pics, "abc.webp"))

    def test_missing_picture_is_reported_with_its_address(self):
        touch(os.path.join(self.qr, "ec606a.png"))
        ready, missing = c.plan([CARD], self.pics, self.qr)
        self.assertEqual(ready, [])
        self.assertEqual(missing, ["tranh 606a /api/lesson-media/images/abc.webp"])

    def test_missing_qr_is_reported(self):
        touch(os.path.join(self.pics, "abc.webp"))
        self.assertEqual(c.plan([CARD], self.pics, self.qr)[1], ["QR 606a"])


class Stamp(unittest.TestCase):
    def test_changes_with_text_picture_and_template(self):
        d = tempfile.mkdtemp()
        art, qr = os.path.join(d, "a"), os.path.join(d, "q")
        touch(art, b"1"), touch(qr, b"1")
        base = c.stamp([(CARD, art, qr)], b"khuon")
        self.assertEqual(base, c.stamp([(CARD, art, qr)], b"khuon"))
        self.assertNotEqual(base, c.stamp([(dict(CARD, name="x"), art, qr)], b"khuon"))
        self.assertNotEqual(base, c.stamp([(CARD, art, qr)], b"khuon moi"))
        touch(art, b"2")
        self.assertNotEqual(base, c.stamp([(CARD, art, qr)], b"khuon"))


class Place(unittest.TestCase):
    def test_old_files_are_kept(self):
        d = tempfile.mkdtemp()
        touch(os.path.join(d, "live", "a.pdf"), b"cu"), touch(os.path.join(d, "new", "a.pdf"), b"moi")
        c.put_in_place(os.path.join(d, "new"), os.path.join(d, "live"), "t")
        self.assertEqual(open(os.path.join(d, "live", "a.pdf"), "rb").read(), b"moi")
        self.assertEqual(open(os.path.join(d, "live", "cu", "t", "a.pdf"), "rb").read(), b"cu")


if __name__ == "__main__":
    unittest.main()
