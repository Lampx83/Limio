"""Chạy: python3 -m unittest test_segments (trong thư mục auto)."""
import unittest

from segments import apply_field, apply_html, collect_html, is_vi, rule, valid


class Detect(unittest.TestCase):
    def test_vietnamese_by_marks_and_the_unmarked_answer_word(self):
        self.assertTrue(is_vi("Trong bài này"))
        self.assertTrue(is_vi("Sai"))
        self.assertFalse(is_vi("keep up appearances"))
        self.assertFalse(is_vi("a café at dawn"))


class Html(unittest.TestCase):
    HTML = ('<div style="x"><h3 id="muc-1-giữ">1. keep up appearances</h3>'
            '<p style="m">Nghĩa là <strong style="long: 1">giữ thể diện</strong> trước người khác.</p>'
            '<figure><img src="/a.webp" alt="Minh hoạ: keep up appearances"></figure>'
            '<p>They keep up appearances.</p><section aria-label="Tổng kết bài học"><ul><li>Giữ thể diện</li></ul></section></div>')

    def test_a_block_is_one_segment_with_inline_tags_as_short_tokens(self):
        keys = collect_html(self.HTML)
        self.assertIn("Nghĩa là <x1>giữ thể diện</x1> trước người khác.", keys)
        self.assertIn("Giữ thể diện", keys)
        self.assertIn("Tổng kết bài học", keys)

    def test_template_strings_need_no_translation_memory(self):
        self.assertNotIn("Minh hoạ: keep up appearances", collect_html(self.HTML))

    def test_apply_restores_the_original_tags_and_leaves_ids_alone(self):
        tm = {"Nghĩa là <x1>giữ thể diện</x1> trước người khác.": "It means <x1>keeping a good face</x1> in front of others.",
              "Giữ thể diện": "Saving face", "Tổng kết bài học": "Lesson summary"}
        out, missing = apply_html(self.HTML, tm)
        self.assertEqual(missing, [])
        self.assertIn('<p style="m">It means <strong style="long: 1">keeping a good face</strong> in front of others.</p>', out)
        self.assertIn('alt="Illustration: keep up appearances"', out)
        self.assertIn('aria-label="Lesson summary"', out)
        self.assertIn("<li>Saving face</li>", out)
        self.assertIn('id="muc-1-giữ"', out)

    def test_anything_untranslated_is_reported(self):
        out, missing = apply_html(self.HTML, {})
        self.assertIn("Giữ thể diện", missing)

    def test_plain_fields_and_quotes_in_attributes(self):
        self.assertEqual(apply_field("Sai", {}), ("False", []))
        self.assertEqual(apply_field("Đúng", {}), ("True", []))
        self.assertEqual(apply_field("keep up appearances", {}), ("keep up appearances", []))
        out, _ = apply_html('<img alt="Tranh &quot;lạ&quot;">', {"Tranh &quot;lạ&quot;": 'A "strange" picture'})
        self.assertEqual(out, '<img alt="A &quot;strange&quot; picture">')


class Titles(unittest.TestCase):
    def test_lesson_quiz_and_review_titles(self):
        self.assertEqual(rule('Bài 4 · "Colorful" People — Màu sắc và con người'), 'Lesson 4 · "Colorful" People')
        self.assertEqual(rule("Luyện tập · Bài 5: Lifestyle"), "Practice · Lesson 5: Lifestyle")
        self.assertEqual(rule("Ôn tập 12"), "Review 12")
        self.assertEqual(rule("Kiểm tra làm chủ · bài 1–50"), "Mastery test · Lessons 1–50")
        self.assertEqual(rule("Kiểm tra làm chủ 51–100"), "Mastery test 51–100")
        self.assertIsNone(rule("Người và đời sống thường ngày"))


class Check(unittest.TestCase):
    SRC = "Câu “keep up appearances” nghĩa là <x1>giữ thể diện</x1>: ____"

    def test_good_translation_passes(self):
        self.assertEqual(valid(self.SRC, "The phrase “keep up appearances” means <x1>saving face</x1>: ____"), "")

    def test_rejects_leftover_vietnamese_lost_tags_blanks_and_quotes(self):
        self.assertIn("tiếng Việt", valid(self.SRC, "The phrase “keep up appearances” means <x1>giữ</x1>: ____"))
        self.assertIn("thẻ", valid(self.SRC, "The phrase “keep up appearances” means saving face: ____"))
        self.assertIn("chỗ trống", valid(self.SRC, "The phrase “keep up appearances” means <x1>saving face</x1>."))
        self.assertIn("cụm tiếng Anh", valid(self.SRC, "The phrase means <x1>saving face</x1>: ____"))


if __name__ == "__main__":
    unittest.main()
