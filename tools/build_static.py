#!/usr/bin/env python3
from pathlib import Path
import csv, html, json, re, shutil, sys, hashlib

SITE='https://memo-labo.com'; GA='G-R90T9GG6PR'
EXCLUDE={'header.php','header2.php','footer.php','functions.php','script.php','search.php','random.php','sitemap.php','count.php','link.php'}
SEO_TITLES={
'ocr':'OCR（過電流継電器）とは？動作原理・整定値・試験方法を解説',
'ocr_i':'OCRの電流引き外しとは？動作原理と電圧引き外しとの違い',
'ocr_v':'OCRの電圧引き外しとは？動作原理と電流引き外しとの違い',
'ocr_y':'誘導型OCR（円盤型）MOC-2形｜動作原理・試験方法・注意点',
'syunji':'OCR瞬時要素の動作電流・動作時間｜試験方法と注意点',
'gr':'GR（地絡継電器）とは？原理・整定値・試験方法・設置基準',
'zct':'ZCT（零相変流器）とは？仕組み・配線・選定方法',
'dgr':'DGR（地絡方向継電器）とは？原理・整定値・試験方法',
'dgr_syun':'DGR・SOGの試験と不必要動作｜竣工検査・事故時の確認ポイント',
'zpd':'ZPD（零相電圧検出装置）とは？原理・役割・試験の基礎',
'v0':'V0（零相電圧）とは？意味・完全地絡との関係を解説',
'uvr':'UVR（不足電圧継電器）とは？原理・整定値・試験方法・誤動作',
'ovgr':'OVGR（地絡過電圧継電器）とは？原理・整定値・試験方法',
'rpr':'RPR（逆電力継電器）とは？原理・整定値・試験方法・設置条件',
'kaisen':'1回線受電方式と2回線受電方式の違い｜メリット・デメリット',
'hakyu':'波及事故とは？原因・事例・高圧受電設備での対策',
}

def read_text(p):
    for enc in ('utf-8-sig','utf-8','cp932'):
        try:return p.read_text(encoding=enc)
        except UnicodeDecodeError:pass
    return p.read_text(encoding='utf-8',errors='replace')

def read_rows(p):
    return [r for r in csv.reader(read_text(p).splitlines()) if len(r)>=4] if p.exists() else []

def rows_for(src, rel):
    local=src.joinpath(*rel.parts[:-1],'data.csv')
    csv_path=local if local.exists() else src/'data.csv'
    return [r for r in read_rows(csv_path) if (csv_path.parent/(r[1]+'.php')).is_file()]

def meta(rs,stem):
    for r in rs:
        if r[1]==stem:return r[0],r[2],SEO_TITLES.get(stem,r[3])
    return '',stem,SEO_TITLES.get(stem,stem)

def seo_overrides(src, kind):
    """Reuse existing PHP metadata without executing legacy PHP code."""
    p=src/'header.php'
    if not p.exists():return {}
    match=re.search(r'\$seo_'+kind+r'_overrides\s*=\s*\[(.*?)\];',read_text(p),re.S)
    if not match:return {}
    return dict(re.findall(r'"([^"\n]+)"\s*=>\s*"([^"\n]*)"',match.group(1)))

EDITOR_PATH = re.compile(r'^[A-Za-z0-9_-]+\.php$')
EDITOR_EXCLUDE = EXCLUDE | {'index.php', '404.php', 'config.php'}
EDITOR_META = 'editor-meta.json'

def editor_meta(src):
    path = src / EDITOR_META
    if not path.is_file():
        return {}
    data = json.loads(path.read_text(encoding='utf-8'))
    if not isinstance(data, dict):
        raise ValueError('Invalid editor metadata')
    cleaned = {}
    for key, entry in data.items():
        if not isinstance(key, str) or not EDITOR_PATH.fullmatch(key.lstrip('/')) or key != '/' + key.lstrip('/') or key.lstrip('/') in EDITOR_EXCLUDE or not isinstance(entry, dict):
            raise ValueError('Invalid article metadata path')
        values = {}
        for name, limit in [('title', 200), ('description', 500)]:
            if name in entry:
                value = entry[name]
                if not isinstance(value, str) or not value.strip() or len(value) > limit:
                    raise ValueError('Invalid article metadata value')
                values[name] = value
        cleaned[key] = values
    return cleaned

