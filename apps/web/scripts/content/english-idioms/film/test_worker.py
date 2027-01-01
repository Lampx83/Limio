"""Chạy: python3 -m unittest test_worker (trong thư mục film). Không gọi Vidgen: thay mô-đun vidgen bằng bản rỗng."""
import io
import contextlib
import contextlib, io, os, sys, tempfile, types, unittest, urllib.error

fake = types.ModuleType("vidgen")
fake.call = lambda *a, **k: None
sys.modules["vidgen"] = fake
os.environ["FILM_OUT"] = tempfile.mkdtemp()

from unittest import mock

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


class ClipLengthTest(unittest.TestCase):
    """Thầy 10/12/2026: «8s có vẻ hơi ngắn, tôi muốn tăng lên 10s»."""

    def test_every_new_lesson_clip_is_ten_seconds(self):
        for film, data in worker.LESSON_FILMS.items():
            for i, shot in enumerate(data["shots"]):
                self.assertEqual(shot["sec"], 10, f"{film}-c{i + 1}")


class SpokenLineTest(unittest.TestCase):
    """10/12/2026: LTX đọc thành lời câu dặn đứng sau câu thoại («After that nobody speaks again»)."""

    def test_the_spoken_line_is_the_last_thing_in_the_prompt(self):
        p = worker.speech_prompt("a girl waits", "a cheerful man", "Practice makes perfect.", "she smiles")
        self.assertTrue(p.endswith("the words: Practice makes perfect."), p)
        for part in ("a girl waits", "a cheerful man", "she smiles"):
            self.assertIn(part, p)
        self.assertNotIn("nobody speaks again", p)

    def test_the_line_comes_early_and_nobody_stands_frozen(self):
        """Thầy 17/12/2026 (bai618f-c3): clip im 7 giây rồi mới nói. Lời nhắc xin câu thoại từ giây 2; không để nhân vật đứng im."""
        p = worker.speech_prompt("a girl waits", "a cheerful man", "Practice makes perfect.", "she smiles")
        self.assertIn("starting around the second second", p)
        self.assertIn("nobody standing frozen", p)
        self.assertNotIn("nobody speaking for about two seconds", p)

    def test_the_camera_and_the_sizes_are_locked(self):
        self.assertIn("never zooms", worker.KEEP_STILL)
        self.assertIn("framing stays the same", worker.KEEP_STILL)


class NoTextInClipsTest(unittest.TestCase):
    """Thầy 07/12/2026: clip LTX không có phụ đề hay chữ; câu thoại chỉ là tiếng nói, không nằm trong ngoặc kép (LTX vẽ câu trong ngoặc vào hình)."""

    def test_lesson_clip_prompts_ask_for_a_picture_without_writing(self):
        for film, data in worker.LESSON_FILMS.items():
            for i, shot in enumerate(data["shots"]):
                if not shot.get("en"): continue
                key = f"{film}-c{i + 1}"
                orig = worker.b64
                worker.b64 = lambda path: "x"
                try:
                    p = worker.lesson_body(key, 11)["prompt"]
                finally:
                    worker.b64 = orig
                self.assertNotIn(f'"{shot["en"]}"', p, key)
                self.assertIn(worker.CLEAN, p, key)
                self.assertTrue(p.endswith(shot["en"]), key)                      # sau câu thoại không còn chữ nào để đọc nhầm


class LongPromptTest(unittest.TestCase):
    """16/12/2026: 15/4300 cảnh có lời nhắc dài hơn 1500 ký tự, Vidgen trả 400 nên không bao giờ quay được."""

    def test_a_long_scene_is_trimmed_but_keeps_the_rules_and_ends_with_the_line(self):
        film = next(f for f, d in worker.LESSON_FILMS.items() if d["shots"][3].get("en"))
        shot = dict(worker.LESSON_FILMS[film]["shots"][3], before="a girl waits by the door " + "and looks around " * 40,
                    after="she smiles widely " + "and waves again " * 40)
        shots = list(worker.LESSON_FILMS[film]["shots"])
        shots[3] = shot
        with mock.patch.dict(worker.LESSON_FILMS, {film: dict(worker.LESSON_FILMS[film], shots=shots)}), mock.patch.object(worker, "b64", lambda path: "x"):
            p = worker.lesson_body(f"{film}-c4", 11)["prompt"]
        self.assertLessEqual(len(p), 1500)
        self.assertIn(worker.CLEAN, p)
        self.assertIn(worker.KEEP_STILL, p)
        self.assertIn("a girl waits by the door", p)
        self.assertIn("she smiles widely", p)
        self.assertTrue(p.endswith(shot["en"]), p)


class LongFramePromptTest(unittest.TestCase):
    """28/12/2026: 22/4108 khung dài quá 1500 ký tự sau khi thêm câu chiều cao; Vidgen trả 400, một khung chặn cả hàng vẽ."""

    def test_every_frame_prompt_fits_and_keeps_the_scene_and_the_heights(self):
        for film, data in worker.LESSON_FILMS.items():
            if not film.startswith("bai"): continue
            for n, part in enumerate(worker.FRAMES[:len(data["shots"])]):
                p = worker.frame_parts(f"{film}-{part}")[0]
                self.assertLessEqual(len(p), worker.PROMPT_MAX, f"{film}-{part}")
                self.assertIn("New scene: ", p)

    def test_a_long_one_drops_general_wording_not_the_heights(self):
        long = [(f, n) for f, d in worker.LESSON_FILMS.items() if f.startswith("bai") for n in range(4) if worker.frame_parts(f"{f}-{worker.FRAMES[n]}")[0].startswith(worker.LEAD_SHORT)]
        for f, n in long: self.assertIn("in the reference pictures", worker.frame_parts(f"{f}-{worker.FRAMES[n]}")[0])


class CancelledJobComesBackTest(unittest.TestCase):
    """16/12/2026: Vidgen trả lại việc đã huỷ khi trùng dedupe_key, nên 8 clip đầu hàng đứng mãi và chặn cả máy phim."""

    def test_a_cancelled_duplicate_is_queued_again(self):
        calls = []

        def call(method, path, body=None):
            calls.append((method, path))
            if path == "/jobs":
                return {"jobs": [{"id": "J1", "state": "cancelled", "duplicate": True}, {"id": "J2", "state": "queued"}]}
            return {"ok": True}

        st = {}
        with mock.patch.object(worker, "call", call), mock.patch.object(worker, "st", st), mock.patch.object(worker, "save", lambda *a: None), \
                mock.patch.object(worker, "awaiting_review", lambda k: False), mock.patch.object(worker, "via_api", lambda k: False), \
                contextlib.redirect_stdout(io.StringIO()):
            worker.enqueue(["bai606f-c4", "bai607a-c1"])
        self.assertEqual(calls, [("POST", "/jobs"), ("POST", "/jobs/J1/retry")])
        self.assertEqual([st[k]["job"] for k in ("bai606f-c4", "bai607a-c1")], ["J1", "J2"])


class KeysModeTest(unittest.TestCase):
    """Chạy cả bộ: soát mục đã sinh, mục không đạt được cất bản cũ và xếp việc mới với hạt giống mới."""

    def setUp(self):
        self.addCleanup(setattr, worker.soat, "inspect", worker.soat.inspect)     # trả lại máy soát thật cho các tệp test khác
        self.addCleanup(setattr, worker.soat, "wrong_action", worker.soat.wrong_action)
        worker.soat.wrong_action = lambda key, p: None                            # khung giả: không hỏi máy về hành động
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

    def test_leftover_jobs_of_an_old_list_are_moved_behind_the_current_list(self):
        """05/12: đổi keys.txt, 58 việc phim cũ vẫn xếp trước; Vidgen giao việc cũ, thợ trả lại, rồi lại được giao đúng việc đó."""
        queued = [{"id": "old2", "kind": "idiom-film", "rank": 331.5}, {"id": "old1", "kind": "idiom-film", "rank": 330.5},
                  {"id": "tin", "kind": "idiom-note", "rank": 335.0},
                  {"id": "new1", "kind": "idiom-film", "rank": 390.5}, {"id": "new2", "kind": "idiom-film", "rank": 391.5}]
        def call(method, path, body=None, **kw):
            self.calls.append((method, path, body))
            return {"jobs": queued} if method == "GET" else {}
        worker.call = call
        worker.st.update({"bai501a-den": {"job": "new1"}, "bai501a-F": {"job": "new2"}})
        worker.arrange(["bai501a-den", "bai501a-F"])
        self.assertEqual(self.calls[-1], ("POST", "/jobs/reorder", {"order": ["new1", "new2", "old1", "old2"]}))

    def test_nothing_is_reordered_when_a_single_job_is_all_there_is(self):
        def call(method, path, body=None, **kw):
            self.calls.append((method, path, body))
            return {"jobs": [{"id": "new1", "kind": "idiom-film", "rank": 1}]} if method == "GET" else {}
        worker.call = call
        worker.st["bai501a-den"] = {"job": "new1"}
        worker.arrange(["bai501a-den"])
        self.assertEqual([m for m, _, _ in self.calls], ["GET"])

    def test_clip_is_blocked_until_its_frame_passed(self):
        self.made("bai002c-F")
        self.assertTrue(worker.blocked("bai002c-c2"))
        worker.soat.inspect = lambda key, p: []
        worker.verify("bai002c-F")
        self.assertFalse(worker.blocked("bai002c-c2"))


