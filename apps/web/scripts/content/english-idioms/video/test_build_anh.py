"""Chạy: python3 -m unittest test_build_anh (trong thư mục video). Video thành ngữ Book 2+ dựng từ clip đã đạt hoặc 4 ảnh phim; không gọi mạng, không dựng."""
import ast, hashlib, json, os, sys, tempfile, threading, types, unittest, urllib.error

fake = types.ModuleType("vidgen")
fake.call = lambda *a, **k: None
sys.modules.setdefault("vidgen", fake)

import build_anh as b

HERE = os.path.dirname(os.path.abspath(__file__))


def film(n=4):
    return {"idiom": "out of shape", "hl": "x", "en": "unfit",
            "shots": [{"en": f"Line {i}.", "voice": "a cheerful little American girl, bright clear voice"} for i in range(1, n + 1)]}


class Stage:
    """Thư mục out-b giả: khung, clip và bản soát."""
    def __init__(self):
        self.dir = tempfile.mkdtemp()
        os.makedirs(os.path.join(self.dir, "khung-bai")); os.makedirs(os.path.join(self.dir, "clips"))
        self.verdicts = {}

    def put(self, key, ok=True, human=False, data=None, stale=False):
        is_clip = key.rsplit("-", 1)[1][0] == "c"
        path = os.path.join(self.dir, "clips" if is_clip else "khung-bai", key + (".mp4" if is_clip else ".png"))
        data = data or key.encode()
        with open(path, "wb") as f: f.write(data)
        digest = hashlib.md5(b"other" if stale else data).hexdigest()
        self.verdicts[key] = {"ok": ok, "md5": digest, **({"human": True} if human else {})}
        return path

    def keep(self, code, n):
        frame = os.path.join(self.dir, "khung-bai", f"bai{code}-{b.FRAMES[n - 1]}.png")
        path = b.kept_take(self.dir, code, n, b.file_md5(frame))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f: f.write(b"old take")
        return path

    def frames(self, code, **kw):
        for part in b.FRAMES: self.put(f"bai{code}-{part}", **kw)


class ScenesTest(unittest.TestCase):
    def test_four_passed_frames_make_four_picture_scenes(self):
        s = Stage(); s.frames("606a")
        scenes, why = b.scenes_of("606a", film(), s.verdicts, s.dir)
        self.assertIsNone(why)
        self.assertEqual([x["kind"] for x in scenes], ["image"] * 4)
        self.assertEqual([x["en"] for x in scenes], ["Line 1.", "Line 2.", "Line 3.", "Line 4."])
        self.assertTrue(scenes[0]["path"].endswith("bai606a-den.png"))

    def test_a_passed_clip_replaces_the_picture_of_its_scene_only(self):
        s = Stage(); s.frames("606a"); s.put("bai606a-c2")
        scenes, _ = b.scenes_of("606a", film(), s.verdicts, s.dir)
        self.assertEqual([x["kind"] for x in scenes], ["image", "clip", "image", "image"])
        self.assertTrue(scenes[1]["path"].endswith("bai606a-c2.mp4"))

    def test_a_clip_that_did_not_pass_is_not_used(self):
        s = Stage(); s.frames("606a"); s.put("bai606a-c1", ok=False); s.put("bai606a-c3", stale=True)
        scenes, _ = b.scenes_of("606a", film(), s.verdicts, s.dir)
        self.assertEqual([x["kind"] for x in scenes], ["image"] * 4)

    def test_an_older_take_is_used_until_the_new_one_passes(self):
        """25/12/2026: quay lại 111 cảnh đã duyệt mà im lâu ở đầu; bản cũ giữ trên web đến khi bản mới đạt."""
        s = Stage(); s.frames("606a"); s.put("bai606a-c1", ok=False)
        old = s.keep("606a", 1)
        scenes, _ = b.scenes_of("606a", film(), s.verdicts, s.dir)
        self.assertEqual([x["kind"] for x in scenes], ["clip", "image", "image", "image"])
        self.assertEqual(scenes[0]["path"], old)
        new = s.put("bai606a-c1")
        scenes, _ = b.scenes_of("606a", film(), s.verdicts, s.dir)
        self.assertEqual(scenes[0]["path"], new)

    def test_an_older_take_of_another_picture_is_not_used(self):
        s = Stage(); s.frames("606a"); s.keep("606a", 1)
        s.put("bai606a-den", data=b"redrawn")
        scenes, _ = b.scenes_of("606a", film(), s.verdicts, s.dir)
        self.assertEqual(scenes[0]["kind"], "image")

    def test_a_clip_whose_frame_did_not_pass_is_not_used_either(self):
        s = Stage(); s.frames("606a"); s.put("bai606a-T", ok=False); s.put("bai606a-c3")
        scenes, why = b.scenes_of("606a", film(), s.verdicts, s.dir)
        self.assertIsNone(scenes)
        self.assertIn("T", why)

    def test_a_missing_or_failed_or_redrawn_frame_skips_the_idiom_and_says_which(self):
        for broken in ("failed", "stale", "missing"):
            s = Stage(); s.frames("606a")
            if broken == "failed": s.put("bai606a-F", ok=False)
            if broken == "stale": s.put("bai606a-F", stale=True)
            if broken == "missing": os.remove(os.path.join(s.dir, "khung-bai", "bai606a-F.png"))
            scenes, why = b.scenes_of("606a", film(), s.verdicts, s.dir)
            self.assertIsNone(scenes, broken)
            self.assertIn("F", why, broken)

    def test_a_film_that_does_not_have_four_shots_is_skipped(self):
        s = Stage(); s.frames("606a")
        scenes, why = b.scenes_of("606a", film(3), s.verdicts, s.dir)
        self.assertIsNone(scenes)
        self.assertIn("4", why)


