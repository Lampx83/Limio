"""Theo bản tiếng Anh bài 1 đã được duyệt (en/text_en.py): không còn dòng tiếng Việt, không dịch lại câu ví dụ.
python3 -m unittest test_style"""
import unittest

from segments import apply_field, apply_html, valid
from translate_auto import keep


class StyleTest(unittest.TestCase):
    def test_example_sentence_drops_its_vietnamese_translation_without_the_translator(self):
        out, missing = apply_html("<li>I felt like a fifth wheel at the table. — <em>Tôi thấy mình như người thừa.</em></li>", {})
        self.assertEqual((out, missing), ("<li>I felt like a fifth wheel at the table.</li>", []))

    def test_example_ending_in_a_quotation(self):
        out, _ = apply_html("<li>They sighed, &quot;Home sweet home!&quot; — <em>Họ thở dài.</em></li>", {})
        self.assertEqual(out, "<li>They sighed, &quot;Home sweet home!&quot;</li>")

    def test_idiom_followed_by_its_meaning_is_still_translated(self):
        _, missing = apply_html("<li>fifth wheel — <em>người thừa</em></li>", {})
        self.assertEqual(len(missing), 1)

    def test_meaning_line_becomes_register_and_only_labels_need_translating(self):
        html = "<p><strong>Tiếng Việt:</strong> người thừa  ·  <em>thân mật · danh từ</em></p>"
        self.assertEqual(apply_html(html, {})[1], ["thân mật · danh từ"])
        out, missing = apply_html(html, {"thân mật · danh từ": "informal · noun"})
        self.assertEqual((out, missing), ("<p><strong>Register:</strong> <em>informal · noun</em></p>", []))

    def test_quiz_answer_uses_the_english_definition_already_there(self):
        out, missing = apply_field("Đáp án: “fifth wheel” — người thừa. (an unnecessary extra person; someone left out.)", {})
        self.assertEqual((out, missing), ("Answer: “fifth wheel” — an unnecessary extra person; someone left out.", []))

    def test_full_form_with_definition(self):
        out, _ = apply_field("Dạng đầy đủ: “copycat” — người hay bắt chước. (someone who copies others.)", {})
        self.assertEqual(out, "Full form: “copycat” — someone who copies others.")

    def test_meaning_column_header(self):
        self.assertEqual(apply_html("<th>Nghĩa tiếng Việt</th>", {})[0], "<th>Meaning</th>")

    def test_translation_must_not_talk_about_vietnamese(self):
        self.assertIn("quốc tế", valid("Hãy viết 2 câu tiếng Việt.", "Write two sentences in Vietnamese."))
        self.assertEqual(valid("Hãy viết 2 câu tiếng Việt.", "Write two sentences in English."), "")
        self.assertEqual(valid("Ông ấy sống ở Việt Nam.", "He lives in Vietnam."), "")

    def test_memory_keeps_only_entries_still_wanted_and_still_valid(self):
        wanted = ["Một câu tiếng Việt.", "Chào"]
        memory = {"Một câu tiếng Việt.": "A Vietnamese sentence.", "Chào": "Hello", "Cũ": "Old"}
        self.assertEqual(keep(memory, wanted), {"Chào": "Hello"})


if __name__ == "__main__":
    unittest.main()
