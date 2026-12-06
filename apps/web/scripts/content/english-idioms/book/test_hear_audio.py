"""python3 -m unittest test_hear_audio (trong thư mục book)"""
import json
import unittest
from pathlib import Path

import hear_audio as h


class HearAudioTest(unittest.TestCase):
    def test_book1_has_six_audio_per_lesson_named_by_code_and_letter(self):
        source = json.loads((Path(__file__).parent / "source" / "book1.json").read_text(encoding="utf-8"))
        plan = h.plan(source)
        self.assertEqual(len(plan), 30)
        self.assertEqual([n for n, _ in plan[:7]], ["hear-601a.mp4", "hear-601b.mp4", "hear-601c.mp4", "hear-601d.mp4", "hear-601e.mp4", "hear-601f.mp4", "hear-602a.mp4"])
        self.assertTrue(all(u.startswith("/api/lesson-media/") for _, u in plan))
        self.assertEqual(len({u for _, u in plan}), 30)          # mỗi thành ngữ một tệp riêng

    def test_wrong_audio_count_stops(self):
        bad = {"lessons": [{"title": "Start"}, {"title": "Lesson 1 · X", "items": [{"payload": {"html": '<audio src="/a.mp4">'}}]}]}
        with self.assertRaises(SystemExit):
            h.plan(bad)


if __name__ == "__main__":
    unittest.main()
