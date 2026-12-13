import json, os, tempfile, unittest, zipfile

import fetch_shorts as f


def job(code, fp, built, **extra):
    return {"id": fp, "file": "x.zip", "result": {"code": code, "fp": fp, "name": "x.zip", "sha256": "0", "built": built}, **extra}


class Choose(unittest.TestCase):
    def test_newest_build_of_each_idiom_not_yet_published(self):
        jobs = [job("601a", "old", 1), job("601a", "new", 2), job("601b", "done", 5), job("601c", "c1", 3)]
        picked = f.choose(jobs, {"601b": {"fp": "done", "built": 5}})
        self.assertEqual([j["result"]["fp"] for j in picked], ["new", "c1"])

    def test_never_goes_back_to_an_older_build(self):
        self.assertEqual(f.choose([job("601a", "old", 1)], {"601a": {"fp": "new", "built": 9}}), [])

    def test_ignores_jobs_without_a_file(self):
        self.assertEqual(f.choose([job("601a", "x", 1, file=None)], {}), [])


class Unpack(unittest.TestCase):
    def pack(self, folder, files):
        path = os.path.join(folder, "p.zip")
        with zipfile.ZipFile(path, "w") as z:
            for name, body in files.items():
                z.writestr(name, body)
        return path

    def test_reads_the_rows_when_every_file_is_there(self):
        with tempfile.TemporaryDirectory() as d:
            rows = [{"video": "a-1.mp4", "poster": "a-1.jpg"}]
            self.assertEqual(f.unpack(self.pack(d, {"index.json": json.dumps(rows), "a-1.mp4": "v", "a-1.jpg": "p"}), os.path.join(d, "out")), rows)

    def test_refuses_strange_paths_and_missing_files(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(RuntimeError):
                f.unpack(self.pack(d, {"../a.mp4": "v"}), os.path.join(d, "out"))
            with self.assertRaises(RuntimeError):
                f.unpack(self.pack(d, {"index.json": json.dumps([{"video": "b.mp4", "poster": "b.jpg"}])}), os.path.join(d, "out2"))


class Sample(unittest.TestCase):
    def job(self, fp, built, **extra):
        return {"id": fp, "file": "x.zip", "result": {"code": "606a", "fp": fp, "name": "x.zip", "sha256": "0", "built": built,
                                                      "title": "foot the bill", "style": "05", "video": "a.mp4"}, **extra}

    def test_only_the_newest_sample_not_yet_shown(self):
        jobs = [self.job("old", 1), self.job("new", 2)]
        self.assertEqual(f.newest_preview(jobs, {})["id"], "new")
        self.assertIsNone(f.newest_preview(jobs, {"fp": "new", "built": 2}))
        self.assertIsNone(f.newest_preview([self.job("x", 9, file=None)], {}))

    def test_page_plays_the_sample_and_says_it_is_not_public(self):
        page = f.sample_page("Foot <the> bill", "short-mau-abc.mp4", "05 bốn khung cuộn lên")
        for part in ('src="short-mau-abc.mp4"', "Foot &lt;the&gt; bill", "05 bốn khung cuộn lên", "Chưa đăng lên /shorts"):
            self.assertIn(part, page)

    def test_before_there_is_a_sample_the_page_says_what_it_waits_for(self):
        page = f.sample_page()
        self.assertIn("Chưa có bản mẫu", page)
        self.assertNotIn("<video", page)

    def test_the_email_note_is_added_once_and_keeps_the_other_notes(self):
        first = f.add_note("Ghi chú cũ:\n- việc A\n", "one")
        self.assertEqual(first, "Ghi chú cũ:\n- việc A\nShort mẫu: one\n")
        self.assertEqual(f.add_note(first, "two"), "Ghi chú cũ:\n- việc A\nShort mẫu: two\n")


if __name__ == "__main__":
    unittest.main()
