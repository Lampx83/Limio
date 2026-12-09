import os, sys, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vi_soat


class SoatClip(unittest.TestCase):
    def setUp(self):
        vi_soat._jpeg = lambda path, at=None: str(at).encode()

    def test_overlaid_subtitle_fails(self):
        vi_soat.look = lambda jpeg: {"subtitle": jpeg == b"4.5", "signs": False}
        self.assertEqual(vi_soat.problems_of("v01-c1", "x.mp4"), ["có chữ vẽ vào hình"])

    def test_text_on_signs_is_not_a_subtitle(self):
        vi_soat.look = lambda jpeg: {"subtitle": False, "signs": True}
        self.assertEqual(vi_soat.problems_of("v01-c1", "x.mp4"), [])

    def test_unreadable_answer_is_not_a_pass(self):
        vi_soat.look = lambda jpeg: {}
        with self.assertRaises(RuntimeError): vi_soat.problems_of("v01-c1", "x.mp4")

    def test_four_arms_fail_in_clip(self):
        vi_soat.look = lambda jpeg: {"subtitle": False, "extra_limbs": jpeg == b"7"}
        self.assertEqual(vi_soat.problems_of("v01-c2", "x.mp4"), ["thừa tay chân"])

    def test_frame_is_looked_at_once(self):
        seen = []
        vi_soat.look = lambda jpeg: seen.append(jpeg) or {"subtitle": True, "extra_limbs": True}
        self.assertEqual(vi_soat.problems_of("v01-k1", "x.png"), ["có chữ vẽ vào hình", "thừa tay chân"])
        self.assertEqual(seen, [b"None"])

    def test_same_person_drawn_twice_fails(self):
        # v02-k4 (07/12): cảnh chỉ có Bống mà máy vẽ hai Bống
        vi_soat.look = lambda jpeg: {"subtitle": False, "people": 2, "duplicate": True}
        self.assertEqual(vi_soat.problems_of("v02-k4", "x.png", expect=(1, 0)), ["một người vẽ hai lần", "sai số người (2, cần 1)"])

    def test_people_and_dog_count_must_match_the_scene(self):
        vi_soat.look = lambda jpeg: {"subtitle": False, "people": 2, "dogs": 0}
        self.assertEqual(vi_soat.problems_of("v06-k1", "x.png", expect=(2, 1)), ["sai số chó (0, cần 1)"])
        vi_soat.look = lambda jpeg: {"subtitle": False, "people": 2, "dogs": 1}
        self.assertEqual(vi_soat.problems_of("v06-k1", "x.png", expect=(2, 1)), [])

    def test_crowd_scene_still_catches_a_clone_but_not_the_count(self):
        vi_soat.look = lambda jpeg: {"subtitle": False, "people": 9, "dogs": 0, "duplicate": False}
        self.assertEqual(vi_soat.problems_of("v17-k1", "x.png", expect=(None, 0)), [])
        vi_soat.look = lambda jpeg: {"subtitle": False, "people": 9, "dogs": 0, "duplicate": True}
        self.assertEqual(vi_soat.problems_of("v17-k1", "x.png", expect=(None, 0)), ["một người vẽ hai lần"])

    def test_without_expectation_counts_are_not_judged(self):
        vi_soat.look = lambda jpeg: {"subtitle": False, "people": 5}
        self.assertEqual(vi_soat.problems_of("v02-k4", "x.png"), [])

    def test_parse_reads_json_inside_chatter(self):
        self.assertEqual(vi_soat.parse('ok {"subtitle": true} done'), {"subtitle": True})