def editor_override(src, rel, key, default):
    return editor_meta(src).get('/' + rel.as_posix(), {}).get(key, default)

def editor_source(raw):
    """Read only article HTML between the exact standard PHP includes; never execute PHP."""
    try:
        text = raw.decode('utf-8')
    except UnicodeDecodeError:
        return None
    first = re.match(r'^\ufeff?\s*<\?php\s+include\s*\(\s*["\']header\.php["\']\s*\)\s*;\s*\?>', text, re.I)
    last = re.search(r'<\?php\s+include\s*\(\s*["\']footer\.php["\']\s*\)\s*;\s*\?>\s*$', text, re.I)
    if not first or not last or last.start() < first.end():
        return None
    body = text[first.end():last.start()]
    if '<?' in body or re.search(r'<\s*/?\s*(?:script|style|object|embed|link|meta|base|form|input|textarea|button|select|template|svg|math|video|audio|applet|portal|frame|frameset|html|head|body)\b|\son[a-z]+\s*=|\b(?:srcdoc|formaction|ping|srcset|xlink:href)\s*=|(?:javascript|vbscript)\s*:|\b(?:expression|url)\s*\(|@import', body, re.I):
        return None
    return body

def editor_eligible(rel):
    return len(rel.parts) == 1 and EDITOR_PATH.fullmatch(rel.name) and rel.name not in EDITOR_EXCLUDE

def editor_record(src,rel,rs,b):
    raw=(src/rel).read_bytes()
    value=editor_source(raw)
    blob=hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()
    category,label,_=meta(rs,rel.stem)
    home=src/'index.php'
    if home.is_file():
        labels=dict((code,html.unescape(re.sub(r'<[^>]+>','',name)).strip()) for name,code in re.findall(r'<h3[^>]*>(.*?)</h3>\s*<\?php\s+cat_prev\(["\']([^"\']+)["\']\)',read_text(home),re.S|re.I))
        category=labels.get(category,category)
    title=page_title(src,rel,rs)
    description=article_description(src,rel,b,title+' - でんきメモ',False)
    return {'path':'/'+rel.as_posix(),'title':title,'description':description,'category':category,'label':label,
            'blob':blob,'editable':value is not None,'meta':editor_meta(src).get('/'+rel.as_posix(),{})}, value

def make_editor(out, records):
    assets=Path(__file__).resolve().parents[1]/'editor'
    target=out/'editor'
    if target.exists():
        raise ValueError('Editor output path already exists')
    shutil.copytree(assets,target)
    (target/'articles').mkdir()
    manifest=[]
    for item, content in records:
        manifest.append(item)
        fname=Path(item['path']).stem+'.json'
        (target/'articles'/fname).write_text(json.dumps({'path':item['path'],'blob':item['blob'],'editable':item['editable'],'body':content},ensure_ascii=False),encoding='utf-8')
    manifest.sort(key=lambda row:(row['category'],row['title'],row['path']))
    (target/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':')),encoding='utf-8')

def page_title(src,rel,rs):
    # Root overrides must not affect unrelated articles with the same slug.
    title=next((r[3] or r[2] for r in rs if r[1]==rel.stem),'')
    if not title and (src/rel).is_file():
        heading=re.search(r'<h[12]\b[^>]*>(.*?)</h[12]>',read_text(src/rel),re.S|re.I)
        if heading:
            title=html.unescape(re.sub(r'<[^>]+>','',heading.group(1))).strip()
            if '<?' in title:title=''
    title=title or rel.stem
    if len(rel.parts)==1:title=SEO_TITLES.get(rel.stem,title)
    return editor_override(src,rel,'title',seo_overrides(src,'title').get('/'+rel.as_posix(),title))

def script_js(src):
    p=src/'script.php'
    if not p.exists():return ''
    s=re.sub(r'<\?php.*?\?>','',read_text(p),flags=re.S)
    return s

