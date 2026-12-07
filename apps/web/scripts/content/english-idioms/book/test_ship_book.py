"""python3 -m unittest test_ship_book (trong thư mục book). Gửi sách (một tệp zip) qua Vidgen với hàm gọi giả; không gọi mạng."""
import os, tempfile, unittest, zipfile
from unittest import mock

import auto_book as a
import ship_book as s


class FakeVidgen:
    def __init__(self, queue):
        self.queue, self.calls = list(queue), []

    def __call__(self, method, path, body=None):
        self.calls.append((method, path, body))
        if path == "/jobs":
            return {"jobs": [{"id": "new"}]}
        if path == "/jobs/claim":
            return {"job": self.queue.pop(0) if self.queue else None}
        if path.endswith("/upload"):
            return {"url": "http://nas/put"}
        return {}


def book(d):
    lat = os.path.join(d, "lat")
    os.makedirs(os.path.join(lat, "pages"))
    for name in ("index.html", "xem.html", "pages/p1.jpg"):
        with open(os.path.join(lat, name), "w") as f: f.write(name)
    return {"number": 7, "lessons": [602], "sig": {"602": "f1"}, "films": 6, "lat": lat, "builtAt": 5}


class ShipTest(unittest.TestCase):
    def test_signature_follows_each_lessons_build(self):
        self.assertEqual(s.signature({"602": {"fp": "a"}, "603": {"fp": "b"}}, [602]), {"602": "a"})
        self.assertEqual(s.signature(None, [602]), {"602": ""})

    def test_ships_the_book_as_one_tar_and_reports_done(self):
        with tempfile.TemporaryDirectory() as d:
            v = FakeVidgen([{"id": "old"}, {"id": "new"}])
            with mock.patch.object(s, "put") as put:
                got = s.ship(book(d), os.path.join(d, "gui"), call=v, log=lambda *x: None)
            self.assertTrue(got["ship"]["done"])
            put.assert_called_once()
            self.assertIn(("POST", "/jobs/old/fail", {"worker": s.WORKER, "error": "đã có bản sách mới hơn", "retry": False}), v.calls)
            done = [b for m, p, b in v.calls if p == "/jobs/new/done"][0]["result"]
            self.assertEqual((done["number"], done["lessons"], done["sig"]), (7, [602], {"602": "f1"}))
            with zipfile.ZipFile(os.path.join(d, "gui", "da-gui.zip")) as z:
                self.assertIn("pages/p1.jpg", z.namelist())

    def test_a_network_error_leaves_it_for_the_next_round(self):
        with tempfile.TemporaryDirectory() as d:
            v = FakeVidgen([{"id": "new"}])
            with mock.patch.object(s, "put", side_effect=OSError("NAS")):
                got = s.ship(book(d), os.path.join(d, "gui"), call=v, log=lambda *x: None)
            self.assertFalse(got["ship"].get("done"))
            self.assertEqual(got["ship"]["job"], "new")
            self.assertTrue(any(p == "/jobs/new/release" for _, p, _ in v.calls))
            again = s.ship(got, os.path.join(d, "gui"), call=FakeVidgen([{"id": "new", "file": {"name": "x"}}]), log=lambda *x: None)
            self.assertTrue(again["ship"]["done"])

    def test_an_old_tar_attempt_is_dropped_for_a_new_zip_job(self):
        with tempfile.TemporaryDirectory() as d:
            state = {**book(d), "ship": {"name": "sach-b1-7.tar", "sha256": "cu", "job": "old"}}
            v = FakeVidgen([{"id": "old"}, {"id": "new"}])
            with mock.patch.object(s, "put"):
                got = s.ship(state, os.path.join(d, "gui"), call=v, log=lambda *x: None)
            self.assertEqual((got["ship"]["job"], got["ship"]["name"]), ("new", "sach-b1-7.zip"))
            self.assertNotEqual(got["ship"]["sha256"], "cu")
            self.assertTrue(got["ship"]["done"])

    def test_a_shipped_book_is_not_sent_again(self):
        state = {"number": 7, "lat": "/x", "ship": {"done": True}}
        self.assertIs(s.ship(state, "/tmp", call=None), state)


class NeedsBuildTest(unittest.TestCase):
    def test_new_lesson_or_remade_lesson_rebuilds(self):
        last = {"lessons": [602], "sig": {"602": "a"}}
        self.assertTrue(a.needs_build([602, 603], {"602": "a", "603": "b"}, last))
        self.assertTrue(a.needs_build([602], {"602": "z"}, last))
        self.assertFalse(a.needs_build([602], {"602": "a"}, last))
        self.assertFalse(a.needs_build([], {}, last))


if __name__ == "__main__":
    unittest.main()
