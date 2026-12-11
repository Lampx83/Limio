import json
import os
import tempfile
import unittest

import make_media as m

CARDS = {"1": {"items": [{"id": "a", "term": "art", "meaning": "mỹ thuật", "example": "We have art."},
                         {"id": "b", "term": "knock", "meaning": "gõ cửa", "example": "Knock first."}]}}
SCENES = {"1": {"art": "a girl paints", "knock": "a boy knocks"}}


class Pictures(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        os.makedirs(os.path.join(self.dir, "media"))
        os.makedirs(os.path.join(self.dir, "cand"))
        self.cards = m.load_cards(CARDS, SCENES)

    def put(self, *parts):
        path = os.path.join(self.dir, *parts)
        with open(path, "wb") as f:
            f.write(b"x")
        return path

    def test_next_pictures_skip_done_sent_and_resting(self):
        self.assertEqual([c["id"] for c in m.to_draw(self.cards, {}, self.dir, 100.0, 2)], ["a", "b"])
        self.put("media", "a.webp")
        self.assertEqual([c["id"] for c in m.to_draw(self.cards, {}, self.dir, 100.0, 2)], ["b"])
        self.assertEqual(m.to_draw(self.cards, {"b": {"image_id": "j"}}, self.dir, 100.0, 2), [])
        self.assertEqual(m.to_draw(self.cards, {"b": {"tries": 3, "rested_at": 90}}, self.dir, 100.0, 2), [])

    def test_good_picture_moves_to_media(self):
        state = {"a": {"image_id": "j"}}
        cand = self.put("cand", "a.webp")
        m.decide(self.cards[0], state["a"], cand, self.dir, [])
        self.assertTrue(os.path.exists(os.path.join(self.dir, "media", "a.webp")))
        self.assertNotIn("image_id", state["a"])

    def test_bad_picture_is_kept_aside_and_redrawn(self):
        s = {"image_id": "j"}
        cand = self.put("cand", "a.webp")
        m.decide(self.cards[0], s, cand, self.dir, ["có chữ trong hình"])
        self.assertFalse(os.path.exists(os.path.join(self.dir, "media", "a.webp")))
        self.assertEqual(len(os.listdir(os.path.join(self.dir, "cand"))), 1)  # giữ lại, không xoá
        self.assertEqual((s["tries"], s["why"]), (1, ["có chữ trong hình"]))
        self.assertNotIn("image_id", s)

    def test_first_scene_is_handwritten_then_rewritten_with_reason(self):
        self.assertEqual(m.scene_for(self.cards[0], {}, ask=lambda _: "never"), "a girl paints")
        asked = []
        out = m.scene_for(self.cards[0], {"tries": 1, "why": ["phi thực tế"]}, ask=lambda q: asked.append(q) or "a new scene")
        self.assertEqual(out, "a new scene")
        self.assertIn("phi thực tế", asked[0])

    def test_picture_removed_by_a_person_gets_a_new_scene(self):
        s = {"image_id": "j"}
        m.decide(self.cards[0], s, self.put("cand", "a.webp"), self.dir, [])
        os.replace(os.path.join(self.dir, "media", "a.webp"), os.path.join(self.dir, "cand", "a.loai.webp"))
        # cùng đề thì Vidgen trả đúng tranh cũ, nên phải viết cảnh khác
        self.assertEqual(m.scene_for(self.cards[0], s, ask=lambda _: "another scene"), "another scene")

    def test_status_counts_word_and_sentence_audio_separately(self):
        self.put("media", "a.mp3")
        self.put("media", "a.ex.mp3")
        self.put("media", "b.mp3")
        line = m.status_line(self.cards, {}, self.dir)
        self.assertIn("tiếng đọc từ 2/2", line)
        self.assertIn("tiếng đọc câu 1/2", line)

    def test_pictures_wait_until_the_given_time(self):
        self.assertTrue(m.pictures_may_start(self.dir, 100.0))
        with open(os.path.join(self.dir, "ve-tu.txt"), "w") as f:
            f.write("200\n")
        self.assertFalse(m.pictures_may_start(self.dir, 100.0))
        self.assertTrue(m.pictures_may_start(self.dir, 200.0))

    def test_status_names_the_word_being_drawn(self):
        line = m.status_line(self.cards, {"b": {"image_id": "j"}}, self.dir)
        self.assertIn("Tranh 0/2", line)
        self.assertIn("Unit 1 «knock»", line)


if __name__ == "__main__":
    unittest.main()
