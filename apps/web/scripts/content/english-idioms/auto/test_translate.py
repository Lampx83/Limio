"""Chạy: python3 -m unittest test_translate (trong thư mục auto). Máy dịch giả, không gọi mạng."""
import json
import unittest

from translate_auto import translate_batch


class Batch(unittest.TestCase):
    def test_good_answers_are_kept_and_bad_ones_are_asked_again_with_the_reason(self):
        calls = []

        def ask(prompt):
            calls.append(prompt)
            if len(calls) == 1:
                return json.dumps({"1": "Saving face", "2": "Vẫn tiếng Việt"})
            return json.dumps({"1": "Barely getting by"})

        done, failed = translate_batch(["Giữ thể diện", "Sống chật vật"], ask)
        self.assertEqual(done, {"Giữ thể diện": "Saving face", "Sống chật vật": "Barely getting by"})
        self.assertEqual(failed, {})
        self.assertIn("còn chữ tiếng Việt", calls[1])

    def test_a_string_that_never_passes_is_reported_and_not_stored(self):
        done, failed = translate_batch(["Câu <x1>một</x1>"], lambda p: json.dumps({"1": "no tags"}), rounds=3)
        self.assertEqual(done, {})
        self.assertIn("thẻ", failed["Câu <x1>một</x1>"])

    def test_unreadable_replies_do_not_crash(self):
        done, failed = translate_batch(["Một"], lambda p: "xin lỗi", rounds=2)
        self.assertEqual((done, list(failed)), ({}, ["Một"]))


if __name__ == "__main__":
    unittest.main()