class FramesOnFit1Test(unittest.TestCase):
    """Thầy 07/12/2026: «Chuyển hết sang FIT1»: khung phim bài gửi POST /images khổ hd kèm ảnh mẫu (hàng Vidgen giao FIT1), 232 chỉ chạy clip LTX."""

    def setUp(self):
        for name in ("call", "IMAGES_VIA", "to_png", "lib"):
            self.addCleanup(setattr, worker, name, getattr(worker, name))
        worker.IMAGES_VIA, worker.lib = "vidgen", {}
        self.calls, self.rows, self.n = [], {}, 0
        def call(method, path, body=None, **kw):
            self.calls.append((method, path, body))
            if method == "PUT":
                self.n += 1; return {"id": f"up{self.n}"}
            if method == "POST" and path == "/images":
                self.n += 1; self.rows[f"img{self.n}"] = {"id": f"img{self.n}", "state": "queued"}; return {"ids": [f"img{self.n}"]}
            if method == "GET" and path.split("?")[0] == "/images": return {"items": list(self.rows.values())}
            if method == "GET" and path.endswith("/file"): return b"jpeg"
            if method == "POST" and path == "/jobs": return {"jobs": [{"id": f"j{n}"} for n in range(len(body["jobs"]))]}
            return {}
        worker.call = call
        worker.to_png = lambda data, path: open(path, "wb").write(b"png " + data)
        for table in (worker.st, worker.seeds, worker.verdicts): table.clear()

    def made(self, key):
        path = worker.path_of(key)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f: f.write(key.encode())
        worker.st[key] = {"file": path}

    def cast(self, key):
        for w in worker.LESSON_FILMS[worker.split(key)[0]]["shots"][worker.FRAMES.index(worker.split(key)[1])]["who"]:
            self.made("nv_" + w)

    def urgent_only(self, key):
        self.addCleanup(setattr, worker, "review", worker.review)
        self.addCleanup(setattr, worker, "API_INFLIGHT", worker.API_INFLIGHT)
        worker.review = {"hints": {key: {"hint": "", "seen": []}}}

    def test_a_rejected_picture_is_sent_first_even_when_the_queue_is_full(self):
        key, other = "bai602a-den", "bai602b-den"; self.cast(key); self.cast(other)
        self.urgent_only(key)
        worker.API_INFLIGHT = 1
        worker.st["bai602c-den"] = {"img": "flying"}; self.rows["flying"] = {"id": "flying", "state": "queued"}
        worker.pump_images(["bai602c-den", other, key])
        self.assertTrue(worker.st[key].get("img"))
        self.assertFalse(worker.st.get(other, {}).get("img"))

    def test_the_extra_room_for_rejected_pictures_is_one_batch_only(self):
        keys = ["bai602a-den", "bai602b-den", "bai602c-den"]
        for k in keys: self.cast(k)
        self.urgent_only(keys[0])
        worker.review["hints"].update({k: {"hint": "", "seen": []} for k in keys})
        worker.API_INFLIGHT = 1
        worker.st[keys[0]] = {"img": "flying"}; self.rows["flying"] = {"id": "flying", "state": "queued"}
        worker.pump_images(keys)
        self.assertFalse([b for m, p, b in self.calls if (m, p) == ("POST", "/images")])

    def test_only_rejected_pictures_carry_the_course_for_gpu_priority(self):
        key, other = "bai602a-den", "bai602b-den"; self.cast(key); self.cast(other)
        self.urgent_only(key)
        worker.pump_images([other, key])
        sent = [b for m, p, b in self.calls if (m, p) == ("POST", "/images")]
        self.assertEqual([b.get("course") for b in sent], ["english-idioms", None])

    def test_frames_get_no_job_for_232_but_clips_do(self):
        worker.enqueue(["bai602a-F", "bai602a-c1"])
        posted = [j["params"]["key"] for _, p, b in self.calls if p == "/jobs" for j in b["jobs"]]
        self.assertEqual(posted, ["bai602a-c1"])

    def test_a_ready_frame_goes_to_the_vidgen_queue_in_full_hd_with_its_references(self):
        key = "bai602a-den"; self.cast(key)
        worker.pump_images([key])
        sent = [b for m, p, b in self.calls if (m, p) == ("POST", "/images")]
        self.assertEqual(len(sent), 1)
        self.assertEqual(sent[0]["ratio"], "hd")
        self.assertEqual(sent[0]["count"], 1)
        self.assertEqual(len(sent[0]["reference"]), sum(1 for m, *_ in self.calls if m == "PUT"))
        self.assertEqual(worker.st[key]["img"], sent and "img" + str(self.n))
        worker.pump_images([key])                                    # đang chờ: không gửi lần hai
        self.assertEqual(sum(1 for m, p, _ in self.calls if (m, p) == ("POST", "/images")), 1)

    def test_references_already_uploaded_are_not_uploaded_again(self):
        key = "bai602a-den"; self.cast(key)
        worker.pump_images([key]); ups = sum(1 for m, *_ in self.calls if m == "PUT")
        worker.st[key] = {}
        worker.pump_images([key])
        self.assertEqual(sum(1 for m, *_ in self.calls if m == "PUT"), ups)

    def test_a_frame_waiting_for_its_source_frame_is_not_sent(self):
        key = "bai602a-T"; self.cast(key)                            # T dựng từ khung trước, khung đó chưa có
        worker.pump_images([key])
        self.assertFalse([p for m, p, _ in self.calls if (m, p) == ("POST", "/images")])

    def test_finished_image_lands_as_the_frame_file(self):
        key = "bai602a-den"; self.cast(key)
        worker.pump_images([key])
        iid = worker.st[key]["img"]; self.rows[iid]["state"] = "done"
        worker.pump_images([key])
        self.assertEqual(open(worker.path_of(key), "rb").read(), b"png jpeg")
        self.assertEqual(worker.st[key]["file"], worker.path_of(key))
        self.assertEqual(worker.st[key]["seed"], worker.seed_of(key))

    def test_failed_image_is_counted_and_sent_again(self):
        key = "bai602a-den"; self.cast(key)
        worker.pump_images([key])
        self.rows[worker.st[key]["img"]].update(state="failed", error="ComfyUI lỗi")
        worker.pump_images([key])
        self.assertEqual(worker.st[key]["tries"], 1)
        self.assertEqual(sum(1 for m, p, _ in self.calls if (m, p) == ("POST", "/images")), 2)

    def test_no_more_than_the_allowed_number_wait_at_once(self):
        keys = [f"bai60{n}{c}-den" for n in (2, 3) for c in "abc"]
        for k in keys: self.cast(k)
        worker.pump_images(keys)
        self.assertEqual(sum(1 for m, p, _ in self.calls if (m, p) == ("POST", "/images")), worker.API_INFLIGHT)

    def test_old_232_job_of_a_frame_is_closed_without_running(self):
        def call(method, path, body=None, **kw):
            self.calls.append((method, path, body))
            return {"job": {"id": "j1", "params": {"key": "bai602a-F"}}} if path == "/jobs/claim" else {}
        worker.call = call
        worker.take(["bai602a-F"], {}, True)
        self.assertIn(("POST", "/jobs/j1/done"), [(m, p) for m, p, _ in self.calls])


class MadeByTest(unittest.TestCase):
    """Vidgen 0.173: báo xong kèm khổ thật, máy và mô hình để trang Hàng đợi hiện đúng."""

    def test_reports_real_size_machine_and_model(self):
        import subprocess
        path = os.path.join(tempfile.mkdtemp(), "x.png")
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=c=blue:s=64x36", "-frames:v", "1", path], check=True)
        self.assertEqual(worker.made_by(path, "clip"), {"machine": "232", "model": "LTX-2.5 22B distilled", "width": 64, "height": 36})
        self.assertEqual(worker.made_by(path + ".khong-co", "ref"), {"machine": "232", "model": "Qwen-Image-Edit-2511"})


class ReviveFailedJobsTest(unittest.TestCase):
    """13/12/2026: 29 clip Book 2–35 bị Vidgen đánh «failed» (worker mất tín hiệu) nằm hơn hai ngày: st còn giữ mã việc nên không ai xếp lại."""

    def setUp(self):
        self.calls, self.failed = [], [{"id": "j1", "error": "Worker mất tín hiệu, hết số lần thử."}, {"id": "j-cu", "error": "x"}]
        self.old = (worker.call, worker.st, worker.save, dict(worker.revived))
        def call(method, path, body=None, **kw):
            self.calls.append((method, path))
            return {"jobs": self.failed} if method == "GET" else {"ok": True}
        worker.call, worker.st, worker.save = call, {"bai001a-c1": {"job": "j1"}}, lambda *a, **k: None
        worker.revived["asked"] = 0.0

    def tearDown(self):
        worker.call, worker.st, worker.save = self.old[:3]
        worker.revived.update(self.old[3])

    def retried(self):
        return [p for m, p in self.calls if m == "POST"]

    def test_a_failed_job_of_an_unfinished_item_is_queued_again(self):
        self.assertEqual(worker.revive(["bai001a-c1"], now=10000), 1)
        self.assertEqual(self.retried(), ["/jobs/j1/retry"])

    def test_the_same_item_waits_half_an_hour_before_the_next_retry(self):
        worker.revive(["bai001a-c1"], now=10000)
        worker.revive(["bai001a-c1"], now=10000 + worker.REVIVE_EVERY + 1)
        self.assertEqual(len(self.retried()), 1)
        worker.revive(["bai001a-c1"], now=10000 + worker.REVIVE_AFTER + 1)
        self.assertEqual(len(self.retried()), 2)

    def test_the_failed_list_is_not_asked_on_every_round(self):
        worker.revive(["bai001a-c1"], now=10000)
        worker.revive(["bai001a-c1"], now=10030)
        self.assertEqual(sum(1 for m, _ in self.calls if m == "GET"), 1)

    def test_items_with_a_file_or_resting_after_three_tries_are_left_alone(self):
        for entry in ({"job": "j1", "file": "/x.mp4"}, {"job": "j1", "err": "hỏng", "err_at": 10000}):
            worker.st = {"bai001a-c1": entry}
            worker.revived["asked"] = 0.0
            self.assertEqual(worker.revive(["bai001a-c1"], now=10000), 0, entry)
        self.assertEqual(self.retried(), [])

    def test_a_refused_retry_does_not_stop_the_worker(self):
        def call(method, path, body=None, **kw):
            if method == "POST": raise OSError("409")
            return {"jobs": self.failed}
        worker.call = call
        self.assertEqual(worker.revive(["bai001a-c1"], now=10000), 0)


class CancelledClipLeavesTheLineTest(unittest.TestCase):
    """16/12/2026 (thầy: «cứ xếp hàng cho làm, cho đến khi xong»): việc quay bị huỷ trên Vidgen vẫn chiếm chỗ trong hàng,
    đủ CLIP_AHEAD việc như thế là máy đứng. Không tự xếp lại (huỷ là quyết định của admin), chỉ nhường chỗ cho cảnh kế."""

    def setUp(self):
        self.old = (worker.call, worker.st, worker.save, worker.BOOK_FILMS, dict(worker.revived))
        self.state, self.calls = "cancelled", []
        def call(method, path, body=None, **kw):
            self.calls.append((method, path))
            if path == "/jobs/j1": return {"id": "j1", "state": self.state}
            return {"jobs": []}
        worker.call, worker.save, worker.BOOK_FILMS = call, (lambda *a, **k: None), {"bai999a"}
        worker.st = {"bai999a-c1": {"job": "j1"}}

    def tearDown(self):
        worker.call, worker.st, worker.save, worker.BOOK_FILMS = self.old[:4]
        worker.revived.update(self.old[4])

    def look(self):
        worker.revived["asked"] = 0.0
        with contextlib.redirect_stdout(io.StringIO()): worker.revive(["bai999a-c1"], now=10000)

    def test_a_cancelled_clip_job_is_marked_and_not_retried(self):
        self.look()
        self.assertTrue(worker.st["bai999a-c1"]["huy"])
        self.assertEqual([c for c in self.calls if c[0] == "POST"], [])

    def test_the_mark_goes_away_when_an_admin_queues_the_job_again(self):
        self.look()
        self.state = "queued"
        self.look()
        self.assertNotIn("huy", worker.st["bai999a-c1"])


