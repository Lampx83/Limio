"""Chạy: python3 -m unittest test_tien_do_224 (trong thư mục video). Ghép cột web/sách vào bảng tiến độ; không gọi mạng."""
import base64
import datetime
import gzip
import json
import os
import unittest

import tien_do_224 as t

def z(project):
    return {"z": base64.b64encode(gzip.compress(json.dumps(project).encode())).decode()}


NOW = datetime.datetime(2026, 12, 7, 9, 0, tzinfo=datetime.timezone.utc)


def row(lesson, fp=None):
    return {"label": f"Lesson {lesson - 600}", "sub": f"bài {lesson}, 6 phim", "lesson": lesson, "fp": fp,
            "cells": {k: {"state": "todo"} for k in ("khung", "clip", "rap", "web", "sach")}}


def project(*rows, at="2026-12-07T08:55:00+00:00"):
    return {"id": "english-idioms", "updatedAt": at, "stats": [{"label": "x", "value": "1"}], "groups": [{"id": "bai", "columns": [], "rows": list(rows)}]}


class MergeTest(unittest.TestCase):
    def test_web_and_book_cells_follow_what_224_applied(self):
        p = t.merge(project(row(602, "aa"), row(603, "bb"), row(601)), {"602": "aa", "603": "old", "601": "x"}, {"lessons": [602], "sig": {"602": "aa"}}, NOW)
        rows = {r["label"]: r["cells"] for r in p["groups"][0]["rows"]}
        self.assertEqual(rows["Lesson 2"]["web"]["state"], "done")
        self.assertEqual(rows["Lesson 2"]["sach"]["state"], "done")
        self.assertEqual(rows["Lesson 3"]["web"]["detail"], "web đang dùng bản cũ; bản mới sắp thay")
        self.assertEqual(rows["Lesson 3"]["sach"]["state"], "todo")
        self.assertEqual(rows["Lesson 1"]["web"]["detail"], "web đang dùng bản cũ; bản mới chưa xong")

    def test_internal_fields_do_not_reach_the_page(self):
        p = t.merge(project(row(602, "aa")), {}, {}, NOW)
        self.assertNotIn("fp", p["groups"][0]["rows"][0])
        self.assertNotIn("lesson", p["groups"][0]["rows"][0])

    def test_book_percent_is_the_share_of_finished_lesson_steps(self):
        r = row(602, "aa")
        for k in ("khung", "clip", "rap"): r["cells"][k] = {"state": "done"}
        p = t.merge(project(r, row(603)), {"602": "aa"}, {"lessons": [602], "sig": {"602": "aa"}}, NOW)
        self.assertEqual(p["stats"][0], {"label": "Book 1 hoàn thành", "value": "50%", "hint": "5/10 công đoạn xong (5 bài × 5 công đoạn)"})
        self.assertEqual(p["stats"][1]["label"], "x")
        self.assertTrue(p["link"]["href"].startswith("/instructor/courses/"))

    def test_old_table_is_flagged_not_guessed(self):
        p = t.merge(project(row(602), at="2026-12-07T04:00:00+00:00"), {}, {}, NOW)
        self.assertIn("quá 3 giờ", p["notes"][0])

    def test_latest_table_wins(self):
        jobs = [{"params": z(project(at="2026-12-07T08:00:00+00:00"))}, {"params": z(project(at="2026-12-07T08:50:00+00:00"))},
                {"params": {"z": "hỏng"}}, {"params": {}}]
        self.assertEqual(t.latest(jobs)["updatedAt"], "2026-12-07T08:50:00+00:00")
        self.assertIsNone(t.latest([]))


class CronRowTest(unittest.TestCase):
    """Việc chạy bằng cron: nhật ký còn mới là đang bật, lâu không ghi là tắt."""

    def test_nhat_ky_con_moi_thi_dang_bat_va_lay_dong_tom_tat(self):
        import tempfile
        path = os.path.join(tempfile.mkdtemp(), "tranh.log")
        with open(path, "w", encoding="utf-8") as f:
            f.write("09:15 thiếu tranh 26, đang vẽ 6, gắn được 0, cần người xem 0\nthiếu tranh 78, thiếu tiếng 0\nxong-lenh\n")
        os.utime(path, (1000, 1000))
        row = t.cron_row("idiom-tranh-tu-dong", "việc", "auto/tranh-tu-dong.sh", path, now=1600)
        self.assertEqual((row["state"], row["host"], row["last"]), ("on", "224", "09:15 thiếu tranh 26, đang vẽ 6, gắn được 0, cần người xem 0"))
        self.assertEqual(t.cron_row("a", "b", "c", path, now=1000 + 7200)["state"], "on")      # chỉ có nhật ký: cron bỏ lượt không ghi gì, chờ 2 giờ
        self.assertEqual(t.cron_row("a", "b", "c", path, now=1000 + 7300)["state"], "off")

    def test_co_nhip_cua_cron_thi_dung_nhip_va_chi_cho_45_phut(self):
        import tempfile
        folder = tempfile.mkdtemp()
        log, beat = os.path.join(folder, "tranh.log"), os.path.join(folder, "nhip")
        with open(log, "w", encoding="utf-8") as f:
            f.write("04:45 thiếu tranh 0, đang vẽ 0, gắn được 0\n")
        os.utime(log, (100, 100))
        with open(beat, "w", encoding="utf-8") as f:
            f.write("1000 nghỉ: admin chưa cho làm tranh, tiếng đọc\n")
        row = t.cron_row("idiom-tranh-tu-dong", "việc", "auto/tranh-tu-dong.sh", log, now=1000 + 1800, beat=beat)
        self.assertEqual((row["state"], row["beat"], row["at"]), ("on", True, "1970-01-01T00:16:40+00:00"))
        self.assertEqual(row["last"], "nghỉ: admin chưa cho làm tranh, tiếng đọc")
        self.assertEqual(t.cron_row("a", "b", "c", log, now=1000 + 2800, beat=beat)["state"], "off")

    def test_nhip_hong_thi_quay_ve_nhat_ky(self):
        import tempfile
        folder = tempfile.mkdtemp()
        log, beat = os.path.join(folder, "tranh.log"), os.path.join(folder, "nhip")
        for path, text in ((log, "04:45 thiếu tranh 0\n"), (beat, "không phải số\n")):
            with open(path, "w", encoding="utf-8") as f:
                f.write(text)
        os.utime(log, (1000, 1000))
        row = t.cron_row("a", "b", "c", log, now=1500, beat=beat)
        self.assertEqual((row["state"], row.get("beat", False)), ("on", False))

    def test_chua_co_nhat_ky_la_tat(self):
        self.assertEqual(t.cron_row("a", "b", "c", "/khong/co", now=0)["state"], "off")


