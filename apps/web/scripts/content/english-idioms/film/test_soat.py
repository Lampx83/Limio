"""Chạy: python3 -m unittest test_soat (trong thư mục film). Soát khung, clip và quyết định sinh lại; không gọi mạng."""
import os
import unittest

import soat
from lessons import FRAMES, LESSON_FILMS


def seen(people, animals=0, numbers=(), text=False):
    return {"people": people, "animals": animals, "numbers": list(numbers), "text": text}


class DigitPromptTest(unittest.TestCase):
    def test_digit_frames_write_each_digit_as_a_numeral_and_forbid_others(self):
        # 05/12: «shaped like the number eight» ra số 3, «numbers six and seven» ra 5, 6, 2, 7
        for key, want in soat.EXPECT.items():
            if want["digits"] is None: continue
            film, part = key.rsplit("-", 1)
            img = LESSON_FILMS[film]["shots"][FRAMES.index(part)]["img"]
            for d in want["digits"]:
                self.assertRegex(img, rf"\bdigit {d}\b", key)
            self.assertIn("no other numbers", img, key)


class JudgeTest(unittest.TestCase):
    def test_frame_matching_its_script_passes(self):
        self.assertEqual(soat.judge(soat.EXPECT["bai002a-P"], seen(2, 1)), [])

    def test_an_extra_person_fails(self):
        self.assertTrue(soat.judge(soat.EXPECT["bai002a-P"], seen(3, 1)))

    def test_wrong_number_sculpture_fails(self):
        self.assertTrue(soat.judge(soat.EXPECT["bai002b-den"], seen(2, numbers=[3])))
        self.assertEqual(soat.judge(soat.EXPECT["bai002b-den"], seen(2, numbers=["8"])), [])

    def test_sixes_and_sevens_reject_an_eight(self):
        self.assertTrue(soat.judge(soat.EXPECT["bai002d-den"], seen(1, numbers=[6, 6, 8, 7])))
        self.assertEqual(soat.judge(soat.EXPECT["bai002d-den"], seen(1, numbers=[6, 7, 6])), [])

    def test_drawn_caption_fails(self):
        self.assertTrue(soat.judge(soat.EXPECT["bai002c-T"], seen(2, text=True)))

    def test_allowed_range(self):
        self.assertEqual(soat.judge(soat.EXPECT["bai002b-T"], seen(3)), [])

    def test_unreadable_answer_is_a_failure_not_a_pass(self):
        self.assertTrue(soat.judge(soat.EXPECT["bai002c-T"], {}))

    def test_answer_wrapped_in_a_code_fence(self):
        self.assertEqual(soat.parse('```json\n{"people": 2}\n```'), {"people": 2})

    def test_every_frame_of_lessons_2_and_3_has_an_expected_cast(self):
        keys = {f"{film}-{part}" for film in LESSON_FILMS if film[:6] in ("bai002", "bai003") for part in FRAMES}
        self.assertEqual(keys - set(soat.EXPECT), set())


class ClipTest(unittest.TestCase):
    """05/12: LTX vẽ phụ đề sai chính tả ở dải đáy của nhiều clip, nhưng khuôn video cắt dải đó đi nên không được tính là hỏng."""

    def test_captions_are_looked_for_only_in_the_part_of_the_clip_the_film_shows(self):
        seen_crops = []
        kept = soat._jpeg, soat.look, soat.listen
        soat._jpeg = lambda path, at=None, crop=False: seen_crops.append(crop) or b""
        soat.look = lambda jpeg: {"text": False}
        soat.listen = lambda key: {"ok": True, "heard": ""}
        try:
            self.assertEqual(soat.inspect("bai002a-c1", "x.mp4"), [])
        finally:
            soat._jpeg, soat.look, soat.listen = kept
        self.assertEqual(seen_crops, [True, True, True])

    def test_crop_is_the_one_the_film_template_uses(self):
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "templates", "phim.py")
        if not os.path.exists(path): self.skipTest("khuôn nằm ở thư mục khác trên máy dựng")
        with open(path, encoding="utf-8") as f: self.assertIn(soat.CROP.replace("scale=1920:-2,", ""), f.read())


class VerdictTest(unittest.TestCase):
    def test_bad_frame_gets_a_new_seed_and_drags_along_what_was_made_from_it(self):
        state, seeds = {}, {}
        have = {"bai002a-F", "bai002a-T", "bai002a-c2", "bai002a-c3"}
        soat.record(state, seeds, "bai002a-F", "m1", ["thừa người"], have)
        self.assertEqual(seeds["bai002a-F"], 21)
        # clip của F, khung T dựng theo F, và clip của T
        self.assertEqual({k for k in seeds if k != "bai002a-F"}, {"bai002a-c2", "bai002a-T", "bai002a-c3"})

    def test_gives_up_after_three_new_seeds(self):
        state, seeds = {}, {}
        for n in range(3):
            soat.record(state, seeds, "bai002c-P", f"m{n}", ["x"], set())
        self.assertEqual(seeds["bai002c-P"], 41)
        self.assertFalse(state["bai002c-P"].get("review"))
        soat.record(state, seeds, "bai002c-P", "m3", ["x"], set())
        self.assertEqual(seeds["bai002c-P"], 41)
        self.assertTrue(state["bai002c-P"]["review"])

    def test_clip_waits_until_its_frame_has_passed(self):
        state, md5 = {}, {"bai002a-F": "m1"}
        self.assertEqual(soat.gate("bai002a-c2", state, md5.get), "bai002a-F")
        soat.record(state, {}, "bai002a-F", "m1", [], set())
        self.assertIsNone(soat.gate("bai002a-c2", state, md5.get))
        md5["bai002a-F"] = "m2"                       # khung vẽ lại thì phải soát lại
        self.assertEqual(soat.gate("bai002a-c2", state, md5.get), "bai002a-F")

    def test_frame_built_on_another_frame_waits_for_it(self):
        self.assertEqual(soat.gate("bai002a-T", {}, {}.get), "bai002a-F")

    def test_lesson_1_is_not_held_back(self):
        self.assertIsNone(soat.gate("bai001a-c1", {}, {}.get))

    def test_stale_when_missing_or_made_with_another_seed(self):
        self.assertTrue(soat.stale("k", {}, {}))
        self.assertFalse(soat.stale("k", {"k": {"file": "f"}}, {}))
        self.assertTrue(soat.stale("k", {"k": {"file": "f"}}, {"k": 21}))
        self.assertFalse(soat.stale("k", {"k": {"file": "f", "seed": 21}}, {"k": 21}))

    def test_blocked_clips_go_behind_everything_that_can_run(self):
        todo = ["bai002a-c1", "bai002a-c2", "bai002a-F", "bai003a-den"]
        state = {"bai002a-den": {"md5": "m", "ok": True}}
        self.assertEqual(soat.order(todo, state, {"bai002a-den": "m"}.get), ["bai002a-c1", "bai002a-F", "bai003a-den", "bai002a-c2"])

    def test_lesson_ready_only_when_all_sixteen_pieces_passed(self):
        keys = [f"bai002{f}-{p}" for f in "abcd" for p in ("den", "F", "T", "P", "c1", "c2", "c3", "c4")]
        state = {k: {"md5": "m", "ok": True} for k in keys}
        self.assertTrue(soat.ready(2, state, lambda k: "m"))
        state["bai002c-c4"]["ok"] = False
        self.assertFalse(soat.ready(2, state, lambda k: "m"))


if __name__ == "__main__":
    unittest.main()
