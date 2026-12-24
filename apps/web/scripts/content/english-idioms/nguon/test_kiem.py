"""Chạy: python3 -m unittest test_kiem (trong thư mục nguon). Hàm thuần, không gọi mạng."""
import unittest
import kiem

SRC = {"A": "Wiktionary text: The phrase appears in 1580 in a letter by John Lyly, who wrote that ice must be broken for boats.",
       "B": "Phrase Finder says Shakespeare used it in The Taming of the Shrew."}
GOOD = {"kind": "history", "title": "Breaking ice for boats",
        "paragraphs": ["Long ago, people broke real ice so boats could pass. An early example is in 1580, in a letter by John Lyly.",
                       "Shakespeare later used the phrase in The Taming of the Shrew."],
        "used": ["A", "B"]}


class UnsupportedFacts(unittest.TestCase):
    def test_a_year_or_name_in_the_sources_is_fine(self):
        self.assertEqual(kiem.unsupported(GOOD["paragraphs"], SRC, "break the ice"), [])

    def test_a_year_that_no_source_has_is_flagged(self):
        self.assertEqual(kiem.unsupported(["It first appeared in 1602."], SRC, "break the ice"), ["1602"])

    def test_a_name_that_no_source_has_is_flagged_but_sentence_start_words_are_not(self):
        bad = kiem.unsupported(["Long ago people said it. Charles Dickens used it too."], SRC, "break the ice")
        self.assertEqual(bad, ["Charles", "Dickens"])

    def test_words_of_the_idiom_itself_are_allowed(self):
        self.assertEqual(kiem.unsupported(["The word Cake here means something easy."], SRC, "a piece of Cake"), [])

    def test_century_numbers_like_1500s_match_their_source_spelling(self):
        self.assertEqual(kiem.unsupported(["In the 1500s people said it."], {"A": "late 1500s"}, "x"), [])
        self.assertEqual(kiem.unsupported(["In the 1500s people said it."], {"A": "in 1500"}, "x"), ["1500s"])


class Valid(unittest.TestCase):
    def test_a_good_entry_has_no_problem(self):
        self.assertEqual(kiem.problems(GOOD, SRC, "break the ice"), [])

    def test_each_fault_is_named(self):
        cases = [
            (dict(GOOD, kind="story"), "kind"),
            (dict(GOOD, title=""), "title"),
            (dict(GOOD, title="Did you know? Ice"), "title"),
            (dict(GOOD, paragraphs=[]), "paragraphs"),
            (dict(GOOD, paragraphs=["word " * 90, "word " * 90]), "too long"),
            (dict(GOOD, used=[]), "used"),
            (dict(GOOD, used=["Z"]), "used"),
            (dict(GOOD, paragraphs=["Cái này là tiếng Việt có dấu."]), "English"),
        ]
        for entry, mark in cases:
            self.assertIn(mark, " | ".join(kiem.problems(entry, SRC, "break the ice")), entry)

    def test_unsupported_facts_are_a_problem(self):
        entry = dict(GOOD, paragraphs=["It was first written down in 1602 by Charles Dickens."])
        self.assertIn("1602", " | ".join(kiem.problems(entry, SRC, "break the ice")))

    def test_a_history_page_needs_a_year_or_a_named_person_or_a_time_word(self):
        entry = dict(GOOD, paragraphs=["It is a nice saying that people like a lot. " * 3], used=["A"])
        self.assertIn("history", " | ".join(kiem.problems(entry, SRC, "break the ice")))
        self.assertEqual(kiem.problems(dict(entry, kind="words"), SRC, "break the ice"), [])


WIKT = """
== English ==


=== Etymology ===
From baseball.
1905, Crowther and Ruhl explained it in a book on athletics.


=== Verb ===
make a move (third-person singular simple present makes a move)

(idiomatic) To take action.
(idiomatic, chiefly UK and India) To depart from a place; to set off.

2000, Carola Dunn, Rattle His Bones (2011 Macmillan ed.), p. 173:
\u201cIt's time we made a move.\u201d

(idiomatic) To show romantic interest.
c. 1599, William Shakespeare, Hamlet, Act 1:
A line of the play.


==== Synonyms ====
get going


=== References ===
Gregory Y. Titelman (1996), Random House Dictionary of Popular Proverbs and Sayings, page 172


=== Anagrams ===
nothing
"""


