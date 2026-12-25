"""Browser layout check with a local fixture; no production tracking or ad clicks."""
import functools, json, shutil, sys, tempfile, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

repo = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(repo / "tools"))
import build_static
with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    src = root / "source"
    src.mkdir()
    for path in ("index.php", "style.css", "link.php"):
        shutil.copy2(repo / "source" / path, src / path)
    shutil.copytree(repo / "source" / "assets", src / "assets")
    (src / "data.csv").write_text("ocr,ctd,CTD（コンデンサ引き外し電源装置）,CTDの目的・メリットとは？\nocr,ocr,OCR 過電流継電器,OCRの動作原理\n", encoding="utf-8")
    (src / "images").mkdir()
    (src / "images" / "working.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120"><rect width="160" height="120"/></svg>', encoding="utf-8")
    for name in ("ctd", "ocr"):
        (src / (name + ".php")).write_text('<?php include("header.php"); ?>\n<h2>テスト記事</h2>\n<img id="valid-image" src="/images/working.svg" style="width:90px!important;max-width:100%!important;height:auto!important"><a href="/images/missing.jpg"><img src="/images/missing.jpg"></a><a href="https://example.org/"><img id="external-broken" src="https://example.org/missing.png"></a><p id="caption">画像の説明</p><h2 id="legacy-image-heading"><img src="/images/working.svg"></h2>\n<?php include("footer.php"); ?>', encoding="utf-8")
    for i in range(10):
        name = f"discovery-{i}"
        (src/"images"/f"{name}.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120"><rect width="160" height="120" fill="#e4edf5"/></svg>',encoding="utf-8")
        (src/f"{name}.php").write_text(f'<?php include("header.php"); ?>\n<h2>発見記事 {i}</h2><img src="/images/{name}.svg">\n<?php include("footer.php"); ?>',encoding="utf-8")
    build_static.main(src, root / "dist")
    discovery=json.loads((root/"dist"/"article-discovery.json").read_text())
    assert len(discovery)==12
    assert all((root/"dist"/row["path"].lstrip("/")).with_suffix(".html").is_file() for row in discovery)
    class Handler(SimpleHTTPRequestHandler):
        def log_message(self, *args): pass
    server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(root / "dist")))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{server.server_port}"
    config = {"version":1,"enabled":True,"maxPerPage":4,"groups":{"articles":True,"home":True},"ads":[{"id":f"test-{i}","title":f"電気技術者の参考書・測定器 {i}","description":"","url":f"https://amzn.to/test-{i}","image":"/images/hon1.jpg","enabled":True} for i in range(5)]}
    items = [{"path":"/ctd.php","title":"CTD（コンデンサ引き外し電源装置）","views":42},{"path":"/ocr.php","title":"OCR 過電流継電器の動作原理・整定値・試験方法","views":36}]
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, args=["--no-sandbox"])
        for width in (1440, 800, 390):
            page = browser.new_page(viewport={"width":width,"height":900})
            page.route("https://**/*", lambda r:r.abort())
            page.route("**/api/popular-pages", lambda r:r.fulfill(json={"windowMinutes":1440,"items":items,"updatedAt":"2026-12-25T04:00:00Z"}))
            page.route("**/assets/amazon-ads/config.json", lambda r:r.fulfill(json=config))
            page.route("**/images/hon1.jpg",lambda r:r.fulfill(content_type="image/svg+xml",body='<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120"><rect width="160" height="120" fill="#e0eaf3"/></svg>'))
            page.route("**/images/202110*.png", lambda r:r.fulfill(content_type="image/svg+xml",body='<svg xmlns="http://www.w3.org/2000/svg" width="88" height="72"><rect width="88" height="72"/></svg>'))
            page.goto(origin + "/")
            logo_img=page.locator(".portal-brand-illustration img")
            logo_img.wait_for()
            assert logo_img.get_attribute("src") in ["/images/20211010-5.png","/images/20211010-6.png","/images/20211010-8.png","/images/20211010-9.png","/images/20211011-1.png","/images/cri.png","/images/cri2.png","/images/hello.png","/images/hello2.png","/images/suya.png","/images/jyosi1.png","/images/jyosi2.png","/material/metabo.png","/material/metabo1.png","/material/metabo2.png","/images/osouji.png","/images/jyosei1.png","/material/keibi.png","/material/nogineko.png","/material/taiko.png","/images/20211011-2.png","/images/20211012-1.png","/images/20211009-5.png","/material/d3.gif","/material/nandemo1.gif","/material/clamp.png","/material/pas.png","/material/kendenki.svg"]
            assert logo_img.evaluate("img => img.complete && img.naturalWidth > 0")
            profile_img=page.locator(".portal-profile-illustration img")
            profile_img.wait_for()
            assert profile_img.evaluate("img => img.complete && img.naturalWidth > 0")
            assert logo_img.get_attribute("src")!=profile_img.get_attribute("src")
            assert page.locator("a.portal-brand-illustration").get_attribute("href")=="/sozai.php"
            assert page.locator("a.portal-profile-illustration").get_attribute("href")=="/sozai.php"
            assert logo_img.bounding_box()["width"] <= 88
            assert page.locator(".portal-brand-name .site-logo").bounding_box()["x"] < logo_img.bounding_box()["x"]
            page.locator(".portal-amazon-list .nb-amazon-ad").first.wait_for()
            assert page.locator(".portal-amazon-list .nb-amazon-ad").count()==4
            page.locator(".discovery-group:not(.copy) .discovery-card").first.wait_for()
            assert page.locator(".discovery-group:not(.copy) .discovery-card").count()==11
            assert all(href in {r["path"] for r in discovery} for href in page.locator(".discovery-group:not(.copy) .discovery-card").evaluate_all("els => els.map(a => a.getAttribute('href'))"))
            page.wait_for_function("(() => {const img=document.querySelector('.discovery-group:not(.copy) .discovery-card img');return img && img.complete && img.naturalWidth>0})()")
            if width==1440:
                page.wait_for_function("document.querySelector('.discovery-viewport').scrollLeft > 5", timeout=10000)
                page.locator(".discovery-viewport").hover()
                hover_x=page.locator(".discovery-viewport").evaluate("el => el.scrollLeft")
                page.wait_for_function("(x) => document.querySelector(\'.discovery-viewport\').scrollLeft > x+10",arg=hover_x,timeout=5000)
                page.locator("[data-discovery-toggle]").click()
                x=page.locator(".discovery-viewport").evaluate("el => el.scrollLeft")
                page.wait_for_timeout(250)
                assert abs(page.locator(".discovery-viewport").evaluate("el => el.scrollLeft")-x)<=1
                page.locator("[data-discovery-next]").click()
                page.wait_for_function("(x) => document.querySelector('.discovery-viewport').scrollLeft > x+10",arg=x)
            page.locator("#popular-list li").first.wait_for()
            assert page.locator("#popular-list li").count()==2
            assert "直近24時間" in page.locator(".popular-description").inner_text()
            assert page.locator("main > .nb-amazon-ad").count()==0
            assert page.locator(".nb-ad-disclosure").count()==1
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            nav=page.locator(".portal-navigation").bounding_box()
            rank=page.locator(".popular-pages").bounding_box()
            ads=page.locator(".portal-amazon").bounding_box()
            articles=page.locator(".portal-articles").bounding_box()
            profile=page.locator(".portal-profile").bounding_box()
            assert page.locator(".portal-navigation li").count()==13
            assert page.locator('section[aria-label="関連サイト"]').count()==0
            assert page.get_by_role("heading", name="リンク", exact=True).count()==0
            if width>900:
                assert nav["x"] + nav["width"] <= rank["x"] and rank["x"] + rank["width"] <= profile["x"]
                assert nav["y"] == rank["y"] == profile["y"]
            else:
                assert nav["y"] < rank["y"] < articles["y"] < profile["y"]
            assert profile["y"] < ads["y"]
            assert page.locator('#protection').count()==1
            assert page.locator('#protection + h3 + ul a[href="ctd.php"]').count()==1
            page.goto(origin + "/ctd.html")
            page.locator(".portal-brand-illustration img").wait_for()
            assert page.locator(".portal-brand-illustration img").get_attribute("src") in ["/images/20211010-5.png","/images/20211010-6.png","/images/20211010-8.png","/images/20211010-9.png","/images/20211011-1.png","/images/cri.png","/images/cri2.png","/images/hello.png","/images/hello2.png","/images/suya.png","/images/jyosi1.png","/images/jyosi2.png","/material/metabo.png","/material/metabo1.png","/material/metabo2.png","/images/osouji.png","/images/jyosei1.png","/material/keibi.png","/material/nogineko.png","/material/taiko.png","/images/20211011-2.png","/images/20211012-1.png","/images/20211009-5.png","/material/d3.gif","/material/nandemo1.gif","/material/clamp.png","/material/pas.png","/material/kendenki.svg"]
            page.locator(".portal-amazon-list .nb-amazon-ad").first.wait_for()
            assert page.locator("main h1.article-title").is_visible()
            assert page.locator("main h2").first.inner_text()=="テスト記事"
            page.locator("#external-broken").wait_for(state="detached")
            assert page.locator('#valid-image').evaluate("img => img.complete && img.naturalWidth > 0")
            assert abs(page.locator('#valid-image').bounding_box()['width']-90)<2
            assert page.locator('#legacy-image-heading').evaluate("el => getComputedStyle(el,'::before').display")=='none'
            assert page.locator('img[src="/images/missing.jpg"]').count()==0
            assert page.locator('a[href="https://example.org/"]').count()==0
            assert page.locator('#caption').inner_text()=="画像の説明"
            assert page.locator(".article-portal-nav a[href='/#protection']").count()==1
            assert page.locator(".portal-amazon-list .nb-amazon-ad").count()==3
            assert page.locator("main .nb-amazon-ad").count()==1
            assert page.locator(".portal-profile").is_visible()
            page.locator(".portal-profile-illustration img").wait_for()
            assert page.locator("a.portal-profile-illustration").get_attribute("href")=="/sozai.php"
            assert page.locator("a.portal-brand-illustration").get_attribute("href")=="/sozai.php"
            links=page.locator(".nb-amazon-ad .nb-ad-text-link").evaluate_all("els => els.map(a => a.href)")
            assert len(set(links))==4
            for card in page.locator(".nb-amazon-ad").all():
                assert card.locator(":scope > a").count()==2
                assert card.locator(":scope > a").first.get_attribute("class")=="nb-ad-text-link"
                assert card.locator(":scope > a").first.get_attribute("href")==card.locator(":scope > a").last.get_attribute("href")
            assert page.locator(".nb-ad-disclosure").count()==1
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            content=page.locator(".article-portal-layout > main").bounding_box()
            ads=page.locator(".portal-amazon").bounding_box()
            if width>900:
                article_nav=page.locator(".article-portal-nav").bounding_box()
                assert article_nav["x"]+article_nav["width"] <= content["x"]
                assert content["x"]+content["width"] <= ads["x"]
            else: assert content["y"]+content["height"] <= ads["y"]
            print(f"Home and article portals verified at {width}px")
            page.close()
        config["groups"]["home"]=False
        page=browser.new_page(viewport={"width":1440,"height":900})
        page.route("https://**/*",lambda r:r.abort())
        page.route("**/assets/amazon-ads/config.json",lambda r:r.fulfill(json=config))
        page.route("**/api/popular-pages",lambda r:r.fulfill(json={"windowMinutes":1440,"items":[],"updatedAt":"2026-12-25T04:00:00Z"}))
        page.goto(origin+"/");page.locator(".portal-amazon").wait_for(state="hidden")
        assert page.locator(".portal-navigation").is_visible()
        assert page.locator(".portal-profile").is_visible()
        config["groups"]["articles"]=False
        page.goto(origin+"/ctd.html")
        page.locator(".portal-amazon").wait_for(state="hidden")
        assert page.locator("main h1.article-title").is_visible()
        assert page.locator(".portal-profile").is_visible()
        assert page.locator("main .nb-amazon-ad").count()==0
        assert page.locator(".nb-ad-disclosure").count()==0
        browser.close()
    server.shutdown()