def refused(text, code=400):
    return urllib.error.HTTPError("u", code, "Bad Request", None, io.BytesIO(text.encode()))


class OneBadFrameDoesNotStopTheQueueTest(unittest.TestCase):
    """13/12/2026: một POST /images bị 400 ném ra khỏi vòng lặp, các khung sau không được gửi và nhật ký chỉ ghi «Bad Request»."""

    def setUp(self):
        names = ("st", "save", "via_api", "blocked", "submit_image", "IMAGES_VIA", "API_INFLIGHT")
        self.old = {n: getattr(worker, n, None) for n in names}
        self.order, worker.soat.order = worker.soat.order, lambda keys, *a: list(keys)
        worker.st, worker.save, worker.IMAGES_VIA, worker.API_INFLIGHT = {}, lambda *a, **k: None, "vidgen", 2
        worker.via_api, worker.blocked = (lambda k: True), (lambda k: None)
        self.tried = []

    def tearDown(self):
        for n, v in self.old.items(): setattr(worker, n, v)
        worker.soat.order = self.order

    def pump(self, error_for):
        def submit(k):
            self.tried.append(k)
            if k in error_for: raise error_for[k]
            worker.st[k] = {"img": "i-" + k}
        worker.submit_image = submit
        out = io.StringIO()
        with contextlib.redirect_stdout(out): worker.pump_images(["a", "b", "c", "d"])
        return out.getvalue()

    def test_the_frames_after_a_refused_one_are_still_sent(self):
        log = self.pump({"a": refused('{"error": "đề quá dài"}')})
        self.assertEqual(self.tried, ["a", "b", "c"])
        self.assertEqual(worker.st["a"]["tries"], 1)
        self.assertIn("đề quá dài", log)

    def test_a_full_library_stops_the_round_and_blames_no_frame(self):
        log = self.pump({"a": refused('{"error": "Thư viện tối đa 3000 ảnh; xoá bớt ảnh cũ."}')})
        self.assertEqual(self.tried, ["a"])
        self.assertNotIn("a", worker.st)
        self.assertIn("Thư viện tối đa", log)

    def test_a_server_error_waits_for_the_next_round(self):
        self.pump({"a": refused("lỗi máy chủ", 502)})
        self.assertEqual(self.tried, ["a"])
        self.assertEqual(worker.st, {})


class CloseOldNotesTest(unittest.TestCase):
    """Ghi chú «SẼ TỰ LÀM LẠI» nằm chờ mãi (241 việc): khung đã soát đạt thì huỷ ghi chú, không xoá."""

    def setUp(self):
        self.old = (worker.call, worker.soat.passed, dict(worker.noted))
        self.calls = []
        jobs = [{"id": "n1", "kind": "idiom-note", "params": {"key": "bai609a-den"}},
                {"id": "n2", "kind": "idiom-note", "params": {"key": "bai609a-F"}},
                {"id": "n3", "kind": "idiom-note", "params": {"key": "bai609a-F"}},
                {"id": "f1", "kind": "idiom-film", "params": {"key": "bai609a-den"}}]
        def call(method, path, body=None, **kw):
            self.calls.append((method, path))
            return {"jobs": jobs}
        worker.call, worker.soat.passed = call, lambda key, *a: key == "bai609a-den"
        worker.noted["asked"] = 0.0

    def tearDown(self):
        worker.call, worker.soat.passed = self.old[:2]
        worker.noted.update(self.old[2])

    def test_notes_of_passed_frames_and_older_duplicates_are_cancelled(self):
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(worker.close_notes(now=10000), 2)
        self.assertEqual([p for m, p in self.calls if m == "DELETE"], ["/jobs/n1", "/jobs/n2"])

    def test_a_long_backlog_is_closed_a_batch_at_a_time(self):
        jobs = [{"id": f"n{i}", "kind": "idiom-note", "params": {"key": f"k{i}"}} for i in range(90)]
        worker.call = lambda method, path, body=None, **kw: (self.calls.append((method, path)), {"jobs": jobs})[1]
        worker.soat.passed = lambda *a: True
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(worker.close_notes(now=10000), worker.NOTES_A_ROUND)

    def test_it_does_not_ask_on_every_round(self):
        with contextlib.redirect_stdout(io.StringIO()):
            worker.close_notes(now=10000)
            worker.close_notes(now=10060)
        self.assertEqual(sum(1 for m, _ in self.calls if m == "GET"), 1)


class RedoSceneTest(unittest.TestCase):
    """Khung trượt lần thứ ba: máy đổi đề rồi vẽ theo đề mới ngay, không chờ khởi động lại."""

    def setUp(self):
        import doi_canh
        self.mod = doi_canh
        self.old = (doi_canh.rewrite, worker.save, dict(worker.verdicts), worker.LESSON_FILMS.get("bai999a"))
        shot = dict(who=["claire_b9", "ben_b9"], ref=None, img="đề mới", before="b", voice="v", en="Hi!", after="a")
        self.film = dict(shots=[shot] * 4, heads=[[2, 0]] * 4)
        worker.LESSON_FILMS["bai999a"] = dict(shots=["cũ"] * 4)
        worker.save = lambda *a, **k: None
        self.asked = []
        doi_canh.rewrite = lambda key, why: self.asked.append((key, why)) or self.film

    def tearDown(self):
        self.mod.rewrite, worker.save = self.old[:2]
        worker.verdicts.clear(); worker.verdicts.update(self.old[2])
        worker.LESSON_FILMS.pop("bai999a", None)
        worker.soat.EXPECT.pop("bai999a-den", None)

    def redo(self, fails):
        worker.verdicts["bai999a-den"] = {"ok": False, "fails": fails, "tries": 3}
        with contextlib.redirect_stdout(io.StringIO()): worker.redo_scene("bai999a-den", ["người: thấy 4, kịch bản 2"])
        return worker.verdicts["bai999a-den"]

    def test_the_third_failure_swaps_in_the_new_scene(self):
        entry = self.redo(3)
        self.assertEqual(worker.LESSON_FILMS["bai999a"]["shots"][0]["img"], "đề mới")
        self.assertEqual(worker.soat.EXPECT["bai999a-den"]["people"], (2, 2))
        self.assertEqual(entry["tries"], 0)

    def test_the_new_scene_does_not_inherit_the_old_reason(self):
        worker.verdicts["bai999a-den"] = {"ok": False, "fails": 2, "tries": 2, "lap": True, "problems": ["người: thấy 4, kịch bản 2"]}
        with contextlib.redirect_stdout(io.StringIO()): worker.redo_scene("bai999a-den", ["người: thấy 4, kịch bản 2"])
        entry = worker.verdicts["bai999a-den"]
        self.assertEqual(len(self.asked), 1)
        self.assertNotIn("lap", entry)
        self.assertEqual(entry["problems"], [])

    def test_before_that_only_the_seed_changes(self):
        self.redo(2)
        self.assertEqual(self.asked, [])

    def test_a_failed_rewrite_leaves_everything_and_is_logged(self):
        self.mod.rewrite = lambda key, why: None
        worker.verdicts["bai999a-den"] = {"ok": False, "fails": 3, "tries": 3}
        with contextlib.redirect_stdout(io.StringIO()) as out: worker.redo_scene("bai999a-den", ["người: thấy 4, kịch bản 2"])
        self.assertEqual(worker.verdicts["bai999a-den"]["tries"], 3)
        self.assertEqual(worker.LESSON_FILMS["bai999a"]["shots"][0], "cũ")
        self.assertIn("chưa đổi được đề bai999a-den", out.getvalue())

    def resting(self, **more):
        worker.verdicts["bai999a-den"] = {"ok": False, "fails": 5, "tries": 0, "review": True, "review_at": 1.0, **more}
        worker.LESSON_FILMS["bai999a"] = dict(shots=[dict(who=[], ref=None, img="cũ") for _ in range(4)])      # _redraw đọc các cảnh dựng từ khung này
        before = worker.seeds.get("bai999a-den", worker.soat.SEED)
        with mock.patch.dict(worker.seeds), contextlib.redirect_stdout(io.StringIO()):
            worker.redo_scene("bai999a-den", ["người: thấy 4, kịch bản 2"])
            moved = worker.seeds.get("bai999a-den", worker.soat.SEED) != before
        return worker.verdicts["bai999a-den"], moved

    def test_a_new_scene_is_drawn_now_instead_of_waiting_out_the_rest(self):
        entry, moved = self.resting()
        self.assertNotIn("review", entry)
        self.assertTrue(moved)

    def test_it_skips_the_rest_up_to_three_times(self):
        # bai672c-P: đề đổi lần hai, ảnh vẽ từ đề đó vẫn trượt rồi nghỉ 6 giờ dù có đề mới chưa vẽ (15/12)
        entry, moved = self.resting(woke=2)
        self.assertNotIn("review", entry)
        self.assertEqual(entry["woke"], 3)
        self.assertTrue(moved)

    def test_after_the_third_time_it_rests(self):
        entry, moved = self.resting(woke=3)
        self.assertTrue(entry["review"])
        self.assertFalse(moved)


class AskByIdTest(unittest.TestCase):
    """Vidgen 0.207: GET /images?ids=… (tối đa 200) trả đúng các ảnh đang chờ, không phải tải cả thư viện mỗi vòng."""

    def setUp(self):
        self.old = (worker.call, worker.st, worker.IMAGES_VIA, worker.blocked, worker.image_failed)
        self.paths, self.failed = [], []
        worker.IMAGES_VIA, worker.blocked = "vidgen", lambda k: "chờ"
        worker.st = {f"k{i}": {"img": f"m{i}"} for i in range(250)}
        worker.image_failed = lambda k, msg: self.failed.append(k)
        def call(method, path, body=None, **kw):
            self.paths.append(path)
            return {"items": [{"id": i, "state": "queued"} for i in path.split("ids=")[1].split(",") if i != "m7"]}
        worker.call = call

    def tearDown(self):
        worker.call, worker.st, worker.IMAGES_VIA, worker.blocked, worker.image_failed = self.old

    def test_only_the_waiting_pictures_are_asked_for_200_at_a_time(self):
        worker.pump_images([f"k{i}" for i in range(250)])
        self.assertEqual([len(p.split("ids=")[1].split(",")) for p in self.paths], [200, 50])
        self.assertEqual(self.failed, ["k7"])                       # không trả về nghĩa là ảnh không còn


