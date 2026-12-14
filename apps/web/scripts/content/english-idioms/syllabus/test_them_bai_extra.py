"""Manifest cho Book 36 «Extra»: python3 -m unittest test_them_bai_extra"""
import json
import unittest
from pathlib import Path

from them_bai_extra import extra_module

HERE = Path(__file__).resolve().parent


def real(name):
    return json.loads((HERE / name).read_text())


class BookThirtySix(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.module = extra_module(real("book36.json"), real("newtext.json"), real("third.json"), earlier=[])

    def test_two_lessons_and_a_review_and_no_mastery_test(self):
        self.assertEqual(self.module["title"], "Book 36: Extra")
        self.assertEqual([l["title"] for l in self.module["lessons"]],
                         ["Lesson 176 · Choices and Standoffs", "Lesson 177 · Body and Mind", "Book 36 review"])

    def test_the_nine_idioms_are_all_there_with_three_examples(self):
        names = [i["i"] for l in real("book36.json")["lessons"] for i in l["idioms"]]
        cards = [c for l in self.module["lessons"][:2] for c in l["contents"] if isinstance(c, dict)]
        self.assertEqual([x["term"] for c in cards for x in c["payload"]["items"]], names)
        third = real("third.json")
        body = json.dumps(self.module, ensure_ascii=False)
        for k in range(1, 10):
            self.assertIn(third[f"b36-{k}"].split()[0], body)

    def test_question_codes_are_new_and_unique(self):
        keys = [q["key"] for l in self.module["lessons"] for q in l["quiz"]["questions"]]
        self.assertEqual(len(keys), len(set(keys)))
        self.assertTrue(all(k.startswith(("e176", "e177", "er36")) for k in keys), [k for k in keys if not k.startswith("e")][:3])


if __name__ == "__main__":
    unittest.main()
