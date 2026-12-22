"""Chạy: python3 -m unittest test_gop_y (trong thư mục film). Không gọi Vidgen, Qwen hay DB."""
import json, os, re, tempfile, types, unittest

import gop_y
import gop_y_224
import soat

HERE = os.path.dirname(os.path.abspath(__file__))


class Parse(unittest.TestCase):
    def test_rejection_with_chips_and_a_free_note(self):
        ok, chips, note = gop_y.parse("[Không đạt] Lỗi ảnh: Thừa người, thú; Chữ méo, biển. Có ba người. Thừa một ông.")
        self.assertEqual((ok, chips, note), (False, ["Thừa người, thú", "Chữ méo, biển"], "Có ba người. Thừa một ông."))

    def test_rejection_with_only_a_note_and_approval(self):
        self.assertEqual(gop_y.parse("[Không đạt] nền tối quá"), (False, [], "nền tối quá"))
        self.assertEqual(gop_y.parse("[Đạt] ảnh"), (True, [], ""))
        self.assertIsNone(gop_y.parse("góp ý thường")[0])

    def test_every_chip_of_the_review_page_has_a_hint_or_asks_for_a_new_scene(self):
        page = open(os.path.join(HERE, "..", "xem", "duyet.html"), encoding="utf-8").read()
        block = re.search(r"const CHIPS = \{(.*?)\};", page, re.S).group(1)
        chips = [c for line in re.findall(r"\[(.*?)\]", block, re.S) for c in re.findall(r"'([^']+)'", line)]
        self.assertGreater(len(chips), 8)
        self.assertEqual([c for c in chips if c not in gop_y.CHIP_HINTS and c != gop_y.UNSAFE], [])

    def test_hints_only_say_what_to_see(self):
        for hint in gop_y.CHIP_HINTS.values():
            self.assertNotRegex(hint.lower(), r"\b(no|not|without|never|don't)\b")

    def test_item_and_file_hash(self):
        self.assertEqual(gop_y.key_of("bai606a:frame-F"), "bai606a-F")
        self.assertEqual(gop_y.key_of("bai606a:clip-2"), "bai606a-c2")
        self.assertIsNone(gop_y.key_of("bai606a:script"))
        self.assertEqual(gop_y.hash_of("duyetm/f-bai606a-F-0123456789.jpg"), "0123456789")
        self.assertIsNone(gop_y.hash_of("duyetm/f-bai606a-F.jpg"))


def fake_worker(folder, keys):
    """Đủ những gì gop_y dùng của worker: trạng thái, hạt giống, kết quả soát, đường dẫn tệp."""
    w = types.SimpleNamespace(st={}, verdicts={}, seeds={}, soat=soat, LESSON_FILMS={"bai606a": {}}, rewrites=[])
    w.path_of = lambda k: os.path.join(folder, k)
    w.md5 = lambda k: "md5-" + k if os.path.exists(w.path_of(k)) else None
    w.rewrite_for_reviewer = lambda key, reason, unsafe: w.rewrites.append((key, unsafe))
    for k in keys:
        with open(w.path_of(k), "wb") as f: f.write(k.encode())
        w.st[k] = {"file": w.path_of(k)}
        w.verdicts[k] = {"ok": True, "md5": "md5-" + k, "problems": []}
    return w


class NoWritingInHints(unittest.TestCase):
    """606f-F: lời chê «gói bim bim không có hãng» dịch ra thành lời đòi chữ, trái luật không chữ trong hình."""

    def test_a_translation_asking_for_writing_is_dropped(self):
        for line in ("The snack bag shows a clear brand name.", "The box has a logo on the front.", "The sign displays the words Open Now.",
                     "The bag carries a printed label.", "The card shows the number five."):
            self.assertEqual(gop_y.hint_for([], "thiếu hãng", lambda p, line=line: line), "", line)

    def test_an_ordinary_translation_is_kept(self):
        self.assertIn("orange bag", gop_y.hint_for([], "túi màu cam", lambda p: "The parrot stands next to a plain orange bag."))