class HeldSceneTest(unittest.TestCase):
    """Cảnh trẻ em có thể gặp nguy: không gửi vẽ khung, không dựng clip, ảnh đang vẽ dở cũng không nhận (13/12/2026)."""

    def setUp(self):
        self.old = (worker.call, worker.st, worker.IMAGES_VIA, worker.HELD, worker.save, worker.needs)
        worker.HELD, worker.save, worker.needs = {"bai999a-F"}, lambda *a, **k: None, lambda k: None
        self.paths = []
        worker.call = lambda method, path, body=None, **kw: self.paths.append(path) or {"items": [{"id": "m1", "state": "done"}]}
        worker.IMAGES_VIA, worker.st = "vidgen", {"bai999a-F": {"img": "m1"}}

    def tearDown(self):
        worker.call, worker.st, worker.IMAGES_VIA, worker.HELD, worker.save, worker.needs = self.old

    def test_the_frame_and_the_clip_made_from_it_are_blocked(self):
        self.assertTrue(worker.blocked("bai999a-F"))
        self.assertTrue(worker.blocked("bai999a-c2"))               # clip thứ 2 dựng từ khung F

    def test_a_picture_already_being_drawn_is_dropped(self):
        with contextlib.redirect_stdout(io.StringIO()): worker.pump_images(["bai999a-F"])
        self.assertNotIn("bai999a-F", worker.st)
        self.assertFalse(any("/file" in p for p in self.paths))


class ClipsOnlyForReviewedScenesTest(unittest.TestCase):
    """Thầy 13/12/2026: «Nếu có cảnh nào được duyệt thì mới làm video, chưa duyệt thì đừng làm» (thay cho quay song song).
    Duyệt là người bấm [Đạt] ở trang Duyệt nhanh; máy soát chấm đạt chưa tính."""

    FRAMES = [f"bai999{x}-{f}" for x in "ab" for f in ("den", "F", "T", "P")]
    CLIPS = [f"bai999{x}-c{n}" for x in "ab" for n in (1, 2, 3, 4)]

    def setUp(self):
        names = ("st", "verdicts", "seeds", "BOOK_FILMS", "CLIP_AHEAD", "md5", "needs", "held", "call", "save", "via_api", "soat_anh")
        self.old = {n: getattr(worker, n, None) for n in names}
        self.gate, worker.soat.gate = worker.soat.gate, lambda *a: None
        worker.BOOK_FILMS, worker.CLIP_AHEAD, worker.seeds = {"bai999a", "bai999b"}, 3, {}
        worker.soat_anh = lambda k: ([], None)
        self.strict, worker.soat.strict_faults = worker.soat.strict_faults, lambda path: []
        worker.st = {k: {"file": "x"} for k in self.FRAMES}
        worker.verdicts = {k: {"ok": True, "md5": "m"} for k in self.FRAMES}
        worker.md5, worker.held, worker.save, worker.via_api = (lambda k: "m"), (lambda k: False), (lambda *a, **k: None), (lambda k: False)
        worker.needs = lambda k: f"{k[:-3]}-{('den', 'F', 'T', 'P')[int(k[-1]) - 1]}" if k[-2] == "c" else None
        self.exists, worker.os.path.exists = worker.os.path.exists, lambda p: True
        self.calls = []
        def call(method, path, body=None, **kw):
            self.calls.append((method, path, body))
            return {"jobs": [{"id": f"j{n}"} for n in range(len((body or {}).get("jobs", [])))]}
        worker.call = call
        self.keys = self.FRAMES + self.CLIPS

    def tearDown(self):
        worker.soat.strict_faults = self.strict
        for n, v in self.old.items(): setattr(worker, n, v)
        worker.soat.gate, worker.os.path.exists = self.gate, self.exists

    def approve(self, *frames):
        for k in frames: worker.verdicts[k]["human"] = True

    def clips(self):
        return [k for k in worker.admit(self.keys) if "-c" in k]

    def checker(self, bad=(), down=False):
        """Máy soát giả: trả danh sách ảnh đã kiểm."""
        seen = []
        def soat_anh(key):
            if down: raise OSError("máy soát tắt")
            seen.append(key)
            return (["người: thấy 3, kịch bản 2"] if key in bad else []), None
        worker.soat_anh = soat_anh
        return seen

    def film(self):
        with contextlib.redirect_stdout(io.StringIO()): return self.clips()

    def test_a_scene_passed_by_the_machine_is_checked_again_and_filmed(self):
        """Thầy 16/12/2026: ảnh xong thì quay phim, nhớ kiểm ảnh trước khi quay."""
        seen = self.checker()
        self.assertEqual(self.film(), self.CLIPS[:3])
        self.assertEqual(seen, self.FRAMES[:3])

    def test_a_bad_picture_is_skipped_for_the_next_one_and_never_redrawn(self):
        """Thầy 16/12/2026: «nếu ảnh bị lỗi thì chuyển sang ảnh tiếp theo (chứ đừng sinh lại ảnh)»."""
        self.checker(bad={"bai999a-F"})
        self.assertEqual(self.film(), ["bai999a-c1", "bai999a-c3", "bai999a-c4"])
        self.assertFalse(worker.verdicts["bai999a-F"]["ok"])
        self.assertEqual(worker.verdicts["bai999a-F"]["bo_qua"], ["người: thấy 3, kịch bản 2"])
        self.assertNotIn("bai999a-F", worker.seeds)

    def test_a_picture_is_checked_only_once_and_an_approved_one_not_at_all(self):
        seen = self.checker()
        self.approve("bai999a-den")
        self.film(); self.film()
        self.assertEqual(seen, ["bai999a-F", "bai999a-T"])

    def test_nothing_is_filmed_or_marked_bad_while_the_checker_is_down(self):
        self.checker(down=True)
        self.assertEqual(self.film(), [])
        self.assertTrue(worker.verdicts["bai999a-den"]["ok"])

    def test_an_approval_of_an_older_picture_does_not_count(self):
        self.checker()
        worker.verdicts = {k: {"ok": True, "md5": "old", "human": True} for k in self.FRAMES}
        self.assertEqual(self.film(), [])

    def test_scene_clips_go_before_portrait_clips(self):
        self.approve(*self.FRAMES)
        self.assertEqual(worker.admit(["fam-rosie_b9-c2"] + self.keys)[:3], self.CLIPS[:3])

    def test_only_a_few_clips_wait_at_a_time(self):
        self.approve(*self.FRAMES)
        self.assertEqual(self.clips(), self.CLIPS[:3])

    def test_cancelled_clip_jobs_do_not_hold_places_in_the_line(self):
        self.approve(*self.FRAMES)
        worker.st.update({f"bai999a-c{n}": {"job": f"j{n}", "huy": True} for n in (1, 2, 3)})
        self.assertEqual(self.clips(), ["bai999a-c4", "bai999b-c1", "bai999b-c2"])

    def test_a_started_clip_of_an_unapproved_scene_gets_no_new_job(self):
        worker.st["bai999a-c1"] = {"tries": 1}
        worker.enqueue(["bai999a-c1"])
        self.assertEqual(self.calls, [])

    def test_queued_jobs_for_unapproved_scenes_are_cancelled_and_made_clips_stay(self):
        self.approve("bai999a-F")
        worker.st.update({"bai999a-c1": {"job": "j1"}, "bai999a-c2": {"job": "j2"}, "bai999a-c3": {"job": "j3", "file": "x"}})
        with contextlib.redirect_stdout(io.StringIO()): worker.drop_unreviewed(self.keys)
        self.assertEqual([(m, p) for m, p, _ in self.calls], [("DELETE", "/jobs/j1")])
        self.assertNotIn("bai999a-c1", worker.st)
        self.assertEqual(sorted(k for k in worker.st if "-c" in k), ["bai999a-c2", "bai999a-c3"])

    def test_a_clip_that_failed_five_times_leaves_its_place_to_the_next_one(self):
        self.approve(*self.FRAMES)
        keep, worker.soat.KEEP_FRAMES = worker.soat.KEEP_FRAMES, True
        self.addCleanup(setattr, worker.soat, "KEEP_FRAMES", keep)
        worker.st.update({"bai999a-c1": {"job": "j1"}, "bai999a-c2": {"job": "j2"}})
        worker.verdicts["bai999a-c1"] = {"ok": False, "fails": 47, "tries": 1, "problems": ["im lặng quá dài"]}
        worker.verdicts["bai999a-c2"] = {"ok": False, "fails": 4, "tries": 1, "problems": ["im lặng quá dài"]}
        with contextlib.redirect_stdout(io.StringIO()): worker.drop_given_up(self.keys)
        self.assertEqual([(m, p) for m, p, _ in self.calls if m == "DELETE"], [("DELETE", "/jobs/j1")])
        self.assertTrue(worker.verdicts["bai999a-c1"]["review"])
        self.assertEqual(self.clips(), ["bai999a-c2", "bai999a-c3", "bai999a-c4"])

    def test_a_given_up_clip_already_being_filmed_is_left_to_finish(self):
        keep, worker.soat.KEEP_FRAMES = worker.soat.KEEP_FRAMES, True
        self.addCleanup(setattr, worker.soat, "KEEP_FRAMES", keep)
        worker.st["bai999a-c1"] = {"job": "j1"}
        worker.verdicts["bai999a-c1"] = {"ok": False, "fails": 47, "problems": ["x"]}
        def busy(*a, **k): raise worker.urllib.error.HTTPError("", 409, "đang chạy", {}, None)
        worker.call = busy
        with contextlib.redirect_stdout(io.StringIO()): worker.drop_given_up(self.keys)
        self.assertEqual(worker.st["bai999a-c1"], {"job": "j1"})

    def test_clips_outside_the_books_are_left_alone(self):
        self.assertIn("fam-rosie_b9-c2", worker.admit(self.keys + ["fam-rosie_b9-c2"]))
        self.assertFalse(worker.awaiting_review("bai002c-c2"))

    def test_a_clip_set_aside_and_waiting_for_review_does_not_crash_the_queue_order(self):
        """13/12/2026: sweep cất clip cũ, enqueue không xếp vì cảnh chờ duyệt, arrange đọc st[k]["job"] → KeyError, dịch vụ khởi động lại."""
        worker.st["bai999a-c1"] = {"job": "j-that"}
        worker.arrange(["bai999a-c4", "bai999a-c1"])                 # c4 không có trong st
        orders = [b["order"] for m, p, b in self.calls if p == "/jobs/reorder"]
        self.assertEqual(orders, [])                                 # chỉ còn một việc: không cần sắp
        worker.st["bai999a-c2"] = {"job": "j-hai"}
        worker.arrange(["bai999a-c4", "bai999a-c1", "bai999a-c2"])
        self.assertEqual([b["order"] for m, p, b in self.calls if p == "/jobs/reorder"], [["j-that", "j-hai"]])

    def test_setting_aside_a_clip_that_waits_for_review_does_not_claim_to_redo_it(self):
        """Dòng «sinh lại bai606c-c2» làm người đọc nhật ký tưởng máy đang quay cảnh chưa duyệt."""
        out = io.StringIO()
        old = worker.soat.stale, worker.path_of, worker.seed_of
        worker.soat.stale, worker.path_of, worker.seed_of = (lambda *a: True), (lambda k: "x"), (lambda k: 21)
        self.exists_real, worker.os.path.exists = worker.os.path.exists, lambda p: False
        worker.st["bai999a-c1"] = {"file": "x"}
        try:
            with contextlib.redirect_stdout(out): worker.sweep(["bai999a-c1"])
        finally:
            worker.soat.stale, worker.path_of, worker.seed_of = old
            worker.os.path.exists = self.exists_real
        self.assertNotIn("sinh lại", out.getvalue())
        self.assertIn("cất clip cũ bai999a-c1", out.getvalue())


