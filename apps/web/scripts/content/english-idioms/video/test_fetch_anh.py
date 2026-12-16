"""Chạy: python3 -m unittest test_fetch_anh (trong thư mục video). Chọn bản dựng chưa gắn; không gọi mạng."""
import sys, types, unittest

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


if __name__ == "__main__":
    unittest.main()