class Handle(unittest.TestCase):
    KEYS = ("bai606a-F", "bai606a-c2", "bai606a-T", "bai606a-c3")

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.w = fake_worker(self.dir, self.KEYS)
        self.data = {"hints": {}, "waiting": {}}
        self.films = {"bai606a": {"shots": [{"ref": None}, {"ref": None}, {"ref": "F"}, {"ref": None}]}}
        import lessons
        self.old = lessons.LESSON_FILMS.get("bai606a")
        lessons.LESSON_FILMS["bai606a"] = self.films["bai606a"]
        soat.LESSON_FILMS["bai606a"] = self.films["bai606a"]

    def tearDown(self):
        import lessons
        if self.old is None: lessons.LESSON_FILMS.pop("bai606a", None); soat.LESSON_FILMS.pop("bai606a", None)
        else: lessons.LESSON_FILMS["bai606a"] = soat.LESSON_FILMS["bai606a"] = self.old

    def note(self, key, text, item=None, h=None, note="n1"):
        item = item or f"bai606a:frame-{key.split('-')[1]}"
        return {"note": note, "item": item, "hash": h or gop_y.sha10(self.w.path_of(key)), "text": text}

    def test_a_complaint_about_an_older_picture_is_closed_without_redrawing(self):
        got = gop_y.handle(self.note("bai606a-F", "[Không đạt] mờ", h="ffffffffff"), self.w, self.data, ask=None)
        self.assertEqual((got, self.w.seeds, self.data["closed"]), ("stale", {}, ["n1"]))

    def test_a_rejected_picture_is_redrawn_with_the_complaint_in_the_prompt(self):
        p = self.note("bai606a-F", "[Không đạt] Lỗi ảnh: Chữ méo, biển. nền tối quá")
        got = gop_y.handle(p, self.w, self.data, ask=lambda prompt: "The room is bright with warm daylight.")
        self.assertEqual(got, "redraw")
        self.assertGreater(self.w.seeds["bai606a-F"], soat.SEED)
        self.assertFalse(self.w.verdicts["bai606a-F"]["ok"])
        hint = self.data["hints"]["bai606a-F"]["hint"]
        self.assertIn(gop_y.CHIP_HINTS["Chữ méo, biển"], hint)
        self.assertIn("warm daylight", hint)
        self.assertEqual(self.data["waiting"]["n1"]["key"], "bai606a-F")
        self.assertEqual(self.w.rewrites, [])

    def test_a_translation_that_fails_still_redraws(self):
        def broken(prompt): raise RuntimeError("Qwen bận")
        got = gop_y.handle(self.note("bai606a-F", "[Không đạt] nền tối quá"), self.w, self.data, ask=broken)
        self.assertEqual(got, "redraw")

    def test_a_redrawn_picture_rejected_again_gets_a_new_scene(self):
        gop_y.handle(self.note("bai606a-F", "[Không đạt] Lỗi ảnh: Không đúng mô tả."), self.w, self.data, ask=None)
        gop_y.handle(self.note("bai606a-F", "[Không đạt] Lỗi ảnh: Không đúng mô tả.", note="n2"), self.w, self.data, ask=None)
        self.assertEqual(self.w.rewrites, [])                               # cùng một bản ảnh, chấm hai lần
        with open(self.w.path_of("bai606a-F"), "wb") as f: f.write(b"second version")
        gop_y.handle(self.note("bai606a-F", "[Không đạt] Lỗi ảnh: Không đúng mô tả.", note="n3"), self.w, self.data, ask=None)
        self.assertEqual(self.w.rewrites, [("bai606a-F", False)])

    def test_unsafe_for_children_gets_a_new_scene_at_once(self):
        gop_y.handle(self.note("bai606a-F", "[Không đạt] Lỗi ảnh: Không hợp trẻ em."), self.w, self.data, ask=None)
        self.assertEqual(self.w.rewrites, [("bai606a-F", True)])

    def test_an_approved_picture_is_accepted_and_never_drawn_over(self):
        self.w.verdicts["bai606a-T"].update(ok=False, problems=["thừa tay"])
        self.assertEqual(gop_y.handle(self.note("bai606a-T", "[Đạt] ảnh"), self.w, self.data, ask=None), "accepted")
        self.assertTrue(self.w.verdicts["bai606a-T"]["ok"])
        self.assertTrue(self.w.verdicts["bai606a-T"]["human"])
        # khung gốc F bị chê: clip của F làm lại, khung T đã được người duyệt nhận thì giữ, clip của T cũng giữ
        gop_y.handle(self.note("bai606a-F", "[Không đạt] mờ", note="n2"), self.w, self.data, ask=None)
        self.assertNotIn("bai606a-T", self.w.seeds)
        self.assertNotIn("bai606a-c3", self.w.seeds)
        self.assertTrue(self.w.verdicts["bai606a-T"]["ok"])
        self.assertIn("bai606a-c2", self.w.seeds)

    def test_a_later_rejection_lifts_the_approval(self):
        gop_y.handle(self.note("bai606a-F", "[Đạt] ảnh"), self.w, self.data, ask=None)
        gop_y.handle(self.note("bai606a-F", "[Không đạt] mờ", note="n2"), self.w, self.data, ask=None)
        self.assertNotIn("human", self.w.verdicts["bai606a-F"])

    def test_a_rejection_by_a_person_redraws_the_picture_even_while_filming(self):
        """Thầy 16/12/2026: «check và sinh lại 1 số ảnh bị sai nhé (đã góp ý)». Máy soát chê thì vẫn chỉ bỏ qua (KeepFramesTest)."""
        self.w.verdicts["bai606a-F"].update(bo_qua=["cũ"])
        keep, soat.KEEP_FRAMES = soat.KEEP_FRAMES, True
        try: got = gop_y.handle(self.note("bai606a-F", "[Không đạt] Ngựa có tay"), self.w, self.data, ask=lambda p: "An ordinary pony.")
        finally: soat.KEEP_FRAMES = keep
        self.assertEqual(got, "redraw")
        self.assertIn("bai606a-F", self.w.seeds)
        self.assertIn("bai606a-c2", self.w.seeds)                    # clip dựng từ khung ấy quay lại
        self.assertFalse(self.w.verdicts["bai606a-F"]["ok"])
        self.assertNotIn("bo_qua", self.w.verdicts["bai606a-F"])

    def test_a_clip_note_redraws_only_that_clip(self):
        p = self.note("bai606a-c2", "[Không đạt] Lỗi phim: Giật, biến hình.", item="bai606a:clip-2")
        self.assertEqual(gop_y.handle(p, self.w, self.data, ask=None), "redraw")
        self.assertEqual(list(self.w.seeds), ["bai606a-c2"])

    def test_a_clip_the_machine_gave_up_on_is_filmed_again_when_a_person_asks(self):
        self.w.verdicts["bai606a-c2"] = {"ok": False, "fails": 5, "tries": 2, "review": True}
        p = self.note("bai606a-c2", "[Không đạt] Lỗi phim: Giật, biến hình.", item="bai606a:clip-2")
        gop_y.handle(p, self.w, self.data, ask=None)
        entry = self.w.verdicts["bai606a-c2"]
        self.assertEqual((entry.get("fails"), entry["tries"], entry.get("review")), (None, 0, None))

    def test_items_outside_these_books_are_left_alone(self):
        p = {"note": "n1", "item": "bai001a:frame-F", "hash": "0" * 10, "text": "[Không đạt] mờ"}
        self.assertEqual(gop_y.handle(p, self.w, self.data, ask=None), "ignored")
        self.assertEqual(self.data.get("closed", []), [])

    def test_the_note_is_closed_once_the_new_file_exists(self):
        gop_y.handle(self.note("bai606a-F", "[Không đạt] mờ"), self.w, self.data, ask=None)
        os.rename(self.w.path_of("bai606a-F"), self.w.path_of("bai606a-F") + ".bo11")
        gop_y.settle(self.w, self.data)
        self.assertEqual(self.data.get("closed", []), [])                   # bản mới chưa về
        with open(self.w.path_of("bai606a-F"), "wb") as f: f.write(b"new picture")
        gop_y.settle(self.w, self.data)
        self.assertEqual((self.data["closed"], self.data["waiting"]), (["n1"], {}))


