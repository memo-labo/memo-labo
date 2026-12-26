import contextlib
import html
import io
import json
from html.parser import HTMLParser
from pathlib import Path
import sys
import tempfile
import unittest
from urllib.parse import urljoin, urlsplit
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import build_static as build


class Metadata(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.metas = {}
        self.links = {}
        self.related = []
        self.in_related = False
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'meta':
            self.metas[attrs.get('name', attrs.get('property'))] = attrs.get('content')
        if tag == 'link':
            self.links[attrs.get('rel')] = attrs.get('href')
        if tag == 'nav' and attrs.get('class') == 'related-pages':
            self.in_related = True
        if tag == 'a' and self.in_related:
            self.related.append(attrs['href'])

    def handle_endtag(self, tag):
        if tag == 'nav':
            self.in_related = False


class StaticSEO(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory(dir=ROOT)
        cls.addClassCleanup(cls.tmp.cleanup)
        cls.out = Path(cls.tmp.name) / 'dist'
        with contextlib.redirect_stdout(io.StringIO()):
            build.main(ROOT / 'source', cls.out)

    def test_book_guide_remains_discoverable_without_affiliate_links(self):
        guide = (self.out / 'books.html').read_text()
        self.assertNotIn('Amazonのアソシエイトとして', guide)
        self.assertNotIn('data-placement="book-guide"', guide)
        # The article text must not contain affiliate links; the existing shared sitewide recommendation widget is separate.
        guide_body = build.body(build.read_text(ROOT / 'source' / 'books.php'), build.rows_for(ROOT / 'source', Path('books.php')), '', ROOT / 'source', Path('books.php'))
        self.assertNotIn('amzn.to/', guide_body)
        self.assertNotIn('link.amazon/', guide_body)
        home = (self.out / 'index.html').read_text()
        self.assertNotIn('実務を調べる・参考書を選ぶ', home)
        self.assertIn('https://memo-labo.com/books.php', (self.out / 'sitemap.xml').read_text())
        search = json.loads((self.out / 'search-index.json').read_text())
        self.assertTrue(any(item['url'] == 'books.php' for item in search))
        for page in ('ocr.html', 'number.html', 'index.html'):
            self.assertNotIn('Amazonのアソシエイトとして', (self.out / page).read_text())

    def test_profile_is_in_sidebar_on_home_and_articles(self):
        for name in ('index.html', 'ocr.html', 'number.html'):
            text = (self.out / name).read_text()
            self.assertEqual(text.count('id="portal-profile-title"'), 1, name)
            self.assertIn('関東の保安法人に勤務する一般男性。保護継電器のリレー試験や年次点検での応援業務を通じて気づいたことをメモしています。', text)
            self.assertIn('class="portal-sidebar"', text)
        self.assertNotIn('id="portal-profile-title"', (self.out / '404.html').read_text())

    def test_adsense_is_loaded_on_content_pages(self):
        marker = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8063230043817903'
        for name in ('index.html', 'ocr.html', 'number.html'):
            text = (self.out / name).read_text()
            self.assertEqual(text.count(marker), 1, name)
            self.assertIn('googletagmanager.com/gtag/js', text)
        self.assertNotIn(marker, (self.out / '404.html').read_text())

    def test_adsense_unit_inside_article_only(self):
        slot = 'data-ad-slot="5232546618"'
        push = '(adsbygoogle = window.adsbygoogle || []).push({});'
        for name in ('ocr.html', 'number.html', 'otu4.html'):
            text = (self.out / name).read_text()
            self.assertGreaterEqual(text.count(slot), 1, name)
            self.assertLessEqual(text.count(slot), 5, name)
            main = text.split('<main data-amazon-ad-page="articles">', 1)[1].split('</main>', 1)[0]
            self.assertIn(slot, main, name)
            self.assertIn('data-full-width-responsive="true"', main)
            self.assertIn(push, main)
            self.assertLess(main.index(slot), main.index(push))
            self.assertEqual(main.count(slot), main.count(push), name)
            self.assertIn('data-ad-client="ca-pub-8063230043817903"', main)
        for name in ('index.html', '404.html', 'search.html', 'editor/index.html'):
            self.assertNotIn(slot, (self.out / name).read_text(), name)
        self.assertNotIn(slot, json.loads((self.out / 'editor/articles/otu4.json').read_text())['body'])

    def test_legacy_metadata_is_preserved(self):
        titles = build.seo_overrides(ROOT / 'source', 'title')
        descriptions = build.seo_overrides(ROOT / 'source', 'description')
        self.assertTrue(titles)
        self.assertTrue(descriptions)
        for path, title in titles.items():
            title = build.editor_override(ROOT / 'source', Path(path.lstrip('/')), 'title', title)
            text = (self.out / path.lstrip('/')).with_suffix('.html').read_text()
            parsed = Metadata(text)
            self.assertEqual(parsed.metas['og:title'], title, path)
            self.assertIn('<h1 class="article-title">' + html.escape(title) + '</h1>', text)
            if path in descriptions:
                expected = build.editor_override(ROOT / 'source', Path(path.lstrip('/')), 'description', descriptions[path])
                self.assertEqual(parsed.metas['description'], expected, path)
                self.assertEqual(parsed.metas['og:description'], expected, path)

    def test_related_links_resolve_inside_their_section(self):
        count = 0
        for page in self.out.rglob('*.html'):
            for href in Metadata(page.read_text()).related:
                count += 1
                path = urlsplit(urljoin('/' + page.relative_to(self.out).as_posix(), href)).path
                self.assertTrue((self.out / path.lstrip('/')).with_suffix('.html').is_file(), (page, href))
        self.assertGreater(count, 0)

    def test_sitemap_matches_canonical_pages(self):
        urls = [node.text for node in ET.parse(self.out / 'sitemap.xml').getroot().findall('{*}url/{*}loc')]
        report = (self.out / 'BUILD_REPORT.txt').read_text()
        built_count = int(report.splitlines()[0].split('=')[1])
        self.assertEqual(len(urls), built_count - int((self.out / '404.html').is_file()))
        self.assertEqual(len(urls), len(set(urls)))
        self.assertNotIn(build.SITE + '/index.php', urls)
        for url in urls:
            path = urlsplit(url).path.lstrip('/') or 'index.php'
            page = (self.out / path).with_suffix('.html')
            self.assertEqual(Metadata(page.read_text()).links['canonical'], url)

    def test_search_metadata_and_targets(self):
        data = json.loads((self.out / 'search-index.json').read_text())
        for entry in data:
            self.assertTrue((self.out / entry['url']).with_suffix('.html').is_file())
        dt = next(item for item in data if item['url'] == 'dt.php')
        self.assertEqual(dt['title'], build.page_title(ROOT / 'source', Path('dt.php'), build.rows_for(ROOT / 'source', Path('dt.php'))))

    def test_unlisted_article_uses_its_heading(self):
        text = (self.out / 'cg.html').read_text()
        self.assertEqual(Metadata(text).metas['og:title'], 'CVTケーブルとは？')
        self.assertIn('<title>CVTケーブルとは？ - でんきメモ</title>', text)

    def test_cross_section_article_links_resolve(self):
        cases = {
            'remote.html': [slug + '.php' for slug in
                            ('full2', 'inter', 'rb', 'pomp', '61f', 'rousui', 'knife')],
            'draw2.html': ['sai.php'],
            'rdf.html': ['henatu.php'],
            'boi.html': ['boiler.php'],
        }
        for page, links in cases.items():
            text = (self.out / page).read_text()
            for href in links:
                self.assertIn('href="' + href + '"', text)
                path = urlsplit(urljoin('/' + page, href)).path
                self.assertTrue((self.out / path.lstrip('/')).with_suffix('.html').is_file())

    def test_electrical_work_is_integrated_at_root(self):
        self.assertFalse((ROOT / 'source' / 'j').exists())
        home = (self.out / 'index.html').read_text()
        self.assertIn('電気工事士・電気施工管理メモ', home)
        self.assertIn('href="tanshi1.php"', home)
        for slug in ('tanshi1', 'j-remote', 'j-bou', 'impact'):
            self.assertTrue((self.out / (slug + '.html')).exists(), slug)
        self.assertTrue((self.out / 'images' / 'electric-work' / 'remote1.jpg').exists())
        self.assertNotIn('https://memo-labo.com/j/', (self.out / 'sitemap.xml').read_text())
        search = json.loads((self.out / 'search-index.json').read_text())
        self.assertTrue(any(x['url'] == 'tanshi1.php' for x in search))

    def test_building_maintenance_is_integrated_at_root(self):
        self.assertFalse((ROOT / 'source' / 'b').exists())
        home = (self.out / 'index.html').read_text()
        self.assertIn('ビルメン・設備管理メモ', home)
        self.assertIn('href="boiler.php"', home)
        for slug in ('boi', 'boiler', 'b-pomp', 'b-air', 'b-wh'):
            self.assertTrue((self.out / (slug + '.html')).exists(), slug)
        self.assertTrue((self.out / 'images' / 'building-maintenance' / 'boiler1.svg').exists())
        self.assertNotIn('https://memo-labo.com/b/', (self.out / 'sitemap.xml').read_text())
        search = json.loads((self.out / 'search-index.json').read_text())
        self.assertTrue(any(x['url'] == 'boiler.php' for x in search))

    def test_root_overrides_do_not_leak_into_other_sections(self):
        rows = [['test', 'ocr', '別記事', '電気工事士の別記事']]
        self.assertEqual(build.page_title(ROOT / 'source', Path('j/ocr.php'), rows), '電気工事士の別記事')


if __name__ == '__main__':
    unittest.main()