class FingerprintTest(unittest.TestCase):
    def prints(self, stage, f=None):
        scenes, _ = b.scenes_of("606a", f or film(), stage.verdicts, stage.dir)
        return b.fingerprint(f or film(), scenes)

    def test_same_material_same_print(self):
        s = Stage(); s.frames("606a")
        self.assertEqual(self.prints(s), self.prints(s))

    def test_a_redrawn_frame_changes_it(self):
        s = Stage(); s.frames("606a"); before = self.prints(s)
        s.put("bai606a-T", data=b"new picture")
        self.assertNotEqual(before, self.prints(s))

    def test_a_clip_arriving_changes_it(self):
        s = Stage(); s.frames("606a"); before = self.prints(s)
        s.put("bai606a-c4")
        self.assertNotEqual(before, self.prints(s))

    def test_a_new_way_of_cutting_clips_rebuilds_only_videos_that_have_clips(self):
        s = Stage(); s.frames("606a"); pictures = self.prints(s); s.put("bai606a-c4"); with_clip = self.prints(s)
        old, b.CUT = b.CUT, "other"
        try: self.assertEqual(pictures, self.prints_without(s, "bai606a-c4")); self.assertNotEqual(with_clip, self.prints(s))
        finally: b.CUT = old

    def prints_without(self, stage, key):
        verdict = stage.verdicts.pop(key)
        try: return self.prints(stage)
        finally: stage.verdicts[key] = verdict

    def test_another_line_or_voice_or_idiom_name_changes_it(self):
        s = Stage(); s.frames("606a"); before = self.prints(s)
        for change in (lambda f: f["shots"][0].update(en="Other."), lambda f: f["shots"][1].update(voice="a booming cheerful American market trader"),
                       lambda f: f.update(idiom="in shape")):
            f = film(); change(f)
            self.assertNotEqual(before, self.prints(s, f))


