"""Chạy: python3 -m unittest test_fetch_anh (trong thư mục video). Chọn bản dựng chưa gắn; không gọi mạng."""
import contextlib, io, sys, types, unittest

fake = types.ModuleType("vidgen")
fake.call = lambda *a, **k: None
sys.modules.setdefault("vidgen", fake)

import fetch_anh as f


def job(code, fp, built, lesson=None):
    return {"id": f"{code}-{fp}", "file": {"name": f"anh-{code}-{fp}.mp4"},
            "result": {"code": code, "lesson": lesson or int(code[:3]), "fp": fp, "name": f"anh-{code}-{fp}.mp4", "built": built, "idiom": "x", "sha256": "s", "vtt": "WEBVTT\n"}}


class ChooseTest(unittest.TestCase):
    def test_new_idioms_are_grouped_by_lesson(self):
        chosen = f.choose([job("606a", "p1", 1), job("606b", "p1", 1), job("607a", "p1", 1)], {})
        self.assertEqual({k: sorted(v) for k, v in chosen.items()}, {606: ["606a", "606b"], 607: ["607a"]})

    def test_the_newest_build_of_an_idiom_wins(self):
        chosen = f.choose([job("606a", "old", 1), job("606a", "new", 5)], {})
        self.assertEqual(chosen[606]["606a"]["result"]["fp"], "new")

    def test_an_applied_print_is_skipped_and_an_older_build_never_replaces_a_newer_one(self):
        self.assertEqual(f.choose([job("606a", "p1", 1)], {"606a": {"fp": "p1", "built": 1}}), {})
        self.assertEqual(f.choose([job("606a", "old", 1)], {"606a": {"fp": "new", "built": 5}}), {})

    def test_a_new_print_is_picked_up_again(self):
        self.assertEqual(list(f.choose([job("606a", "p2", 9)], {"606a": {"fp": "p1", "built": 1}})), [606])

    def test_book_1_is_left_to_the_other_fetcher(self):
        self.assertEqual(f.choose([job("605a", "p", 1), job("601a", "p", 1)], {}), {})

    def test_jobs_without_a_file_or_a_result_are_ignored(self):
        broken = job("606a", "p", 1); broken["file"] = None
        self.assertEqual(f.choose([broken, {"id": "x"}], {}), {})

    def test_a_lesson_that_failed_lately_waits_an_hour(self):
        applied = {"loi-606": {"at": 1000}}
        self.assertEqual(f.choose([job("606a", "p", 1)], applied, now=1000 + 60), {})
        self.assertEqual(list(f.choose([job("606a", "p", 1)], applied, now=1000 + f.RETRY_AFTER)), [606])


class JobsTest(unittest.TestCase):
    """Vidgen chỉ trả 500 việc cũ nhất của một nhóm: từ 16/12 đến 23/12/2026, 553 video dựng sau không lên trang vì chung một nhóm."""
    def run_with(self, answer, go):
        asked, keep = [], f.call
        f.call = lambda method, path: (asked.append(path), answer(path))[1]
        try: return go(), asked
        finally: f.call = keep

    def test_every_book_is_asked_for_on_its_own(self):
        books = {"group=idiom-publish-anh-b02&": [job("606a", "p", 1)], "group=idiom-publish-anh-b36&": [job("776a", "p", 1)]}
        jobs, asked = self.run_with(lambda path: {"jobs": next((v for k, v in books.items() if k in path), [])}, f.done_jobs)
        self.assertEqual([j["result"]["code"] for j in jobs], ["606a", "776a"])
        self.assertEqual(len(asked), len(set(asked)))

    def test_sender_and_fetcher_name_the_groups_alike(self):
        import build_anh
        self.assertEqual([build_anh.group_of(c) for c in ("606a", "610f", "611a", "776a")], [f"{build_anh.KIND}-b{n:02d}" for n in (2, 2, 3, 36)])
        self.assertTrue({build_anh.group_of(f"{n}a") for n in range(606, 781)} <= set(f.GROUPS))

    def test_a_group_that_reached_the_limit_is_reported(self):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            self.run_with(lambda path: {"jobs": [job("606a", "p", 1)] * (f.LIMIT if "-b02&" in path else 0)}, f.done_jobs)
        self.assertIn("idiom-publish-anh-b02", out.getvalue())

    def test_jobs_named_by_id_are_read_one_by_one(self):
        jobs, asked = self.run_with(lambda path: job("606a", path[-1], 1), lambda: f.jobs_by_id(["x1", "x2"]))
        self.assertEqual(asked, ["/jobs/x1", "/jobs/x2"])
        self.assertEqual([j["result"]["fp"] for j in jobs], ["1", "2"])


if __name__ == "__main__":
    unittest.main()
