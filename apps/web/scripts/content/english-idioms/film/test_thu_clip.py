import base64
import os
import tempfile
import unittest

import thu_clip


class Gia:
    """worker giả: lần sinh đầu hỏng, lần sau ra tệp."""

    def __init__(self):
        self.submits, self.turns = 0, []

    def body_for(self, key, shots):
        return {"kind": "clip", "key": key}

    def rotate(self, on):
        self.turns.append(on)

    def genai(self, req):
        if req["op"] == "submit":
            self.submits += 1
            return {"view": {"id": "x", "state": "cho"}}
        if req["op"] == "status":
            return {"view": {"id": "x", "state": "loi" if self.submits == 1 else "xong"}}
        return {"b64": base64.b64encode(b"clip").decode()}


class ThuClip(unittest.TestCase):
    def test_hong_thi_lam_lai_den_khi_ra_tep(self):
        w = Gia()
        with tempfile.TemporaryDirectory() as d:
            path = thu_clip.film("fam-pepper_b2-c2", w, out=d, sleep=lambda s: None)
            self.assertEqual(path, os.path.join(d, "fam-pepper_b2-c2.mp4"))
            with open(path, "rb") as f:
                self.assertEqual(f.read(), b"clip")
        self.assertEqual(w.submits, 2)
        self.assertTrue(all(w.turns))

    def test_da_co_thi_khong_quay_lai(self):
        w = Gia()
        with tempfile.TemporaryDirectory() as d:
            open(os.path.join(d, "fam-pepper_b6-c2.mp4"), "wb").close()
            thu_clip.film("fam-pepper_b6-c2", w, out=d)
        self.assertEqual(w.submits, 0)


if __name__ == "__main__":
    unittest.main()
