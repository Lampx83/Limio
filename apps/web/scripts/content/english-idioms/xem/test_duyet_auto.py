"""Trang Duyệt nhanh tự cập nhật: 232 gửi phần đổi (duyet_auto.py), 224 đăng (../video/fetch_duyet.py).
Chạy: python3 -m unittest test_duyet_auto"""
import json
import os
import sys
import tempfile
import unittest
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "..", "video"))
import duyet_auto
import fetch_duyet

IMG = "duyetm/f-bai606a-F-0123456789.jpg"
CLIP = "duyetm/c-bai606a-2-abcdef0123.mp4"


def put(root, rel, text):
    path = os.path.join(root, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        f.write(text)


class Send(unittest.TestCase):
    def setUp(self):
        self.out = tempfile.mkdtemp()
        for rel in ("duyet.html", "duyet/index.json", "duyet/b02.json", IMG, CLIP):
            put(self.out, rel, rel)

    def test_manifest_takes_page_files_only(self):
        put(self.out, "duyetm/f-bai606a-F-0123456789.jpg.tam.jpg", "dang ghi")
        put(self.out, "ghi-chu.txt", "x")
        self.assertEqual(sorted(duyet_auto.manifest(self.out)), sorted(["duyet.html", "duyet/index.json", "duyet/b02.json", IMG, CLIP]))

    def test_only_new_or_changed_files_are_sent(self):
        sent = duyet_auto.manifest(self.out)
        self.assertEqual(duyet_auto.changed(duyet_auto.manifest(self.out), sent), [])
        put(self.out, "duyet/b02.json", "khac")
        put(self.out, "duyetm/f-bai606a-T-1111111111.jpg", "anh moi")
        self.assertEqual(duyet_auto.changed(duyet_auto.manifest(self.out), sent),
                         ["duyet/b02.json", "duyetm/f-bai606a-T-1111111111.jpg"])

    def test_package_always_carries_the_page_and_224_accepts_it(self):
        path = os.path.join(tempfile.mkdtemp(), "goi.zip")
        duyet_auto.package(self.out, [IMG], path)
        folder = tempfile.mkdtemp()
        fetch_duyet.unpack(path, folder)
        self.assertEqual(sorted(zipfile.ZipFile(path).namelist()), ["duyet.html", IMG])
        self.assertTrue(os.path.isfile(os.path.join(folder, IMG)))

    def test_nothing_changed_sends_nothing_and_failed_send_is_retried(self):
        state = os.path.join(tempfile.mkdtemp(), "sent.json")
        calls = []

        def fail(path, rels):
            calls.append(rels)
            return False

        def ok(path, rels):
            calls.append(rels)
            return True

        self.assertEqual(duyet_auto.once(self.out, state, fail), 0)
        self.assertEqual(duyet_auto.once(self.out, state, ok), 5)
        self.assertEqual(calls[0], calls[1])
        self.assertEqual(duyet_auto.once(self.out, state, ok), 0)
        self.assertEqual(len(calls), 2)


class TrangTungMuc(unittest.TestCase):
    """Trang «từng mục» (ô xem khi bấm một bước ở trang quản trị) cũng tự làm mới, gửi theo cùng đường."""
    FILES = ("xem.html", "d/index.json", "d/b02.json", "m/f-bai625f-T.jpg", "m/c-bai601a-1.mp4")

    def setUp(self):
        self.out = tempfile.mkdtemp()
        for rel in self.FILES + ("d/index.json.truoc-1212",):
            put(self.out, rel, rel)

    def test_only_its_own_files_travel_and_224_accepts_them(self):
        site = duyet_auto.SITES["xem"]
        self.assertEqual(sorted(duyet_auto.manifest(self.out, site["files"])), sorted(self.FILES))
        path = os.path.join(tempfile.mkdtemp(), "goi.zip")
        duyet_auto.package(self.out, ["d/b02.json"], path, site["page"])
        folder = tempfile.mkdtemp()
        fetch_duyet.unpack(path, folder, "xem")
        self.assertEqual(sorted(zipfile.ZipFile(path).namelist()), ["d/b02.json", "xem.html"])
        with self.assertRaises(RuntimeError):
            fetch_duyet.unpack(path, tempfile.mkdtemp(), "duyet")

    def test_each_site_goes_up_with_its_own_uploader(self):
        self.assertEqual([os.path.basename(x) for x in fetch_duyet.upload_command("xem", "/d")], ["bash", "up-xem.sh", "d"])
        self.assertEqual([os.path.basename(x) for x in fetch_duyet.upload_command("duyet", "/d")], ["bash", "up-duyet.sh", "d", "upload-duyet.ts"])
        with self.assertRaises(KeyError):
            fetch_duyet.upload_command("la", "/d")

    def test_heavy_page_is_rebuilt_hourly_not_every_round(self):
        self.assertEqual([duyet_auto.due(n) for n in (0, 1, 5, 6)], [["duyet", "xem"], ["duyet"], ["duyet"], ["duyet", "xem"]])


def job(built, **extra):
    return {"id": f"j{built}", "file": True, "result": {"name": "g.zip", "sha256": "x", "built": built, **extra}}


class Fetch(unittest.TestCase):
    def test_packages_are_applied_oldest_first_and_only_once(self):
        jobs = [job(30), job(10), job(20), {"id": "hong", "result": {"built": 40}}]
        self.assertEqual([j["id"] for j in fetch_duyet.pending(jobs, 10)], ["j20", "j30"])

    def test_a_failed_upload_stops_so_order_is_kept(self):
        done = []

        def apply(j):
            if j["id"] == "j20":
                raise RuntimeError("hong")
            done.append(j["id"])

        state = os.path.join(tempfile.mkdtemp(), "applied.json")
        with self.assertRaises(RuntimeError):
            fetch_duyet.run([job(30), job(10), job(20)], state, apply)
        self.assertEqual(done, ["j10"])
        with open(state) as f:
            self.assertEqual(json.load(f)["built"], 10)

    def test_odd_names_in_a_package_are_refused(self):
        for name in ("../x.json", "duyet/short-mau.html", "duyet/../../x", "index.html"):
            path = os.path.join(tempfile.mkdtemp(), "goi.zip")
            with zipfile.ZipFile(path, "w") as z:
                z.writestr("duyet.html", "x")
                z.writestr(name, "x")
            with self.assertRaises(RuntimeError, msg=name):
                fetch_duyet.unpack(path, tempfile.mkdtemp())


if __name__ == "__main__":
    unittest.main()
