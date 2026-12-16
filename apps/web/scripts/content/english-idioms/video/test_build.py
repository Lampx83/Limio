"""Chạy: python3 -m unittest test_build (trong thư mục video). Ráp video bài và gửi qua Vidgen; không gọi mạng, không dựng."""
import io, os, sys, tempfile, types, unittest, urllib.error

fake = types.ModuleType("vidgen")
fake.call = lambda *a, **k: None
sys.modules.setdefault("vidgen", fake)
os.environ.setdefault("FILM_OUT", tempfile.mkdtemp())

import build
from lessons import LESSON_FILMS


class RetryTest(unittest.TestCase):
    """Thầy 10/12/2026: lỗi thì chạy lại, không bỏ bài nào."""

    def test_the_first_tries_run_straight_away(self):
        self.assertTrue(build.may_build({"tries": 0}, 1000))
        self.assertTrue(build.may_build({"tries": 2, "failed_at": 999}, 1000))

    def test_after_three_failures_it_waits_then_tries_again(self):
        entry = {"tries": 7, "failed_at": 1000}
        self.assertFalse(build.may_build(entry, 1060))
        self.assertTrue(build.may_build(entry, 1000 + build.LATER))


class WordingTest(unittest.TestCase):
    def test_only_lessons_of_the_reordered_course_are_built(self):
        """Khoá đã xếp bài dễ lên trước: phim mang số bài cũ (dưới 600) không còn bài để vào."""
        self.assertEqual(build.lessons(), [601, 602, 603, 604, 605])

    def test_every_lesson_of_book_1_has_six_opening_lines(self):
        for lesson in build.lessons():
            data = build.intro_data(lesson)
            self.assertEqual(len(data["items"]), 6, lesson)
            self.assertEqual(data["count"], "6 idioms")

    def test_intro_of_a_six_idiom_lesson_counts_to_six(self):
        data = build.intro_data(501)
        self.assertEqual(data["intro"]["en"], "When gossip spreads fast. Here are six idioms for you.")
        self.assertEqual(data["outro"]["en"], "What do they mean? Watch the six videos, then try the practice.")
        self.assertEqual((data["topic"], data["count"], data["steps"]), ("Gossip", "6 idioms", ["Guess", "Watch 6 videos", "Practise"]))
        self.assertEqual([i["audio"] for i in data["items"]], [f"{n}.wav" for n in range(1, 7)])
        self.assertEqual(data["items"][2]["idiom"], "keep one's ears open")

    def test_every_clip_of_a_lesson_goes_through_the_voice_step(self):
        keys = build.clip_keys(601)
        self.assertEqual(len(keys), 24)
        self.assertEqual(keys[:2], ["bai601a-c1", "bai601a-c2"])

    def test_every_lesson_to_build_has_a_topic(self):
        for lesson in build.lessons():
            self.assertIn(lesson, build.LESSON_TOPICS)

    def test_every_opening_speaker_has_a_chosen_voice(self):
        for key, film in LESSON_FILMS.items():
            self.assertIn(film["shots"][0]["voice"], build.SPEAKERS, key)

    def test_the_speaker_not_the_first_character_gets_the_line(self):
        self.assertEqual(build.speaker(LESSON_FILMS["bai002a"]["shots"][0]), ("rosie", "af_bella"))
        self.assertEqual(build.speaker(LESSON_FILMS["bai002d"]["shots"][0])[0], "nina")

    def test_intro_description_follows_the_approved_lesson_1(self):
        data = build.intro_data(2)
        self.assertEqual(data["topic"], "Numbers")
        self.assertEqual(data["intro"]["en"], "Idioms with numbers. Here are four idioms for you.")
        self.assertEqual(data["count"], "4 idioms")
        first = data["items"][0]
        self.assertEqual(first, {"idiom": "fifth wheel", "image": "phim-1.jpg", "avatar": "mat-rosie.jpg", "who": "rosie",
                                 "q": "Farmer Joe, why does your cart have a fifth wheel?", "qvi": "", "qaudio": "q1-cau.wav", "audio": "1.wav", "focus": "50% 50%"})

    def test_face_square_around_the_head(self):
        side, x, y = build.face_square([400, 100, 600, 500], 1000, 1000)
        self.assertEqual((side, x, y), (432, 284, 84))

    def test_face_square_stays_inside_the_picture_and_survives_a_bad_answer(self):
        side, x, y = build.face_square([0, 0, 200, 400], 1000, 500)
        self.assertEqual((x, y), (0, 0))
        self.assertEqual(build.face_square(None, 1664, 928), (575, 544, 0))
        self.assertEqual(build.face_square([5, 5, 6, 6], 1664, 928), (575, 544, 0))

    def test_fingerprint_follows_a_renamed_idiom(self):
        """11/12: thành ngữ được thay tên mà clip không đổi thì bài không ráp lại, video mở bài và web vẫn giữ tên cũ."""
        before = build.fingerprint(2, lambda k: "x")
        film = LESSON_FILMS["bai002a"]
        old = film["idiom"]
        film["idiom"] = "cross that bridge when one comes to it"
        try: self.assertNotEqual(build.fingerprint(2, lambda k: "x"), before)
        finally: film["idiom"] = old

    def test_fingerprint_follows_every_source_piece(self):
        a = build.fingerprint(2, lambda k: "x")
        b = build.fingerprint(2, lambda k: "y" if k == "bai002c-c3" else "x")
        self.assertNotEqual(a, b)


