import collections
import glob
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import unittest

import anh
import auto_shorts as s

BOOKS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "film", "books")


def code_of(index):
    return f"{601 + index // 6}{'abcdef'[index % 6]}"


class OneStylePerIdiom(unittest.TestCase):
    def test_the_same_idiom_always_gets_the_same_style(self):
        self.assertEqual(s.style_of("606a"), s.style_of("606a"))
        self.assertIn(s.style_of("606a"), s.STYLES)

    def test_every_four_idioms_in_a_row_use_all_four_styles(self):
        for block in range(30):
            styles = {s.style_of(code_of(block * 4 + k)) for k in range(4)}
            self.assertEqual(len(styles), 4, block)

    def test_the_order_is_not_the_same_in_every_block(self):
        orders = {tuple(s.style_of(code_of(block * 4 + k)) for k in range(4)) for block in range(30)}
        self.assertGreater(len(orders), 5)


class FramesApprovedByAPerson(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.mkdtemp()
        os.makedirs(os.path.join(self.folder, "khung-bai"))
        self.verdicts = {}
        for part in ("den", "F", "T", "P"):
            path = os.path.join(self.folder, "khung-bai", f"bai606a-{part}.png")
            with open(path, "wb") as f:
                f.write(part.encode())
            self.verdicts[f"bai606a-{part}"] = {"ok": True, "human": True, "md5": hashlib.md5(part.encode()).hexdigest()}

    def test_all_four_approved(self):
        frames = s.approved_frames("606a", self.verdicts, self.folder)
        self.assertEqual([os.path.basename(p) for p in frames], [f"bai606a-{p}.png" for p in ("den", "F", "T", "P")])

    def test_a_machine_pass_is_not_an_approval(self):
        del self.verdicts["bai606a-T"]["human"]
        self.assertIsNone(s.approved_frames("606a", self.verdicts, self.folder))

    def test_a_redrawn_picture_needs_a_new_approval(self):
        with open(os.path.join(self.folder, "khung-bai", "bai606a-P.png"), "wb") as f:
            f.write(b"ve lai")
        self.assertIsNone(s.approved_frames("606a", self.verdicts, self.folder))


class PictureShortsTakeWhatTheMachinePassed(FramesApprovedByAPerson):
    """Thầy 15/12: «Máy đạt, đăng hết». Chỉ shorts ảnh; clip phim vẫn chờ người duyệt (các test của lớp cha)."""

    def frames(self):
        return anh.passed_frames("606a", self.verdicts, self.folder)

    def test_no_person_has_to_click(self):
        for entry in self.verdicts.values():
            del entry["human"]
        self.assertEqual([os.path.basename(p) for p in self.frames()], [f"bai606a-{p}.png" for p in ("den", "F", "T", "P")])

    def test_a_rejected_picture_holds_the_short_back(self):
        self.verdicts["bai606a-T"]["ok"] = False
        self.assertIsNone(self.frames())

    def test_a_picture_redrawn_but_not_checked_yet_holds_it_back(self):
        with open(os.path.join(self.folder, "khung-bai", "bai606a-P.png"), "wb") as f:
            f.write(b"ve lai")
        self.assertIsNone(self.frames())


class Voices(unittest.TestCase):
    def test_every_character_in_the_books_has_a_voice_of_their_own(self):
        described = {shot["voice"] for p in glob.glob(os.path.join(BOOKS, "b*.json"))
                     for film in json.load(open(p, encoding="utf-8"))["films"].values() for shot in film["shots"]}
        self.assertGreater(len(described), 10)
        voices = {d: anh.voice_for(d) for d in described}
        self.assertEqual(len({(v, pitch) for v, pitch, _ in voices.values()}), len(described), "hai nhân vật trùng giọng")

    def test_women_and_girls_get_female_voices_men_and_boys_male(self):
        for description, (voice, pitch, _) in anh.VOICES.items():
            female = any(w in description for w in ("woman", "girl", "policewoman", "grandmother"))
            self.assertEqual(voice[:2], "af" if female else "am", description)

    def test_children_sound_higher_than_adults(self):
        for description, (_, pitch, _) in anh.VOICES.items():
            if "girl" in description or "year-old" in description or "small American boy" in description:
                self.assertGreater(pitch, 1.1, description)

    def test_an_unknown_character_is_not_read_by_a_random_voice(self):
        with self.assertRaises(s.Skip):
            anh.voice_for("a talking teapot")


def film(idiom):
    return {"idiom": idiom, "shots": [{"en": f"Line {i}.", "voice": "a calm kind American woman doctor", "img": "x"} for i in range(4)]}


def card(name, **extra):
    return {"lesson": 6, "name": name, "ipa": "/x/", "meaning": "m", "examples": ["a", "b", "c"], "picture": "/api/lesson-media/images/1.webp", **extra}


class Ready(unittest.TestCase):
    FILMS = {"bai606a": film("foot the bill"), "bai606b": film("Out of Shape"), "bai601a": film("practice makes perfect")}
    CARDS = [card("foot the bill"), card("out of shape"), card("practice makes perfect", lesson=1)]

    def ready(self, approved, cards=None):
        found = anh.ready(self.FILMS, anh.by_name(self.CARDS if cards is None else cards), lambda code: ["f"] * 4 if code in approved else None)
        return [code for code, _, _, _ in found]

    def test_only_films_of_later_books_with_four_approved_pictures(self):
        self.assertEqual(self.ready({"606a"}), ["606a"])
        self.assertEqual(self.ready({"606a", "606b", "601a"}), ["606a", "606b"])

    def test_waits_for_the_card_text_and_its_picture(self):
        self.assertEqual(self.ready({"606a", "606b"}, [card("foot the bill", picture=""), card("out of shape", examples=["a"])]), [])
        self.assertEqual(self.ready({"606a"}, []), [])

    def test_the_card_must_be_from_the_same_lesson(self):
        self.assertEqual(self.ready({"606a"}, [card("foot the bill", lesson=9)]), [])


class TwoKindsSideBySide(unittest.TestCase):
    def test_a_picture_short_never_shares_a_name_or_group_with_a_film_short(self):
        row = anh.entry({"name": "Foot the bill", "meaning": "pay"}, "606a", "abc12345", 2)
        self.assertEqual(row, {"id": "foot-the-bill-anh-2", "title": "Foot the bill", "meaning": "pay", "channel": "english-idioms",
                               "video": "foot-the-bill-anh-2-abc12345.mp4", "poster": "foot-the-bill-anh-2-abc12345.jpg"})
        films = s.entries({"name": "Foot the bill", "meaning": "pay", "code": "606a"}, "zzz", (s.style_of("606a"),))
        self.assertNotIn(row["id"], [f["id"] for f in films])
        self.assertNotIn(row["video"], [f["video"] for f in films])


class CardPictures(unittest.TestCase):
    def test_accepts_the_picture_formats_the_lessons_use(self):
        for head in (b"RIFF0000WEBPxx", b"\xff\xd8\xff\xe0jpg", b"\x89PNG\r\n\x1a\n"):
            self.assertTrue(anh.is_picture(head), head)
        self.assertFalse(anh.is_picture(b"<!doctype html>"))


class OneSampleFirst(unittest.TestCase):
    FOUND = [("606a", None, None, "f1"), ("606b", None, None, "f2")]

    def test_before_the_go_ahead_only_one_sample_is_made(self):
        self.assertEqual([c for c, *_ in anh.to_build(self.FOUND, {}, publish=False, now=0)], ["606a"])
        self.assertEqual(anh.to_build(self.FOUND, {"mau": {"code": "606b", "sent": True}}, publish=False, now=0), [])

    def test_a_failed_sample_is_tried_again(self):
        state = {"606a": {"fp": "f1", "tries": 9, "failed_at": 0}}
        self.assertEqual([c for c, *_ in anh.to_build(self.FOUND, state, publish=False, now=s.LATER)], ["606a"])
        self.assertEqual([c for c, *_ in anh.to_build(self.FOUND, state, publish=False, now=10)], ["606b"])

    def test_after_the_go_ahead_every_ready_idiom_once(self):
        state = {"606a": {"fp": "f1", "sent": True}, "mau": {"code": "606a", "sent": True}}
        self.assertEqual([c for c, *_ in anh.to_build(self.FOUND, state, publish=True, now=0)], ["606b"])

    def test_the_sample_itself_is_published_after_the_go_ahead(self):
        state = {"mau": {"code": "606a", "sent": True, "fp": "f1"}}
        self.assertEqual([c for c, *_ in anh.to_build(self.FOUND, state, publish=True, now=0)], ["606a", "606b"])


@unittest.skipUnless(shutil.which("ffmpeg"), "không có ffmpeg")
class StillClip(unittest.TestCase):
    def test_a_picture_and_a_line_become_a_clip_with_air_around_the_speech(self):
        folder = tempfile.mkdtemp()
        frame, line, out = (os.path.join(folder, n) for n in ("f.png", "l.wav", "c.mp4"))
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=c=blue:s=1920x1080", "-frames:v", "1", frame], check=True)
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=300:duration=2", line], check=True)
        anh.still_clip(frame, line, out, pitch=1.0)
        info = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height", "-of", "json", out],
                                         capture_output=True, check=True, text=True).stdout)
        self.assertAlmostEqual(float(info["format"]["duration"]), anh.LEAD + 2 + anh.TAIL, delta=0.2)
        video = next(x for x in info["streams"] if x["codec_type"] == "video")
        self.assertEqual((video["width"], video["height"]), (1920, 1024))
        self.assertIn("audio", [x["codec_type"] for x in info["streams"]])


