import os
import tempfile
import unittest

import vol_book as v

LESSON = {"title": "Lesson 6 · Shopping", "items": [
    {"payload": {"html": '<h3>1. foot the bill</h3><img src="/api/a.webp" alt="foot the bill"><img src="/api/a-og.webp" alt="The foot at the bottom">'}},
    {"payload": {"html": '<h3>2. don&#39;t cry</h3><img src="/api/b.webp" alt="don&#39;t cry"><img src="/api/b-og.webp" alt="Milk">'}},
]}


class Pictures(unittest.TestCase):
    def test_each_idiom_takes_the_picture_named_after_it_not_the_origin_one(self):
        self.assertEqual(v.pictures(LESSON), [(1, "foot the bill", "/api/a.webp"), (2, "don't cry", "/api/b.webp")])

    def test_a_caption_starting_with_illustration_still_names_the_idiom(self):
        l = {"title": "Lesson 101 · X", "items": [{"payload": {"html": '<h3>1. strike it rich</h3><img src="/api/c.webp" alt="Illustration: strike it rich">'}}]}
        self.assertEqual(v.pictures(l), [(1, "strike it rich", "/api/c.webp")])

    def test_lesson_number_comes_from_the_title(self):
        self.assertEqual(v.lesson_number(LESSON), 6)

    def test_an_idiom_without_its_picture_is_reported_not_guessed(self):
        bad = {"title": "Lesson 7 · Work", "items": [{"payload": {"html": "<h3>1. nine to five</h3>"}}]}
        self.assertEqual(v.pictures(bad), [(1, "nine to five", None)])


class OriginPictures(unittest.TestCase):
    """Tranh hộp «Did you know?» / «Behind the words» (17/12/2026): sách lấy đúng tranh của hộp, đặt tên art-nguon-<tên tệp> như layout.originArt mong."""
    HTML = ('<aside data-nguon-goc="su"><h4>Did you know?</h4><figure data-nguon-tranh="1"><img src="/api/lesson-media/images/aa-1.webp" alt="">'
            '</figure><p>text</p></aside><aside data-nguon-goc="chu"><figure data-nguon-tranh="1"><img src="/api/lesson-media/images/bb-2.webp" alt=""></figure></aside>'
            '<img src="/api/lesson-media/images/ink.webp" alt="foot the bill">')

    def test_only_the_pictures_inside_origin_boxes_are_returned(self):
        lesson = {"title": "Lesson 6 · X", "items": [{"payload": {"html": self.HTML}}]}
        self.assertEqual(v.origin_pictures(lesson), [("nguon-aa-1", "/api/lesson-media/images/aa-1.webp"), ("nguon-bb-2", "/api/lesson-media/images/bb-2.webp")])

    def test_a_lesson_without_box_pictures_gives_nothing(self):
        self.assertEqual(v.origin_pictures(LESSON), [])


class SharedArt(unittest.TestCase):
    def test_the_command_picks_pictures_from_other_lessons_inside_the_pillow_image(self):
        cmd = v.shared_art_command(7, [31, 32, 33], "/h/urls.txt", "/h/pics", "/h/in/vol7/assets", "/h/code/book", uid="1001:1001")
        self.assertEqual(cmd[:3], ["docker", "run", "--rm"])
        self.assertIn("vidgen-render:1", cmd)
        tail = cmd[cmd.index("art_pool.py"):]
        self.assertEqual(tail, ["art_pool.py", "--book", "7", "/urls.txt", "31,32,33", "/pics", "/out"])
        self.assertIn("/h/in/vol7/assets:/out", cmd)


class Cache(unittest.TestCase):
    def test_a_picture_already_copied_in_is_used_without_calling_the_web(self):
        import os, tempfile
        with tempfile.TemporaryDirectory() as d:
            open(os.path.join(d, "x.webp"), "wb").write(b"img")
            dest = os.path.join(d, "6-1.webp")
            v.fetch("/api/lesson-media/images/x.webp", dest, cache=d)
            self.assertEqual(open(dest, "rb").read(), b"img")