class WhileFilmingNothingIsRedrawn(unittest.TestCase):
    """Thầy 16/12/2026: đang quay phim thì không vẽ lại ảnh (vẽ lại phải đổi mô hình)."""
    KEY = "bai999z-F"

    def setUp(self):
        self.old = {n: getattr(worker, n) for n in ("st", "verdicts", "seeds", "md5", "save", "soat_anh", "redo_scene", "path_of")}
        self.keep, worker.soat.KEEP_FRAMES = worker.soat.KEEP_FRAMES, True
        worker.st, worker.seeds, worker.verdicts = {self.KEY: {"file": "x"}}, {}, {}
        worker.md5, worker.save, worker.path_of = (lambda k: "m"), (lambda *a, **k: None), (lambda k: "x")
        worker.soat_anh = lambda k: (["có chữ trong ảnh"], None)
        self.rewrites = []
        worker.redo_scene = lambda *a: self.rewrites.append(a)

    def tearDown(self):
        for n, v in self.old.items(): setattr(worker, n, v)
        worker.soat.KEEP_FRAMES = self.keep

    def test_a_new_picture_that_fails_is_only_marked(self):
        with contextlib.redirect_stdout(io.StringIO()): worker.verify(self.KEY)
        self.assertEqual(worker.verdicts[self.KEY]["bo_qua"], ["có chữ trong ảnh"])
        self.assertEqual((worker.seeds, self.rewrites), ({}, []))

    def test_the_hold_file_decides_the_phase(self):
        self.assertFalse(worker.dang_quay_phim("idiom-film", "/không/có"))
        self.assertTrue(worker.dang_quay_phim("idiom-film-b", "/không/có"))
        self.assertFalse(worker.dang_quay_phim("idiom-film-b", __file__))


class StrictCheckBeforeFilming(unittest.TestCase):
    """Thầy 16/12/2026: «trước khi sinh video nhớ check lại ảnh cho kỹ» — 34 ảnh thầy chê đều qua được máy soát cũ."""
    CLIP, FRAME = "bai999z-c1", "bai999z-F"

    def setUp(self):
        self.old = {n: getattr(worker, n) for n in ("verdicts", "md5", "save", "soat_anh", "path_of", "needs", "book_clip")}
        self.strict = worker.soat.strict_faults
        worker.verdicts = {self.FRAME: {"ok": True, "md5": "m"}}
        worker.md5, worker.save, worker.path_of = (lambda k: "m"), (lambda *a, **k: None), (lambda k: "x")
        worker.needs, worker.book_clip = (lambda k: self.FRAME), (lambda k: True)
        worker.soat_anh = lambda k: ([], None)

    def tearDown(self):
        for n, v in self.old.items(): setattr(worker, n, v)
        worker.soat.strict_faults = self.strict

    def check(self, faults):
        worker.soat.strict_faults = lambda path: faults
        with contextlib.redirect_stdout(io.StringIO()): self.assertTrue(worker.kiem_truoc_quay(self.CLIP))

    def test_a_picture_the_strict_question_doubts_is_not_filmed_but_stays_passed(self):
        """Video web dựng từ ảnh chỉ nhận khung `ok` (build_anh.passed): nghi ngờ thì không quay, không được đánh trượt."""
        self.check(["con vật có tay người"])
        entry = worker.verdicts[self.FRAME]
        self.assertEqual((entry["ok"], entry["nghi"]), (True, ["con vật có tay người"]))
        self.assertNotIn("bo_qua", entry)
        self.assertTrue(worker.awaiting_review(self.CLIP))

    def test_a_doubted_picture_is_not_asked_about_again(self):
        self.check(["con vật có tay người"])
        worker.soat.strict_faults = lambda path: self.fail("hỏi lại ảnh đã nghi")
        with contextlib.redirect_stdout(io.StringIO()): self.assertTrue(worker.kiem_truoc_quay(self.CLIP))

    def test_a_picture_passing_both_may_be_filmed(self):
        self.check([])
        self.assertFalse(worker.awaiting_review(self.CLIP))

    def test_a_picture_only_checked_the_old_way_is_checked_again(self):
        worker.verdicts[self.FRAME]["truoc_quay"] = "m"
        self.assertTrue(worker.awaiting_review(self.CLIP))


class WrongPersonStopsAFrame(unittest.TestCase):
    """27/12/2026: khung vẽ sai người (Grace thành đàn ông có râu) không được quay, không được vào video dựng từ ảnh."""
    def check(self, key="bai634f-den", cast=("pennington_b7", "grace_b7"), here=True, inspected=(), found=("sai nhân vật: Officer Grace (có râu)",), swapped=()):
        asked = []
        film = {"shots": [{"who": list(cast)}] * 4}
        with mock.patch.object(worker.soat, "inspect", lambda k, p: list(inspected)), mock.patch.object(worker.soat, "action_due", lambda k, e: False), \
             mock.patch.object(worker.soat, "wrong_people", lambda path, portraits: asked.append(portraits) or list(found)), \
             mock.patch.object(worker.soat, "swapped_clothes", lambda path, portraits: list(swapped)), \
             mock.patch.object(worker.os.path, "exists", lambda p: here), mock.patch("doi_canh.find", lambda code: ("p", {}, film) if code == "bai634f" else None):
            return worker.soat_anh(key), asked

    def test_the_wrong_person_is_a_fault_of_the_frame(self):
        (problems, action), asked = self.check()
        self.assertEqual((problems, action), (["sai nhân vật: Officer Grace (có râu)"], None))
        self.assertEqual([[n, p.rpartition("/")[2]] for n, p in asked[0]], [["Mrs. Pennington", "pennington_b7.png"], ["Officer Grace", "grace_b7.png"]])

    def test_the_right_people_in_each_others_clothes_are_a_fault_too(self):                       # bai620c-F, 29/12/2026
        fault = "mặc nhầm áo của nhau: Nina mặc áo của Officer Grace (yellow hoodie)"
        self.assertEqual(self.check(found=(), swapped=(fault,))[0], ([fault], None))
        self.assertEqual(self.check(found=())[0], ([], None))

    def test_a_scene_with_its_own_people_is_compared_with_them(self):                               # bai660c-T, P, 01/01/2027: cảnh 3, 4 đổi sang Oscar mà vẫn bị đòi đủ Ivy và Penny của cảnh 1
        film = {"shots": [{"who": ["ivy_b12", "penny_b12"]}, {"who": ["ivy_b12", "penny_b12"]}, {"who": ["ivy_b12", "oscar_b12"]}, {"who": ["penny_b12", "oscar_b12", "pepper_b12"]}]}
        with mock.patch.object(worker.os.path, "exists", lambda p: True), mock.patch("doi_canh.find", lambda code: ("p", {}, film)):
            files = lambda key: [p.rpartition("/")[2] for _, p in worker.portraits(key)]
            self.assertEqual(files("bai660c-T"), ["ivy_b12.png", "oscar_b12.png"])
            self.assertEqual(files("bai660c-P"), ["penny_b12.png", "oscar_b12.png"])

    def test_a_scene_edited_from_the_previous_picture_keeps_the_people_of_that_picture(self):
        film = {"shots": [{"who": ["ivy_b12", "penny_b12"]}, {"who": ["marcus_b12", "oscar_b12"]}, {"who": [], "ref": "F"}, {"who": ["ivy_b12"]}]}
        with mock.patch.object(worker.os.path, "exists", lambda p: True), mock.patch("doi_canh.find", lambda code: ("p", {}, film)):
            self.assertEqual([p.rpartition("/")[2] for _, p in worker.portraits("bai660c-T")], ["marcus_b12.png", "oscar_b12.png"])

    def test_animals_have_no_portrait_to_compare(self):
        _, asked = self.check(cast=("tilly_b8", "pepper_b8"))
        self.assertEqual([n for n, _ in asked[0]], ["Tilly"])

    def test_a_frame_already_faulty_or_a_clip_or_a_book_1_film_is_not_asked(self):
        self.assertEqual(self.check(inspected=("có chữ",))[1], [])
        self.assertEqual(self.check(key="bai634f-c1")[1], [])
        self.assertEqual(self.check(key="bai002a-F")[1], [])

    def test_a_missing_portrait_file_is_skipped(self):
        self.assertEqual(self.check(here=False)[1], [[]])


class CapInClipPrompt(unittest.TestCase):
    def prompt(self, who):
        shot = {"who": [who], "ref": None, "img": "x", "before": "b", "voice": "a man", "en": "Hello there.", "after": "a", "sec": 10}
        with mock.patch.dict(worker.LESSON_FILMS, {"bai999z": {"shots": [shot] * 4}}), mock.patch.object(worker, "b64", lambda p: ""), \
             mock.patch.object(worker, "seed_of", lambda k: 1):
            return worker.lesson_body("bai999z-c1", 1)["prompt"]

    def test_the_grandfather_is_told_to_keep_his_cap_on(self):
        self.assertIn(worker.KEEP_CAP, self.prompt("arthur_b4"))
        self.assertNotIn(worker.KEEP_CAP, self.prompt("june_b4"))

    def test_the_spoken_line_stays_last(self):
        self.assertTrue(self.prompt("arthur_b4").endswith("Hello there."))


