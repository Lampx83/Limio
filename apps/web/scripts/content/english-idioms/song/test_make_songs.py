"""Chạy: python3 -m unittest test_make_songs (trong thư mục song). Không gọi Qwen, Vidgen hay docker."""
import json, os, tempfile, unittest

import make_songs as m
from test_lyrics_lib import GOOD, LESSON


class Fake:
    """Vidgen giả: /songs nhận bài, trạng thái đặt tay."""
    def __init__(self):
        self.items, self.posted = {}, []

    def __call__(self, method, path, body=None, raw=False):
        if method == "POST" and path == "/songs":
            sid = f"s{len(self.posted)}"
            self.posted.append(body)
            self.items[sid] = {"id": sid, "state": "queued"}
            return {"item": {"id": sid}}
        if method == "GET" and path == "/songs":
            return {"items": list(self.items.values())}
        if method == "GET" and path.endswith("/file"):
            return b"mp3-" + path.split("/")[2].encode()
        raise AssertionError((method, path))


class Machine(unittest.TestCase):
    def setUp(self):
        d = tempfile.mkdtemp()
        m.SONG, m.AUTO = os.path.join(d, "song"), os.path.join(d, "song", "auto-all")
        m.STATE, m.SYLLABUS, m.BOOKS = os.path.join(m.AUTO, "state.json"), os.path.join(d, "syl.json"), os.path.join(d, "books")
        json.dump({"lessons": [dict(LESSON, n=k) for k in range(1, 10)]}, open(m.SYLLABUS, "w"))
        m.LESSONS = [6]
        self.heard = ""
        def align(sid, variant):
            os.makedirs(os.path.join(m.SONG, "out", "lessons"), exist_ok=True)
            with open(os.path.join(m.SONG, "out", "lessons", f"{sid}.{variant}.words.json"), "w") as f:
                f.write("{}")
            return {"heard": self.heard}
        m.align = align
        self.call, self.state = Fake(), {}
        self.chat = lambda *a, **k: GOOD

    def test_full_cycle_adopts_first_good_version(self):
        m.step(self.call, self.state, self.chat)
        entry = self.state["6"]
        self.assertEqual(entry["id"], "book2-l1")
        self.assertEqual(sorted(entry["variants"]), ["r1a", "r1b"])            # chỉ gửi 2 bản cùng lúc cho một bài
        self.assertEqual([p["seconds"] for p in self.call.posted], [120, 120])
        self.assertTrue(os.path.exists(os.path.join(m.SONG, "in", "lessons", "book2-l1.json")))
        for i in self.call.items.values():
            i["state"] = "done"
        self.heard = "out of shape take my breath away a piece of cake"          # hát thiếu hai thành ngữ
        m.step(self.call, self.state, self.chat)
        self.assertFalse(self.state["6"].get("done"))
        self.assertEqual(self.state["6"]["variants"]["r1a"]["missing"], ["hit the road", "under the weather", "break the ice"])
        self.assertEqual(sorted(self.state["6"]["variants"]), ["r1a", "r1b", "r1c", "r1d"])
        self.heard = " ".join(self.state["6"]["sung"])
        for i in self.call.items.values():
            i["state"] = "done"
        self.assertEqual(m.step(self.call, self.state, self.chat), 1)
        self.assertTrue(self.state["6"]["done"])
        self.assertTrue(os.path.exists(os.path.join(m.SONG, "in", "lessons", "book2-l1.mp3")))
        self.assertTrue(os.path.exists(os.path.join(m.SONG, "out", "lessons", "book2-l1.words.json")))

    def test_gives_new_lyrics_after_six_failed_versions(self):
        self.heard = "nothing sung"
        for _ in range(8):
            for i in self.call.items.values():
                i["state"] = "done"
            m.step(self.call, self.state, self.chat)
        self.assertEqual(self.state["6"]["rounds"], 2)
        self.assertTrue(all(v.startswith("r2") for v in self.state["6"].get("variants", {})))
        self.assertFalse(self.state["6"].get("done"))

    def test_vidgen_full_queue_is_not_an_error(self):
        import io, urllib.error
        def full(method, path, body=None, raw=False):
            if method == "POST":
                raise urllib.error.HTTPError("u", 400, "Bad Request", {}, io.BytesIO(b"toi da 3"))
            return {"items": []}
        m.step(full, self.state, self.chat)
        self.assertEqual(self.state["6"]["variants"], {})
        m.step(self.call, self.state, self.chat)                       # lượt sau gửi được
        self.assertEqual(sorted(self.state["6"]["variants"]), ["r1a", "r1b"])

    def test_failed_lyrics_rest_before_the_next_try(self):
        asked = []
        def bad(*a, **k):
            asked.append(1)
            return "Sorry"
        m.step(self.call, self.state, bad)
        first = len(asked)
        m.step(self.call, self.state, bad)
        self.assertEqual(len(asked), first)                             # còn đang nghỉ: không hỏi Qwen lại

    def test_bad_lyrics_do_not_stop_the_machine(self):
        out = m.step(self.call, self.state, lambda *a, **k: "Sorry, I cannot")
        self.assertEqual(out, 0)
        self.assertEqual(self.call.posted, [])
        self.assertIn("Qwen", self.state["6"]["note"])


if __name__ == "__main__":
    unittest.main()
