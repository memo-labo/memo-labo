"""Build a discovery index from actual, locally published article images."""
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, unquote, urljoin, urlsplit

SITE = "https://memo-labo.com"
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".avif", ".svg"}
AD_PATH = re.compile(r"(?:^|[/_-])(?:ads?|amazon|affiliate|banner|tracking|pixel|beacon)(?:[/_.-]|$)", re.I)

class ArticleImages(HTMLParser):
    def __init__(self, out, rel):
        super().__init__(convert_charrefs=True)
        self.out = Path(out).resolve()
        self.url = SITE + "/" + rel.as_posix()
        self.images = []
        self.anchor = ""

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "a":
            self.anchor = a.get("href") or ""
        if tag != "img":
            return
        if re.search(r"amazon\.|amzn\.to|link\.amazon|rakuten|affiliate", self.anchor, re.I):
            return
        if any(re.fullmatch(r"\d+", a.get(k) or "") and int(a[k]) < 32 for k in ("width", "height")):
            return
        value = a.get("data-src") or a.get("data-lazy-src") or a.get("src")
        if not value:
            return
        try:
            url = urlsplit(urljoin(self.url, value.strip()))
            if url.scheme not in ("http", "https") or url.hostname not in ("memo-labo.com", "www.memo-labo.com"):
                return
            path = unquote(url.path)
            if AD_PATH.search(path) or path.startswith(("/assets/", "/editor/")):
                return
            path_file = (self.out / path.lstrip("/")).resolve()
            if not path_file.is_relative_to(self.out) or path_file.suffix.lower() not in IMAGE_EXTS or not path_file.is_file():
                return
            public = "/" + quote(path_file.relative_to(self.out).as_posix(), safe="/")
            if public not in self.images:
                self.images.append(public)
        except (ValueError, OSError):
            return

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        if tag == "a":
            self.anchor = ""

def discovery_record(out, rel, title, body):
    parser = ArticleImages(out, rel)
    parser.feed(body)
    parser.close()
    if not parser.images:
        return None
    return {"path": "/" + rel.as_posix(), "title": title, "images": parser.images}
