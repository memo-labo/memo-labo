import json, sys, tempfile, shutil, unittest
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'tools'))
import build_static as build

class AmazonAdsTests(unittest.TestCase):
    def test_static_build_copies_config_and_render_module(self):
        with tempfile.TemporaryDirectory() as tmp:
            src, out = Path(tmp)/'source', Path(tmp)/'dist'
            src.mkdir()
            shutil.copytree(ROOT/'source/assets', src/'assets')
            (src/'data.csv').write_text('x,article,Label,Title\n', encoding='utf-8')
            raw='<?php include("header.php"); ?>\n<h2>Body</h2><p>Text</p>\n<?php include("footer.php"); ?>\n'
            for name in ['article.php','index.php','404.php']:
                (src/name).write_text(raw,encoding='utf-8')
            build.main(src,out)
            for name,group in [('article.html','articles'),('index.html','home')]:
                page=(out/name).read_text()
                self.assertIn(f'data-amazon-ad-page="{group}"',page)
                self.assertIn('/assets/amazon-ads.js?v=5',page)
                self.assertNotIn('amazon-book-recommendation',page)
            article=(out/'article.html').read_text()
            self.assertIn('class="portal-article"',article)
            self.assertIn('class="article-portal-layout"',article)
            self.assertIn('data-amazon-sidebar',article)
            self.assertIn('/assets/portal.css?v=3',article)
            self.assertIn('<h2>Body</h2><p>Text</p>',article)
            self.assertNotIn('portal-article',(out/'404.html').read_text())
            self.assertNotIn('/assets/amazon-ads.js',(out/'404.html').read_text())
            self.assertNotIn('/assets/amazon-ads.js',(out/'search.html').read_text())
            self.assertTrue((out/'editor/ads.html').is_file())
            self.assertEqual(json.loads((out/'assets/amazon-ads/config.json').read_text()),json.loads((src/'assets/amazon-ads/config.json').read_text()))
            self.assertNotIn('/editor/ads.html',(out/'sitemap.xml').read_text())