class TimingTest(unittest.TestCase):
    def test_a_scene_lasts_as_long_as_the_line_plus_room_but_never_under_the_minimum(self):
        self.assertEqual(b.scene_seconds(1.0), b.MIN_SCENE)
        self.assertAlmostEqual(b.scene_seconds(6.0), b.LEAD + 6.0 + b.TAIL)

    def test_cues_follow_each_other_without_a_gap(self):
        self.assertEqual(b.cue_times([4.0, 5.5, 10.0]), [(0.0, 4.0), (4.0, 9.5), (9.5, 19.5)])

    def test_vtt_has_one_numbered_cue_per_scene_in_webvtt_clock_format(self):
        text = b.vtt(["a", "b"], [(0.0, 4.0), (4.0, 69.5)])
        self.assertEqual(text, "WEBVTT\n\n1\n00:00:00.000 --> 00:00:04.000\na\n\n2\n00:00:04.000 --> 00:01:09.500\nb\n")

    def test_the_web_branching_needs_at_least_three_cues_and_gets_four(self):
        text = b.vtt(["a", "b", "c", "d"], b.cue_times([4, 4, 4, 4]))
        self.assertEqual(text.count("-->"), 4)


class RenderTest(unittest.TestCase):
    def scenes(self, kinds):
        return [{"kind": k, "path": f"/x/{i}.{'mp4' if k == 'clip' else 'png'}", "md5": "m", "en": f"L{i}", "voice": "a cheerful little American girl, bright clear voice"}
                for i, k in enumerate(kinds)]

    def test_one_ffmpeg_command_joins_all_four_scenes_and_ends_with_the_output(self):
        scenes = self.scenes(["image", "clip", "image", "image"])
        cmd = b.render_command(scenes, ["/w/0.wav", None, "/w/2.wav", "/w/3.wav"], [4.0, 10.0, 4.5, 4.0], "/o/x.mp4")
        text = " ".join(cmd)
        self.assertEqual(cmd[0], "ffmpeg"); self.assertEqual(cmd[-1], "/o/x.mp4")
        self.assertEqual(cmd.count("-i"), 3 * 2 + 1)                  # ba cảnh ảnh (ảnh + tiếng) và một clip
        self.assertIn("concat=n=4:v=1:a=1[v][a]", text)
        self.assertIn("-map [v] -map [a]", text)

    def test_a_picture_scene_zooms_over_exactly_its_own_frames_and_a_clip_scene_does_not(self):
        scenes = self.scenes(["image", "clip", "image", "image"])
        cmd = b.render_command(scenes, ["/w/0.wav", None, "/w/2.wav", "/w/3.wav"], [4.0, 10.0, 4.5, 4.0], "/o/x.mp4")
        graph = cmd[cmd.index("-filter_complex") + 1]
        self.assertEqual(graph.count("zoompan"), 3)
        self.assertIn("d=96", graph)                                  # 4 giây × 24 hình
        self.assertIn("d=108", graph)                                 # 4,5 giây
        self.assertIn("atrim=0:10.000", graph)                        # tiếng clip cắt đúng thời lượng hình, khỏi lệch khi nối

    def test_clip_sound_is_brought_to_the_level_of_the_read_lines_and_nothing_goes_through_loudnorm(self):
        scenes = self.scenes(["clip", "image", "image", "image"])
        scenes[0]["gain"] = 4.5
        cmd = b.render_command(scenes, [None, "/w/1.wav", "/w/2.wav", "/w/3.wav"], [10.0, 4.0, 4.0, 4.0], "/o/x.mp4")
        graph = cmd[cmd.index("-filter_complex") + 1]
        self.assertIn("volume=4.5dB,alimiter=limit=0.9", graph)
        self.assertNotIn("loudnorm", graph)

    def test_gain_is_limited(self):
        self.assertEqual(b.gain_for(-22.0), 0.0)
        self.assertEqual(b.gain_for(-30.0), 8.0)
        self.assertEqual(b.gain_for(-50.0), 10.0)
        self.assertEqual(b.gain_for(-5.0), -10.0)

    def test_the_voice_is_delayed_by_the_lead_and_pitched_with_the_character(self):
        scenes = self.scenes(["image"] * 4)
        graph = b.render_command(scenes, ["/w/%d.wav" % i for i in range(4)], [4.0] * 4, "/o/x.mp4")
        text = " ".join(graph)
        self.assertIn("rubberband=pitch=1.24", text)
        self.assertIn(f"adelay={int(b.LEAD * 1000)}:all=1", text)


