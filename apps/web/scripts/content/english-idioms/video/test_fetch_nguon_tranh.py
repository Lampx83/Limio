"""Chạy: python3 -m unittest test_fetch_nguon_tranh (trong thư mục video)."""
import json, os, tempfile, types, unittest, zipfile

import fetch_nguon_tranh as f


def job(i, built=1, file=True, sha="s"):
    return {"id": i, "file": "x.zip" if file else None, "result": {"sha256": sha, "built": built, "name": "x.zip", "count": 2}}


class Choose(unittest.TestCase):
    def test_only_finished_unapplied_packages_oldest_first(self):
        jobs = [job("c", 3), job("a", 1), job("b", 2, file=False), job("d", 4, sha=""), job("e", 5)]
        self.assertEqual([j["id"] for j in f.choose(jobs, {"e": {}})], ["a", "c"])


class Parse(unittest.TestCase):
    def test_summary_line(self):
        self.assertEqual(f.uploaded("x\nđã tải lên 150, đã có từ trước 268, chưa có tranh 0; tổng 418\n"), (150, 268, 0, 418))
        self.assertIsNone(f.uploaded("lỗi gì đó"))


class Unpack(unittest.TestCase):
    def tar(self, d, names):
        path = os.path.join(d, "x.zip")
        with zipfile.ZipFile(path, "w") as z:
            for n, body in names: z.writestr(n, body)
        return path

    def test_only_safe_names_are_extracted(self):
        with tempfile.TemporaryDirectory() as d:
            p = self.tar(d, [("map.json", json.dumps({"001-a": "a b"}).encode()), ("001-a.webp", b"w"), ("../evil.sh", b"x"), ("run.py", b"x")])
            out = os.path.join(d, "o"); os.makedirs(out)
            self.assertEqual(f.unpack(p, out), {"001-a": "a b"})
            self.assertEqual(sorted(os.listdir(out)), ["001-a.webp", "map.json"])
            self.assertFalse(os.path.exists(os.path.join(d, "evil.sh")))


class Apply(unittest.TestCase):
    def run_fake(self, fail_on=None, tai="đã tải lên 2, đã có từ trước 0, chưa có tranh 0; tổng 2"):
        calls = []
        def run(args, capture_output, text, timeout):
            calls.append(args)
            joined = " ".join(args)
            out = tai if "tai-tranh" in joined else "Tổng: 5 bài, 2 bài đổi"
            return types.SimpleNamespace(returncode=1 if fail_on and fail_on in joined else 0, stdout=out, stderr="")
        return run, calls

    def package(self, d):
        t = os.path.join(d, "x.zip")
        with zipfile.ZipFile(t, "w") as z: z.writestr("map.json", json.dumps({"001-a": "a b", "002-b": "b c"}))
        return t

    def test_runs_upload_then_insert_and_reports(self):
        with tempfile.TemporaryDirectory() as d:
            self.package(d); run, calls = self.run_fake()
            up, count, tail = f.apply_package(job("j1"), d, run)
            self.assertEqual((up, count), (2, 2))
            order = [("tai-tranh" if "tai-tranh" in " ".join(c) else "them-hop" if "them-hop" in " ".join(c) else "-") for c in calls]
            self.assertLess(order.index("tai-tranh"), order.index("them-hop"))

    def test_a_failed_upload_stops_before_inserting(self):
        with tempfile.TemporaryDirectory() as d:
            self.package(d); run, calls = self.run_fake(fail_on="tai-tranh")
            with self.assertRaises(RuntimeError): f.apply_package(job("j1"), d, run)
            self.assertFalse(any("them-hop.ts" in " ".join(c) and "exec" in c for c in calls))

    def test_missing_summary_line_counts_as_failure(self):
        with tempfile.TemporaryDirectory() as d:
            self.package(d); run, _ = self.run_fake(tai="không in gì")
            with self.assertRaises(RuntimeError): f.apply_package(job("j1"), d, run)


if __name__ == "__main__":
    unittest.main()
