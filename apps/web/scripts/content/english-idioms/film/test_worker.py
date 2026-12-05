"""Chạy: python3 -m unittest test_worker (trong thư mục film). Không gọi Vidgen: thay mô-đun vidgen bằng bản rỗng."""
import os, sys, tempfile, types, unittest

fake = types.ModuleType("vidgen")
fake.call = lambda *a, **k: None
sys.modules["vidgen"] = fake
os.environ["FILM_OUT"] = tempfile.mkdtemp()

import worker
from worker import media_of


class MediaTest(unittest.TestCase):
    """Một kind `idiom-film` gồm cả tranh lẫn clip: Vidgen cần mỗi việc tự khai `media` để xếp đúng tab hàng đợi."""

    def test_pictures_are_declared_as_image(self):
        for key in ("nv_ivy", "bai001a-den", "set_kitchen", "ss_ink", "opt01-F", "cast-lan", "f-D1"):
            self.assertEqual(media_of(key), "image", key)

    def test_clips_are_declared_as_video(self):
        for key in ("bai001a-c1", "opt01-c2", "D1"):
            self.assertEqual(media_of(key), "video", key)


class KeysModeTest(unittest.TestCase):
    """Chạy cả bộ: soát mục đã sinh, mục không đạt được cất bản cũ và xếp việc mới với hạt giống mới."""

    def setUp(self):
        self.addCleanup(setattr, worker.soat, "inspect", worker.soat.inspect)     # trả lại máy soát thật cho các tệp test khác
        self.addCleanup(setattr, worker, "call", worker.call)
        self.calls = []
        def call(method, path, body=None, **kw):
            self.calls.append((method, path, body))
            if method == "POST" and path == "/jobs":
                return {"jobs": [{"id": f"j{len(self.calls)}-{n}"} for n in range(len(body["jobs"]))]}
            return {}
        worker.call = call
        for table in (worker.st, worker.seeds, worker.verdicts):
            table.clear()

    def made(self, key, content=b"x"):
        path = worker.path_of(key)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f: f.write(content)
        worker.st[key] = {"job": "old", "file": path}
        return path

    def test_rejected_frame_is_kept_aside_and_queued_again_with_the_new_seed(self):
        path = self.made("bai002c-P")
        worker.soat.inspect = lambda key, p: ["thừa người"]
        worker.verify("bai002c-P")
        worker.sweep(["bai002c-P"])
        worker.enqueue(["bai002c-P"])
        self.assertFalse(os.path.exists(path))
        self.assertTrue(os.path.exists(path.replace(".png", ".bo11.png")))
        job = self.calls[-1][2]["jobs"][0]
        self.assertEqual(job["dedupe_key"], "idiom-film:v5:bai002c-P:21")
        self.assertEqual(worker.seed_of("bai002c-P"), 21)

    def test_accepted_frame_stays_and_is_not_checked_twice(self):
        path = self.made("bai002c-F")
        worker.soat.inspect = lambda key, p: []
        self.assertEqual(worker.unchecked(["bai001a-den", "bai002c-F"]), ["bai002c-F"])
        worker.verify("bai002c-F")
        worker.sweep(["bai002c-F"])
        self.assertTrue(os.path.exists(path))
        self.assertEqual(worker.unchecked(["bai002c-F"]), [])

    def test_frames_are_checked_before_the_frames_built_on_them_and_before_clips(self):
        keys = ["bai002a-c2", "bai002a-T", "bai002a-F"]
        for key in keys: self.made(key)
        self.assertEqual(worker.unchecked(keys), ["bai002a-F"])      # chưa biết F đạt hay không thì chưa soát thứ dựng từ F
        worker.soat.inspect = lambda key, p: []
        worker.verify("bai002a-F")
        self.assertEqual(worker.unchecked(keys), ["bai002a-T", "bai002a-c2"])

    def test_third_failure_posts_a_note_for_a_human(self):
        worker.soat.inspect = lambda key, p: ["chữ số sai"]
        for n in range(4):
            self.made("bai002d-den", bytes([n]))
            worker.verify("bai002d-den")
        notes = [j for _, p, b in self.calls if p == "/jobs" for j in b["jobs"] if j["kind"] == "idiom-note"]
        self.assertEqual(len(notes), 1)
        self.assertIn("bai002d-den", notes[0]["label"])
        self.assertEqual(notes[0]["gpu_plan"], "none")

    def test_clip_is_blocked_until_its_frame_passed(self):
        self.made("bai002c-F")
        self.assertTrue(worker.blocked("bai002c-c2"))
        worker.soat.inspect = lambda key, p: []
        worker.verify("bai002c-F")
        self.assertFalse(worker.blocked("bai002c-c2"))


if __name__ == "__main__":
    unittest.main()