class CutTest(unittest.TestCase):
    """28/12/2026: clip LTX hay nói lời vô nghĩa trước hoặc sau câu thoại, hay im đến giây thứ bảy; video chỉ lấy quãng nói câu."""
    def test_a_clip_is_cut_close_to_its_line(self):
        self.assertEqual(b.cut_of({"ok": True, "at": [5.0, 8.0]}, 10.04), (4.0, 9.5))

    def test_a_cut_never_leaves_the_clip(self):
        self.assertEqual(b.cut_of({"ok": True, "at": [0.4, 9.8]}, 10.04), (0.0, 10.04))

    def test_a_short_line_still_fills_the_minimum_scene_first_after_then_before_the_line(self):
        self.assertEqual(b.cut_of({"ok": True, "at": [2.0, 3.0]}, 10.0), (1.0, 5.0))
        self.assertEqual(b.cut_of({"ok": True, "at": [8.5, 9.5]}, 10.0), (6.0, 10.0))

    def test_a_clip_whose_line_was_not_heard_is_used_whole(self):
        self.assertEqual(b.cut_of({"ok": False, "at": [5.0, 8.0]}, 10.0), (0.0, 10.0))
        self.assertEqual(b.cut_of({}, 10.0), (0.0, 10.0))

    def test_picture_and_sound_are_cut_at_the_same_place_and_stray_words_are_silent(self):
        scenes = RenderTest().scenes(["clip", "image", "image", "image"])
        scenes[0].update(cut=(4.0, 9.5), mute=[[0.2, 4.6]])
        cmd = b.render_command(scenes, [None, "/w/1.wav", "/w/2.wav", "/w/3.wav"], [5.5, 4.0, 4.0, 4.0], "/o/x.mp4")
        graph = cmd[cmd.index("-filter_complex") + 1]
        self.assertIn("[0:v]trim=4.000:9.500,setpts=PTS-STARTPTS,", graph)
        self.assertIn("volume=0:enable='between(t,0.2,4.6)',atrim=4.000:9.500,asetpts=PTS-STARTPTS,", graph)

    def test_what_was_heard_is_kept_per_take(self):
        calls, folder, old = [], tempfile.mkdtemp(), (b.HEARD, b.run)
        path = os.path.join(folder, "bai606a-c1.mp4")
        with open(path, "wb") as f: f.write(b"take one")
        b.HEARD = os.path.join(folder, "nghe")
        b.run = lambda *cmd, **k: calls.append(cmd) or 'log\n{"ok": true, "heard": "x", "lead": 0, "at": [1.0, 2.0], "mute": []}\n'
        try:
            self.assertEqual(b.heard_in("bai606a-c1", path)["at"], [1.0, 2.0]); b.heard_in("bai606a-c1", path)
            self.assertEqual(len(calls), 1)
            self.assertIn(f"{os.path.realpath(path)}:/nghe/clips/bai606a-c1.mp4:ro", calls[0])
            with open(path, "wb") as f: f.write(b"another take")
            b.heard_in("bai606a-c1", path)
            self.assertEqual(len(calls), 2)
        finally: b.HEARD, b.run = old


class VoicesTest(unittest.TestCase):
    def test_every_voice_of_every_book_has_a_vidgen_voice(self):
        found = set()
        folder = os.path.join(HERE, "..", "film", "books")
        for name in os.listdir(folder):
            if name.endswith(".json"):
                with open(os.path.join(folder, name)) as f:
                    for entry in json.load(f)["films"].values():
                        found |= {shot["voice"] for shot in entry["shots"]}
        self.assertEqual(sorted(found - set(b.VOICES)), [])

    def test_the_table_is_the_one_the_short_videos_use(self):
        """Cùng một nhân vật phải cùng một giọng ở video ngang và video dọc."""
        with open(os.path.join(HERE, "..", "short", "anh.py"), encoding="utf-8") as f:
            tree = ast.parse(f.read())
        theirs = next(ast.literal_eval(n.value) for n in tree.body if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == "VOICES")
        self.assertEqual(b.VOICES, theirs)

    def test_an_unknown_voice_is_a_skip_not_a_crash(self):
        with self.assertRaises(b.Skip): b.voice_for("a mysterious stranger")


