"""Chạy: python3 -m unittest test_viet (trong thư mục nguon). Qwen được thay bằng hàm giả."""
import unittest
import viet

CACHE = {"idiom": "break the ice",
         "wikt": {"url": "https://en.wiktionary.org/wiki/break_the_ice", "text": "By application of the metaphor that strangers are separated by ice."},
         "pf": {"url": "https://www.phrases.org.uk/meanings/break-the-ice.html",
                "text": "The earlier meaning was literal: to break ice for boats. In 1580 John Lyly used it in a letter."}}
GOOD = {"kind": "history", "title": "Breaking ice for boats",
        "paragraphs": ["Long ago the words were literal: people broke real ice so that boats could pass. Today we use them for a different kind of ice.",
                       "An early example is in 1580, in a letter by John Lyly."], "used": ["B"]}


class Prompt(unittest.TestCase):
    def test_it_holds_the_idiom_its_meaning_and_each_source_text_with_its_letter(self):
        p = viet.prompt(CACHE, "to start a conversation")
        for part in ("break the ice", "to start a conversation", "[A]", "[B]", "In 1580 John Lyly", "separated by ice"):
            self.assertIn(part, p)

    def test_a_missing_source_has_no_letter(self):
        p = viet.prompt(dict(CACHE, pf=None), "x")
        self.assertIn("[A]", p)
        self.assertNotIn("[B]", p)


SOURCES = {"B": "The figurative use is quite old and was recorded by Sir Thomas North in his 1579 translation of Plutarch\u2019s Lives. Samuel Butler used it in 1664.",
           "A": "easy: gentle, not hard. Synonyms: chill, laze."}
PAGE = {"paragraphs": ["The use is quite old. It was recorded in 1579 in a translation of Plutarch.", "Easy here means gentle."]}


class Support(unittest.TestCase):
    def reply(self, *items):
        return {"sentences": [{"text": t, "quote": q} for t, q in items]}

    def test_every_claim_needs_a_quote_that_really_is_in_the_sources(self):
        r = self.reply(("The use is quite old.", "The figurative use is quite old"), ("It was recorded in 1579 in a translation of Plutarch.", "recorded by Sir Thomas North in his 1579 translation of Plutarch\u2019s Lives"),
                       ("Easy here means gentle.", ""))
        self.assertEqual(viet.judge_problems(r, PAGE, SOURCES), [])

    def test_a_quote_not_found_in_the_sources_fails_the_sentence(self):
        r = self.reply(("The use is quite old.", "The use is extremely old"), ("It was recorded in 1579 in a translation of Plutarch.", "1579 translation of Plutarch"), ("Easy here means gentle.", ""))
        bad = viet.judge_problems(r, PAGE, SOURCES)
        self.assertEqual(len(bad), 1)
        self.assertIn("The use is quite old.", bad[0])

    def test_a_claim_with_no_quote_fails_but_a_plain_word_meaning_may_go_without(self):
        r = self.reply(("The use is quite old.", ""), ("It was recorded in 1579 in a translation of Plutarch.", "1579 translation of Plutarch"), ("Easy here means gentle.", ""))
        self.assertEqual(len(viet.judge_problems(r, PAGE, SOURCES)), 1)

    def test_a_quote_that_has_nothing_to_do_with_the_sentence_fails(self):
        r = self.reply(("The use is quite old.", "Samuel Butler used it in 1664."), ("It was recorded in 1579 in a translation of Plutarch.", "1579 translation of Plutarch"), ("Easy here means gentle.", ""))
        self.assertEqual(len(viet.judge_problems(r, PAGE, SOURCES)), 1)

    def test_a_made_up_story_of_how_the_phrase_changed_needs_a_quote_even_without_a_year(self):
        page = {"paragraphs": ["Over time, the ends became the money left at the start of a pay period."]}
        sources = {"A": "make ends meet: to have just enough money."}
        for said in ("Over time, the ends became the money left at the start of a pay period.",):
            r = {"sentences": [{"text": said, "quote": ""}]}
            self.assertEqual(len(viet.judge_problems(r, page, sources)), 1)

    def test_a_sentence_the_check_never_mentions_fails(self):
        r = self.reply(("The use is quite old.", "The figurative use is quite old"), ("Easy here means gentle.", ""))
        bad = viet.judge_problems(r, PAGE, SOURCES)
        self.assertEqual(len(bad), 1)
        self.assertIn("1579", bad[0])

    def test_punctuation_and_quote_marks_do_not_matter_when_matching_a_quote(self):
        r = self.reply(("The use is quite old.", "\u201cThe figurative use is quite old,\u201d"), ("It was recorded in 1579 in a translation of Plutarch.", "recorded by Sir Thomas North in his 1579 translation of Plutarchs Lives"), ("Easy here means gentle.", ""))
        self.assertEqual(viet.judge_problems(r, PAGE, SOURCES), [])

    def test_an_unreadable_reply_is_not_a_pass(self):
        for r in (None, {"other": 1}, {"sentences": "x"}):
            self.assertTrue(viet.judge_problems(r, PAGE, SOURCES))


