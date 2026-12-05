"""Chạy: python3 -m unittest test_course (trong thư mục auto)."""
import unittest

from course import sources, units, videos_vi


def dump(options=("giữ thể diện", "sống chật vật"), title="Bài 5 · Lifestyle — Lối sống"):
    return {
        "course": {"id": "C", "title": "Khoá học", "description": "Mô tả khoá"},
        "modules": [{"id": "M", "title": "Cảm xúc", "orderIndex": 0, "isHidden": False}],
        "lessons": [{"id": "L", "moduleId": "M", "title": title, "description": None, "isHidden": False, "contentItems": [
            {"id": "I", "type": "richtext", "isHidden": False, "payload": {"html": "<p>Nghĩa là gì</p>", "k": 1}},
            {"id": "H", "type": "richtext", "isHidden": True, "payload": {"html": "<p>Đã ẩn</p>"}},
            {"id": "V", "type": "video", "isHidden": False, "payload": {"title": "Video: X", "captionLabel": "Tiếng Việt"}}]}],
        "quizzes": [
            {"id": "Q", "lessonId": "L", "title": "Luyện tập · Bài 5: Lifestyle", "description": None, "isHidden": False, "questions": [
                {"id": "q1", "prompt": "Nối từng cặp", "explanation": None, "learningObjective": None,
                 "options": [{"id": "o1", "label": options[0], "misconceptionId": "X"}, {"id": "o2", "label": options[1], "misconceptionId": None}]}]},
            {"id": "OLD", "lessonId": "L", "title": "Bản cũ", "description": None, "isHidden": True, "questions": []}],
        "misconceptions": [{"id": "X", "code": "c", "name": "Hiểu sai", "description": "Nhầm nghĩa"}],
    }


TM = {"Khoá học": "Course", "Mô tả khoá": "About the course", "Cảm xúc": "Feelings", "Nghĩa là gì": "What it means", "Nối từng cặp": "Match the pairs",
      "giữ thể diện": "saving face", "sống chật vật": "barely getting by", "Hiểu sai": "Misreading", "Nhầm nghĩa": "Mixing up the meaning"}


class Sources(unittest.TestCase):
    def test_hidden_content_and_hidden_quizzes_are_left_out(self):
        s = sources(dump())
        self.assertIn("Nghĩa là gì", s)
        self.assertNotIn("Đã ẩn", s)
        self.assertNotIn("Bản cũ", s)
        self.assertNotIn("Bài 5 · Lifestyle — Lối sống", s)


class Units(unittest.TestCase):
    def lesson(self, *a, tm=TM, **k):
        return next(u for u in units(dump(*a, **k), tm) if u["key"] == "lesson:L")

    def test_a_lesson_unit_carries_every_change_with_the_value_it_replaces(self):
        u = self.lesson()
        self.assertTrue(u["ready"], u)
        got = {(c["table"], c["id"], c["field"]): (c["from"], c["to"]) for c in u["changes"]}
        self.assertEqual(got[("lesson", "L", "title")], ("Bài 5 · Lifestyle — Lối sống", "Lesson 5 · Lifestyle"))
        self.assertEqual(got[("contentItem", "I", "html")], ("<p>Nghĩa là gì</p>", "<p>What it means</p>"))
        self.assertEqual(got[("quiz", "Q", "title")][1], "Practice · Lesson 5: Lifestyle")
        self.assertEqual(got[("question", "q1", "prompt")][1], "Match the pairs")
        self.assertEqual(got[("option", "o1", "label")], ("giữ thể diện", "saving face"))
        self.assertEqual(got[("misconception", "X", "name")][1], "Misreading")
        self.assertNotIn(("contentItem", "H", "html"), got)

    def test_a_unit_with_a_missing_translation_is_not_ready(self):
        tm = dict(TM); del tm["sống chật vật"]
        u = self.lesson(tm=tm)
        self.assertFalse(u["ready"])
        self.assertEqual(u["missing"], ["sống chật vật"])

    def test_two_answers_that_translate_the_same_block_the_lesson(self):
        u = self.lesson(tm={**TM, "sống chật vật": "saving face"})
        self.assertFalse(u["ready"])
        self.assertIn("trùng", u["problem"])

    def test_course_and_modules_are_units_too_and_english_lessons_have_nothing_to_do(self):
        keys = [u["key"] for u in units(dump(), TM)]
        self.assertEqual(keys[-2:], ["module:M", "course:C"])
        d = dump(); d["lessons"][0].update(title="Lesson 5 · Lifestyle", contentItems=[]); d["quizzes"] = []
        self.assertEqual([u for u in units(d, TM) if u["key"] == "lesson:L"], [])


class VideoTest(unittest.TestCase):
    def test_counts_visible_videos_still_captioned_in_vietnamese(self):
        item = lambda **k: {"type": "video", "isHidden": False, "payload": {"captionLang": "vi"}, **k}
        dump = {"lessons": [{"isHidden": False, "contentItems": [item(), item(payload={"captionLang": "en"}), item(isHidden=True)]},
                            {"isHidden": True, "contentItems": [item()]}]}
        self.assertEqual(videos_vi(dump), 1)


if __name__ == "__main__":
    unittest.main()
