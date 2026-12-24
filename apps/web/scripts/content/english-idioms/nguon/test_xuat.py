import unittest
import xuat

W = {"url": "https://en.wiktionary.org/wiki/break_the_ice", "text": "t"}
P = {"url": "https://www.phrases.org.uk/meanings/break-the-ice.html", "text": "t"}
ORIGIN = {"kind": "history", "title": "T", "paragraphs": ["p"], "sources": [["Wiktionary", W["url"]]]}


class Entry(unittest.TestCase):
    def test_read_more_points_to_wiktionary_when_the_page_exists(self):
        e = xuat.entry({"idiom": "Break the ice", "wikt": W, "pf": P}, ORIGIN)
        self.assertEqual(e["more"], {"label": "Wiktionary: Break the ice", "url": W["url"]})
        self.assertEqual(e["origin"], ORIGIN)

    def test_without_a_wiktionary_page_it_falls_back_to_the_phrase_finder_then_to_nothing(self):
        self.assertEqual(xuat.entry({"idiom": "x", "wikt": None, "pf": P}, None)["more"]["url"], P["url"])
        self.assertEqual(xuat.entry({"idiom": "x", "wikt": None, "pf": None}, None), {})

    def test_a_page_that_could_not_be_fetched_is_not_written_down_as_missing(self):
        self.assertIsNone(xuat.entry({"idiom": "x", "wikt": None, "pf": None, "loi": ["wikt 429"]}, None))

    def test_the_mark_of_a_hand_checked_page_stays_out_of_the_data(self):
        self.assertEqual(xuat.entry({"idiom": "x", "wikt": W, "pf": None}, {**ORIGIN, "tay": "2026-12-24"})["origin"], ORIGIN)

    def test_the_key_is_lowercase_with_straight_quotes(self):
        self.assertEqual(xuat.key("Go Dutch"), "go dutch")
        self.assertEqual(xuat.key("one’s own"), "one's own")


if __name__ == "__main__":
    unittest.main()