def expand_php(text,rs,title):
    text=re.sub(r'<\?php\s+echo\s+\$page_title\s*;?\s*\?>',html.escape(title),text,flags=re.I)
    text=re.sub(r'<\?=\s*\$page_title\s*\?>',html.escape(title),text,flags=re.I)
    def cat(m):
        c=m.group(1); items=''.join(f'<li><a href="{html.escape(r[1])}.php">{html.escape(r[2])}</a></li>' for r in rs if r[0]==c)
        return '<ul class="top-links">'+items+'</ul>'
    text=re.sub(r'<\?php\s+cat_prev\(["\']([^"\']+)["\']\);?\s*\?>',cat,text,flags=re.I)
    text=re.sub(r'<\?php\s*function\s+cat_prev\s*\([^)]*\)\s*\{.*?fclose\s*\(\s*\$f\s*\)\s*;.*?\}\s*\?>','',text,flags=re.S|re.I)
    return text

def body(text,rs,title,src,rel):
    text=re.sub(r'^\s*<\?php\s+include\(["\']header\.php["\']\);\s*\?>\s*','',text,flags=re.I)
    text=re.sub(r'\s*<\?php\s+include\(["\']footer\.php["\']\);\s*\?>\s*$','',text,flags=re.I)
    link=read_text(src/'link.php') if (src/'link.php').exists() else ''
    text=re.sub(r'<\?php\s+include\(["\'](?:\.\./)?link\.php["\']\);\s*\?>',lambda m:link,text,flags=re.I)
    text=expand_php(text,rs,title)
    return None if ('<?php' in text or '<?=' in text) else text.strip()

def related(rs,cat,prefix,current_stem):
    its=[]
    for r in rs:
        if r[0]!=cat or r[1]==current_stem:continue
        label=(r[3] or r[2]).strip()
        its.append(f'<li><a href="{prefix}{html.escape(r[1])}.php">{html.escape(label)}</a></li>')
    return '<nav class="related-pages" aria-label="関連記事"><h2>関連記事</h2><ul class="top-links">'+''.join(its)+'</ul></nav>' if its else ''

def page_description(b,fallback):
    text=re.sub(r'<(?:script|style)\b.*?</(?:script|style)>',' ',b,flags=re.S|re.I)
    text=re.sub(r'<[^>]+>',' ',text); text=html.unescape(text); text=re.sub(r'\s+',' ',text).strip()
    if len(text)<30:return fallback
    return text[:155].rstrip(' 、。・,')+'…' if len(text)>155 else text

def article_description(src,rel,b,fallback,is_index):
    description=fallback if is_index else page_description(b,fallback)
    if rel == Path('index.php'):
        description='高圧受電設備、保護継電器、測定器、電気主任技術者・電気管理技術者、電気工事士・施工管理に役立つ技術メモ。'
    return editor_override(src,rel,'description',seo_overrides(src,'description').get('/'+rel.as_posix(),description))

def json_ld(canonical,title,site_title,is_index,is_root,section,description):
    website={'@type':'WebSite','@id':SITE+'/#website','name':'でんきメモ','url':SITE+'/','inLanguage':'ja'}
    org={'@type':'Organization','@id':SITE+'/#organization','name':'でんきメモ','url':SITE+'/'}
    if is_root:data={'@context':'https://schema.org','@graph':[org,website,{'@type':'CollectionPage','@id':canonical+'#webpage','name':title,'description':description,'url':canonical,'isPartOf':{'@id':SITE+'/#website'},'about':{'@id':SITE+'/#organization'},'inLanguage':'ja'}]}
    elif is_index:data={'@context':'https://schema.org','@graph':[website,{'@type':'CollectionPage','@id':canonical+'#webpage','name':title,'description':description,'url':canonical,'isPartOf':{'@id':SITE+'/#website'},'inLanguage':'ja'}]}
    else:
        page={'@type':'WebPage','@id':canonical+'#webpage','name':title,'description':description,'url':canonical,'isPartOf':{'@id':SITE+'/#website'},'inLanguage':'ja','breadcrumb':{'@id':canonical+'#breadcrumb'}}
        items=[{'@type':'ListItem','position':1,'name':'でんきメモ','item':SITE+'/'}]
        if section=='j':items.append({'@type':'ListItem','position':2,'name':'電気工事士メモ','item':SITE+'/j/index.php'})
        elif section=='b':items.append({'@type':'ListItem','position':2,'name':'ビルメンメモ','item':SITE+'/b/index.php'})
        items.append({'@type':'ListItem','position':len(items)+1,'name':title,'item':canonical})
        breadcrumb={'@type':'BreadcrumbList','@id':canonical+'#breadcrumb','itemListElement':items}; data={'@context':'https://schema.org','@graph':[website,page,breadcrumb]}
    return '<script type="application/ld+json">'+json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')+'</script>'

