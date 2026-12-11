import os
import tempfile
import unittest

import ve_tranh as v

GOOD = {"writing": False, "unsuitable": False, "broken": False, "unreal": False, "shows_meaning": True}


class Judge(unittest.TestCase):
    def test_a_good_picture_has_nothing_to_complain_about(self):
        self.assertEqual(v.failures(GOOD), [])

    def test_each_fault_is_named_and_a_missing_answer_counts_as_a_fault(self):
        self.assertEqual(v.failures({**GOOD, "unsuitable": True}), ["không hợp trẻ em"])
        self.assertEqual(v.failures({**GOOD, "shows_meaning": False}), ["không ra nghĩa"])
        self.assertEqual(len(v.failures({})), 5)


class Plans(unittest.TestCase):
    def test_only_checked_pictures_and_finished_audio_are_attached(self):
        wanted = [{"lessonId": "L", "n": 1, "name": "a", "picture": True, "audio": False},
                  {"lessonId": "L", "n": 2, "name": "b", "picture": True, "audio": False},
                  {"lessonId": "M", "n": 3, "name": "c", "picture": False, "audio": True}]
        with tempfile.TemporaryDirectory() as d:
            for name in ("L-1.webp", "L-2.webp", "M-3.mp4"):
                open(os.path.join(d, name), "w").close()
            got = v.plans(wanted, {"L-1": {"ok": True}, "L-2": {}}, d)
        self.assertEqual(got, {"L": [{"n": 1, "image": "L-1.webp", "alt": "a"}], "M": [{"n": 3, "audio": "M-3.mp4"}]})


class MayDraw(unittest.TestCase):
    """Hỏng nhiều lần thì nghỉ rồi vẽ tiếp, không bỏ."""

    def test_con_luot_thi_ve(self):
        self.assertTrue(v.may_draw({"tries": v.TRIES - 1}, 1000))

    def test_het_luot_thi_nghi_roi_duoc_luot_moi(self):
        s = {"tries": v.TRIES, "rested_at": 1000}
        self.assertFalse(v.may_draw(s, 1001))
        self.assertTrue(v.may_draw(s, 1000 + v.LATER))
        self.assertEqual((s["tries"], s["rounds"]), (0, 1))


if __name__ == "__main__":
    unittest.main()
