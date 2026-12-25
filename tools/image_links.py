"""Remove proven missing local image references without rewriting article text."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote

IMAGE_EXTS={'.png','.jpg','.jpeg','.gif','.webp','.svg','.bmp','.ico','.avif','.tiff','.tif'}
SITE='https://memo-labo.com'

def missing_local_image(value, src, rel):
    if not value:
        return False
    try:
        url=urlsplit(urljoin(SITE+'/'+rel.as_posix(),value.strip()))
        if url.scheme not in ('http','https') or url.hostname not in ('memo-labo.com','www.memo-labo.com'):
            return False
        path=unquote(url.path)
        # Legacy URLs may be redirected by the Worker; let the browser check them.
        if path.startswith(('/j/','/b/')) or Path(path).suffix.lower() not in IMAGE_EXTS:
            return False
        return not (src/path.lstrip('/')).is_file()
    except (ValueError,OSError):
        return False

def without_spans(text, spans):
    end=len(text)
    parts=[]
    for start,stop in sorted(set(spans),reverse=True):
        if stop>end:
            continue
        parts.append(text[stop:end]);end=start
    return text[:end]+''.join(reversed(parts))

class ImageCleanup(HTMLParser):
    def __init__(self,text,src,rel):
        super().__init__(convert_charrefs=False)
        self.text=text;self.src=src;self.rel=rel
        self.lines=[0]
        self.lines.extend(i+1 for i,c in enumerate(text) if c=="\n")
        self.spans=[];self.anchor=None;self.picture=0
        self.feed(text);self.close()
    def absolute_position(self):
        row,col=self.getpos();return self.lines[row-1]+col
    def handle_starttag(self,tag,attrs):
        a=dict(attrs);start=self.absolute_position();stop=start+len(self.get_starttag_text())
        if tag=='picture': self.picture+=1
        if tag=='a':
            self.anchor=(start,stop,a,len(self.spans))
        elif tag=='img' and not self.picture and not any(a.get(k) for k in ('srcset','data-src','data-srcset','data-lazy-src','data-original')):
            if missing_local_image(a.get('src'),self.src,self.rel):
                self.spans.append((start,stop))
    def handle_startendtag(self,tag,attrs):
        if tag=='img':self.handle_starttag(tag,attrs)
    def handle_endtag(self,tag):
        if tag=='picture':self.picture=max(0,self.picture-1)
        if tag!='a' or self.anchor is None:return
        start,stop,attrs,n=self.anchor;self.anchor=None
        end=self.absolute_position();close=self.text.find('>',end)+1
        if close<=end:return
        if attrs.get('id') or attrs.get('name'):return
        removed=[(a-stop,b-stop) for a,b in self.spans[n:] if stop<=a<=b<=end]
        empty_after_removal=removed and not without_spans(self.text[stop:end],removed).strip()
        if empty_after_removal or missing_local_image(attrs.get('href'),self.src,self.rel):
            self.spans.extend([(start,stop),(end,close)])

def strip_missing_images(text,src,rel):
    cleanup=ImageCleanup(text,src,rel)
    return without_spans(text,cleanup.spans)