class ClipPromptKeepsStill(unittest.TestCase):
    def prompt(self, who):
        shot = {"who": who, "ref": None, "img": "x", "before": "b", "voice": "a man", "en": "Hello there.", "after": "a", "sec": 10}
        with mock.patch.dict(worker.LESSON_FILMS, {"bai999z": {"shots": [shot] * 4}}), mock.patch.object(worker, "b64", lambda p: ""), \
             mock.patch.object(worker, "seed_of", lambda k: 1):
            return worker.lesson_body("bai999z-c1", 1)["prompt"]

    def test_movements_stay_small_and_the_line_stays_last(self):
        p = self.prompt(["claire_b2"])
        self.assertIn(worker.KEEP_STILL, p)
        self.assertNotIn(worker.QUIET_PET, p)
        self.assertTrue(p.endswith("Hello there."))

    def test_a_pet_in_the_scene_is_told_to_stay_quiet(self):
        self.assertIn(worker.QUIET_PET, self.prompt(["arthur_b2", "biscuit_b2"]))


class ReviewOrderTest(unittest.TestCase):
    """13/12/2026: hàng clip không bao giờ cạn nên clip dựng xong không được soát; dồn đủ CLIP_BACKLOG thì soát trước."""

    def test_pictures_are_reviewed_at_once(self):
        self.assertEqual(worker.review_now(["bai999a-F", "bai999a-c1"]), ["bai999a-F"])

    def test_clips_wait_until_enough_have_piled_up(self):
        clips = [f"bai999a-c{n}" for n in (1, 2, 3, 4)]
        self.assertEqual(worker.review_now(clips[:worker.CLIP_BACKLOG - 1]), [])
        self.assertEqual(worker.review_now(clips), clips)


class SignsAreNoReasonToRewrite(unittest.TestCase):
    """Biển chữ méo ở nền: viết lại cảnh không xoá được biển, chỉ đổi hạt giống. Cảnh có giấy, sách thì vẫn đổi đề."""

    def due(self, problems, paper):
        import doi_canh
        with mock.patch.object(worker.soat, "paper_scene", lambda k: paper), mock.patch.object(doi_canh, "rewrite", return_value=None) as rewrite, \
             mock.patch.dict(worker.verdicts, {"bai999a-F": {"ok": False, "fails": 3}}):
            worker.redo_scene("bai999a-F", problems)
        return rewrite.called

    def test_rule(self):
        self.assertFalse(self.due([worker.soat.SCRIBBLE], False))
        self.assertTrue(self.due([worker.soat.SCRIBBLE], True))
        self.assertTrue(self.due([worker.soat.SCRIBBLE, "người: thấy 3, kịch bản 2"], False))


    def test_a_frame_stuck_on_garbled_signs_moves_to_a_plain_place(self):
        import doi_canh
        with mock.patch.object(worker.soat, "paper_scene", lambda k: False), mock.patch.object(doi_canh, "plain_place", return_value=({"x": 1}, [1, 2])), \
             mock.patch.object(worker, "adopt_scene") as adopt, mock.patch.object(worker, "save"), \
             mock.patch.dict(worker.verdicts, {"bai999a-F": {"ok": False, "fails": 3, "tries": 3}}):
            worker.redo_scene("bai999a-F", [worker.soat.SCRIBBLE])
            self.assertEqual(worker.verdicts["bai999a-F"]["tries"], 0)
        self.assertEqual([c.args[0] for c in adopt.call_args_list], ["bai999a-F", "bai999a-T"])


class BlankPaperTest(unittest.TestCase):
    def prompt(self, img):
        film = {"bai999z": {"shots": [{"who": [], "ref": None, "img": img}]}}
        with mock.patch.dict(worker.LESSON_FILMS, film):
            return worker.frame_parts("bai999z-den")[0]

    def test_paper_and_books_are_asked_to_be_blank(self):
        self.assertIn(worker.BLANK_PAPER, self.prompt("she balances a giant paper bill"))
        self.assertIn(worker.BLANK_PAPER, self.prompt("he opens a big book"))

    def test_signs_in_public_places_are_asked_to_be_plain(self):
        for place in ("at the county fair", "on a quiet city sidewalk", "in the cozy public library", "at the outdoor fruit market"):
            self.assertIn(worker.PLAIN_SIGNS, self.prompt(f"{place}, she kicks a ball"), place)
        self.assertNotIn(worker.PLAIN_SIGNS, self.prompt("in a cozy living room, she sets down a shopping bag"))

    def test_other_scenes_are_left_as_written(self):
        self.assertNotIn(worker.BLANK_PAPER, self.prompt("she kicks a ball"))


class TheAdultPortraitGoesFirstAfterExtraPeople(unittest.TestCase):
    """Thử 15/12, 40 cặp: chân dung trẻ đứng đầu thì máy hay giữ đứa trẻ đó rồi vẽ thêm đứa nữa. Đưa người lớn lên đầu chữa được,
    nhưng có lúc lại nhân đôi người lớn, nên chỉ xen kẽ sau khi khung đã trượt vì thừa người."""

    def refs(self, thua, who=("rosie_b2", "arthur_b2"), ref=None):
        who = list(who)
        shots = [{"who": who, "ref": None, "img": "they stand"}, {"who": who, "ref": None, "img": "they sit"},
                 {"who": who, "ref": ref, "img": "they wave"}]
        with mock.patch.dict(worker.LESSON_FILMS, {"bai999z": {"shots": shots}}), mock.patch.object(worker, "path_of", lambda key: key), \
                mock.patch.dict(worker.verdicts, {"bai999z-T": {"thua": thua}}):
            return worker.frame_parts("bai999z-T")[1]

    def test_the_first_drawing_keeps_the_usual_order(self):
        self.assertEqual(self.refs(0), ["nv_rosie_b2", "nv_arthur_b2"])

    def test_after_an_extra_person_the_adult_leads(self):
        self.assertEqual(self.refs(1), ["nv_arthur_b2", "nv_rosie_b2"])

    def test_the_two_orders_take_turns(self):
        self.assertEqual(self.refs(2), ["nv_rosie_b2", "nv_arthur_b2"])
        self.assertEqual(self.refs(3), ["nv_arthur_b2", "nv_rosie_b2"])

    def test_children_and_pets_keep_their_order_behind_the_adult(self):
        self.assertEqual(self.refs(1, ("rosie_b2", "biscuit_b2", "arthur_b2")), ["nv_arthur_b2", "nv_rosie_b2", "nv_biscuit_b2"])

    def test_a_frame_edited_from_an_earlier_one_is_left_alone(self):                # trường hợp này chưa thử
        self.assertEqual(self.refs(1, ref="F"), ["bai999z-F", "nv_rosie_b2", "nv_arthur_b2"])


class AShotWithNoReferenceStillGetsPortraits(unittest.TestCase):
    """Cảnh thứ ba lấy người từ khung F nên không ghi `who`; bỏ ảnh mẫu thì phải gửi chân dung của cặp đó, không thì máy vẽ ra người lạ (14/12/2026)."""

    def refs(self, third_who, third_ref):
        pair = ["rosie_b2", "june_b2"]
        shots = [{"who": pair, "ref": None, "img": "they stand"}, {"who": pair, "ref": None, "img": "they sit"},
                 {"who": third_who, "ref": third_ref, "img": "they wave"}]
        with mock.patch.dict(worker.LESSON_FILMS, {"bai999z": {"shots": shots}}), mock.patch.object(worker, "path_of", lambda key: key):
            return worker.frame_parts("bai999z-T")[1]

    def test_no_reference_and_no_names_uses_the_pair_of_the_second_shot(self):
        self.assertEqual(self.refs([], None), ["nv_rosie_b2", "nv_june_b2"])

    def test_a_reference_picture_alone_is_still_enough(self):
        self.assertEqual(self.refs([], "F"), ["bai999z-F"])

    def test_names_written_on_the_shot_win(self):
        self.assertEqual(self.refs(["ivy_b2"], None), ["nv_ivy_b2"])


class ACharacterIsDescribedOnlyOnce(unittest.TestCase):
    """Cả cụm tả lặp lần hai trong một đề thì máy vẽ hay vẽ người đó thành hai (lượt đầu thừa người 18% so với 13%, 14/12/2026)."""

    GIRL = "the little curly-haired girl in a yellow polka dot sundress"
    MAN = "the tall bearded grandfather in a red flat cap"

    def test_the_prompt_sent_to_the_image_machine_names_her_in_full_once(self):
        img = f"at the playground, {self.MAN} and {self.GIRL} play while a fan lifts {self.GIRL}'s skirt.; exactly two people"
        shots = [{"who": ["arthur_b6", "rosie_b6"], "ref": None, "img": img}, {"who": ["arthur_b6", "rosie_b6"], "ref": None, "img": "they sit"}]
        with mock.patch.dict(worker.LESSON_FILMS, {"bai999z": {"shots": shots}}), mock.patch.object(worker, "path_of", lambda key: key):
            prompt = worker.frame_parts("bai999z-den")[0]
        self.assertEqual(prompt.count(self.GIRL), 1)
        self.assertIn("lifts the girl's skirt", prompt)

    def test_two_of_a_kind_keep_the_word_that_tells_them_apart(self):
        a, b = "the strong athletic woman in an olive green jacket", "the elegant woman in a burgundy turtleneck"
        with mock.patch.dict(worker.books.TAGS, {"dani_z": a, "amara_z": b}):
            img = worker.books.once(f"at home, {a} shows {b} a box and {a} smiles at {b}.", ["dani_z", "amara_z"])
        self.assertEqual(img, f"at home, {a} shows {b} a box and the strong athletic woman smiles at the elegant woman.")


