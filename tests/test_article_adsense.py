import sys
from pathlib import Path
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from article_adsense import AD_UNIT, insert_article_adsense

class ArticleAdsenseTest(unittest.TestCase):
    def test_length_increases_ad_count(self):
        for sections, expected in [(1, 1), (4, 2), (8, 3), (12, 5), (40, 5)]:
            body = ''.join('<p>' + '本文' * 300 + '</p>' for _ in range(sections))
            output = insert_article_adsense(body)
            self.assertEqual(output.count(AD_UNIT), expected)
            self.assertEqual(output.replace(AD_UNIT, ''), body)
            self.assertTrue(output.endswith(AD_UNIT))
            self.assertNotIn('<p>'+AD_UNIT, output)
    def test_legacy_breaks_and_images(self):
        body = ('本文' * 300 + '<br><br><img src="example.jpg"><br><br>') * 5
        self.assertGreater(insert_article_adsense(body).count(AD_UNIT), 1)
    def test_no_insertion_inside_table_or_script(self):
        body = '<table><tr><td>' + '文' * 10000 + '</td></tr></table><script>' + 'a' * 20000 + '</script>'
        self.assertEqual(insert_article_adsense(body), body + AD_UNIT)
    def test_existing_unit_stays_unchanged(self):
        body = "<p>本文</p><ins data-ad-slot='5232546618'></ins>"
        self.assertEqual(insert_article_adsense(body), body)