class ClipPrompt(unittest.TestCase):
    def test_clip_prompt_asks_for_no_text_and_keeps_line_unquoted(self):
        import tempfile
        os.environ["FILM_OUT"] = tempfile.mkdtemp()
        import vi_film
        vi_film.b64 = lambda path: path
        p = vi_film.body_for("v01-c1")["prompt"]
        self.assertIn("no subtitles", p)
        self.assertNotIn('"', p)
        self.assertIn("exactly two arms", p)

    def test_every_prompt_fits_the_genai_limit(self):
        import vi_film
        vi_film.b64 = lambda path: path
        for n in vi_film.FILMS:
            for i in range(1, 5):
                for part in "kc":
                    key = f"v{int(n):02d}-{part}{i}"
                    self.assertLessEqual(len(vi_film.body_for(key)["prompt"]), vi_film.MAX_PROMPT, key)

    # 08/12: máy fast vẽ một nhân vật 2–3 lần; cảnh ngoài ngõ bị ép vào bếp nên người vừa trong bếp vừa ngoài cửa sổ
    def test_outdoor_scene_is_not_forced_into_the_kitchen(self):
        import vi_film
        vi_film.b64 = lambda path: path
        p = vi_film.body_for("v14-k1")["prompt"]           # moonlit alley
        self.assertIn("alley", p)
        self.assertNotIn("kitchen", p)
        self.assertIn("kitchen", vi_film.body_for("v02-k4")["prompt"])

    def test_solo_scene_says_nobody_else(self):
        import vi_film
        vi_film.b64 = lambda path: path
        p = vi_film.body_for("v02-k4")["prompt"]
        self.assertIn("appears only once", p)
        self.assertIn("nobody else", p)

    def test_solo_scene_is_framed_as_a_close_up_of_one_person(self):
        # 08/12: v02-k4 (một Bống) ra ba Bống cả ở fast lẫn medium; khung cận một người không còn chỗ cho bản sao
        import vi_film
        vi_film.b64 = lambda path: path
        self.assertIn("close-up of one single", vi_film.body_for("v02-k4")["prompt"])
        self.assertNotIn("close-up", vi_film.body_for("v02-k1")["prompt"])
        self.assertNotIn("close-up", vi_film.body_for("v17-k4")["prompt"])       # «cả bàn cười»: không cận một người

    def test_unnamed_extra_person_in_the_script_is_allowed(self):
        # 08/12: v20-k4 «the stall seller smiles», v23-k1 «a small boy sits…»: người không tên trong kịch bản là đúng, không phải thừa
        import vi_film
        vi_film.b64 = lambda path: path
        p = vi_film.body_for("v20-k4")["prompt"]
        self.assertNotIn("nobody else", p)
        self.assertNotIn("close-up", p)
        self.assertNotIn("kitchen", p)                     # quầy hàng ở chợ, không phải trong bếp
        self.assertIsNone(vi_film.expect_of("v20-k4")[0])
        self.assertIsNone(vi_film.expect_of("v23-k1")[0])

    def test_crowd_scene_is_not_counted_nor_emptied(self):
        import vi_film
        vi_film.b64 = lambda path: path
        self.assertNotIn("nobody else", vi_film.body_for("v17-k1")["prompt"])     # nine cartoon family and neighbours
        self.assertIsNone(vi_film.expect_of("v17-k1")[0])
        self.assertEqual(vi_film.expect_of("v02-k4"), (1, 0))

    def test_lying_character_is_drawn_once_lying_down(self):
        import vi_film
        vi_film.b64 = lambda path: path
        self.assertIn("lying down", vi_film.body_for("v05-k2")["prompt"])        # young man still lying in the hammock

    def test_retry_negative_blocks_clones_and_fits(self):
        import vi_film
        self.assertIn("twins", vi_film.neg_for("v02-k4"))
        self.assertNotIn("extra people", vi_film.neg_for("v17-k1"))
        for n in vi_film.FILMS:
            for i in range(1, 5): self.assertLessEqual(len(vi_film.neg_for(f"v{int(n):02d}-k{i}")), 500)

    def test_negative_has_extra_limbs_and_fits(self):
        import vi_film
        self.assertIn("extra arms", vi_film.NEG)
        self.assertLessEqual(len(vi_film.NEG), 500)


if __name__ == "__main__":
    unittest.main()