class Take(unittest.TestCase):
    """Vidgen chỉ giao việc theo lượt (claim trả reason=turn): đọc việc đang chờ rồi huỷ, không claim."""

    def setUp(self):
        import lessons
        self.w = fake_worker(tempfile.mkdtemp(), ["bai606a-F"]); self.w.WORKER = "t"
        self.had = lessons.LESSON_FILMS.get("bai606a")
        lessons.LESSON_FILMS["bai606a"] = self.w.LESSON_FILMS["bai606a"] = {"shots": [{"ref": None}] * 4}
        self.calls, self.fail_delete = [], False
        self.queued = [{"id": "j1", "params": {"note": "n1", "item": "bai606a:frame-F", "hash": gop_y.sha10(self.w.path_of("bai606a-F")),
                                               "text": "[Không đạt] mờ", "at": "2"}}]

    def tearDown(self):
        import lessons
        if self.had is None: del lessons.LESSON_FILMS["bai606a"]
        else: lessons.LESSON_FILMS["bai606a"] = self.had

    def call(self, method, path, body=None):
        self.calls.append((method, path, body))
        if method == "GET": return {"jobs": list(self.queued)}
        if method == "DELETE":
            if self.fail_delete: raise OSError("mạng đứt")
            self.queued = [j for j in self.queued if not path.endswith(j["id"])]
        return {}

    def take(self, data, now):
        gop_y.asked["at"] = 0
        gop_y.take(self.w, self.call, None, data, lambda: self.calls.append(("SAVE", "", None)), now=now)

    def test_a_waiting_note_is_handled_saved_and_then_cancelled_without_claiming(self):
        data = {}
        self.take(data, 1000)
        steps = [(m, p) for m, p, _ in self.calls]
        self.assertLess(steps.index(("SAVE", "")), steps.index(("DELETE", "/jobs/j1")))
        self.assertNotIn(("POST", "/jobs/claim"), steps)
        self.assertEqual(data["waiting"]["n1"]["key"], "bai606a-F")

    def test_a_note_that_could_not_be_cancelled_is_not_handled_twice(self):
        data = {}
        self.fail_delete = True
        self.take(data, 1000)
        seed = self.w.seeds["bai606a-F"]
        os.remove(self.w.path_of("bai606a-F"))                               # máy quét đã cất bản cũ
        self.fail_delete = False
        self.take(data, 2000)
        self.assertEqual((self.w.seeds["bai606a-F"], data["closed"], list(data["waiting"])), (seed, [], ["n1"]))
        self.assertEqual(self.queued, [])

    def test_finished_notes_are_announced_to_224(self):
        self.queued[0]["params"]["hash"] = "f" * 10                          # bản bị chê không còn
        data = {}
        self.take(data, 1000)
        posted = [b["jobs"][0] for m, p, b in self.calls if (m, p) == ("POST", "/jobs")]
        self.assertEqual([(j["kind"], j["params"]) for j in posted], [("idiom-review-done", {"note": "n1"})])
        self.assertEqual(data["closed"], [])