class AThirdShotThatKeepsAddingPeopleIsDrawnFromPortraits(unittest.TestCase):
    """Ảnh khung trước làm mẫu khiến máy giữ nguyên người cũ rồi vẽ thêm một người làm hành động mới
    (cậu bé áo lavender ở cảnh ba: 29/48 lượt, 14/12/2026). Đổi lời đề đã thử, không giảm."""

    IMG = ("at the diner, the same scene as the reference picture with the same two people and nobody else: "
           "she hugs a stuffed dog while he points at the window.; exactly two people")

    def parts(self, verdict):
        pair = ["rosie_b2", "june_b2"]
        shots = [{"who": pair, "ref": None, "img": "they stand"}, {"who": pair, "ref": None, "img": "they sit"},
                 {"who": [], "ref": "F", "img": self.IMG}]
        with mock.patch.dict(worker.LESSON_FILMS, {"bai999z": {"shots": shots}}), mock.patch.object(worker, "path_of", lambda key: key), \
             mock.patch.dict(worker.verdicts, {"bai999z-T": verdict}):
            return worker.frame_parts("bai999z-T")

    def test_after_two_rejections_for_extra_people_only_the_portraits_are_sent(self):
        prompt, refs = self.parts({"ok": False, "thua": 2})
        self.assertEqual(refs, ["nv_rosie_b2", "nv_june_b2"])
        self.assertNotIn("the same scene as the reference picture", prompt)
        self.assertNotIn("keep the same place", prompt)
        self.assertIn("New scene: at the diner, she hugs a stuffed dog", prompt)

    def test_a_frame_caught_doing_the_wrong_thing_is_redrawn_from_portraits(self):
        # sửa từ khung F thì lần vẽ lại duy nhất chép y hành động của khung F (bai646c-T, 14/12/2026)
        self.assertEqual(self.parts({"ok": False, "hanh_dong": "sai hành động: x"})[1], ["nv_rosie_b2", "nv_june_b2"])

    def test_the_cap_sentence_does_not_name_a_fabric(self):
        # mỗi Book ông đội mũ một kiểu; nêu «tweed» khi mũ màu đỏ tía thì máy đội thêm mũ tweed cho người đàn ông kia (bai646c-F)
        prompt = self.cap_prompt(["rosie_b10", "arthur_b10"])
        self.assertIn("flat cap", prompt)
        self.assertNotIn("tweed", prompt)

    def test_no_cap_or_beard_sentence_when_another_grey_haired_man_is_there(self):
        # câu dặn «the old grandfather ... white beard» lan sang ông Pike: mọc râu, đội thêm mũ (bai646c-den, 14/12/2026)
        for other in ("pike_b10", "dalton"):
            prompt = self.cap_prompt([other, "arthur_b10"])
            self.assertNotIn("beard", prompt, other)
            self.assertNotIn("flat cap", prompt, other)

    def cap_prompt(self, pair):
        shots = [{"who": pair, "ref": None, "img": "they stand"}, {"who": pair, "ref": None, "img": "they sit"}]
        with mock.patch.dict(worker.LESSON_FILMS, {"bai999z": {"shots": shots}}), mock.patch.object(worker, "path_of", lambda key: key):
            return worker.frame_parts("bai999z-F")[0]

    def test_one_rejection_still_edits_from_the_previous_frame(self):
        prompt, refs = self.parts({"ok": False, "thua": 1})
        self.assertEqual(refs, ["bai999z-F"])
        self.assertIn("the same scene as the reference picture", prompt)


class RejectedFramesDoNotWaitForAClip(unittest.TestCase):
    """27/12/2026: 20 khung sai nhân vật bị chê đứng yên, vì vòng nhận góp ý rồi đi chờ một clip ở cuối hàng GPU, vòng sau mới cất khung cũ."""

    def test_a_frame_rejected_this_round_is_sent_for_redrawing_this_round(self):
        class Stop(Exception): pass
        st, seeds, seen = {"bai999z-F": {"file": "/x.png", "seed": 11}}, {}, []
        def reject(): seeds["bai999z-F"] = 21
        def pump(keys): seen.append("bai999z-F" in st); raise Stop
        nothing = lambda *a, **k: None
        with mock.patch.multiple(worker, st=st, seeds=seeds, verdicts={}, KIND="idiom-film-b", PUMP=None, save=nothing, revive=nothing, close_notes=nothing,
                                 drop_unreviewed=nothing, drop_given_up=nothing, mon_duoc_lam=nothing, admit=lambda k: k, awaiting_review=lambda k: False,
                                 path_of=lambda k: "/khong-co.png", take_reviews=reject, pump_images=pump), \
             mock.patch.object(worker.soat, "retry_reviews", nothing), mock.patch.object(worker.soat, "retry_errors", nothing), \
             mock.patch.object(worker, "dang_quay_phim", lambda *a: False), contextlib.redirect_stdout(io.StringIO()), self.assertRaises(Stop):
            worker.serve_keys(["bai999z-F"], {})
        self.assertEqual(seen, [False])


class ThePromptSaysWhoIsWho(unittest.TestCase):
    """27/12/2026: vẽ lại 6 khung sai người, 5 khung vẫn lẫn mặt hay đổi áo. Lời đề chỉ gọi «the doctor in a sky blue lab coat», không nói là phụ nữ."""
    TAGS = {"amara_b99": "The doctor in a sky blue lab coat", "dalton_b99": "The man in a blue cardigan", "pepper_b99": "The parrot"}
    IMG = "The man in a blue cardigan lifts a melon while the doctor in a sky blue lab coat pets The parrot."

    def prompt(self, who, ref=None, part="P", img=IMG):
        shots = [{"who": who, "ref": None, "img": "they stand"}] * 2 + [{"who": [] if ref else who, "ref": ref, "img": img}, {"who": who, "ref": None, "img": img}]
        with mock.patch.dict(worker.LESSON_FILMS, {"bai999z": {"shots": shots}}), mock.patch.dict(worker.books.TAGS, self.TAGS), \
             mock.patch.object(worker, "path_of", lambda key: key):
            return worker.frame_parts("bai999z-" + part)[0]

    def test_each_person_is_tied_to_a_face_and_a_portrait_where_first_named(self):
        text = self.prompt(["amara_b99", "pepper_b99", "dalton_b99"])
        self.assertIn("the doctor in a sky blue lab coat (reference picture 1, a Black woman", text)
        self.assertIn("The man in a blue cardigan (reference picture 3, a tall Black man", text)
        self.assertIn("pets The parrot.", text)
        self.assertEqual(text.count("sky blue lab coat"), 1)            # gọi đủ cụm tả hai lần thì máy vẽ người đó thành hai

    def test_a_frame_edited_from_the_previous_one_does_not_number_portraits(self):
        self.assertIn("the doctor in a sky blue lab coat (a Black woman", self.prompt(["amara_b99"], ref="F", part="T"))

    def test_a_name_that_owns_something_is_left_alone(self):
        self.assertIn("The parrot sits on the man in a blue cardigan's hat.", self.prompt(["dalton_b99"], img="The parrot sits on the man in a blue cardigan's hat."))

    def test_joe_wears_the_hat_of_that_book(self):
        # Không ghi mũ, hay ghi mũ rơm cho mọi Book, thì máy đưa mũ của ông cho ông Pike, ông Hobbs (bai621d-F, bai731c-P, 27/12/2026)
        for who, hat in (("joe_b5", "a wide straw hat"), ("joe_b27", "a cream headscarf"), ("joe_b9", "a yellow flat cap"), ("joe_b35", "a brown flat cap")):
            with mock.patch.dict(self.TAGS, {who: "The farmer"}):
                self.assertIn(f"The farmer (reference picture 1, a big man of sixty-one with a bushy white beard, a white mustache and {hat}) waves.",
                              self.prompt([who], img="The farmer waves."))

    def test_every_person_of_the_cast_has_a_face(self):
        import faces
        cast = {c["id"] for k, c in worker.BY_KEY.items() if k.startswith("nv_") and "_" not in c["id"]}
        self.assertEqual({w for w in cast if w in worker.book_plan.AGE and worker.book_plan.AGE[w]} - set(faces.FACES), set())


class WorkGoesOnWhileAClipWaits(unittest.TestCase):
    """27/12/2026: thợ đứng chờ một clip hơn một tiếng, 19 khung vẽ lại nằm im không soát, 44 góp ý không được nhận."""
    KEYS = ["bai998a-F", "bai998a-c1", "bai999z-F", "bai999z-c1", "bai999z-P"]

    def test_other_scenes_are_reviewed_swept_and_checked(self):
        did, nothing = [], lambda *a, **k: None
        with mock.patch.multiple(worker, KIND="idiom-film-b", take_reviews=lambda: did.append("góp ý"), sweep=lambda ks: did.append(("cất", ks)),
                                 pump_images=lambda ks: did.append(("ảnh", len(ks))), unchecked=lambda ks: list(self.KEYS)):
            worker.while_waiting("bai998a-c1", self.KEYS, lambda ks: did.append(("soát", ks)))
        rest = ["bai999z-F", "bai999z-c1", "bai999z-P"]
        self.assertEqual(did, ["góp ý", ("cất", rest), ("ảnh", 5), ("soát", ["bai999z-F", "bai999z-P"])])

    def test_trouble_in_the_side_work_does_not_lose_the_clip(self):
        def broken(): raise ValueError("góp ý hỏng")
        with mock.patch.multiple(worker, KIND="idiom-film-b", take_reviews=broken), contextlib.redirect_stdout(io.StringIO()) as out:
            worker.while_waiting("bai998a-c1", self.KEYS, None)
        self.assertIn("góp ý hỏng", out.getvalue())

    def finish_clip(self, reject):
        st = {"bai999z-F": {"file": "/x.png", "seed": 11}}; seeds = {}
        def run(job, key, shots):
            if reject: seeds["bai999z-F"] = 21
            return "/c.mp4", 1.0, {}
        nothing = lambda *a, **k: None
        with mock.patch.multiple(worker, st=st, seeds=seeds, run=run, save=nothing, blocked=nothing, via_api=nothing, needs=lambda k: "bai999z-F",
                                 call=lambda *a, **k: {"job": {"id": "1", "params": {"key": "bai999z-c2"}}}), \
             mock.patch.object(worker.ship, "upload", nothing), contextlib.redirect_stdout(io.StringIO()):
            worker.take(["bai999z-c2"], {}, True)
            return worker.soat.stale("bai999z-c2", st, seeds)

    def test_a_clip_whose_frame_was_rejected_meanwhile_is_filmed_again(self):
        self.assertTrue(self.finish_clip(reject=True))

    def test_a_clip_whose_frame_still_stands_is_kept(self):
        self.assertFalse(self.finish_clip(reject=False))


class Md5IsReadOncePerFile(unittest.TestCase):
    """15/12/2026: mỗi vòng serve_keys tính md5 hơn 3.000 ảnh (16 giây), chậm hơn ảnh về nên khung -T và -P đứng sau -den và -F mãi, không được soát."""

    def setUp(self):
        self.path = os.path.join(tempfile.mkdtemp(), "bai002c-P.png")
        worker.path_of_orig = worker.path_of
        worker.path_of = lambda key: self.path
        worker.MD5_CACHE.clear()

    def tearDown(self):
        worker.path_of = worker.path_of_orig

    def write(self, data, stamp):
        with open(self.path, "wb") as f: f.write(data)
        os.utime(self.path, ns=(stamp, stamp))

    def test_an_unchanged_file_is_hashed_once(self):
        self.write(b"abc", 1_000_000_000)
        with mock.patch("worker.hashlib.md5", wraps=worker.hashlib.md5) as hashed:
            first, second = worker.md5("k"), worker.md5("k")
        self.assertEqual(first, second)
        self.assertEqual(hashed.call_count, 1)

    def test_a_redrawn_file_is_hashed_again_even_with_the_same_size(self):
        self.write(b"abc", 1_000_000_000)
        before = worker.md5("k")
        self.write(b"abd", 2_000_000_000)
        self.assertNotEqual(worker.md5("k"), before)

    def test_a_missing_file_has_no_hash(self):
        self.assertIsNone(worker.md5("k"))