def amazon_recommendation():
    """One to four distinct randomized recommendations based on article length."""
    return '''<aside class="amazon-book-recommendation" aria-label="おすすめ本（広告）" style="width:min(100%,260px);box-sizing:border-box;margin:24px auto;padding:10px 12px;border:1px solid #e1e6ea;border-radius:8px;text-align:center;background:#fff"><div style="margin:0 0 10px;font-size:17px;font-weight:700">おすすめ</div><a class="amazon-book-link" href="https://amzn.to/4fJ2QUA" target="_blank" rel="sponsored nofollow noopener noreferrer" style="display:flex;flex-direction:column;align-items:center;gap:6px;text-decoration:none;font-size:15px"><img class="amazon-book-image" src="/images/hon1.jpg" alt="大写解 高圧受電設備の表紙" loading="lazy" style="max-width:150px;max-height:210px;width:auto;height:auto;object-fit:contain"><span class="amazon-book-title" style="font-weight:bold;text-decoration:underline">大写解 高圧受電設備</span><span class="amazon-item-description" style="font-size:14px;color:#444">新人電気主任技術者 必読！</span></a></aside><aside class="amazon-book-recommendation" aria-label="おすすめ本（広告）" style="width:min(100%,260px);box-sizing:border-box;margin:24px auto;padding:10px 12px;border:1px solid #e1e6ea;border-radius:8px;text-align:center;background:#fff"><div style="margin:0 0 10px;font-size:17px;font-weight:700">おすすめ</div><a class="amazon-book-link" href="https://amzn.to/4fyfztj" target="_blank" rel="sponsored nofollow noopener noreferrer" style="display:flex;flex-direction:column;align-items:center;gap:6px;text-decoration:none;font-size:15px"><img class="amazon-book-image" src="/images/dk1.jpg" alt="電気管理技術者必携の表紙" loading="lazy" style="max-width:150px;max-height:210px;width:auto;height:auto;object-fit:contain"><span class="amazon-book-title" style="font-weight:bold;text-decoration:underline">電気管理技術者必携</span><span class="amazon-item-description" style="font-size:14px;color:#444"></span></a></aside><aside class="amazon-book-recommendation" aria-label="おすすめ本（広告）" style="width:min(100%,260px);box-sizing:border-box;margin:24px auto;padding:10px 12px;border:1px solid #e1e6ea;border-radius:8px;text-align:center;background:#fff"><div style="margin:0 0 10px;font-size:17px;font-weight:700">おすすめ</div><a class="amazon-book-link" href="https://amzn.to/4fJ2QUA" target="_blank" rel="sponsored nofollow noopener noreferrer" style="display:flex;flex-direction:column;align-items:center;gap:6px;text-decoration:none;font-size:15px"><img class="amazon-book-image" src="/images/hon1.jpg" alt="大写解 高圧受電設備の表紙" loading="lazy" style="max-width:150px;max-height:210px;width:auto;height:auto;object-fit:contain"><span class="amazon-book-title" style="font-weight:bold;text-decoration:underline">大写解 高圧受電設備</span><span class="amazon-item-description" style="font-size:14px;color:#444">新人電気主任技術者 必読！</span></a></aside><aside class="amazon-book-recommendation" aria-label="おすすめ本（広告）" style="width:min(100%,260px);box-sizing:border-box;margin:24px auto;padding:10px 12px;border:1px solid #e1e6ea;border-radius:8px;text-align:center;background:#fff"><div style="margin:0 0 10px;font-size:17px;font-weight:700">おすすめ</div><a class="amazon-book-link" href="https://amzn.to/4fyfztj" target="_blank" rel="sponsored nofollow noopener noreferrer" style="display:flex;flex-direction:column;align-items:center;gap:6px;text-decoration:none;font-size:15px"><img class="amazon-book-image" src="/images/dk1.jpg" alt="電気管理技術者必携の表紙" loading="lazy" style="max-width:150px;max-height:210px;width:auto;height:auto;object-fit:contain"><span class="amazon-book-title" style="font-weight:bold;text-decoration:underline">電気管理技術者必携</span><span class="amazon-item-description" style="font-size:14px;color:#444"></span></a></aside><script>(function(){const books=[{"title":"大写解 高圧受電設備","description":"新人電気主任技術者 必読！","image":"/images/hon1.jpg","url":"https://amzn.to/4fJ2QUA"},{"title":"電気管理技術者必携","image":"/images/dk1.jpg","url":"https://amzn.to/4fyfztj"},{"title":"電気Q&A 電気設備のトラブル事例","image":"/images/trouble1.jpg","url":"https://amzn.to/4eMcTqR"},{"title":"電気技術者のための失敗100選","image":"/images/sp1.jpg","url":"https://amzn.to/40RFJTd"},{"title":"電気技術者の実務理論","image":"/images/jitumu.jpg","url":"https://link.amazon/B05rQUKdL"},{"title":"端子をガッチリ掴む延長コード","description":"リレー試験などに重宝します","image":"/images/20261129-1.jpg","url":"https://link.amazon/B0iJ5xX3t"},{"title":"マグキャッチ（ドライバ磁石化）","description":"リレー試験の必須アイテム","image":"/images/mag.jpg","url":"https://link.amazon/B01qUgSxF"},{"title":"振動センサー（傾斜センサー）","description":"VCBとの連動試験で重宝","image":"/images/sindou.jpg","url":"https://link.amazon/B02xsCvHh"}];for(let i=books.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[books[i],books[j]]=[books[j],books[i]];}document.querySelectorAll('.amazon-book-recommendation').forEach((c,i)=>{if(i>=books.length)return;const b=books[i];c.querySelector('.amazon-book-link').href=b.url;const img=c.querySelector('.amazon-book-image');img.onerror=()=>{img.hidden=true;};img.src=b.image;img.alt=b.title+'の表紙';c.querySelector('.amazon-book-title').textContent=b.title;c.querySelector('.amazon-item-description').textContent=b.description||'';});})();(function(){const main=document.querySelector('main');if(!main)return;const cards=Array.from(main.children).filter(el=>el.classList.contains('amazon-book-recommendation'));if(!cards.length)return;const items=Array.from(main.children).filter(el=>!cards.includes(el)&&!el.matches('script,style,h1,.article-title,.related-pages,.related-links'));const related=main.querySelector('.related-pages,.related-links');const weights=items.map(el=>el.matches('h2,h3,h4')?0:(el.textContent||'').replace(/\\s/g,'').length+el.querySelectorAll('img,svg,iframe,video').length*350+(el.matches('img,svg,iframe,video')?350:0));const total=weights.reduce((a,b)=>a+b,0);const count=Math.min(cards.length,total<800?1:total<2200?2:total<4500?3:4,Math.max(1,items.length-1));cards.slice(count).forEach(c=>c.remove());let used=-1;cards.slice(0,count).forEach((card,i)=>{const target=total*(i+1)/(count+1);let sum=0;let index=items.findIndex((el,j)=>{sum+=weights[j];return sum>=target;});index=Math.max(used+1,index+1);const last=items.length-(count-i-1);index=Math.min(index,last);used=index;const anchor=items[index]||related;anchor?main.insertBefore(card,anchor):main.appendChild(card);});})();</script>'''

