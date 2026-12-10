import unittest

from cho_tranh import picture_of

URL = "/api/lesson-media/images/a-1.webp"


class PictureTest(unittest.TestCase):
    def test_takes_the_picture_of_that_idiom_not_the_thumbnails(self):
        page = f'<img src="/api/lesson-media/images/other.webp" alt=""/><img src="{URL}" alt="don&#x27;t cry" class="w"/>'
        self.assertEqual(picture_of(page, "don't cry"), URL)

    def test_none_while_the_picture_is_still_being_drawn(self):
        self.assertIsNone(picture_of('<h1>don&#x27;t cry</h1><img src="/api/lesson-media/images/other.webp" alt=""/>', "don't cry"))


if __name__ == "__main__":
    unittest.main()
