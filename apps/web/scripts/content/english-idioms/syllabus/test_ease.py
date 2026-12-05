"""Chấm độ dễ của từng cụm: python3 -m unittest test_ease"""
import unittest

from ease_rules import combine, graded, valid

BATCH = [{"id": "a"}, {"id": "b"}]


class ValidTest(unittest.TestCase):
    def test_keeps_only_rows_with_both_scores_in_range(self):
        rows = [{"id": "a", "common": 9, "clear": 6}, {"id": "b", "common": 11, "clear": 6}, {"id": "lạ", "common": 5, "clear": 5}]
        self.assertEqual(valid(rows, BATCH), {"a": [9, 6]})

    def test_refuses_booleans_text_and_missing_scores(self):
        rows = [{"id": "a", "common": True, "clear": 6}, {"id": "b", "common": "8", "clear": 6}, "rác"]
        self.assertEqual(valid(rows, BATCH), {})


class CombineTest(unittest.TestCase):
    def test_averages_the_passes_and_weighs_common_use_over_clarity(self):
        passes = [{"a": [10, 4], "b": [2, 10]}, {"a": [8, 6], "b": [4, 8]}]
        out = combine(passes, ["a", "b"])
        self.assertEqual(out["a"], {"common": 9.0, "clear": 5.0, "ease": 7.8})
        self.assertEqual(out["b"], {"common": 3.0, "clear": 9.0, "ease": 4.8})

    def test_an_idiom_missing_from_every_pass_is_an_error(self):
        with self.assertRaisesRegex(ValueError, "b"):
            combine([{"a": [5, 5]}], ["a", "b"])


class GradedTest(unittest.TestCase):
    def test_joins_labels_and_scores_and_pushes_nearly_literal_phrases_later(self):
        pool = [{"id": "a", "i": "set the table"}, {"id": "b", "i": "break the ice"}]
        out = graded(pool, {"a": {"family": "work", "level": 1}, "b": {"family": "talking", "level": 1}}, {"a": {"ease": 8.5}, "b": {"ease": 8.5}})
        self.assertEqual([(i["family"], i["ease"]) for i in out], [("work", 7.0), ("talking", 8.5)])


if __name__ == "__main__":
    unittest.main()