class Send224(unittest.TestCase):
    def row(self, uid, item, text, done=False, verified=True, src="duyetm/f-bai606a-F-0123456789.jpg", at="2026-12-13T10:00:00Z", author="y"):
        return {"key": f"content-note:english-idioms:{uid}", "value": json.dumps(dict(item=item, src=src, text=text, done=done, createdAt=at, label="x", author=author, **({"verified": True} if verified else {})))}

    def test_the_owners_own_rejection_needs_no_check(self):
        # thầy 18/12/2026: «Dựa trên chê này mà rà soát lại ảnh để sinh lại ảnh cho phù hợp»: lời chê của chính thầy đi thẳng, người khác vẫn phải được soát
        rows = [self.row("a", "bai621c:frame-F", "[Không đạt] xích sai", verified=False, author=gop_y_224.OWNER),
                self.row("b", "bai621c:frame-T", "[Không đạt] xích sai", verified=False, author="Joy Huyền")]
        self.assertEqual([n["note"] for n in gop_y_224.to_send(rows, sent={})], ["a"])

    def test_a_rejection_waits_until_someone_has_checked_it(self):
        rows = [self.row("a", "bai606a:frame-F", "[Không đạt] gói bim bim không có hãng", verified=False),
                self.row("b", "bai606a:frame-T", "[Đạt] ảnh", done=True, verified=False),
                self.row("c", "bai606a:frame-P", "[Không đạt] có cốc trong nồi", at="2026-12-13T11:00:00Z")]
        self.assertEqual([n["note"] for n in gop_y_224.to_send(rows, sent={})], ["b", "c"])

    def test_only_open_rejections_and_approvals_are_sent_oldest_first(self):
        rows = [self.row("b", "bai606a:frame-F", "[Không đạt] mờ", at="2026-12-13T11:00:00Z"),
                self.row("a", "bai606a:frame-F", "[Đạt] ảnh", done=True),
                self.row("c", "bai606a:frame-T", "[Không đạt] mờ", done=True),
                self.row("d", "bai606a:script", "[Không đạt] mờ"),
                self.row("e", "bai606a:frame-F", "sửa giúp"),
                self.row("f", "bai606a:frame-F", "[Không đạt] mờ", src="x.jpg"),
                {"key": "content-note:english-idioms:g", "value": "hỏng"}]
        self.assertEqual([n["note"] for n in gop_y_224.to_send(rows, sent={})], ["a", "b"])
        self.assertEqual([n["note"] for n in gop_y_224.to_send(rows, sent={"a": 1})], ["b"])

    def test_params_stay_under_the_vidgen_limit(self):
        rows = [self.row("a", "bai606a:frame-F", "[Không đạt] " + "ộ" * 1980)]
        job = gop_y_224.job_of(gop_y_224.to_send(rows, sent={})[0])
        self.assertLess(len(json.dumps(job["params"], ensure_ascii=False).encode()), 4096)
        self.assertEqual((job["kind"], job["dedupe_key"]), ("idiom-review", "idiom-review:a"))

    def test_reports_from_232_close_open_notes_and_leave_the_queue(self):
        jobs = [{"id": "j1", "params": {"note": "a"}}, {"id": "j2", "params": {"note": "z"}}, {"id": "j3", "params": {}}]
        self.assertEqual(gop_y_224.finished(jobs, open_ids={"a", "b"}), (["a"], ["j1", "j2", "j3"]))

    def test_marking_done_touches_only_that_open_note(self):
        sql = gop_y_224.close_sql("2f0c1d7e-0000-4000-8000-000000000000")
        self.assertIn("content-note:english-idioms:2f0c1d7e-0000-4000-8000-000000000000", sql)
        self.assertIn('"done":true', sql.replace(" ", ""))
        with self.assertRaises(ValueError):
            gop_y_224.close_sql("x'; DROP TABLE \"User\"; --")


if __name__ == "__main__":
    unittest.main()