class ShipTest(unittest.TestCase):
    def setUp(self):
        self.addCleanup(setattr, build, "call", build.call)
        self.addCleanup(setattr, build, "put", build.put)
        self.calls, self.puts, self.upload_error = [], [], None
        self.dir = tempfile.mkdtemp()
        self.files = {}
        for name in ("rosie-bai002a.mp4", "gioithieu-l002en-01.mp4"):
            path = os.path.join(self.dir, name)
            with open(path, "wb") as f: f.write(name.encode())
            self.files[name] = {"path": path, "vtt": "WEBVTT\n", "idiom": "fifth wheel"}
        self.jobs = []

        def call(method, path, body=None, **kw):
            self.calls.append((path, body))
            if path == "/jobs":
                self.jobs = [{"id": f"j{n}", "params": j["params"]} for n, j in enumerate(body["jobs"])]
                self.waiting = list(self.jobs)
                return {"jobs": self.jobs}
            if path == "/jobs/claim": return {"job": self.waiting.pop(0) if self.waiting else None, "reason": "empty"}
            if path.endswith("/upload"):
                if self.upload_error: raise urllib.error.HTTPError(path, self.upload_error, "x", {}, io.BytesIO(b""))
                return {"url": "http://nas/x", "method": "PUT"}
            return {}
        build.call = call
        build.put = lambda url, path: self.puts.append(path)

    def test_every_file_is_uploaded_then_confirmed_then_reported_done(self):
        entry = {"fp": "f1", "files": self.files}
        self.assertTrue(build.ship(2, entry, lambda: None))
        steps = [p.split("/")[-1] for p, _ in self.calls if p.startswith("/jobs/j0")]
        self.assertEqual(steps, ["upload", "uploaded", "done"])
        result = next(b for p, b in self.calls if p == "/jobs/j0/done")["result"]
        self.assertEqual((result["lesson"], result["fp"], result["name"], result["vtt"]), (2, "f1", "rosie-bai002a.mp4", "WEBVTT\n"))
        self.assertEqual(len(result["sha256"]), 64)
        self.assertEqual(len(self.puts), 2)
        self.assertTrue(all(f["done"] for f in entry["files"].values()))

    def test_while_vidgen_cannot_take_files_the_job_goes_back_to_the_queue(self):
        self.upload_error = 404
        entry = {"fp": "f1", "files": self.files}
        self.assertFalse(build.ship(2, entry, lambda: None))
        self.assertIn("/jobs/j0/release", [p for p, _ in self.calls])
        self.assertNotIn("/jobs/j0/done", [p for p, _ in self.calls])
        self.assertEqual(self.puts, [])

    def test_files_already_reported_are_not_queued_again(self):
        for f in self.files.values(): f["done"] = True
        self.assertTrue(build.ship(2, {"fp": "f1", "files": self.files}, lambda: None))
        self.assertEqual(self.calls, [])

    def test_a_job_that_already_holds_its_file_is_only_closed(self):
        entry = {"fp": "f1", "files": {"rosie-bai002a.mp4": self.files["rosie-bai002a.mp4"]}}
        original = build.call
        def call(method, path, body=None, **kw):
            r = original(method, path, body, **kw)
            if path == "/jobs/claim" and r["job"]: r["job"]["file"] = {"name": "rosie-bai002a.mp4", "size": 1}
            return r
        build.call = call
        self.assertTrue(build.ship(2, entry, lambda: None))
        self.assertEqual(self.puts, [])


if __name__ == "__main__":
    unittest.main()