class Stale(unittest.TestCase):
    PAGE = {"kind": "history", "title": "Breaking ice for boats", "paragraphs": GOOD["paragraphs"], "sources": [["The Phrase Finder", CACHE["pf"]["url"]]]}

    def test_a_page_that_passes_today_s_rules_is_not_stale(self):
        self.assertFalse(viet.stale(self.PAGE, CACHE))

    def test_a_page_that_breaks_a_newer_rule_is_stale(self):
        page = dict(self.PAGE, paragraphs=["The picture shows people breaking ice for boats. " + GOOD["paragraphs"][0], GOOD["paragraphs"][1]])
        self.assertTrue(viet.stale(page, CACHE))

    def test_a_page_whose_source_is_gone_is_stale(self):
        self.assertTrue(viet.stale(self.PAGE, dict(CACHE, pf=None)))


GOOD_JUDGE = {"sentences": [
    {"text": "Long ago the words were literal: people broke real ice so that boats could pass.", "quote": "to break ice for boats"},
    {"text": "Today we use them for a different kind of ice.", "quote": ""},
    {"text": "An early example is in 1580, in a letter by John Lyly.", "quote": "In 1580 John Lyly used it in a letter."}]}


class Make(unittest.TestCase):
    def test_the_writer_is_told_which_sentences_the_sources_do_not_back_and_may_fix_them(self):
        bad_page = dict(GOOD, paragraphs=[GOOD["paragraphs"][0], "It has been known for ages, as old books say."])
        seen = []
        def ask(prompt, check, **kw):
            seen.append(check(bad_page))
            return GOOD, check(GOOD)
        judge = lambda p: {"sentences": [{"text": "Long ago the words were literal: people broke real ice so that boats could pass.", "quote": "to break ice for boats"},
                                         {"text": "Today we use them for a different kind of ice.", "quote": ""},
                                         {"text": "It has been known for ages, as old books say.", "quote": ""},
                                         {"text": "An early example is in 1580, in a letter by John Lyly.", "quote": "In 1580 John Lyly used it in a letter."}]}
        out = viet.make(CACHE, "x", ask=ask, judge=judge)
        self.assertTrue(any("It has been known" in m for m in seen[0]))
        self.assertIsNotNone(out)

    def make(self, entry, judged=None, cache=CACHE):
        asks = []
        def ask(prompt, check, **kw):
            asks.append(prompt)
            return entry, check(entry)
        def judge(prompt):
            return judged if judged is not None else GOOD_JUDGE
        return viet.make(cache, "to start a conversation", ask=ask, judge=judge), asks

    def test_a_good_page_gets_sources_from_the_letters_it_used(self):
        out, _ = self.make(GOOD)
        self.assertEqual(out["kind"], "history")
        self.assertEqual(out["sources"], [["The Phrase Finder", "https://www.phrases.org.uk/meanings/break-the-ice.html"]])
        self.assertNotIn("used", out)

    def test_a_page_with_a_made_up_year_is_refused(self):
        out, _ = self.make(dict(GOOD, paragraphs=[GOOD["paragraphs"][0], "It first appeared in 1602."]))
        self.assertIsNone(out)

    def test_a_page_the_judge_does_not_support_is_refused(self):
        out, _ = self.make(GOOD, judged={"sentences": []})
        self.assertIsNone(out)

    def test_the_reason_for_a_refusal_is_reported(self):
        why = []
        entry = dict(GOOD, paragraphs=[GOOD["paragraphs"][0], "It first appeared in 1602."])
        asks = lambda prompt, check, **kw: (entry, check(entry))
        self.assertIsNone(viet.make(CACHE, "x", ask=asks, judge=lambda p: GOOD_JUDGE, why=why))
        self.assertIn("1602", " ".join(why))

    def test_no_source_at_all_means_no_page_and_no_question_to_qwen(self):
        out, asks = self.make(GOOD, cache={"idiom": "x", "wikt": None, "pf": None})
        self.assertIsNone(out)
        self.assertEqual(asks, [])


class CheckedByHand(unittest.TestCase):
    """Hộp đã tra nguồn và sửa tay (khoá `tay`) thì máy không viết đè, kể cả khi chạy --soat-lai hay --soat-cau."""
    PAGE = {"kind": "history", "title": "Early birds since 1605", "paragraphs": ["Short."], "sources": [["Dictionary.com", "https://x"]], "tay": "2026-12-24"}

    def test_it_is_never_stale(self):
        self.assertFalse(viet.stale(self.PAGE, CACHE))
        self.assertTrue(viet.stale({k: v for k, v in self.PAGE.items() if k != "tay"}, CACHE))

    def test_it_is_not_sent_to_the_sentence_check_again(self):
        self.assertFalse(viet.needs_judge(self.PAGE))
        self.assertTrue(viet.needs_judge({k: v for k, v in self.PAGE.items() if k != "tay"}))
        self.assertFalse(viet.needs_judge(None))


if __name__ == "__main__":
    unittest.main()
