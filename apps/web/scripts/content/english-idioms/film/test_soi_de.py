import unittest

import soi_de

TAGS = {"A": "the reporter in a navy trench coat", "B": "the woman in a coral cardigan"}
BODY = ("on the field, the reporter in a navy trench coat points to a coach on the sideline and the woman in a coral cardigan "
        "stands close by while the woman smiles")


class Others(unittest.TestCase):
    def test_a_person_outside_the_cast_is_kept(self):
        self.assertEqual(soi_de.others(BODY, TAGS, {"others": ["a coach"]}), ["a coach"])

    def test_words_the_scene_does_not_say_are_dropped(self):
        self.assertEqual(soi_de.others(BODY, TAGS, {"others": ["two other characters"]}), [])

    def test_a_cast_member_or_a_short_reference_to_one_is_dropped(self):
        self.assertEqual(soi_de.others(BODY, TAGS, {"others": ["the woman in a coral cardigan", "the woman", "The reporter"]}), [])

    def test_a_broken_answer_names_nobody(self):
        for answer in (None, "x", {}, {"others": "a coach"}, {"others": [3]}):
            self.assertEqual(soi_de.others(BODY, TAGS, answer), [], answer)

    def test_animals_and_things_qwen_lists_are_not_persons(self):
        # lượt soi 15/12: Qwen kê cả chó, quả bóng, cái áo, cái bóng
        phrases = ["a shy dog", "another parrot", "big bear", "a group of seagulls", "a group of playing dogs", "a group of balls",
                   "group of soft balls", "a small white shirt", "shadow", "an invisible third force"]
        for phrase in phrases:
            self.assertEqual(soi_de.others(f"on the field, {phrase} appears", TAGS, {"others": [phrase]}), [], phrase)

    def test_groups_of_people_are_still_persons(self):
        for phrase in ["a long line of walkers", "a large group of faces", "watching group", "helpers", "three other characters"]:
            self.assertEqual(soi_de.others(f"on the field, {phrase} appears", TAGS, {"others": [phrase]}), [phrase], phrase)

    def test_the_question_lists_the_cast_and_the_scene(self):
        q = soi_de.question(BODY, TAGS)
        for text in (TAGS["A"], TAGS["B"], "a coach on the sideline", '"others"'):
            self.assertIn(text, q)


if __name__ == "__main__":
    unittest.main()
