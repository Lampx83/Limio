"""Gắn ảnh và tiếng cho bài của đề cương mới: python3 -m unittest test_attach_new"""
import unittest

from attach_new import media_key, plan_for

BODY = ('<h3 id="muc-1-a">1. a</h3><figure><img src="x"></figure><p><audio controls></audio></p>'
        '<h3 id="muc-2-b">2. b</h3><figure><img src="y"></figure><p>text</p>'
        '<h3 id="muc-3-c">3. c</h3><p>text</p><h2 id="muc-on-nhanh">Quick review</h2><img src="z">')
IDIOMS = [{"id": "l5-1", "i": "a"}, {"id": "l5-2", "i": "b"}, {"id": "moi-6", "i": "c"}]


class PlanTest(unittest.TestCase):
    def test_media_keys_follow_the_old_numbering_and_new_idioms_get_their_own(self):
        self.assertEqual(media_key("l5-2"), "l005-2")
        self.assertEqual([media_key(f"moi-{k}") for k in (1, 4, 5, 10)], ["l901-1", "l901-4", "l902-1", "l903-2"])

    def test_only_what_a_section_lacks_and_what_has_been_generated(self):
        media = {"l005-1": {"image": "l005-1.webp", "audio": "l005-1.mp4"}, "l005-2": {"image": "l005-2.webp", "audio": "l005-2.mp4"}, "l902-2": {"audio": "l902-2.mp4"}}
        self.assertEqual(plan_for(BODY, IDIOMS, media), [
            {"n": 2, "key": "l005-2", "audio": "l005-2-a.mp4"},
            {"n": 3, "key": "l902-2", "audio": "l902-2-a.mp4"},
        ])

    def test_an_image_comes_with_its_alt_text_and_the_summary_pictures_do_not_count(self):
        self.assertEqual(plan_for(BODY, IDIOMS, {"l902-2": {"image": "l902-2.webp"}}),
                         [{"n": 3, "key": "l902-2", "image": "l902-2.webp", "alt": "c"}])


if __name__ == "__main__":
    unittest.main()
