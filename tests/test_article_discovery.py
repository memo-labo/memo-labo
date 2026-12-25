import json
from pathlib import Path
import sys
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
from article_discovery import discovery_record

class ArticleDiscovery(unittest.TestCase):
    def test_index_uses_existing_body_images_and_ignores_ads_and_external_urls(self):
        with tempfile.TemporaryDirectory() as tmp:
            out=Path(tmp)
            (out/'images').mkdir()
            (out/'assets').mkdir()
            for name in ('machine.png','回路.svg','ad-banner.png','pixel.png','other.jpg'):
                (out/'images'/name).write_bytes(b'dummy')
            (out/'assets'/'logo.png').write_bytes(b'dummy')
            markup='''<img src="images/machine.png"><img src="/images/machine.png">
            <img src="https://www.memo-labo.com/images/回路.svg">
            <img src="images/missing.png"><img src="https://example.com/image.jpg">
            <a href="https://amzn.to/something"><img src="images/other.jpg"></a>
            <img src="images/ad-banner.png"><img src="/assets/logo.png">
            <img src="images/pixel.png" width="1" height="1">'''
            record=discovery_record(out,Path('ocr.php'),'OCR',markup)
            self.assertEqual(record,{'path':'/ocr.php','title':'OCR','images':['/images/machine.png','/images/%E5%9B%9E%E8%B7%AF.svg']})
            self.assertIsNone(discovery_record(out,Path('empty.php'),'Empty','<img src="missing.png">'))

if __name__=='__main__':
    unittest.main()
