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
        self.assertIn("The only people available are these three", asked[0])
        self.assertIn('without "no", "not" or "without"', asked[0])

    def test_negated_parts_are_dropped_because_the_drawing_machine_draws_them_anyway(self):
        got = self.written("Two women stand outside a store, no shopping bags, one laughing. Neither holds anything. The sky is clear.")
        self.assertNotRegex(got, r"(?i)\b(no|not|without|nobody|never|nothing)\b")
        self.assertIn("Two women stand outside a store, one laughing.", got)
        self.assertIn("The sky is clear.", got)

    def test_a_scene_without_negation_is_left_word_for_word(self):
        self.assertEqual(self.written("A man sits on a bench, panting. His friend hands him water."),
                         "A man sits on a bench, panting. His friend hands him water.")


class Cast(unittest.TestCase):
    """Dặn «tả mỗi người một kiểu» thì Qwen vẫn viết «his friend»; mã đặt sẵn hai, ba người khác hẳn nhau (13/12)."""
    ITEM = {"name": "miss the point", "meaning": "to fail to understand what matters"}

    def test_qwen_gets_the_people_by_name_with_their_looks(self):
        asked = []
        v.write_scene(self.ITEM, "k", ask=lambda prompt: asked.append(prompt) or "{A} points at {B}.")
        for name, (full, _) in zip("ABC", v.cast_of("k")):
            self.assertIn(f"{{{name}}} = {full}", asked[0])

    def test_names_become_the_full_look_once_and_a_short_name_after_that(self):
        a, b, _ = v.cast_of("k")
        got = v.write_scene(self.ITEM, "k", ask=lambda prompt: "{A} points at a clock while {B} polishes it. {A} frowns at {B}.")
        self.assertEqual(got, v.REAL + f"{a[0][0].upper()}{a[0][1:]} points at a clock while {b[0]} polishes it. {a[1][0].upper()}{a[1][1:]} frowns at {b[1]}.")

    def test_a_scene_that_brings_in_an_unnamed_person_is_asked_again(self):
        answers = ["A man points at a clock while his friend polishes it.", "{A} points at a clock beside another woman.", "{A} points at a clock."]
        got = v.write_scene(self.ITEM, "k", ask=lambda prompt: answers.pop(0))
        self.assertEqual(answers, [])
        self.assertIn(v.cast_of("k")[0][0][1:], got)
        self.assertNotIn("friend", got)

    def test_after_three_tries_the_last_scene_is_drawn_so_the_work_never_stops(self):
        asked = []
        got = v.write_scene(self.ITEM, "k", ask=lambda prompt: asked.append(1) or "Two colleagues stand at a fork in a path.")
        self.assertEqual((len(asked), got), (3, v.REAL + "Two colleagues stand at a fork in a path."))

    def test_every_cast_is_three_different_adults_and_the_book_gets_several_casts(self):
        for cast in v.CASTS:
            self.assertEqual(len({full for full, _ in cast}), 3)
            self.assertEqual(len({short for _, short in cast}), 3)
            for full, short in cast:
                self.assertNotRegex(full + " " + short, r"(?i)\b(boy|girl|child|no|not|without)\b")
        self.assertGreaterEqual(len({v.cast_of(f"{n:04x}") for n in range(40)}), 5)


class Printed(unittest.TestCase):
    """Giấy, bản đồ, lịch, máy tính, điện thoại… vẽ ra là có chữ: lời dặn không đủ, 19/34 tranh bị loại vì chữ (13/12)."""
    ITEM = {"name": "in the red", "meaning": "owing money"}

    def test_a_scene_with_something_printed_is_asked_again_and_told_which_thing(self):
        asked, answers = [], ["{A} frowns at a calculator and a letter.", "{A} turns both empty pockets inside out."]
        got = v.write_scene(self.ITEM, "k", ask=lambda prompt: asked.append(prompt) or answers.pop(0))
        self.assertIn("pockets", got)
        self.assertIn("calculator, letter", asked[1])
        self.assertNotIn("calculator, letter", asked[0])

    def test_words_that_only_look_alike_are_left_alone(self):
        for scene in ("{A} watches {B} from the side.", "{A} carries a cardboard box.", "{A} listens closely."):
            asked = []
            v.write_scene(self.ITEM, "k", ask=lambda prompt: asked.append(1) or scene)
            self.assertEqual(len(asked), 1, scene)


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