class Family(unittest.TestCase):
    MAIN = '<div data-nha-rosie="1"><h2 id="muc-ai">A</h2><p>a</p><h2 id="muc-lam-quen-voi-nha-rosie">Family</h2><p>people</p><h2 id="muc-thanh-ngu">C</h2></div>'
    BOOK_N = '<div><h2 id="muc-ai">A</h2><p>a2</p><h2 id="muc-thanh-ngu">C</h2><p>c</p></div>'

    def test_a_start_here_without_rosies_family_gets_the_section_from_book_1(self):
        intro = {"title": "Start here · x", "items": [{"payload": {"html": self.BOOK_N}}]}
        donor = {"items": [{"payload": {"html": self.MAIN}}]}
        got = v.with_family(intro, donor)["items"][0]["payload"]["html"]
        self.assertIn('data-nha-rosie', got)
        self.assertLess(got.index("<p>a2</p>"), got.index("muc-lam-quen-voi-nha-rosie"))
        self.assertLess(got.index("<p>people</p>"), got.index('id="muc-thanh-ngu"'))

    def test_a_start_here_that_already_has_it_is_left_alone(self):
        intro = {"items": [{"payload": {"html": self.MAIN}}]}
        self.assertEqual(v.with_family(intro, {"items": []}), intro)


class Quiz(unittest.TestCase):
    def test_a_true_false_question_about_an_idiom_from_another_lesson_is_left_out_and_named(self):
        book = {"lessons": [{"title": "Start here"}, {"title": "Lesson 72 · x", "items": [{"payload": {"html": "<h3>1. seal the deal</h3>"}}]}],
                "quizzes": [{"questions": [{"key": "e072-t1", "prompt": "Does the sentence 'x' use the idiom 'toe the line' correctly?"},
                                           {"key": "e072-t2", "prompt": "… 'seal the deal' correctly?"}, {"key": "e072-s1", "prompt": "s"}]}]}
        got, dropped = v.without_stray_questions(book)
        self.assertEqual([q["key"] for q in got["quizzes"][0]["questions"]], ["e072-t2", "e072-s1"])
        self.assertEqual(dropped, ["e072-t1"])


class ReviewLesson(unittest.TestCase):
    def test_a_review_lesson_in_the_export_is_not_printed_as_a_chapter(self):
        book = {"lessons": [{"title": "Lesson 176 · x"}, {"title": "Lesson 177 · y"}, {"title": "Book 36 review"}], "quizzes": []}
        self.assertEqual([l["title"] for l in v.only_lessons(book)["lessons"]], ["Lesson 176 · x", "Lesson 177 · y"])


class Intro(unittest.TestCase):
    def test_book_without_start_here_borrows_one(self):
        book = {"volume": {"number": 36}, "lessons": [{"title": "Lesson 176 · Choices"}], "quizzes": []}
        spare = {"title": "Start here · How to learn"}
        self.assertEqual([l["title"] for l in v.with_intro(book, spare)["lessons"]], ["Start here · How to learn", "Lesson 176 · Choices"])

    def test_book_with_start_here_is_left_alone(self):
        book = {"lessons": [{"title": "Start here · x"}, {"title": "Lesson 1 · y"}]}
        self.assertEqual(v.with_intro(book, {"title": "Start here · other"}), book)


class SongFiles(unittest.TestCase):
    def test_book_video_photo_and_studio_go_where_the_builder_looks(self):
        root = tempfile.mkdtemp()
        os.makedirs(os.path.join(root, "out", "studio"))
        with open(os.path.join(root, "out", "studio", "song2-l3-studio.json"), "w") as f:
            f.write("{}")
        pairs = v.song_files(2, [3], root, "/a", "/p")
        self.assertEqual(pairs[0], (os.path.join(root, "out/lessons/sach/book2-l3.mp4"), "/p/song2-l3.mp4"))
        self.assertEqual(pairs[1], (os.path.join(root, "out/lessons/sach/book2-l3.jpg"), "/a/phim-song2-l3.jpg"))
        self.assertEqual(pairs[2], (os.path.join(root, "out/studio/song2-l3-studio.json"), "/p/song2-l3-studio.json"))
        self.assertEqual(len(pairs), 3)                        # studio mp4 chưa có: không chép

    def test_no_song_videos_means_nothing_to_copy(self):
        root = tempfile.mkdtemp()
        self.assertIsNone(v.lesson_songs(2, root, root, root, root))


if __name__ == "__main__":
    unittest.main()
