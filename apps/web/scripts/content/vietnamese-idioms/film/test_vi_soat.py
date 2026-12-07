import os, sys, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vi_soat


class SoatClip(unittest.TestCase):
    def setUp(self):
        vi_soat._jpeg = lambda path, at: str(at).encode()

    def test_overlaid_subtitle_fails(self):
        vi_soat.look = lambda jpeg: {"subtitle": jpeg == b"4.5", "signs": False}
        self.assertEqual(vi_soat.clip_problems("x.mp4"), ["có chữ vẽ vào hình"])

    def test_text_on_signs_is_not_a_subtitle(self):
        vi_soat.look = lambda jpeg: {"subtitle": False, "signs": True}
        self.assertEqual(vi_soat.clip_problems("x.mp4"), [])

    def test_unreadable_answer_is_not_a_pass(self):
        vi_soat.look = lambda jpeg: {}
        with self.assertRaises(RuntimeError): vi_soat.clip_problems("x.mp4")

    def test_parse_reads_json_inside_chatter(self):
        self.assertEqual(vi_soat.parse('ok {"subtitle": true} done'), {"subtitle": True})


class ClipPrompt(unittest.TestCase):
    def test_clip_prompt_asks_for_no_text_and_keeps_line_unquoted(self):
        import tempfile
        os.environ["FILM_OUT"] = tempfile.mkdtemp()
        import vi_film
        vi_film.b64 = lambda path: path
        p = vi_film.body_for("v01-c1")["prompt"]
        self.assertIn("no subtitles", p)
        self.assertNotIn('"', p)


if __name__ == "__main__":
    unittest.main()
