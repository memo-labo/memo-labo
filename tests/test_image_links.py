import sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from image_links import strip_missing_images

class ImageLinksTest(unittest.TestCase):
    def test_missing_removal_preserves_working_images_text_and_links(self):
        with tempfile.TemporaryDirectory() as d:
            src=Path(d);(src/'images').mkdir();(src/'images/ok.png').touch()
            text='''<p>説明<img src="images/missing.jpg"><br><img src="/images/ok.png"></p>
<a href="/images/missing.jpg"><img src="images/missing.jpg"></a>
<a href="/images/missing.jpg">拡大図</a>
<a href="/article.php"><img src="/images/missing.jpg">関連記事</a>
<a href="/images/missing.jpg"><img src="images/ok.png"></a>
<img src="https://example.org/img.png"><img src="/j/images/legacy.jpg">
<img src="data:image/png;base64,abc"><img src="missing.jpg" srcset="ok.png 2x">
<picture><source srcset="test.webp"><img src="missing.jpg"></picture>
<script>const html='<img src="images/missing.jpg">';</script>'''
            got=strip_missing_images(text,src,Path('article.php'))
            self.assertIn('<p>説明<br><img src="/images/ok.png"></p>',got)
            self.assertIn('拡大図',got)
            self.assertIn('<a href="/article.php">関連記事</a>',got)
            self.assertNotIn('href="/images/missing.jpg"',got)
            self.assertIn('<img src="images/ok.png">',got)
            for keep in ('https://example.org/img.png','/j/images/legacy.jpg','data:image/png;base64,abc','srcset="ok.png 2x"','<picture>','<script>'):
                self.assertIn(keep,got)
            self.assertEqual(got.count('images/missing.jpg'),1) # JS untouched
    def test_relative_and_percent_encoded_urls(self):
        with tempfile.TemporaryDirectory() as d:
            src=Path(d);(src/'images').mkdir();(src/'images/電気.png').touch()
            text='<img src="../images/%E9%9B%BB%E6%B0%97.png?x=1"><img src="../images/nothing.png">'
            self.assertEqual(strip_missing_images(text,src,Path('sub/article.php')),text.split('><')[0]+'>')
