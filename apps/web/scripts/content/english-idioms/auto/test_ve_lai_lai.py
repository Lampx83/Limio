import os
import tempfile
import unittest

import ve_lai_lai as r

WANTED = [{"id": "aa", "book": 1, "i": "x", "m": "mx", "old": "/muc-aa.webp"}, {"id": "bb", "book": 2, "i": "y", "m": "my", "old": "/muc-bb.webp"}]


def state():
    return {k: {"sent_at": 1, "scene": "s", "image": k + ".webp", "image_id": "i", "ok": True, "attached": True, "tries": 2} for k in ("aa", "bb")}


class Reset(unittest.TestCase):
    def test_a_listed_picture_goes_back_to_the_queue_and_points_at_what_the_lesson_shows_now(self):
        with tempfile.TemporaryDirectory() as d:
            open(os.path.join(d, "aa.webp"), "w").close()
            wanted, st = [dict(w) for w in WANTED], state()
            done = r.reset(wanted, st, {"aa": "/dang-dung-aa.webp"}, "một người bị vẽ thành hai", d)
            self.assertEqual(done, ["aa"])
            self.assertEqual(wanted[0]["old"], "/dang-dung-aa.webp")
            self.assertEqual(st["aa"], {"why": ["một người bị vẽ thành hai"]})
            self.assertEqual(sorted(os.listdir(d)), ["aa.truoc-ve-lai.webp"])          # đổi tên, không xoá
            self.assertEqual((wanted[1], st["bb"]), (WANTED[1], state()["bb"]))        # tranh không nêu giữ nguyên

    def test_running_twice_does_not_reset_a_picture_already_waiting(self):
        with tempfile.TemporaryDirectory() as d:
            open(os.path.join(d, "aa.webp"), "w").close()
            wanted, st = [dict(w) for w in WANTED], state()
            r.reset(wanted, st, {"aa": "/dang-dung-aa.webp"}, "w", d)
            st["aa"].update(image_id="moi", scene="canh moi")
            self.assertEqual(r.reset(wanted, st, {"aa": "/dang-dung-aa.webp"}, "w", d), [])
            self.assertEqual(st["aa"]["image_id"], "moi")


if __name__ == "__main__":
    unittest.main()
