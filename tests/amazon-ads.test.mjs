import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../worker.js';
import {createAdCard,cleanConfig,selectAds,affiliateURL,officialImage,localImage,articleGroup,REPO_CONFIG_PATH,renderPublic} from '../source/assets/amazon-ads.js';
// The saved advertisements are edited by the site owner; use a fixed fixture for behavior tests.
const cfg=cleanConfig({version:1,enabled:true,maxPerPage:4,groups:{articles:true,home:true},ads:Array.from({length:4},(_,i)=>({id:'fixture-'+i,title:'Fixture '+i,description:'Test description',url:'https://amzn.to/test-'+i,image:'/images/hon1.jpg',enabled:true}))});
test('saved ad configuration is valid regardless of how many ads the owner registered',()=>{
 assert.doesNotThrow(()=>cleanConfig(JSON.parse(readFileSync(new URL('../source/assets/amazon-ads/config.json',import.meta.url),'utf8'))));
 assert.equal(REPO_CONFIG_PATH,'source/assets/amazon-ads/config.json');
});
test('ad has exactly two rows: linked title and linked image, no extra description',()=>{
 const previous=globalThis.document;
 class Element {
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.attributes={}}
  append(...children){this.children.push(...children)}
  setAttribute(n,v){this.attributes[n]=v}
  addEventListener(){}
 }
 globalThis.document={createElement:tag=>new Element(tag)};
 try{
  const ad=cfg.ads[0],card=createAdCard(ad);
  assert.deepEqual(card.children.map(e=>e.tagName),['A','A']);
  for(const a of card.children){assert.equal(a.href,ad.url);assert.match(a.rel,/sponsored/)}
  assert.equal(card.children[0].textContent,'広告：'+ad.title);
  assert.equal(card.children[0].children.length,0);
  assert.deepEqual(card.children[1].children.map(e=>e.tagName),['IMG']);
  const preview=createAdCard(ad,{preview:true});
  assert.deepEqual(preview.children.map(e=>e.tagName),['SPAN','SPAN']);
 }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous}
});
test('URL validation rejects spoofed domains and non-HTTPS',()=>{
 assert.equal(affiliateURL('https://amzn.to/abc'),'https://amzn.to/abc');
 for(const x of ['https://amzn.to.evil.example/x','http://amzn.to/abc','https://amzn.to@evil.example/x','javascript:alert(1)'])assert.equal(affiliateURL(x),null);
 assert.equal(officialImage('https://m.media-amazon.com/images/a.jpg'),'https://m.media-amazon.com/images/a.jpg');
 assert.equal(officialImage('https://m.media-amazon.com.evil.com/x'),null);
 assert.ok(localImage('/images/hon1.jpg'));
 assert.ok(localImage('/assets/amazon-ads/images/'+'a'.repeat(64)+'.webp'));
 assert.equal(localImage('/images/unknown.jpg'),false);
});
test('page groups, max count, duplicate prevention and disable switches',()=>{
 assert.equal(articleGroup('/cg.php','articles'),'articles');
 assert.equal(articleGroup('/','home'),'home');
 assert.equal(articleGroup('/editor/ads.html','articles'),null);
 assert.equal(articleGroup('/404.php','articles'),null);
 assert.equal(selectAds(cfg,'articles',1).length,1);
 const result=selectAds(cfg,'articles',4);
 assert.equal(result.length,4);assert.equal(new Set(result.map(a=>a.url)).size,4);
 assert.deepEqual(selectAds({...cfg,enabled:false},'articles',4),[]);
 assert.deepEqual(selectAds({...cfg,groups:{articles:false,home:true}},'articles',4),[]);
 assert.deepEqual(selectAds({...cfg,ads:[]},'articles',4),[]);
 assert.equal(selectAds({...cfg,ads:[cfg.ads[0],{...cfg.ads[0],id:'dup'}]},'articles',4).length,1);
});
test('ads admin routes have strict security and no indexing; article editor CSP unchanged',async()=>{
 const env={ASSETS:{fetch:async()=>new Response('asset',{headers:{'content-type':'text/html'}})}};
 const a=await worker.fetch(new Request('https://memo-labo.com/editor/ads.html'),env);
 assert.equal(a.status,200);
 assert.match(a.headers.get('x-robots-tag'),/noindex/);
 assert.match(a.headers.get('content-security-policy'),/img-src[^;]+https:\/\/m\.media-amazon\.com/);
 assert.match(a.headers.get('content-security-policy'),/script-src 'self';/);
 assert.match(a.headers.get('content-security-policy'),/connect-src 'self' https:\/\/api\.github\.com/);
 const e=await worker.fetch(new Request('https://memo-labo.com/editor/'),env);
 assert.doesNotMatch(e.headers.get('content-security-policy'),/media-amazon/);
 for(const p of ['/editor/ads.js','/editor/ads.css'])assert.equal((await worker.fetch(new Request('https://memo-labo.com'+p),env)).status,200);
});

for(const group of ['home','articles'])test(group+' uses randomized ads without duplicates, preserving the settings and affiliate disclosure',async()=>{
 const prev={document:globalThis.document,window:globalThis.window,location:globalThis.location,fetch:globalThis.fetch};
 class Element {
  constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.hidden=false;this.dataset={};this.childNodes=this.children}
  append(...c){this.children.push(...c)}
  replaceChildren(...c){this.children=c}
  setAttribute(n,v){this.attributes[n]=v}
  addEventListener(){}
  matches(){return false}
  closest(){return panel}
  after(el){this.afterElement=el}
 }
 const panel=new Element('aside'), sidebar=new Element('div'), main=new Element('main'), head=new Element('head'), layout=new Element('div');
 main.dataset.amazonAdPage=group;
 main.querySelector=s=>s==='[data-amazon-sidebar]'?sidebar:null;
 globalThis.document={head,createElement:t=>new Element(t),querySelector:s=>s==='main[data-amazon-ad-page]'||s==='main'?main:group==='articles'&&s==='.article-portal-layout'?layout:group==='articles'&&s==='.article-portal-layout [data-amazon-sidebar]'?sidebar:null};
 const win={};win.top=win;win.self=win;globalThis.window=win;
 globalThis.location={pathname:group==='home'?'/':'/ctd.php'};
 try{
  globalThis.fetch=async()=>Response.json(cfg);
  await renderPublic();
  assert.equal(sidebar.children.length,group==='home'?4:3);
  assert.equal(main.children.length,group==='home'?0:1);
  assert.equal(new Set([...sidebar.children,...main.children].map(c=>c.children[0].href)).size,4);
  assert.equal((group==='home'?main:layout).afterElement.className,'nb-ad-disclosure');
  globalThis.fetch=async()=>Response.json({...cfg,groups:{...cfg.groups,[group]:false}});
  await renderPublic();assert.equal(panel.hidden,true);
 }finally{
  for(const [key,value] of Object.entries(prev))if(value===undefined)delete globalThis[key];else globalThis[key]=value;
 }
});
