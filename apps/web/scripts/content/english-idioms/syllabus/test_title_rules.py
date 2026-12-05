"""Luật tên bài: python3 -m unittest test_title_rules"""
import unittest

from title_rules import apply_fixes, title_case, title_ok


class TitleRulesTest(unittest.TestCase):
    def test_a_short_scene_like_title_is_accepted(self):
        self.assertTrue(title_ok("When Tempers Run Hot", []))

    def test_filler_words_numbers_and_wrong_lengths_are_refused(self):
        for bad in ("Money Idioms for Spending", "Arguing 102", "Mastering Strong Feelings", "Managing Worry and Fear",
                    "Fixing Mistakes and Solving Problems", "Body", "A very long title that keeps going on and on"):
            self.assertFalse(title_ok(bad, []), bad)

    def test_a_title_too_close_to_an_earlier_one_is_refused(self):
        self.assertFalse(title_ok("Money Talks and Savings", ["Savings and Money Talks"]))
        self.assertTrue(title_ok("Counting Every Last Coin", ["Savings and Money Talks"]))

    def test_the_same_opening_word_is_used_at_most_three_times(self):
        used = ["When Tempers Run Hot", "When Luck Turns", "When Plans Collapse"]
        self.assertFalse(title_ok("When Friends Fall Out", used))

    def test_banned_topic_names_of_the_old_course_are_refused(self):
        self.assertFalse(title_ok("Truths and Lies", [], banned=["Truths and Lies"]))

    def test_a_list_of_things_with_commas_is_refused(self):
        self.assertFalse(title_ok("Wolf, Cheek and Tango", []))

    def test_a_word_is_not_repeated_inside_a_title(self):
        self.assertFalse(title_ok("Coffee Before More Coffee", []))

    def test_one_picture_word_does_not_return_in_more_than_three_titles(self):
        used = ["A Storm Before Dinner", "Waiting Out Storms", "Friends in the Storm"]
        self.assertFalse(title_ok("Quiet After a Storm", used))
        self.assertTrue(title_ok("Quiet After a Quarrel", used))

    def test_a_title_stitched_together_from_the_idioms_themselves_is_refused(self):
        idioms = ["stir the pot", "add fuel to the fire", "couch potato"]
        self.assertFalse(title_ok("Stirring the Pot by the Fire", [], idioms=idioms))
        self.assertTrue(title_ok("When a Quarrel Grows", [], idioms=idioms))
        self.assertTrue(title_ok("Trouble Around the Fire", [], idioms=idioms))

    def test_titles_are_written_in_one_casing(self):
        self.assertEqual(title_case("When gossip spreads fast"), "When Gossip Spreads Fast")
        self.assertEqual(title_case("Anger And Tears In Public"), "Anger and Tears in Public")
        self.assertEqual(title_case("Should we or shouldn't we"), "Should We or Shouldn't We")
        self.assertEqual(title_case("who to turn to"), "Who to Turn To")


class FixesTest(unittest.TestCase):
    LESSONS = [{"n": 1, "title": "Money Talks"}, {"n": 2, "title": "Gossip Teasing and Tolerance"}]

    def test_hand_written_titles_replace_the_awkward_ones(self):
        out = apply_fixes(self.LESSONS, {"2": "Gossip and Gentle Teasing"})
        self.assertEqual([l["title"] for l in out], ["Money Talks", "Gossip and Gentle Teasing"])
        self.assertEqual(self.LESSONS[1]["title"], "Gossip Teasing and Tolerance")

    def test_a_fix_that_repeats_another_title_or_names_no_lesson_is_an_error(self):
        with self.assertRaisesRegex(ValueError, "Money Talks"):
            apply_fixes(self.LESSONS, {"2": "Money Talks"})
        with self.assertRaisesRegex(ValueError, "9"):
            apply_fixes(self.LESSONS, {"9": "Nowhere"})


if __name__ == "__main__":
    unittest.main()