class FilmShortsAlreadyOut(unittest.TestCase):
    def test_a_new_idiom_gets_one_style(self):
        entry = s.carry({}, "f")
        self.assertEqual(s.styles_for("602a", entry), (s.style_of("602a"),))
        self.assertEqual(s.styles_for("602a", s.carry(entry, "g")), (s.style_of("602a"),))

    def test_an_idiom_already_published_in_four_styles_keeps_all_four(self):
        entry = s.carry({"fp": "old", "sent": True}, "new")
        self.assertEqual(s.styles_for("601a", entry), s.STYLES)
        self.assertEqual(s.styles_for("601a", s.carry(entry, "newer")), s.STYLES)

    def test_one_published_in_one_style_stays_one(self):
        entry = s.carry({"fp": "old", "sent": True, "one": True}, "new")
        self.assertEqual(len(s.styles_for("602a", entry)), 1)


try:
    import ba_kieu
except ImportError:
    ba_kieu = None


@unittest.skipUnless(ba_kieu, "không có Pillow, numpy")
class RenderOnlyTheChosenStyle(unittest.TestCase):
    def test_option(self):
        self.assertEqual(ba_kieu.chosen(["ba_kieu.py", "/w"]), list(ba_kieu.SCENES))
        self.assertEqual(ba_kieu.chosen(["ba_kieu.py", "/w", "--kieu=v05"]), ["v05"])
        with self.assertRaises(SystemExit):
            ba_kieu.chosen(["ba_kieu.py", "/w", "--kieu=v99"])


class ReadAgainDifferently(unittest.TestCase):
    def test_each_attempt_reads_at_another_speed(self):
        self.assertEqual([anh.speed_at(1.0, n) for n in range(4)], [1.0, 1.08, 0.92, 1.0])


if __name__ == "__main__":
    unittest.main()