class OrderTest(unittest.TestCase):
    def test_idioms_with_human_checked_frames_go_first_then_by_lesson(self):
        s = Stage(); s.frames("607a"); s.frames("606a"); s.frames("606b", human=True)
        found = {f"606a": film(), "606b": film(), "607a": film()}
        order = b.order_of(list(found), s.verdicts)
        self.assertEqual(order, ["606b", "606a", "607a"])


class StateTest(unittest.TestCase):
    def test_retry_after_three_failures_waits_three_hours(self):
        self.assertTrue(b.may_build({"tries": 2, "failed_at": 999}, 1000))
        self.assertFalse(b.may_build({"tries": 5, "failed_at": 1000}, 1060))
        self.assertTrue(b.may_build({"tries": 5, "failed_at": 1000}, 1000 + b.LATER))

    def test_the_sent_file_name_carries_the_print_so_a_new_build_never_reuses_an_old_file(self):
        self.assertEqual(b.name_of("606a", "31de877c7b"), "anh-606a-31de877c7b.mp4")

    def test_lesson_of_a_film_code(self):
        self.assertEqual(b.lesson_of("606a"), 606)
        self.assertEqual(b.lesson_of("775f"), 775)


class ShipTest(unittest.TestCase):
    """Gửi song song: mọi video được gửi đúng một lần, việc của bản dựng cũ bị huỷ."""

    def run_ship(self, state, stale=()):
        lock = __import__("threading").Lock()
        jobs, sent, failed = [], [], []
        def call(method, path, body=None, raw=False):
            with lock:
                if path == "/jobs":
                    out = []
                    for j in body["jobs"]:
                        jobs.append({"id": f"j{len(jobs)}", "params": j["params"], "file": None}); out.append({"id": f"j{len(jobs) - 1}"})
                    return {"jobs": out}
                if path == "/jobs/claim":
                    return {"job": jobs.pop(0) if jobs else None}
                if path.endswith("/upload"): return {"url": "http://x/" + body["file"]}
                if path.endswith("/uploaded"): return {}
                if path.endswith("/done"): sent.append(body["result"]["code"]); return {}
                if path.endswith("/fail"): failed.append(path); return {}
                if method == "GET": return {"job": {"state": "queued"}}
                raise AssertionError(path)
        for code, fp in stale: jobs.append({"id": "old-" + code, "params": {"code": code, "fp": fp, "name": "x"}, "file": None})
        fake.call = call
        original, b.put = b.put, lambda url, path: None
        try:
            return b.ship(state, lambda: None), sent, failed
        finally:
            b.put = original

    def entry(self, code, tmp):
        path = os.path.join(tmp, code + ".mp4")
        with open(path, "wb") as f: f.write(b"video")
        return {"fp": "p", "built": 1, "idiom": "x", "file": {"path": path, "vtt": "WEBVTT\n", "seconds": 16.0, "clips": 0}}

    def test_every_built_video_is_sent_once_in_parallel(self):
        tmp = tempfile.mkdtemp()
        state = {c: self.entry(c, tmp) for c in ("606a", "606b", "606c", "607a", "607b", "607c", "608a", "608b")}
        ok, sent, failed = self.run_ship(state)
        self.assertTrue(ok)
        self.assertEqual(sorted(sent), sorted(state))
        self.assertTrue(all(e["done"] for e in state.values()))
        self.assertEqual(failed, [])

    def test_a_job_of_an_older_build_is_cancelled_not_sent(self):
        tmp = tempfile.mkdtemp()
        state = {"606a": self.entry("606a", tmp)}
        ok, sent, failed = self.run_ship(state, stale=[("606a", "older")])
        self.assertEqual(sent, ["606a"])
        self.assertEqual(len(failed), 1)

    def test_nothing_built_nothing_sent(self):
        ok, sent, _ = self.run_ship({"606a": {"fp": "p", "idiom": "x"}})
        self.assertTrue(ok); self.assertEqual(sent, [])

