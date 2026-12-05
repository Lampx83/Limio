"""python3 -m unittest test_glossary"""
import unittest

from course import units
from glossary import glossary

DATA = {"2": {"lesson": {"idioms": [
    {"i": "fifth wheel", "v": "người thừa, kẻ ngoài cuộc", "m": "an unnecessary extra person."},
    {"i": "bookworm", "v": "mọt sách", "m": "someone who loves reading"},
    {"i": "nerd", "v": "dân mê chữ", "m": "a quiet nerd"},
    {"i": "kick off", "v": "bắt đầu", "m": "to start"},
    {"i": "get going", "v": "bắt đầu", "m": "to leave"},
]}}}


class GlossaryTest(unittest.TestCase):
    def test_vietnamese_meaning_maps_to_the_english_definition(self):
        g = glossary(DATA)
        self.assertEqual(g["người thừa, kẻ ngoài cuộc"], "an unnecessary extra person")
        self.assertEqual(g["Đáp án: “fifth wheel” — người thừa, kẻ ngoài cuộc."], "Answer: “fifth wheel” — an unnecessary extra person.")
        self.assertEqual(g["Dạng đầy đủ: “bookworm” — mọt sách."], "Full form: “bookworm” — someone who loves reading.")

    def test_ambiguous_meaning_and_self_revealing_definition_are_left_to_the_translator(self):
        g = glossary(DATA)
        self.assertNotIn("bắt đầu", g)
        self.assertNotIn("dân mê chữ", g)

    def test_two_meanings_sharing_one_definition_stay_distinct(self):
        data = {"1": {"lesson": {"idioms": [{"i": "scared stiff", "v": "sợ cứng người", "m": "extremely frightened"},
                                            {"i": "scared to death", "v": "sợ chết khiếp", "m": "extremely frightened"}]}}}
        self.assertEqual(glossary(data), {})

    def test_matching_answer_that_repeats_its_own_idiom_blocks_the_unit(self):
        option = lambda i, label, side: {"id": i, "label": label, "misconceptionId": None, "extra": {"side": side, "pairKey": "p1"}}
        dump = {"course": {"id": "c", "title": "T", "description": "D"}, "modules": [], "misconceptions": [], "lessons": [],
                "quizzes": [{"id": "z", "lessonId": None, "isHidden": False, "title": "Q", "description": None, "questions": [
                    {"id": "q1", "type": "matching", "prompt": "Match", "explanation": None, "learningObjective": None,
                     "options": [option("a", "once in a blue moon", "left"), option("b", "hiếm khi", "right")]}]}]}
        unit = units(dump, {"hiếm khi": "rarely, once in a blue moon"})[0]
        self.assertFalse(unit["ready"])
        self.assertIn("lộ đáp án", unit["problem"])


if __name__ == "__main__":
    unittest.main()
