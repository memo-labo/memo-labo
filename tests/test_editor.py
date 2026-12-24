import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
import build_static as build

class EditorTests(unittest.TestCase):
    def test_exact_source_boundaries(self):
        raw=b'\xef\xbb\xbf<?php include("header.php"); ?>\r\n<p>test</p>\r\n<?php include("footer.php"); ?>\r\n'
        self.assertEqual(build.editor_source(raw), '\r\n<p>test</p>\r\n')
        self.assertIsNone(build.editor_source(raw.replace(b'<p>test</p>',b'<?php echo 1; ?>')))
        self.assertIsNone(build.editor_source(raw.replace(b'<p>test</p>',b'<script>alert(1)</script>')))
        self.assertIsNone(build.editor_source(raw.replace(b'<p>test</p>',b'<img onerror="alert(1)">')))
    def test_build_admin_and_seo(self):
        with tempfile.TemporaryDirectory() as td:
            src=Path(td)/'source'; src.mkdir(); out=Path(td)/'dist'
            raw='<?php include("header.php"); ?>\n<h2>Body</h2><p>Text</p>\n<?php include("footer.php"); ?>\n'
            (src/'article.php').write_text(raw)
            (src/'data.csv').write_text('x,article,Label,Title\nx,tool,Tool,Tool\n')
            (src/'tool.php').write_text(raw.replace('<p>Text</p>','<script>void 0</script>'))
            (src/'editor-meta.json').write_text(json.dumps({'/article.php':{'title':'New title','description':'New description'}}))
            build.main(src,out)
            a=(out/'article.html').read_text()
            self.assertIn('<h1 class="article-title">New title</h1>',a)
            self.assertIn('name="description" content="New description"',a)
            self.assertIn('/editor/admin-mode.js',a)
            self.assertFalse((out/'editor-meta.json').exists())
            manifest=json.loads((out/'editor/manifest.json').read_text())
            indexed={x['path']:x for x in manifest}
            self.assertTrue(indexed['/article.php']['editable'])
            self.assertFalse(indexed['/tool.php']['editable'])
            self.assertEqual(indexed['/article.php']['meta']['title'],'New title')
            content=json.loads((out/'editor/articles/article.json').read_text())
            bb=raw.encode()
            self.assertEqual(content['blob'],hashlib.sha1(b'blob '+str(len(bb)).encode()+b'\0'+bb).hexdigest())
            self.assertEqual(content['body'],'\n<h2>Body</h2><p>Text</p>\n')
            self.assertNotIn('/editor/',(out/'sitemap.xml').read_text())
            admin=(out/'editor/index.html').read_text()
            self.assertIn('noindex,nofollow',admin)
            self.assertNotIn('googletagmanager',admin)
            self.assertNotIn('adsbygoogle',admin)

if __name__=='__main__': unittest.main()