class Vidgen:
    """Hàng đợi giả, giống Vidgen thật ở chỗ gây lỗi 24/12/2026: một tên máy xin việc khi đang giữ việc thì việc đang giữ bị coi là mất tín hiệu,
    giao lại, quá ba lần thì hỏng; việc trùng `dedupe_key` thì trả lại việc cũ, kể cả việc đã hỏng."""
    def __init__(self):
        self.jobs, self.sent, self.lock = {}, [], threading.Lock()

    def add(self, params, key, state="queued"):
        old = next((j for j in self.jobs.values() if j["dedupe_key"] == key), None)
        if old: return old
        job = {"id": f"j{len(self.jobs)}", "params": params, "dedupe_key": key, "state": state, "attempts": 0, "worker": None}
        self.jobs[job["id"]] = job
        return job

    def call(self, method, path, body=None, raw=False):
        with self.lock:
            if path == "/jobs": return {"jobs": [dict(self.add(j["params"], j["dedupe_key"])) for j in body["jobs"]]}
            if path == "/jobs/claim":
                for j in self.jobs.values():
                    if j["state"] == "running" and j["worker"] == body["worker"]: j["state"] = "queued" if j["attempts"] < 3 else "failed"
                job = next((j for j in self.jobs.values() if j["state"] == "queued"), None)
                if job: job.update(state="running", worker=body["worker"], attempts=job["attempts"] + 1)
                return {"job": dict(job) if job else None}
            job = self.jobs[path.split("/")[2]]
            if method == "GET": return {"job": dict(job)}
            if job["state"] != "running" or job["worker"] != body["worker"]: raise urllib.error.HTTPError(path, 409, "Conflict", None, None)
            if path.endswith("/upload"): return {"url": "http://x/"}
            if path.endswith("/done"): job["state"] = "done"; self.sent.append(body["result"]["code"])
            if path.endswith("/fail"): job["state"] = "failed"
            if path.endswith("/release"): job["state"] = "queued"
            return {}


class StuckTest(unittest.TestCase):
    """24/12/2026: 39 video dựng xong mà không lên trang."""
    entry = ShipTest.entry

    def ship(self, state, vidgen):
        fake.call = vidgen.call
        together = threading.Barrier(b.SENDERS)                 # bốn luồng cùng xin việc một lúc, như lúc thật
        claim = vidgen.call
        waited = threading.local()
        def call(method, path, body=None, raw=False):
            out = claim(method, path, body, raw)
            if path == "/jobs/claim" and not getattr(waited, "yes", False):
                waited.yes = True; together.wait(5)
            return out
        fake.call = call
        original, b.put = b.put, lambda url, path: None
        try: return b.ship(state, lambda: None)
        finally: b.put = original

    def test_one_video_is_sent_even_when_four_senders_ask_at_once(self):
        state, vidgen = {"608b": self.entry("608b", tempfile.mkdtemp())}, Vidgen()
        self.assertTrue(self.ship(state, vidgen))
        self.assertEqual(vidgen.sent, ["608b"])

    def test_a_job_that_failed_on_vidgen_is_queued_again_as_a_new_job(self):
        state, vidgen = {"608b": self.entry("608b", tempfile.mkdtemp())}, Vidgen()
        state["608b"]["job"] = vidgen.add({"code": "608b", "fp": "p", "name": "x"}, f"{b.KIND}:{b.VERSION}:608b:p", "failed")["id"]
        self.assertTrue(self.ship(state, vidgen))
        self.assertEqual(vidgen.sent, ["608b"])
        self.assertTrue(state["608b"]["done"])

    def test_a_job_still_waiting_is_not_queued_twice(self):
        state, vidgen = {"608b": self.entry("608b", tempfile.mkdtemp())}, Vidgen()
        state["608b"]["job"] = vidgen.add({"code": "608b", "fp": "p", "name": "x"}, f"{b.KIND}:{b.VERSION}:608b:p")["id"]
        self.assertTrue(self.ship(state, vidgen))
        self.assertEqual(len(vidgen.jobs), 1)


if __name__ == "__main__":
    unittest.main()