def render(rel,stem,b,rs,script,src,is_index=False):
    cat,label,_=meta(rs,stem); title=page_title(src,rel,rs); depth=len(rel.parts)-1; root='../'*depth; section=rel.parts[0] if depth else ''
    if section=='j':site_title='電気工事士メモ'; index_title='電気工事士・電気施工管理メモ'; tagline=''
    elif section=='b':site_title='ビルメンメモ'; index_title='ビルメンメモ | 設備、水道、ビル管理'; tagline=''
    else:site_title='でんきメモ'; index_title='でんきメモ | 高圧受電設備、保護継電器、測定器、電気主任技術者、電気管理技術者の知識'; tagline='<p>電気管理技術者の備忘録</p>'
    canonical=SITE+'/'+str(rel).replace('\\','/'); is_root=rel==Path('index.php'); is_404=rel==Path('404.php')
    if is_root:canonical=SITE+'/'
    full=index_title if is_index else title+' - '+site_title; og_title=index_title if is_index else title; description=article_description(src,rel,b,full,is_index)
    logo='<h1 class="site-logo"><a href="https://memo-labo.com/">でんきメモ</a></h1>' if is_index else '<div class="site-logo"><a href="https://memo-labo.com/">でんきメモ</a></div>'; h1='' if is_index else f'<h1 class="article-title">{html.escape(title)}</h1>'
    icon_rel=Path(section,'icon',stem+'.jpg') if section in ('j','b') else Path('icon',stem+'.jpg'); image_meta=''
    if not is_index and (src/icon_rel).is_file():
        image_url=SITE+'/'+icon_rel.as_posix(); image_meta=f'<meta property="og:image" content="{image_url}"><meta name="twitter:image" content="{image_url}">'
    robots='<meta name="robots" content="noindex,follow">' if is_404 else '<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">'
    structured='' if is_404 else json_ld(canonical,index_title if is_index else title,site_title,is_index,is_root,section,description); extra_script=script if not section else ''
    adsense='' if is_404 else '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8063230043817903" crossorigin="anonymous"></script>'
    search='' if section else f'<div class="site-search"><form action="{root}search" method="get"><input type="search" name="q" placeholder="記事を検索" aria-label="記事を検索"><button type="submit">検索</button></form></div>'
    admin_script='<script defer src="/editor/admin-mode.js?v=1"></script>' if editor_eligible(rel) else ''
    return f'''<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,shrink-to-fit=no"><link rel="stylesheet" href="{root}style.css"><title>{html.escape(full)}</title><meta name="description" content="{html.escape(description)}">{robots}<link rel="canonical" href="{canonical}"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="{html.escape(og_title)}"><meta name="twitter:description" content="{html.escape(description)}"><meta property="og:type" content="{'website' if is_index else 'article'}"><meta property="og:site_name" content="でんきメモ"><meta property="og:url" content="{canonical}"><meta property="og:title" content="{html.escape(og_title)}"><meta property="og:description" content="{html.escape(description)}"><meta property="og:locale" content="ja_JP">{image_meta}{structured}<script async src="https://www.googletagmanager.com/gtag/js?id={GA}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){{dataLayer.push(arguments)}}gtag('js',new Date());gtag('config','{GA}');</script>{adsense}{extra_script}{admin_script}</head><body><div class="wrapper"><header>{logo}{tagline}</header>{search}<main>{h1}{b}{'' if is_404 else amazon_recommendation()}{'' if is_index or is_404 else related(rs,cat,'',stem)}</main><div class="return"><a href="https://memo-labo.com/">TOPに戻る</a></div></div></body></html>'''