class SampleQuotations(unittest.TestCase):
    """Câu trích minh hoạ và thư mục của Wiktionary không phải lịch sử của thành ngữ (24/12/2026: 105/214 hộp sai, phần lớn vì chuyện này)."""
    def test_sample_quotations_and_the_reference_list_are_not_given_to_the_writer(self):
        text = kiem.without_samples(WIKT)
        for gone in ("Carola Dunn", "time we made a move", "Shakespeare", "A line of the play", "Titelman", "1996"):
            self.assertNotIn(gone, text)

    def test_meanings_synonyms_and_the_etymology_stay_even_with_a_year_at_the_start_of_a_line(self):
        text = kiem.without_samples(WIKT)
        for kept in ("From baseball", "1905, Crowther", "To take action", "To depart from a place", "To show romantic interest", "get going"):
            self.assertIn(kept, text)

    def test_letters_cleans_wiktionary_but_not_the_phrase_finder(self):
        out = kiem.letters({"wikt": {"text": WIKT}, "pf": {"text": "1812, a letter by Byron"}})
        self.assertNotIn("Carola Dunn", out["A"])
        self.assertEqual(out["B"], "1812, a letter by Byron")


class LeakedNotes(unittest.TestCase):
    def test_a_note_about_books_that_only_list_the_phrase_is_a_problem(self):
        for note in ("The dictionary by Gregory Titelman lists this proverb on page 79.", "Jennifer Speake lists this phrase in its 6th edition.",
                     "This story is not complete.", "The text says that it is old.", "The text does not say where it began.",
                     "On the current evidence, it is from 1903.", "This claim should be treated with caution."):
            entry = dict(GOOD, paragraphs=GOOD["paragraphs"] + [note])
            self.assertIn("note", " | ".join(kiem.problems(entry, {**SRC, "A": SRC["A"] + note}, "break the ice")), note)

    def test_ordinary_sentences_about_books_are_fine(self):
        entry = dict(GOOD, paragraphs=GOOD["paragraphs"] + ["John Lyly put it in a letter."])
        self.assertEqual(kiem.problems(entry, SRC, "break the ice"), [])

    def test_first_or_earliest_needs_the_same_claim_in_a_source(self):
        entry = dict(GOOD, paragraphs=["The earliest clear example is in 1580, in a letter by John Lyly. People broke ice so that boats could pass through it.", GOOD["paragraphs"][1]])
        self.assertIn("earliest", " | ".join(kiem.problems(entry, SRC, "break the ice")))
        self.assertEqual(kiem.problems(entry, {**SRC, "A": SRC["A"] + " This is the earliest known use."}, "break the ice"), [])

class Voice(unittest.TestCase):
    def test_the_text_may_not_talk_about_its_sources_or_the_dictionary(self):
        for said in ("The source explains this clearly.", "Wiktionary lists it as informal.", "According to the Phrase Finder, it is old."):
            entry = dict(GOOD, paragraphs=[GOOD["paragraphs"][0], said + " " + GOOD["paragraphs"][1]])
            self.assertIn("sources", " | ".join(kiem.problems(entry, SRC, "break the ice")), said)

    def test_the_text_may_not_describe_a_picture_it_has_not_seen(self):
        for said in ("The picture shows a woman at a shop.", "In the image, a man pays.", "Look at the illustration above."):
            entry = dict(GOOD, paragraphs=[GOOD["paragraphs"][0], said + " " + GOOD["paragraphs"][1]])
            self.assertIn("picture", " | ".join(kiem.problems(entry, SRC, "break the ice")), said)
        entry = dict(GOOD, paragraphs=[GOOD["paragraphs"][0], "The words paint a picture of cold weather. " + GOOD["paragraphs"][1]])
        self.assertEqual(kiem.problems(entry, SRC, "break the ice"), [])

    def test_a_guess_is_allowed_only_if_a_source_makes_it(self):
        entry = dict(GOOD, paragraphs=[GOOD["paragraphs"][0], "People might have used it on ships. " + GOOD["paragraphs"][1]])
        self.assertIn("guess", " | ".join(kiem.problems(entry, SRC, "break the ice")))
        self.assertEqual(kiem.problems(entry, {"A": SRC["A"] + " It might have been used on ships.", "B": SRC["B"]}, "break the ice"), [])


class Sources(unittest.TestCase):
    CACHE = {"idiom": "break the ice",
             "wikt": {"url": "https://en.wiktionary.org/wiki/break_the_ice", "text": "x"},
             "pf": {"url": "https://www.phrases.org.uk/meanings/break-the-ice.html", "text": "y"}}

    def test_letters_map_to_the_pages_that_have_text(self):
        self.assertEqual(kiem.letters(self.CACHE), {"A": "x", "B": "y"})
        self.assertEqual(kiem.letters(dict(self.CACHE, pf=None)), {"A": "x"})

    def test_used_letters_become_label_and_url(self):
        self.assertEqual(kiem.sources_of(self.CACHE, ["B"]), [["The Phrase Finder", "https://www.phrases.org.uk/meanings/break-the-ice.html"]])
        self.assertEqual(kiem.sources_of(self.CACHE, ["A", "B"])[0], ["Wiktionary", "https://en.wiktionary.org/wiki/break_the_ice"])


if __name__ == "__main__":
    unittest.main()
