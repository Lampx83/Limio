"""Luật chữ mới cho đề cương 6 cụm: python3 -m unittest test_newtext_rules"""
import unittest

from newtext_rules import idiom_problems, lesson_problems


def good():
    return {"register": "informal · noun phrase",
            "examples": ["She is a tough cookie and never gives up.", "You need to be a tough cookie to run that kitchen."],
            "tipKind": "tip", "tip": "Picture a biscuit that will not break, however hard you press it with your thumb.",
            "situation": "After losing her shop in a flood, Maria cleaned it herself and opened again the following month.",
            "sentence": "He is such a tough cookie that he burst into tears at the first complaint.", "isCorrect": False,
            "why": "Someone who cries at the first complaint is not strong or determined.",
            "gap": "tough ____", "gapAnswers": ["cookie"]}


class IdiomRulesTest(unittest.TestCase):
    def problems(self, **change):
        return idiom_problems("tough cookie", {**good(), **change})

    def test_a_complete_block_has_no_problems(self):
        self.assertEqual(self.problems(), [])

    def test_the_situation_must_not_give_the_idiom_away(self):
        self.assertTrue(self.problems(situation="Maria is tough and always keeps going after every flood in town."))

    def test_the_gap_needs_one_blank_and_a_word_of_the_idiom_without_apostrophe(self):
        self.assertTrue(self.problems(gap="tough cookie"))
        self.assertTrue(self.problems(gap="____ ____"))
        self.assertTrue(self.problems(gapAnswers=["biscuit"]))
        self.assertTrue(idiom_problems("one's cup of tea", {**good(), "gap": "____ cup of tea", "gapAnswers": ["one's"]}))

    def test_filling_the_gap_gives_back_the_idiom(self):
        self.assertTrue(idiom_problems("cut corners", {**good(), "examples": ["We cut corners.", "Never cut corners."], "sentence": "They cut corners on safety.", "gap": "cut ____ corners", "gapAnswers": ["corners"]}))
        self.assertTrue(self.problems(gap="tough ____s", gapAnswers=["cookie"]))

    def test_two_examples_that_really_use_the_idiom(self):
        self.assertTrue(self.problems(examples=["She is strong."]))
        self.assertTrue(self.problems(examples=["She is strong.", "He never gives up."]))

    def test_vietnamese_text_is_refused(self):
        self.assertTrue(self.problems(tip="Cách nhớ: một chiếc bánh quy cứng không bao giờ vỡ dù bạn bóp mạnh."))

    def test_a_missing_field_is_reported(self):
        broken = good()
        del broken["why"]
        self.assertTrue(idiom_problems("tough cookie", broken))


class LessonRulesTest(unittest.TestCase):
    def test_description_two_summary_points_and_a_speaking_task_with_a_sample(self):
        ok = {"description": "Six idioms for the moments when news travels faster than you would like it to.",
              "summary": ["Spread like wildfire and spill the tea both talk about news getting out.", "Lend an ear means to listen kindly."],
              "speak": "Tell about a time a rumour reached you before the truth did. What did you do?",
              "sample": "A rumour about our exam spread like wildfire, so I asked the teacher and kept my ears open."}
        self.assertEqual(lesson_problems(ok), [])
        self.assertTrue(lesson_problems({**ok, "summary": ["only one point here and nothing else"]}))
        self.assertTrue(lesson_problems({**ok, "speak": ""}))
        self.assertTrue(lesson_problems({**ok, "description": "Four idioms about news that travels fast around town."}))


if __name__ == "__main__":
    unittest.main()
