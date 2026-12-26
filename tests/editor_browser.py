import json, threading, functools, hashlib, base64, re, io, tempfile, sys
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from PIL import Image
repo=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(repo/'tools'))
import build_static
tmp=tempfile.TemporaryDirectory()
root=Path(tmp.name)
(root/'source').mkdir()
(root/'source'/'images').mkdir()
Image.new('RGB',(400,240),(220,230,240)).save(root/'source'/'images'/'existing.png')
(root/'source'/'data.csv').write_text('x,qb_clean,清掃,清掃メモ\n',encoding='utf-8')
(root/'source'/'qb_clean.php').write_text('<?php include("header.php"); ?>\n<h2>清掃</h2><iframe sandbox="allow-popups allow-scripts allow-modals allow-forms allow-same-origin" src="//rcm-fe.amazon-adsystem.com/e/cm?asins=4862752225&amp;t=test-22"></iframe><p>テスト記事です。</p><img src="/images/existing.png" alt="既存画像"><p>追記位置</p>\n<?php include("footer.php"); ?>\n',encoding='utf-8')
build_static.main(root/'source',root/'dist')
CSP="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' https://api.github.com; frame-src 'self' about:; frame-ancestors 'none'; base-uri 'self'; form-action 'none'; object-src 'none'"
class Handler(SimpleHTTPRequestHandler):
 def end_headers(self):
  if self.path.startswith('/editor/'): self.send_header('Content-Security-Policy',CSP);self.send_header('Cache-Control','no-store')
  super().end_headers()
 def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(root/'dist')))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