class TheLiveCheckAsksAboutTheAction(unittest.TestCase):
    def verify(self, key="bai999z-T", problems=(), why="another story", entry=None):
        state = {key: dict(entry or {})}
        with mock.patch.object(worker.soat, "inspect", return_value=list(problems)), \
             mock.patch.object(worker.soat, "wrong_action", return_value=why) as asked, \
             mock.patch.object(worker.soat, "record") as record, mock.patch.object(worker, "redo_scene") as redo, \
             mock.patch.object(worker, "path_of", lambda k: k), mock.patch.object(worker, "md5", lambda k: "m"), mock.patch.object(worker, "save"), \
             mock.patch.dict(worker.soat.LESSON_FILMS, {"bai999z": {"shots": []}}), mock.patch.dict(worker.verdicts, state):
            worker.verify(key)
        return asked.called, record.call_args.args[4], redo.called

    def test_a_clean_frame_with_the_wrong_action_is_recorded_and_the_scene_is_not_rewritten(self):
        self.assertEqual(self.verify(), (True, [worker.soat.ACTION + ": another story"], False))

    def test_the_right_action_passes(self):
        self.assertEqual(self.verify(why=None), (True, [], False))

    def test_other_faults_are_handled_first(self):
        self.assertEqual(self.verify(problems=["x"]), (False, ["x"], True))

    def test_a_frame_already_caught_once_is_not_asked_again(self):
        self.assertEqual(self.verify(entry={"hanh_dong": "x"}), (False, [], False))

    def test_clips_are_not_asked(self):
        self.assertEqual(self.verify(key="bai999z-c3"), (False, [], False))


class DungSoNguoi(unittest.TestCase):
    """27/12/2026: 35 clip mọc thêm người. Thử trên cùng hạt giống: chỉ nêu số người hết thừa 1/3 cảnh, thêm việc bỏ lời tả đầu cảnh thì 3/3,
    nhưng khi đó phải chỉ rõ người nói, không thì người khác mấp máy câu thoại (bai614f-c3)."""
    CAST = {"nv_grace_b3": {"voice": "a firm woman", "look": "The policewoman in a red jacket"}, "nv_penny_b3": {"voice": "a shrill woman", "look": "the tall woman in a blazer"}}

    def prompt(self, voice="a shrill woman", expect=None, before="the tall woman in a blazer walks to the door", after="she smiles"):
        first = dict(who=["penny_b3", "grace_b3"], ref=None, img="x", before="b", after="a", voice="a firm woman", en="Hi.", sec=10)
        shot = dict(first, who=[], ref="F", before=before, after=after, voice=voice, en="I needed some therapy.")
        expect = {"bai998a-T": worker.soat._e(2)} if expect is None else expect
        with mock.patch.dict(worker.LESSON_FILMS, {"bai998a": dict(shots=[first, first, shot, first])}), mock.patch.dict(worker.BY_KEY, self.CAST), \
             mock.patch.dict(worker.soat.EXPECT, expect), mock.patch.object(worker, "b64", lambda p: ""), contextlib.redirect_stdout(io.StringIO()):
            return worker.lesson_body("bai998a-c3", 41)["prompt"]

    def test_the_number_of_people_in_the_picture_is_stated(self):
        self.assertIn("the same two people already in the opening picture", self.prompt())
        self.assertIn("the same one person and the same one animal already", self.prompt(expect={"bai998a-T": worker.soat._e(1, 1)}))

    def test_a_scene_without_a_known_count_says_nothing_about_it(self):
        self.assertNotIn("already in the opening picture, from", self.prompt(expect={}))

    def undercounted(self, seen):
        """Lời tả ghi «exactly one person» mà danh sách hai người (45 cảnh Book 2–36); `seen`: máy đếm được mấy người trên khung đã duyệt."""
        shots = [dict(who=["penny_b3", "grace_b3"], ref=None, img="x", before="b", after="a", voice="v", en="Hi.", sec=10)]
        with mock.patch.dict(worker.LESSON_FILMS, {"bai998a": dict(shots=shots)}), mock.patch.dict(worker.BY_KEY, self.CAST), \
             mock.patch.object(worker.os.path, "exists", return_value=seen is not None), mock.patch.object(worker.soat, "_jpeg", lambda p: p), \
             mock.patch.object(worker.soat, "look_counts", return_value=seen or {}) as asked, mock.patch.dict(worker.soat.EXPECT, {"bai998a-den": worker.soat._e(1, 1)}):
            said = worker.same_people("bai998a-c1")
        if seen is not None: self.assertIn("bai998a-den", asked.call_args.args[0])
        return said

    def test_an_undercounted_scene_takes_the_number_from_the_approved_picture(self):
        """bai608d-c4: bỏ hẳn con số thì vẫn thừa một người (27/12/2026)."""
        self.assertIn("the same two people and the same one animal already", self.undercounted({"people": 2}))
        self.assertIn("the same one person and the same one animal already", self.undercounted({"people": 1}))

    def test_an_undercounted_scene_without_a_trustworthy_count_leaves_the_number_out(self):
        for seen in ({"people": 3}, {}, None):
            said = self.undercounted(seen)
            self.assertIn("the same people and the same one animal already", said); self.assertNotIn("person", said)

    def test_the_picture_is_only_read_when_the_script_undercounts(self):
        with mock.patch.object(worker.soat, "look_counts", side_effect=AssertionError("không cần đếm")): self.prompt()

    def test_the_speaker_is_named_and_the_opening_action_is_left_out(self):
        p = self.prompt()
        self.assertIn("The speaker is the tall woman in a blazer from the opening picture", p)
        self.assertNotIn("walks to the door", p)
        self.assertIn("The speaker is the policewoman in a red jacket from", self.prompt(voice="a firm woman"))

    def test_the_speaker_is_placed_in_the_picture_and_the_others_keep_their_lips_closed(self):
        """28/12/2026: chỉ tả áo quần thì 3 clip mới vẫn sai người nói (bai625b-c4, 634a-c4, 640e-c4)."""
        exists = worker.os.path.exists
        with mock.patch.object(worker.os.path, "exists", lambda p: "bai998a-T" in str(p) or exists(p)), mock.patch.object(worker.soat, "_jpeg", lambda p: p), \
             mock.patch.object(worker.soat, "look", return_value={"side": "right"}):
            p = self.prompt()
        self.assertIn("The speaker is the tall woman in a blazer on the right side of the opening picture, and only that mouth moves. "
                      "The other person listens with closed lips for the whole shot. ", p)

    def test_an_unclear_place_is_left_out(self):
        exists = worker.os.path.exists
        with mock.patch.object(worker.os.path, "exists", lambda p: "bai998a-T" in str(p) or exists(p)), mock.patch.object(worker.soat, "_jpeg", lambda p: p), \
             mock.patch.object(worker.soat, "look", return_value={"side": "unclear"}):
            self.assertIn("The speaker is the tall woman in a blazer from the opening picture, and only", self.prompt())

    def test_an_unknown_speaker_keeps_the_opening_action(self):
        p = self.prompt(voice="somebody else")
        self.assertNotIn("The speaker is ", p); self.assertIn("walks to the door", p)

    def test_the_longest_prompt_still_fits_and_ends_with_the_line(self):
        with mock.patch.object(worker, "reviewer_hint", lambda key: " The man holds nothing in his hands and looks at the kite." * 4):
            p = self.prompt(after="she smiles and waves " * 60)
        self.assertLessEqual(len(p), worker.PROMPT_MAX); self.assertTrue(p.endswith("I needed some therapy."))


class NoiSom(unittest.TestCase):
    """24/12/2026: thử trên 57 clip, «nói sớm» đạt 43/47, lời nhắc cũ 4/10 và cả 6 lần trượt đều vì im lặng đầu clip."""
    def test_moi_hat_giong_deu_xin_noi_ngay(self):
        shot = dict(who=["ben"], ref=None, before="a man waits", after="he smiles", voice="a man", en="Take it easy.", sec=10)
        worker.LESSON_FILMS["bai998a"] = dict(shots=[shot] * 4)
        keep, worker.b64 = worker.b64, lambda p: ""
        try:
            for seed in (11, 21, 31, 41, 51):
                self.assertIn("starts talking immediately", worker.lesson_body("bai998a-c1", seed)["prompt"])
        finally:
            worker.b64 = keep; del worker.LESSON_FILMS["bai998a"]

    def test_noi_muon_hai_lan_thi_bo_loi_ta_boi_canh(self):
        """26/12/2026: 4 clip nói muộn từ 3 lần liền dù đổi hạt; câu thoại phải đứng sát đầu lời nhắc hơn."""
        shot = dict(who=["ben"], ref=None, before="a man stands patiently waiting", after="he smiles", voice="a man", en="Take it easy.", sec=10)
        worker.LESSON_FILMS["bai998a"] = dict(shots=[shot] * 4)
        keep, worker.b64 = worker.b64, lambda p: ""
        try:
            for n, con in ((0, True), (1, True), (2, False), (3, False)):
                with mock.patch.dict(worker.verdicts, {"bai998a-c1": {"muon": n}}):
                    p = worker.lesson_body("bai998a-c1", 41)["prompt"]
                self.assertEqual("patiently waiting" in p, con, n)
                self.assertIn("starts talking immediately", p); self.assertTrue(p.endswith("Take it easy."))
                self.assertNotIn("while .", p)
        finally:
            worker.b64 = keep; del worker.LESSON_FILMS["bai998a"]

    def test_dem_so_lan_noi_muon(self):
        late = "im lặng quá dài đầu clip: tiếng nói đầu tiên lúc giây 6.9 (tối đa 3.5)"
        state, seeds = {}, {}
        worker.soat.record(state, seeds, "bai998a-c1", "a", [late], set()); self.assertEqual(state["bai998a-c1"]["muon"], 1)
        worker.soat.record(state, seeds, "bai998a-c1", "b", ["lỗi khác"], set()); self.assertEqual(state["bai998a-c1"]["muon"], 1)
        worker.soat.record(state, seeds, "bai998a-c1", "c", [late], set()); self.assertEqual(state["bai998a-c1"]["muon"], 2)
        worker.soat.record(state, seeds, "bai998a-c1", "d", [], set()); self.assertNotIn("muon", state["bai998a-c1"])


if __name__ == "__main__":
    unittest.main()
