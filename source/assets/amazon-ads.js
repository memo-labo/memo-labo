// Shared validation and public rendering. No cookies, tracking or third-party scripts.
export const CONFIG_PATH='assets/amazon-ads/config.json';
export const IMAGE_PREFIX='/assets/amazon-ads/images/';
export const REPO_CONFIG_PATH='source/'+CONFIG_PATH;
export const DISCLOSURE='Amazonのアソシエイトとして、でんきメモは適格販売により収入を得ています。';
export const GROUPS=['articles','home'];
export const MAX_ADS=50;
const SHOP_HOSTS=new Set(['amazon.co.jp','www.amazon.co.jp','m.amazon.co.jp','amazon.com','www.amazon.com','amzn.to','amzn.asia','link.amazon']);
const IMAGE_HOSTS=new Set(['m.media-amazon.com','images-na.ssl-images-amazon.com','images-fe.ssl-images-amazon.com','images-eu.ssl-images-amazon.com','images.amazon.com','images.amazon.co.jp']);
function approvedHTTPS(raw,hosts){
 if(typeof raw!=='string'||raw.length>2500||raw!==raw.trim()||/[\x00-\x20\x7f]/.test(raw))return null;
 try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&hosts.has(u.hostname)&&u.pathname!=='/'?raw:null}catch{return null}
}
export const affiliateURL=raw=>approvedHTTPS(raw,SHOP_HOSTS);
const LEGACY_IMAGES=new Set(["/images/hon1.jpg", "/images/dk1.jpg", "/images/trouble1.jpg", "/images/sp1.jpg", "/images/jitumu.jpg", "/images/20261129-1.jpg", "/images/mag.jpg", "/images/sindou.jpg"]);
export const localImage=raw=>LEGACY_IMAGES.has(raw)||typeof raw==='string'&&/^\/assets\/amazon-ads\/images\/[a-f0-9]{64}\.(?:webp|jpg|png)$/.test(raw);
export const officialImage=raw=>approvedHTTPS(raw,IMAGE_HOSTS);
export const imageURL=raw=>localImage(raw)?raw:officialImage(raw);
export function cleanConfig(raw){
 if(!raw||raw.version!==1||typeof raw.enabled!=='boolean'||![1,2,3,4].includes(raw.maxPerPage)||!raw.groups||GROUPS.some(g=>typeof raw.groups[g]!=='boolean')||!Array.isArray(raw.ads)||raw.ads.length>MAX_ADS)throw Error('広告設定の形式が正しくありません。');
 const ids=new Set();
 const ads=raw.ads.map(a=>{
  if(!a||typeof a.id!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(a.id)||ids.has(a.id)||typeof a.enabled!=='boolean'||typeof a.title!=='string'||a.title.length>100||typeof a.description!=='string'||a.description.length>160||!affiliateURL(a.url)||!imageURL(a.image))throw Error('広告データを確認してください。');
  ids.add(a.id);return {id:a.id,title:a.title.trim(),description:a.description.trim(),url:a.url,image:a.image,enabled:a.enabled};
 });
 return {version:1,enabled:raw.enabled,maxPerPage:raw.maxPerPage,groups:Object.fromEntries(GROUPS.map(x=>[x,raw.groups[x]])),ads};
}
export function articleGroup(path,marker){
 if(path==='/editor'||path.startsWith('/editor/')||['/404.php','/404.html','/search','/search.php','/search.html'].includes(path))return null;
 return GROUPS.includes(marker)?marker:null;
}
export function selectAds(config,group,articleLimit,random=Math.random){
 if(!config.enabled||!group||config.groups[group]!==true)return [];
 const items=config.ads.filter(a=>a.enabled),limit=Math.min(items.length,config.maxPerPage,articleLimit);
 for(let i=items.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[items[i],items[j]]=[items[j],items[i]]}
 const seen=new Set();return items.filter(a=>{if(seen.has(a.url))return false;seen.add(a.url);return true}).slice(0,limit);
}
export function createAdCard(ad,{src=ad.image,preview=false}={}){
 const el=document.createElement('aside');el.className='nb-amazon-ad';el.setAttribute('aria-label','広告（Amazonアソシエイト）');
 const title=ad.title||'Amazonで商品を見る';
 const link=(className)=>{const a=document.createElement(preview?'span':'a');a.className=className;if(!preview){a.href=ad.url;a.target='_blank';a.rel='sponsored nofollow noopener noreferrer'}return a};
 const imageLink=link('nb-ad-image-link');
 if(!preview)imageLink.setAttribute('aria-label','広告：'+title);
 const img=document.createElement('img');img.className='nb-ad-image';img.src=src;img.alt=title;img.loading=preview?'eager':'lazy';img.decoding='async';img.referrerPolicy='no-referrer';
 img.addEventListener('error',()=>{imageLink.hidden=true});
 imageLink.append(img);
 const textLink=link('nb-ad-text-link');textLink.textContent='広告：'+title;
 el.append(textLink,imageLink);
 return el;
}
// Required affiliate disclosure is separate from the two-line ad, once per page.
function appendDisclosure(){
 if(document.querySelector('.nb-ad-disclosure'))return;
 const p=document.createElement('p');p.className='nb-ad-disclosure';p.textContent=DISCLOSURE;
 const footer=document.querySelector('footer');
 if(footer)footer.append(p);else{
  const main=document.querySelector('main');
  const layout=document.querySelector('.article-portal-layout');
  if(layout)layout.after(p);else if(main)main.after(p);else document.body.append(p);
 }
}
export async function renderPublic(){
 if(window.top!==window.self||document.querySelector('.nb-amazon-ad'))return;
 const body=document.querySelector('main[data-amazon-ad-page]'),group=articleGroup(location.pathname,body?.dataset.amazonAdPage);
 if(!group||!body)return;
 const sidebar=group==='home'?body.querySelector('[data-amazon-sidebar]'):document.querySelector('.article-portal-layout [data-amazon-sidebar]');
 const hideSidebar=()=>{if(sidebar)sidebar.closest('.portal-amazon').hidden=true};
 try{
  const response=await fetch('/'+CONFIG_PATH,{cache:'no-cache',credentials:'omit'});if(!response.ok){hideSidebar();return;}
  const config=cleanConfig(await response.json());
  if(sidebar&&group==='home'){
   const selected=selectAds(config,group,4);
   if(!selected.length){hideSidebar();return;}
   const css=document.createElement('link');css.rel='stylesheet';css.href='/assets/amazon-ads.css?v=3';document.head.append(css);
   sidebar.replaceChildren(...selected.map(ad=>createAdCard(ad)));
   appendDisclosure();
   return;
  }
  const related=body.querySelector(':scope > .related-pages,:scope > .related-links');
  const headings=Array.from(body.children).filter(e=>e.matches('h2,h3')&&(!related||e.compareDocumentPosition(related)&Node.DOCUMENT_POSITION_FOLLOWING));
  const textLength=Array.from(body.childNodes).filter(e=>e!==related&&!(e.nodeType===1&&e.matches('script,style,.related-pages,.related-links,.article-title,.article-adsense,h1'))).reduce((n,e)=>n+(e.textContent||'').replace(/\s/g,'').length,0);
  const weight=textLength+Array.from(body.children).filter(e=>e.matches('img,figure,table,iframe')).length*350;
  const limit=Math.min(weight<800?1:weight<2200?2:weight<4500?3:4,Math.max(1,headings.length+1));
  // Choose once for the whole page, then split between article and sidebar without duplicates.
  const selected=selectAds(config,group,sidebar?config.maxPerPage:limit);
  if(!selected.length){hideSidebar();return;}
  const inlineCount=sidebar?Math.min(limit,Math.max(1,selected.length-1)):selected.length;
  const ads=selected.slice(0,inlineCount),sidebarAds=selected.slice(inlineCount);
  const css=document.createElement('link');css.rel='stylesheet';css.href='/assets/amazon-ads.css?v=3';document.head.append(css);
  if(sidebar){if(sidebarAds.length)sidebar.replaceChildren(...sidebarAds.map(ad=>createAdCard(ad)));else hideSidebar()}
  const anchors=ads.slice(0,-1).map((_,i)=>headings[Math.min(headings.length-1,Math.floor(headings.length*(i+1)/ads.length))]);
  ads.forEach((ad,i)=>{const card=createAdCard(ad);const anchor=anchors[i]||related;if(anchor)body.insertBefore(card,anchor);else body.append(card)});
  appendDisclosure();
 }catch{hideSidebar();/* Invalid or unavailable settings must not create broken ads. */}
}
if(typeof window!=='undefined'&&typeof document!=='undefined'&&!location.pathname.startsWith('/editor/')){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',renderPublic,{once:true});else renderPublic();
}
