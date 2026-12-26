"""Insert responsive AdSense units at safe, well-separated article boundaries."""
from html.parser import HTMLParser
import re

AD_SLOT = '5232546618'
AD_UNIT = ('<div class="article-adsense" style="margin:24px 0;min-width:0">'
           '<ins class="adsbygoogle" style="display:block" '
           'data-ad-client="ca-pub-8063230043817903" data-ad-slot="5232546618" '
           'data-ad-format="auto" data-full-width-responsive="true"></ins>'
           '<script>(adsbygoogle = window.adsbygoogle || []).push({});</script></div>')
VOID = set('area base br col embed hr img input link meta param source track wbr'.split())
BLOCK = set('address article aside blockquote div dl figure footer h1 h2 h3 h4 h5 h6 header hr ol p pre section table ul'.split())
IGNORE = {'script', 'style', 'template', 'noscript', 'textarea', 'select'}
MEDIA = {'img', 'iframe', 'video', 'svg'}


class ArticleBoundaries(HTMLParser):
    """Measure visible content without reserializing or altering the article HTML."""
    def __init__(self, source):
        super().__init__(convert_charrefs=True)
        self.source = source
        self.lines = [0] + [m.end() for m in re.finditer('\n', source)]
        self.stack = []
        self.weight = 0
        self.boundaries = {}
        self.feed(source)
        self.close()

    def source_offset(self):
        line, col = self.getpos()
        return self.lines[line - 1] + col

    def boundary(self, offset):
        if not self.stack:
            self.boundaries[offset] = self.weight

    def handle_starttag(self, tag, attrs):
        if tag in BLOCK:
            self.boundary(self.source_offset())
        if tag in MEDIA and not IGNORE.intersection(self.stack):
            self.weight += 250
        if tag in VOID:
            if tag in {'br', 'hr'}:
                self.boundary(self.source_offset() + len(self.get_starttag_text()))
        else:
            self.stack.append(tag)

    def handle_startendtag(self, tag, attrs):
        if tag in VOID:
            self.handle_starttag(tag, attrs)
        elif tag in MEDIA and not IGNORE.intersection(self.stack):
            self.weight += 250

    def handle_endtag(self, tag):
        if tag in self.stack:
            while self.stack.pop() != tag:
                pass
            if tag in BLOCK:
                end = self.source.find('>', self.source_offset())
                if end >= 0:
                    self.boundary(end + 1)

    def handle_data(self, data):
        if not IGNORE.intersection(self.stack):
            self.weight += len(re.sub(r'\s+', '', data))


def insert_article_adsense(body):
    # A manually placed copy of the same slot must not be initialized twice.
    if re.search(r"""\bdata-ad-slot\s*=\s*["']?5232546618\b""", body, re.I):
        return body
    try:
        parsed = ArticleBoundaries(body)
    except (AssertionError, ValueError):
        # Malformed legacy HTML must not stop the site build.
        return body + AD_UNIT
    # Roughly one additional unit per 1,800 visible characters (images add
    # weight), with at least 750 units of content between ads; never more than 5.
    count = min(5, 1 + parsed.weight // 1800)
    positions = []
    previous_weight = 0
    for i in range(1, count):
        target = parsed.weight * i / count
        candidates = [(pos, weight) for pos, weight in parsed.boundaries.items()
                      if (not positions or pos > positions[-1])
                      and previous_weight + 750 <= weight <= parsed.weight - 750 * (count - i)]
        if not candidates:
            continue
        pos, previous_weight = min(candidates, key=lambda pair: (abs(pair[1] - target), pair[0]))
        positions.append(pos)
    # Always retain the established unit at the end of the body, before related links.
    positions.append(len(body))
    for pos in reversed(positions):
        body = body[:pos] + AD_UNIT + body[pos:]
    return body