def make_search(out,src):
    rs=rows_for(src,Path('index.php')); data=[{'url':r[1]+'.php','title':page_title(src,Path(r[1]+'.php'),rs),'label':r[2]} for r in rs if r[1]!='404' and (out/(r[1]+'.html')).is_file()]
    (out/'search-index.json').write_text(json.dumps(data,ensure_ascii=False),encoding='utf-8')
    page='''<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="style.css"><title>サイト内検索 - でんきメモ</title><meta name="description" content="でんきメモ内の記事を検索できます。高圧受電設備、保護継電器、測定器、電気主任技術者・電気管理技術者向けの現場情報を探せます。"><link rel="canonical" href="https://memo-labo.com/search"><meta name="robots" content="noindex,follow"></head><body><div class="wrapper"><header><div class="site-logo"><a href="https://memo-labo.com/">でんきメモ</a></div></header><main><h1 class="article-title">サイト内検索</h1><form id="f"><input id="q" type="search" placeholder="検索語"><button>検索</button></form><p id="n"></p><ul id="r" class="top-links"></ul></main></div><script>let D=[];fetch('/search-index.json').then(r=>r.json()).then(x=>{D=x;go()});function go(){let q=(new URLSearchParams(location.search).get('q')||document.querySelector('#q').value||'').trim().toLowerCase();document.querySelector('#q').value=q;if(!q)return;let a=D.filter(x=>(x.title+' '+x.label).toLowerCase().includes(q));document.querySelector('#n').textContent=a.length+'件';document.querySelector('#r').innerHTML=a.map(x=>'<li><a href="/'+x.url+'">'+x.label+'</a></li>').join('')}document.querySelector('#f').onsubmit=e=>{e.preventDefault();history.replaceState(null,'','?q='+encodeURIComponent(document.querySelector('#q').value));go()}</script></body></html>'''
    (out/'search.html').write_text(page,encoding='utf-8')

