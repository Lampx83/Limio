import os
import tempfile
import unittest

import ve_tranh as v

GOOD = {"writing": False, "unsuitable": False, "broken": False, "unreal": False, "twin": False, "shows_meaning": True}


class Judge(unittest.TestCase):
    def test_a_good_picture_has_nothing_to_complain_about(self):
        self.assertEqual(v.failures(GOOD), [])

    def test_each_fault_is_named_and_a_missing_answer_counts_as_a_fault(self):
        self.assertEqual(v.failures({**GOOD, "unsuitable": True}), ["không hợp trẻ em"])
        self.assertEqual(v.failures({**GOOD, "shows_meaning": False}), ["không ra nghĩa"])
        self.assertEqual(len(v.failures({})), 6)

    def test_one_person_drawn_as_two_is_rejected(self):
        self.assertEqual(v.failures({**GOOD, "twin": True}), ["một người bị vẽ thành hai"])
        self.assertIn('"twin"', v.JUDGE)


class Scene(unittest.TestCase):
    ITEM = {"name": "catch your breath", "meaning": "to rest after effort"}

    def written(self, answer):
        return v.write_scene(self.ITEM, "k", ask=lambda prompt: answer)[len(v.REAL):]

    def test_qwen_is_told_to_tell_the_people_apart_and_to_say_only_what_is_there(self):
        asked = []
        v.write_scene(self.ITEM, "k", ask=lambda prompt: asked.append(prompt) or "A man rests.")
        self.assertIn("clearly a different person", asked[0])
        self.assertIn('without "no", "not" or "without"', asked[0])

    def test_negated_parts_are_dropped_because_the_drawing_machine_draws_them_anyway(self):
        got = self.written("Two women stand outside a store, no shopping bags, one laughing. Neither holds anything. The sky is clear.")
        self.assertNotRegex(got, r"(?i)\b(no|not|without|nobody|never|nothing)\b")
        self.assertIn("Two women stand outside a store, one laughing.", got)
        self.assertIn("The sky is clear.", got)

    def test_a_scene_without_negation_is_left_word_for_word(self):
        self.assertEqual(self.written("A man sits on a bench, panting. His friend hands him water."),
                         "A man sits on a bench, panting. His friend hands him water.")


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