class ContainerRowTest(unittest.TestCase):
    def test_running_container_shows_its_last_line_and_time(self):
        row = t.container_row("idiom-video-en", "việc", "video/fetch.py", True, "2026-12-09T17:11:25.228311530Z đã gắn video cho bài 604\n")
        self.assertEqual(row, {"name": "idiom-video-en", "host": "224", "job": "việc", "file": "video/fetch.py", "state": "on",
                               "at": "2026-12-09T17:11:25Z", "last": "đã gắn video cho bài 604"})

    def test_finished_job_says_done_and_stopped_one_says_off(self):
        self.assertEqual(t.container_row("a", "b", "c", True, "2026-12-07T10:25:07.4Z XONG đủ 996 ảnh")["state"], "done")
        self.assertEqual(t.container_row("a", "b", "c", False, "")["state"], "off")


class MonDangLam(unittest.TestCase):
    def test_lay_ban_moi_nhat(self):
        z = lambda d: base64.b64encode(gzip.compress(json.dumps(d).encode())).decode()
        jobs = [{"params": {"s": z({"at": "2026-12-11T01", "steps": {"a": 2}})}}, {"params": {"s": z({"at": "2026-12-11T00", "steps": {"a": 1}})}}, {"params": {"z": "hỏng"}}]
        self.assertEqual(t.steps_of(jobs), {"a": 2})
        self.assertEqual(t.steps_of([]), {})


if __name__ == "__main__":
    unittest.main()


class BookPartsTest(unittest.TestCase):
    """Thành phần cuốn sách: chỉ đếm tệp có thật; đã gửi Vidgen mà chưa có tệp thì ghi đang sinh / chờ hàng đợi."""

    def setUp(self):
        import tempfile
        self.root = tempfile.mkdtemp()
        self.lat, self.covers = os.path.join(self.root, "lat"), os.path.join(self.root, "covers")
        for d in ("pages", "audio", "videos"):
            os.makedirs(os.path.join(self.lat, d))
        os.makedirs(self.covers)

    def touch(self, *parts):
        open(os.path.join(*parts), "wb").close()

    def test_counts_real_files_and_names_what_is_still_generating(self):
        for n in range(1, 4): self.touch(self.lat, "pages", f"{n:02d}.jpg")
        for n in range(30): self.touch(self.lat, "audio", f"a{n}.mp4")
        for name in ("bai602a", "bai602b", "intro602"): self.touch(self.lat, "videos", name + ".mp4")
        self.touch(self.covers, "frontis2.png"); self.touch(self.covers, "cover2.png")
        json.dump({"s-title": {"id": "i1"}, "s-watch": {"id": "i2"}, "s-picnic": {"error": "400"}, "cover3": {"id": "i3"}},
                  open(os.path.join(self.covers, "state.json"), "w"))
        items, notes = t.book_parts(self.lat, self.covers, {"i1": "running", "i2": "queued", "i3": "queued"}, [602])
        by = {i["label"]: i for i in items}
        art = by["Ảnh riêng cho sách (thay ảnh chung chung)"]
        self.assertEqual((art["done"], art["total"]), (1, 6))
        self.assertIn("đang sinh: s-title", art["note"]); self.assertIn("chờ hàng đợi Vidgen: s-watch", art["note"]); self.assertIn("s-picnic", art["note"])
        self.assertEqual(by["Trang sách lật (ảnh từng trang)"]["done"], 3)
        self.assertEqual(by["Âm thanh «Hear it» (30 thành ngữ)"]["done"], 30)
        films = by["Phim trong sách lật (30 phim + 5 phim mở bài)"]
        self.assertEqual(films["done"], 3); self.assertIn("bài 2", films["note"])
        self.assertEqual(by["PDF tải về của sách lật (mã QR thay nút bấm)"]["done"], 0)
        self.assertEqual(by["Ảnh Rosie giới thiệu (trang giới thiệu)"]["done"], 0)
        self.assertIn("Bìa Book 2–35: 1/34 có tranh, 1 chờ hàng đợi, 32 chưa gửi", notes[0])

    def test_pdf_and_rosie_count_once_present(self):
        with open(os.path.join(self.lat, "book.pdf"), "wb") as f: f.write(b"x" * 2_000_000)
        self.touch(self.covers, "rosie-a-1.png"); self.touch(self.covers, "rosie-b-1.png")
        items, _ = t.book_parts(self.lat, self.covers, {})
        by = {i["label"]: i for i in items}
        self.assertEqual(by["PDF tải về của sách lật (mã QR thay nút bấm)"]["done"], 1)
        self.assertEqual(by["Ảnh Rosie giới thiệu (trang giới thiệu)"]["note"], "2 ảnh mẫu, chờ thầy chọn")
