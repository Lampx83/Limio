"""python3 -m unittest test_status_channel"""
import unittest

import status_channel as sc

OK = {"updatedAt": 1_800_000_000, "stages": [{"name": "Thành ngữ", "done": 3, "total": 30, "note": "đang chạy"}], "blockers": ["chờ GPU"]}


class Fake:
    """Giả lập Vidgen /jobs: việc tạo ra, nhận, rồi xong."""

    def __init__(self):
        self.jobs, self.calls = [], []

    def __call__(self, method, path, body=None, **_):
        self.calls.append((method, path))
        if method == "POST" and path == "/jobs":
            for j in body["jobs"]:
                self.jobs.append({"id": f"j{len(self.jobs)}", "params": j["params"], "state": "queued", "result": None})
            return {"jobs": self.jobs[-len(body["jobs"]):]}
        if path == "/jobs/claim":
            for j in self.jobs:
                if j["state"] == "queued":
                    j["state"] = "running"
                    return {"job": j}
            return {}
        if path.endswith("/done"):
            j = next(x for x in self.jobs if x["id"] == path.split("/")[2])
            j["state"], j["result"] = "done", body["result"]
            return {}
        if method == "GET":
            return {"jobs": [j for j in self.jobs if j["state"] == "done"]}
        raise AssertionError(path)


class ChannelTest(unittest.TestCase):
    def test_updated_at_accepts_seconds_milliseconds_and_iso(self):
        self.assertEqual(sc.to_epoch(1_800_000_000), 1_800_000_000)
        self.assertEqual(sc.to_epoch(1_800_000_000_000), 1_800_000_000)
        self.assertEqual(sc.to_epoch("2026-12-06T09:30:00Z"), sc.to_epoch("2026-12-06T09:30:00+00:00"))
        self.assertIsNone(sc.to_epoch("hôm qua"))
        self.assertIsNone(sc.to_epoch(True))

    def test_normalize_rejects_what_is_not_a_status_and_keeps_unknown_counts_unknown(self):
        self.assertIsNone(sc.normalize({"stages": []}))
        self.assertIsNone(sc.normalize({"updatedAt": 1, "stages": "x"}))
        n = sc.normalize({"updatedAt": 1_800_000_000, "stages": [{"name": "A"}, {"name": 5}, {"name": "B", "done": -1, "total": 4}]})
        self.assertEqual([s["name"] for s in n["stages"]], ["A", "B"])
        self.assertIsNone(n["stages"][0]["done"])
        self.assertIsNone(n["stages"][1]["done"])  # số âm không hợp lệ: coi như không biết
        self.assertEqual(n["blockers"], [])

    def test_push_then_pull_round_trips_and_closes_the_jobs(self):
        f = Fake()
        sc.push(f, "vi", OK)
        self.assertEqual(sc.pull(f, "vi")["stages"][0]["done"], 3)
        self.assertEqual([j["state"] for j in f.jobs], ["done"])
        self.assertIsNone(sc.pull(f, "en-film"))

    def test_pull_takes_the_newest_per_stream(self):
        f = Fake()
        sc.push(f, "vi", OK)
        sc.push(f, "vi", dict(OK, updatedAt=OK["updatedAt"] + 3600, stages=[{"name": "Thành ngữ", "done": 9, "total": 30}]))
        sc.push(f, "en-film", dict(OK, updatedAt=OK["updatedAt"] + 7200))
        self.assertEqual(sc.pull(f, "vi")["stages"][0]["done"], 9)

    def test_unknown_stream_or_bad_payload_is_refused_before_any_call(self):
        f = Fake()
        with self.assertRaises(ValueError):
            sc.push(f, "khac", OK)
        with self.assertRaises(ValueError):
            sc.push(f, "vi", {"stages": []})
        self.assertEqual(f.calls, [])


if __name__ == "__main__":
    unittest.main()