def make_seo_files(out,built):
    urls=[]
    for s in built:
        rel=Path(s)
        if rel==Path('404.php'):continue
        url=SITE+'/' if rel==Path('index.php') else SITE+'/'+s.replace('\\','/'); urls.append(url)
    xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+''.join(f'  <url><loc>{html.escape(u)}</loc><changefreq>monthly</changefreq></url>\n' for u in urls)+'</urlset>\n'
    (out/'sitemap.xml').write_text(xml,encoding='utf-8'); (out/'robots.txt').write_text(f'User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n',encoding='utf-8')

def main(src,out):
    src,out=Path(src),Path(out)
    if out.exists():shutil.rmtree(out)
    out.mkdir(parents=True); script=script_js(src)
    for p in src.rglob('*'):
        if not p.is_file() or '.DAV' in p.parts or p.suffix.lower()=='.php' or p.relative_to(src)==Path(EDITOR_META):continue
        q=out/p.relative_to(src);q.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,q)
    built=[]; skipped=[]; editor_records=[]
    for p in src.rglob('*.php'):
        if '.DAV' in p.parts or p.name in EXCLUDE:continue
        rel=p.relative_to(src); rs=rows_for(src,rel); stem=p.stem; title=page_title(src,rel,rs); b=body(read_text(p),rs,title,src,rel)
        if b is None and rel == Path('404.php'):
            # Preserve the static error-page section, excluding PHP-only dynamic suggestions.
            raw=read_text(p)
            start=raw.find('<link rel="stylesheet" href="404.css">')
            end=raw.rfind('<?php include("footer.php"); ?>')
            if start >= 0 and end > start:
                b=raw[start:end]
                b=re.sub(r'<\?php if\(\$suggestions\): \?>.*?<\?php endif; \?>','',b,flags=re.S)
                b=b.replace('href="404.css"','href="/404.css"').replace('action="/search.php"','action="/search"')
                if '<?' in b:b=None
        if b is None:skipped.append(str(rel));continue
        q=(out/rel).with_suffix('.html');q.parent.mkdir(parents=True,exist_ok=True);q.write_text(render(rel,stem,b,rs,script,src,p.name=='index.php'),encoding='utf-8');built.append(str(rel))
        if editor_eligible(rel):editor_records.append(editor_record(src,rel,rs,b))
    make_search(out,src); make_seo_files(out,built); make_editor(out,editor_records)
    (out/'BUILD_REPORT.txt').write_text(f'built={len(built)}\nskipped_dynamic={len(skipped)}\n\nSKIPPED\n'+'\n'.join(skipped),encoding='utf-8'); print('built',len(built),'skipped',len(skipped))
if __name__=='__main__':
    if len(sys.argv)!=3:raise SystemExit('usage: build_static.py SOURCE_DIR OUTPUT_DIR')
    main(sys.argv[1],sys.argv[2])