source=(root/'source/qb_clean.php').read_bytes();sha=hashlib.sha1(b'blob '+str(len(source)).encode()+b'\0'+source).hexdigest()
requests=[]
saved_credentials={}
mediations=[]
rejected=False
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,args=['--no-sandbox'])
 context=browser.new_context()
 # A browser-owned credential vault is mocked in the test host, never in web storage.
 context.expose_function('mockStoreCredential',lambda c:saved_credentials.update(c))
 context.expose_function('mockGetCredential',lambda mediation:mediations.append(mediation) or ({**saved_credentials,'type':'password'} if saved_credentials else None))
 context.expose_function('mockPreventSilentAccess',lambda:mediations.append('preventSilentAccess'))
 context.add_init_script('''
 Object.defineProperty(window,'PasswordCredential',{value:class PasswordCredential {constructor(c){Object.assign(this,c);this.type='password'}}});
 Object.defineProperty(navigator,'credentials',{value:{store:async c=>{await mockStoreCredential({id:c.id,password:c.password});return c},get:async o=>mockGetCredential(o.mediation),preventSilentAccess:async()=>mockPreventSilentAccess()}});
 ''')
 page=context.new_page();page.on('pageerror',lambda e: print('PAGE ERROR',str(e)))
 page.on('dialog',lambda d:d.accept('清掃の参考画像'))
 def route(r):
  u=r.request.url.split('https://api.github.com/repos/memo-labo/memo-labo',1)[1];method=r.request.method
  data=r.request.post_data_json if method in ('POST','PATCH') else None
  requests.append((method,u,data))
  if method=='OPTIONS':
   r.fulfill(status=204,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS'});return
  assert r.request.headers.get('authorization')=='Bearer github_pat_TEST_ONLY_MOCK'
  resp={};status=200
  if rejected:
   r.fulfill(status=401,json={'message':'Bad credentials'},headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS'});return
  if u=='':resp={'full_name':'memo-labo/memo-labo'}
  elif u=='/git/ref/heads/main':resp={'object':{'sha':'a'*40}}
  elif u=='/git/commits/'+'a'*40:resp={'tree':{'sha':'b'*40}}
  elif u.startswith('/contents/source/qb_clean.php?'):resp={'sha':sha,'content':base64.b64encode(source).decode()}
  elif u.startswith('/contents/source/editor-meta.json?'):status=404;resp={'message':'Not Found'}
  elif u.startswith('/contents/source/images/editor/'):status=404;resp={'message':'Not Found'}
  elif u=='/git/blobs':resp={'sha':'c'*40}
  elif u=='/git/trees':resp={'sha':'d'*40}
  elif u=='/git/commits':resp={'sha':'e'*40}
  elif u=='/git/refs/heads/main':resp={'object':{'sha':'e'*40}}
  else:status=500;resp={'message':'unexpected '+u}
  r.fulfill(status=status,json=resp,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS'})
 page.route('https://api.github.com/repos/memo-labo/memo-labo**',route)
 page.goto(origin+'/editor/?article=%2Fqb_clean.php')
 page.get_by_text('編集できます。',exact=True).wait_for(timeout=10000)
 frame=page.frame_locator('#visual')
 assert frame.locator('body').get_attribute('contenteditable')=='true'
 assert frame.locator('iframe').get_attribute('src')=='//rcm-fe.amazon-adsystem.com/e/cm?asins=4862752225&t=test-22'
 print('Frame loaded',frame.locator('body').inner_text()[:90])
 # Existing images can be selected and resized without replacing the image file.
 frame.locator('img[alt="既存画像"]').click()
 expect(page.locator('#image-size-tools')).to_be_visible()
 page.locator('#image-width').fill('280')
 page.locator('#image-width-apply').click()
 assert abs(frame.locator('img[alt="既存画像"]').evaluate('el=>el.getBoundingClientRect().width')-280)<2
 assert frame.locator('img[alt="既存画像"]').evaluate('el=>el.style.getPropertyPriority("width")')=='important'
 page.locator('[data-image-width="75%"]').click()
 assert frame.locator('img[alt="既存画像"]').evaluate('el=>el.style.width')=='75%'
 page.locator('#image-width').fill('280');page.locator('#image-width-apply').click()
 # Image links: add, update, remove, and re-add without replacing the image.
 page.locator('#image-link').click()
 expect(page.locator('#link-dialog')).to_be_visible()
 page.locator('#link-url').fill('javascript:alert(1)')
 page.locator('#link-apply').click()
 expect(page.locator('#link-error')).to_contain_text('有効なURL')
 page.locator('#link-url').fill('https://example.org/image')
 page.locator('#link-apply').click()
 expect(frame.locator('a[href="https://example.org/image"] img[alt="既存画像"]')).to_be_visible()
 frame.locator('img[alt="既存画像"]').click()
 page.locator('#image-link').click()
 assert page.locator('#link-url').input_value()=='https://example.org/image'
 page.locator('#link-url').fill('/image-details.php')
 page.locator('#link-apply').click()
 expect(frame.locator('a[href="/image-details.php"] img')).to_be_visible()
 frame.locator('img[alt="既存画像"]').click()
 page.locator('#image-link').click()
 page.locator('#link-remove').click()
 assert frame.locator('a img[alt="既存画像"]').count()==0
 frame.locator('img[alt="既存画像"]').click()
 page.locator('#image-link').click()
 page.locator('#link-url').fill('/image-details.php')
 page.locator('#link-apply').click()
 expect(frame.locator('a[href="/image-details.php"] img[alt="既存画像"]')).to_be_visible()
 # Select the visible text, apply a link, then change and remove it.
 frame.locator('p').first.click()
 def select_paragraph():
  frame.locator('p').first.evaluate('(el)=>{const d=el.ownerDocument,r=d.createRange();r.selectNodeContents(el);const s=d.getSelection();s.removeAllRanges();s.addRange(r);d.dispatchEvent(new Event("selectionchange"));}')
 select_paragraph()
 page.locator('#insert-link').click()
 page.locator('#link-url').fill('https://example.org/text')
 page.locator('#link-apply').click()
 expect(frame.locator('a[href="https://example.org/text"]')).to_have_text('テスト記事です。')
 frame.locator('a[href="https://example.org/text"]').click()
 page.locator('#insert-link').click()
 assert page.locator('#link-url').input_value()=='https://example.org/text'
 page.locator('#link-url').fill('/text-details.php')
 page.locator('#link-apply').click()
 expect(frame.locator('a[href="/text-details.php"]')).to_have_text('テスト記事です。')
 frame.locator('a[href="/text-details.php"]').click()
 page.locator('#insert-link').click()
 page.locator('#link-remove').click()
 assert frame.locator('a[href="/text-details.php"]').count()==0
 select_paragraph()
 page.locator('#insert-link').click()
 page.locator('#link-url').fill('/text-details.php')
 page.locator('#link-apply').click()
 expect(frame.locator('a[href="/text-details.php"]')).to_have_text('テスト記事です。')
 page.locator('#title').fill('テストタイトル')
 page.locator('#description').fill('テストSEO説明文')
 # Append inside an unlinked paragraph instead of editing a linked image at document end.
 frame.locator('p').last.click()
 frame.locator('p').last.press('End')
 frame.locator('p').last.type('テスト追記')
 expect(frame.locator('a[href="/image-details.php"] img[alt="既存画像"]')).to_be_visible()
 expect(frame.locator('a[href="/text-details.php"]')).to_have_text('テスト記事です。')
 # Add a real PNG via the UI file input. Only the compressed WebP should enter the commit.
 # Place the caret at the start of a heading to verify insertion stays outside it.
 frame.locator('h2').evaluate('(el)=>{const d=el.ownerDocument,r=d.createRange();r.selectNodeContents(el);r.collapse(true);const s=d.getSelection();s.removeAllRanges();s.addRange(r);d.dispatchEvent(new Event("selectionchange"));}')
 im=Image.new('RGB',(2200,1300),(232,239,242));buf=io.BytesIO();im.save(buf,format='PNG')
 page.locator('#image-file').set_input_files({'name':'screenshot.png','mimeType':'image/png','buffer':buf.getvalue()})
 expect(page.locator('#image-status')).to_contain_text('WebP・',timeout=12000)
 print(page.locator('#image-status').inner_text())
 assert frame.locator('img[data-editor-asset]').count()==1
 assert frame.locator('h2 img').count()==0
 assert frame.locator('h2').first.inner_text()=='清掃'
 expect(page.locator('#image-size-tools')).to_be_visible()
 page.locator('#image-width').fill('360');page.locator('#image-width-apply').click()
 assert abs(frame.locator('img[data-editor-asset]').evaluate('el=>el.getBoundingClientRect().width')-360)<2
 page.locator('#image-link').click()
 page.locator('#link-url').fill('/new-image-reference.php')
 page.locator('#link-apply').click()
 expect(frame.locator('a[href="/new-image-reference.php"] img[data-editor-asset]')).to_be_visible()
 page.locator('#html-btn').click();page.locator('#html').wait_for(state='visible')
 assert 'テスト追記' in page.locator('#html').input_value() and '/images/editor/' in page.locator('#html').input_value()
 valid_html=page.locator('#html').input_value()
 for href in ('/image-details.php','/text-details.php','/new-image-reference.php'):
  assert f'href="{href}"' in valid_html, (href,valid_html)
 page.locator('#html').fill(valid_html+'<iframe src="https://rcm-fe.amazon-adsystem.com.example.org/e/cm"></iframe>')
 page.locator('#visual-btn').click()
 expect(page.locator('#status')).to_contain_text('本文編集対象外')
 page.locator('#html').fill(valid_html)
 page.locator('#visual-btn').click();page.locator('#visual').wait_for(state='visible')
 assert frame.locator('img[data-editor-asset]').count()==1
 page.locator('#auth-toggle').click();page.locator('#token').fill('github_pat_TEST_ONLY_MOCK');page.locator('#remember-token').check();page.locator('#connect').click()
 page.get_by_text('接続済み：memo-labo/memo-labo（保存時に書き込み権限を確認）',exact=True).wait_for()
 assert page.locator('#token').input_value()=='' 
 expect(page.locator('#credential-status')).to_contain_text('ブラウザの保存確認')
 assert saved_credentials=={'id':'memo-labo','password':'github_pat_TEST_ONLY_MOCK'}
 assert 'preventSilentAccess' in mediations
 assert page.evaluate("() => JSON.stringify([localStorage,sessionStorage])").find('github_pat_')<0
 page.locator('#save').click();page.locator('#confirm-save').click()
 page.get_by_text('GitHubへの保存完了。Cloudflareへの反映を待っています。',exact=True).wait_for(timeout=15000)
 tree=next(data for method,u,data in requests if u=='/git/trees')
 entries={e['path']:e for e in tree['tree']}
 assert 'source/qb_clean.php' in entries and 'source/editor-meta.json' in entries
 assert 'テスト追記' in entries['source/qb_clean.php']['content'] and 'テストタイトル' in entries['source/editor-meta.json']['content']
 assert entries['source/qb_clean.php']['content'].startswith('<?php include("header.php"); ?>')
 assert entries['source/qb_clean.php']['content'].rstrip().endswith('<?php include("footer.php"); ?>')
 assert len([k for k in entries if re.fullmatch(r'source/images/editor/[0-9a-f]{64}\.webp',k)])==1
 assert 'data-editor-asset' not in entries['source/qb_clean.php']['content'] and 'data-editor-selected' not in entries['source/qb_clean.php']['content'] and 'blob:' not in entries['source/qb_clean.php']['content']
 assert '//rcm-fe.amazon-adsystem.com/e/cm?asins=4862752225&amp;t=test-22' in entries['source/qb_clean.php']['content']
 for href in ('/image-details.php','/text-details.php','/new-image-reference.php'):
  assert f'href="{href}"' in entries['source/qb_clean.php']['content'], (href,entries['source/qb_clean.php']['content'])
 assert 'width: 360px !important' in entries['source/qb_clean.php']['content'] and 'width: 280px !important' in entries['source/qb_clean.php']['content']
 blob=next(data for method,u,data in requests if u=='/git/blobs')
 binary=base64.b64decode(blob['content']);assert binary[0:4]==b'RIFF' and binary[8:12]==b'WEBP'
 print('Mock publish verified',list(entries), 'compressed bytes',len(binary))
 # Reload and new tab: never silently retrieve; use explicit browser credential selection.
 before=len(mediations)
 page.reload()
 expect(page.locator('#saved-connect-top')).to_be_visible()
 expect(page.locator('#auth-toggle')).to_have_text('GitHub接続')
 assert len(mediations)==before
 page.locator('#saved-connect-top').click()
 expect(page.locator('#auth-toggle')).to_have_text('GitHub接続済み')
 expect(page.locator('#credential-status')).to_contain_text('保存済みトークンで再接続')
 assert mediations[-2:]==['required','preventSilentAccess']
 assert page.locator('#token').input_value()==''
 assert page.evaluate("() => JSON.stringify([localStorage,sessionStorage])").find('github_pat_')<0
 page.locator('#disconnect').click()
 expect(page.locator('#auth-toggle')).to_have_text('GitHub接続')
 expect(page.locator('#auth-status')).to_have_text('接続を解除しました。')
 # A rejected/expired stored credential must not create a connected state.
 rejected=True
 page.locator('#saved-connect').click()
 expect(page.locator('#auth-status')).to_contain_text('GitHub 401')
 expect(page.locator('#auth-toggle')).to_have_text('GitHub接続')
 rejected=False
 page.locator('#saved-connect').click()
 expect(page.locator('#auth-toggle')).to_have_text('GitHub接続済み')
 print('Credential opt-in, reconnection, disconnection and expiry verified.')
 browser.close()
server.shutdown()
tmp.cleanup()
