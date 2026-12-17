"""Chạy: python3 -m unittest test_book_songs (trong thư mục song)."""
import json, os, tempfile, unittest

import book_songs as b

LYRICS = """[Verse 1]
Please let me foot the bill,
You are out of shape today.
Oscar goes to window-shopping, then we go Dutch!
We save for a rainy day

[Chorus]
Count your coins with care,
Save your money everywhere.

[Verse 2]
We go window shopping now,
Let us get a cup of joe.

[Chorus]
Count your coins with care,
Save your money everywhere.
"""
CONFIG = {"title": "Money and Friends", "idioms": [{"sung": "foot the bill"}, {"sung": "out of shape"}, {"sung": "cup of joe"},
                                                 {"sung": "window shopping"}, {"sung": "save for a rainy day"}, {"sung": "go Dutch"}]}


class Song(unittest.TestCase):
    def test_idioms_are_marked_with_lesson_and_order(self):
        s = b.to_song(LYRICS, CONFIG, 1)
        lines = s["verses"][0]["lines"]
        self.assertEqual(lines[0], "Please let me {foot the bill|1.1},")
        self.assertEqual(lines[1], "You are {out of shape|1.2} today.")
        self.assertEqual(lines[3], "We {save for a rainy day|1.5}")
        self.assertEqual(s["verses"][2]["lines"][1], "Let us get a {cup of joe|1.3}.")

    def test_chorus_printed_once(self):
        s = b.to_song(LYRICS, CONFIG, 3)
        self.assertEqual([v["label"] for v in s["verses"]], ["Verse 1", "Chorus", "Verse 2", "Chorus"])
        self.assertEqual(len(s["verses"][1]["lines"]), 2)
        self.assertEqual(s["verses"][3]["lines"], [])
        self.assertEqual((s["title"], s["about"]), ("Money and Friends", "The song of Lesson 3."))

    def test_case_and_dash_between_words_are_kept(self):
        self.assertEqual(b.mark("Oscar goes window-shopping now", "window shopping", "2.4"), "Oscar goes {window-shopping|2.4} now")
        self.assertEqual(b.mark("We go Dutch!", "go dutch", "2.6"), "We {go Dutch|2.6}!")
        self.assertEqual(b.mark("No idiom here", "foot the bill", "1.1"), "No idiom here")

    def test_word_boundary(self):
        self.assertEqual(b.mark("A goodbye", "go", "1.1"), "A goodbye")


class Collect(unittest.TestCase):
    def test_only_lessons_with_a_book_video_are_collected(self):
        root = tempfile.mkdtemp()
        def put(rel, data=b"x"):
            os.makedirs(os.path.dirname(os.path.join(root, rel)), exist_ok=True)
            open(os.path.join(root, rel), "wb").write(data)
        for j in (1, 2):
            put(f"in/lessons/book2-l{j}.txt", LYRICS.encode())
            put(f"in/lessons/book2-l{j}.json", json.dumps(CONFIG).encode())
        put("out/lessons/sach/book2-l2.mp4"), put("out/lessons/sach/book2-l2.jpg")
        self.assertEqual(list(b.collect(2, root)), [2])
        self.assertEqual(b.collect(3, root), {})


if __name__ == "__main__":
    unittest.main()
