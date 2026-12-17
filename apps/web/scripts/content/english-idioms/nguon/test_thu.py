"""Chạy: python3 -m unittest test_thu (trong thư mục nguon). Không gọi mạng."""
import json, unittest
import thu

PF = """<html><head><script>var x=1;</script><style>.a{}</style></head><body><nav>Skip to content Phrase Finder Meanings Idioms</nav>
<h1>Break the ice</h1><h2>The meaning of the phrase</h2><p>To break down social formality and stiffness.</p>
<h2>What’s the origin of the phrase ‘Break the ice’?</h2><p>The earlier meaning of this phrase was literal: to break ice for boats in 1580.</p>
<h2>See also</h2><p>Other phrases</p></body></html>"""


class Slugs(unittest.TestCase):
    def test_phrase_finder_slug_is_lowercase_words_joined_by_hyphens(self):
        self.assertEqual(thu.pf_slugs("Break the ice")[0], "break-the-ice")

    def test_apostrophes_and_punctuation_are_dropped_and_a_variant_without_leading_article_is_tried(self):
        self.assertIn("the-apple-of-ones-eye", thu.pf_slugs("the apple of one's eye"))
        self.assertIn("apple-of-ones-eye", thu.pf_slugs("the apple of one's eye"))
        self.assertEqual(thu.pf_slugs("a piece of cake")[:2], ["a-piece-of-cake", "piece-of-cake"])

    def test_wiktionary_title_uses_underscores_and_keeps_the_apostrophe(self):
        self.assertEqual(thu.wikt_url("the apple of one's eye"), "https://en.wiktionary.org/wiki/the_apple_of_one%27s_eye")


class WiktionaryTitles(unittest.TestCase):
    """Wiktionary đặt tên mục không có mạo từ đầu («blessing in disguise», «rumor mill»): 70 cụm 18/12/2026 trượt vì chỉ thử tên đầy đủ."""

    def test_full_name_first_then_without_leading_article(self):
        self.assertEqual(thu.wikt_titles("a blessing in disguise"), ["a blessing in disguise", "blessing in disguise"])
        self.assertEqual(thu.wikt_titles("the rumor mill"), ["the rumor mill", "rumor mill"])
        self.assertEqual(thu.wikt_titles("an arm and a leg"), ["an arm and a leg", "arm and a leg"])

    def test_no_article_means_one_title(self):
        self.assertEqual(thu.wikt_titles("break the ice"), ["break the ice"])

    def test_only_the_leading_article_is_removed(self):
        self.assertEqual(thu.wikt_titles("a"), ["a"])

    def test_first_title_with_a_page_wins_and_its_address_is_kept(self):
        pages = {"a nest egg": None, "nest egg": "Etymology: a nest egg is money saved."}
        def get(url, **_):
            if "phrases.org.uk" in url:
                return 404, ""
            title = url.split("titles=")[1].replace("%20", " ").replace("+", " ")
            text = pages.get(title)
            body = json.dumps({"query": {"pages": {"1": ({"extract": text} if text else {"missing": ""})}}})
            return 200, body
        out = thu.fetch("a nest egg", get=get)
        self.assertEqual(out["wikt"]["url"], "https://en.wiktionary.org/wiki/nest_egg")
        self.assertIn("money saved", out["wikt"]["text"])


class PageText(unittest.TestCase):
    def test_scripts_menus_and_tags_are_removed_and_the_origin_part_is_kept(self):
        text = thu.page_text(PF)
        self.assertNotIn("var x", text)
        self.assertNotIn("Skip to content", text)
        self.assertIn("literal: to break ice for boats in 1580", text)

    def test_text_after_see_also_is_cut(self):
        self.assertNotIn("Other phrases", thu.page_text(PF))


class WiktParse(unittest.TestCase):
    def reply(self, extract=None):
        page = {"title": "x", "missing": ""} if extract is None else {"title": "x", "extract": extract}
        return json.dumps({"query": {"pages": {"1": page}}})

    def test_missing_page_is_none(self):
        self.assertIsNone(thu.wikt_extract(self.reply()))

    def test_text_is_kept_and_cut_to_the_size_limit(self):
        self.assertEqual(thu.wikt_extract(self.reply("abc")), "abc")
        self.assertEqual(len(thu.wikt_extract(self.reply("x" * 9000))), thu.WIKT_MAX)

    def test_bad_reply_is_none(self):
        self.assertIsNone(thu.wikt_extract("not json"))


class Polite(unittest.TestCase):
    def test_a_busy_reply_is_retried_after_waiting_and_a_404_is_not(self):
        calls, naps = [], []
        replies = iter([(429, "", 45), (503, "", 0), (200, "ok", 0)])
        def once(url):
            calls.append(url); return next(replies)
        self.assertEqual(thu.get("u", once=once, nap=naps.append), (200, "ok"))
        self.assertEqual(len(calls), 3)
        self.assertEqual(naps[0], 45)
        self.assertTrue(all(n >= 30 for n in naps))
        calls.clear()
        self.assertEqual(thu.get("u", once=lambda u: (calls.append(u), (404, "", 0))[1], nap=naps.append), (404, ""))
        self.assertEqual(len(calls), 1)

    def test_it_gives_up_after_a_few_tries_and_says_so(self):
        self.assertEqual(thu.get("u", once=lambda u: (429, "", 0), nap=lambda s: None), (429, ""))


class Limiter(unittest.TestCase):
    def test_two_calls_to_one_host_are_spaced_but_two_hosts_do_not_wait_for_each_other(self):
        now, naps = [100.0], []
        def nap(sec):
            naps.append(sec); now[0] += sec
        lim = thu.Limiter(gap=2.0, clock=lambda: now[0], nap=nap)
        lim.wait("a"); lim.wait("b")
        self.assertEqual(naps, [])
        now[0] += 0.5
        lim.wait("a")
        self.assertEqual(naps, [1.5])
        now[0] += 5
        lim.wait("a")
        self.assertEqual(naps, [1.5])


if __name__ == "__main__":
    unittest.main()
