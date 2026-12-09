import os, sys, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch_vi_films as f


def job(key, at, kind="vi-idiom-phim", name=None, state="done"):
    return {"id": f"{key}-{at}", "kind": kind, "state": state, "finished_at": at, "result": {"key": key},
            "file": {"name": name or f"vi-b1-{key}.mp4", "size": 1}}


class Latest(unittest.TestCase):
    def test_takes_newest_film_per_key_only(self):
        jobs = [job("v01", 1), job("v01", 5), job("v02", 3),
                job("v01-k1", 9, kind="vi-idiom-film", name="v01-k1.png"),     # khung, không phải phim
                job("cast-ut", 9, kind="vi-idiom-film", name="cast-ut.png"),
                job("v03", 9, state="failed")]
        got = f.latest(jobs)
        self.assertEqual(list(got), ["v01", "v02"])
        self.assertEqual(got["v01"]["id"], "v01-5")


if __name__ == "__main__":
    unittest.main()
