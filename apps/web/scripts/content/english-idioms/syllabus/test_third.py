"""Ví dụ thứ ba cho mỗi thành ngữ: python3 -m unittest test_third"""
import unittest

from third_rules import add_example, block_examples, third_problems

HTML = ('<p><strong>Example</strong></p><ul style="x"><li style="y">The rumour spread like wildfire through the school.</li>'
        '<li style="y">The video spread like wildfire on social media.</li></ul><aside><ul><li>khác</li></ul></aside>')


class ThirdTest(unittest.TestCase):
    def test_reads_the_examples_of_a_block(self):
        self.assertEqual(block_examples(HTML), ["The rumour spread like wildfire through the school.", "The video spread like wildfire on social media."])

    def test_adds_the_third_example_to_the_example_list_only_and_names_it_in_the_plural(self):
        out = add_example(HTML, "News of the sale spread like wildfire around the office & beyond.")
        self.assertEqual(len(block_examples(out)), 3)
        self.assertEqual(block_examples(out)[2], "News of the sale spread like wildfire around the office & beyond.")
        self.assertIn("&amp; beyond", out)
        self.assertIn("<strong>Examples</strong>", out)
        self.assertIn("<ul><li>khác</li></ul>", out)

    def test_a_block_that_already_has_three_examples_is_left_alone(self):
        three = add_example(HTML, "News of the sale spread like wildfire around the office.")
        self.assertEqual(add_example(three, "Something else that spread like wildfire in town."), three)

    def test_a_block_without_an_example_list_stops_the_run(self):
        with self.assertRaises(ValueError):
            add_example("<p>x</p>", "It spread like wildfire across the whole village today.")

    def test_a_good_sentence_passes(self):
        self.assertEqual(third_problems("spread like wildfire", "Word of the free tickets spread like wildfire around our office.", block_examples(HTML)), [])

    def test_refuses_sentences_that_drop_the_idiom_repeat_an_example_or_are_not_english(self):
        have = block_examples(HTML)
        self.assertTrue(third_problems("spread like wildfire", "Everyone in our office heard the news before lunch.", have))
        self.assertTrue(third_problems("spread like wildfire", "The video spread like wildfire on all social media.", have))
        self.assertTrue(third_problems("spread like wildfire", "Tin đồn spread like wildfire khắp trường trong một buổi sáng.", have))
        self.assertTrue(third_problems("spread like wildfire", "It spread like wildfire.", have))
        self.assertTrue(third_problems("spread like wildfire", None, have))


if __name__ == "__main__":
    unittest.main()
