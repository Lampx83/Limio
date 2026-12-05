"""Chạy: python3 -m unittest test_fetch (trong thư mục video). Chọn bản ráp đủ tệp và tải về; không gọi mạng."""
import hashlib, io, os, sys, tempfile, types, unittest

fake = types.ModuleType("vidgen")
fake.call = lambda *a, **k: None
sys.modules.setdefault("vidgen", fake)

import fetch

NAMES = ["rosie-bai002a.mp4", "rosie-bai002b.mp4", "rosie-bai002c.mp4", "rosie-bai002d.mp4", "gioithieu-l002en-01.mp4"]


SIX = [f"rosie-bai501{x}.mp4" for x in "abcdef"] + ["gioithieu-l501en-01.mp4"]


def job(name, fp, built, data=b"video", lesson=2):
    return {"id": f"{fp}-{name}", "file": {"name": name, "size": len(data)},
            "result": {"lesson": lesson, "fp": fp, "name": name, "built": built, "idiom": "x", "size": len(data), "sha256": hashlib.sha256(data).hexdigest(), "vtt": "WEBVTT\n"}}


class ChooseTest(unittest.TestCase):
    def test_newest_build_that_has_all_five_files(self):
        jobs = [job(n, "old", 1) for n in NAMES] + [job(n, "new", 2) for n in NAMES] + [job(n, "partial", 3) for n in NAMES[:3]]
        chosen = fetch.choose(jobs, {})
        self.assertEqual(list(chosen), [2])
        self.assertEqual(chosen[2]["fp"], "new")
        self.assertEqual(sorted(chosen[2]["jobs"]), sorted(NAMES))

    def test_a_six_idiom_lesson_waits_for_all_seven_files(self):
        self.assertEqual(fetch.choose([job(n, "f", 1, lesson=501) for n in SIX[:4] + SIX[6:]], {}), {})
        chosen = fetch.choose([job(n, "f", 1, lesson=501) for n in SIX], {})
        self.assertEqual(list(chosen[501]["jobs"]), SIX)

    def test_already_applied_build_is_skipped(self):
        jobs = [job(n, "new", 2) for n in NAMES]
        self.assertEqual(fetch.choose(jobs, {"2": "new"}), {})

    def test_an_older_build_never_replaces_a_newer_applied_one(self):
        jobs = [job(n, "old", 1) for n in NAMES]
        self.assertEqual(fetch.choose(jobs, {"2": "new", "built-2": 2}), {})


class DownloadTest(unittest.TestCase):
    def setUp(self):
        self.addCleanup(setattr, fetch, "call", fetch.call)
        self.addCleanup(setattr, fetch, "urlopen", fetch.urlopen)
        self.dir = tempfile.mkdtemp()
        self.opened = []
        fetch.call = lambda *a, **k: {"url": "http://nas/x"}
        def opening(url, timeout):
            self.opened.append(url)
            return io.BytesIO(self.body)
        fetch.urlopen = opening

    def test_file_is_kept_only_when_its_checksum_matches(self):
        self.body = b"video"
        path = fetch.download(job("a.mp4", "f", 1), self.dir)
        with open(path, "rb") as f: self.assertEqual(f.read(), b"video")
        fetch.download(job("a.mp4", "f", 1), self.dir)
        self.assertEqual(len(self.opened), 1, "đã có đúng tệp thì không tải lại")

    def test_wrong_content_is_rejected(self):
        self.body = b"broken"
        with self.assertRaises(RuntimeError):
            fetch.download(job("a.mp4", "f", 1), self.dir)
        self.assertFalse(os.path.exists(os.path.join(self.dir, "a.mp4")))


class ReorderedCourseTest(unittest.TestCase):
    """Sau lần xếp lại bài dễ lên trước, số bài cũ trỏ sang bài khác: chỉ nhận phim mã 600+n."""

    def test_builds_numbered_for_the_old_order_are_never_applied(self):
        jobs = [job(n, "cu", 9) for n in NAMES] + [job(n, "cu6", 9, lesson=501) for n in SIX]
        new = [f"rosie-bai601{x}.mp4" for x in "abcdef"] + ["gioithieu-l601en-01.mp4"]
        jobs += [job(n, "moi", 1, lesson=601) for n in new]
        self.assertEqual(list(fetch.choose(jobs, {}, first=fetch.REORDERED)), [601])


if __name__ == "__main__":
    unittest.main()
