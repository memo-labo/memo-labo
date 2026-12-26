'use strict';
(()=>{
const $=id=>document.getElementById(id), REPO='memo-labo/memo-labo', API='https://api.github.com/repos/'+REPO, BRANCH='main', MODE_KEY='memo-labo-editor-mode', META='source/editor-meta.json';
const ACCOUNT='memo-labo', SAVED_HINT='memo-labo-editor-saved-credential-hint', TOKEN_PATTERN=/^github_pat_[A-Za-z0-9_]+$/;
const PATH=/^\/[A-Za-z0-9_-]+\.php$/, IMAGE=/^\/images\/editor\/[a-f0-9]{64}\.webp$/, INTERNAL=new Set(['/index.php','/404.php','/header.php','/footer.php','/config.php','/script.php','/search.php','/sitemap.php','/functions.php','/link.php']);
const allowedPath=p=>typeof p==='string'&&PATH.test(p)&&!INTERNAL.has(p);
let authBusy=false;
let linkTarget=null, clickedAnchor=null;
let manifest=[], item=null, original=null, token='', frameDoc=null, selection=null, selectedImage=null, mode='visual', bodyDirty=false, busy=false, ready=false, version=0, pendingImages=new Map(), pendingReview=null;
const message=(s,kind='')=>{$('status').textContent=s;$('status').className=kind};
const authMessage=(s,kind='')=>{$('auth-status').textContent=s;$('auth-status').className=kind};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const json=async(path,opts={})=>{const r=await fetch(path,{cache:'no-store',...opts});if(!r.ok)throw new Error('読込エラー（'+r.status+'）');return r.json()};
const utf8=b64=>{const x=atob(b64.replace(/\s/g,''));return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(Uint8Array.from(x,c=>c.charCodeAt(0)))};
const b64=async blob=>{const u=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(s)};
const flatten=s=>String(s??'').trim();
function apiError(r,j){return new Error('GitHub '+r.status+'：'+(typeof j?.message==='string'?j.message:'通信エラー'))}
async function api(path,{method='GET',data,optional=false,credential=token}={}){
 if(!credential)throw new Error('GitHubに接続してください。');
 const r=await fetch(API+path,{method,cache:'no-store',redirect:'error',headers:{Authorization:'Bearer '+credential,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});let j={};try{j=await r.json()}catch{}if(r.status===401&&token&&credential===token){endConnection('トークンが無効または期限切れです。再接続してください。','error');$('auth').hidden=false}if(optional&&r.status===404)return null;if(!r.ok)throw apiError(r,j);return j;
}
const fileAt=(p,sha,optional=false)=>api('/contents/'+p.split('/').map(encodeURIComponent).join('/')+'?ref='+encodeURIComponent(sha),{optional});
function parseMeta(f){if(!f)return {};let m=JSON.parse(utf8(f.content));if(!m||Array.isArray(m)||typeof m!=='object')throw new Error('SEO設定の形式が不正です。');return m}
function metaEqual(a,b){return (a?.title??null)===(b?.title??null)&&(a?.description??null)===(b?.description??null)}
function splitSource(s){let first=s.match(/^\uFEFF?\s*<\?php\s+include\s*\(\s*["']header\.php["']\s*\)\s*;\s*\?>/i),last=s.match(/<\?php\s+include\s*\(\s*["']footer\.php["']\s*\)\s*;\s*\?>\s*$/i);if(!first||!last||last.index<first[0].length)throw new Error('共通PHPの構成が変更されています。本文は保存しません。');return {prefix:first[0],body:s.slice(first[0].length,last.index),suffix:last[0]}}
function youtube(u){try{let x=new URL(u);if(x.protocol!=='https:'&&x.protocol!=='http:')return '';let p=x.pathname.split('/').filter(Boolean),id=x.hostname==='youtu.be'?p[0]:['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com','youtube-nocookie.com'].includes(x.hostname)?(p[0]==='watch'?x.searchParams.get('v'):['embed','shorts','live'].includes(p[0])?p[1]:''):'';return /^[A-Za-z0-9_-]{11}$/.test(id||'')?id:''}catch{return ''}}
function goodURL(s,attr){if(!s)return true;try{let u=new URL(s,location.origin+'/');return ['https:','http:'].includes(u.protocol)||(attr==='href'&&['mailto:','tel:'].includes(u.protocol))}catch{return false}}
function validateBody(raw){
 if(typeof raw!=='string'||raw.length>1000000||/<\?|<\s*\/?\s*(?:html|head|body)\b/i.test(raw))throw new Error('PHPコードは本文に入力できません。');
 const template=document.createElement('template');template.innerHTML=raw;
 for(const el of template.content.querySelectorAll('*')){
  const t=el.localName.toLowerCase();
  if(['script','style','object','embed','link','meta','base','form','input','textarea','button','select','template','svg','math','video','audio','applet','portal','frame','frameset','plaintext','xmp','noscript','title'].includes(t))throw new Error('安全のため '+t+' タグを含む本文は管理画面で保存できません。');
  for(const a of el.attributes){let n=a.name.toLowerCase(),v=a.value;if(n.startsWith('on')||['srcdoc','formaction','ping','srcset','xlink:href'].includes(n))throw new Error('安全でない属性：'+n);if(['href','src','poster','background','action'].includes(n)&&!goodURL(v,n))throw new Error('安全でないリンク：'+n);if(n==='style'&&/(url\s*\(|expression\s*\(|@import|behavior\s*:)/i.test(v))throw new Error('安全でないスタイルが含まれています。');}
  if(t==='iframe'){
   const src=el.getAttribute('src')||'';let u;try{u=new URL(src.startsWith('//')?'https:'+src:src)}catch{}
   const trusted=u&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port;
   const yt=trusted&&['www.youtube.com','www.youtube-nocookie.com','youtube.com','youtube-nocookie.com'].includes(u.hostname)&&/^\/embed\/[A-Za-z0-9_-]{11}$/.test(u.pathname);
   // Preserve legacy Amazon affiliate embeds. The editor preview CSP still prevents all iframe loads.
   const amazon=trusted&&u.hostname==='rcm-fe.amazon-adsystem.com'&&u.pathname==='/e/cm';
   if(!yt&&!amazon)throw new Error('YouTube・旧Amazon広告以外の埋め込みは本文編集対象外です。');
  }
 }
 return template;
}
function cleanImages(){for(const x of pendingImages.values())URL.revokeObjectURL(x.url);pendingImages.clear()}
function renderList(){const q=$('search').value.toLowerCase().trim(),category=$('category').value;let rows=manifest.filter(x=>(!category||x.category===category)&&(!q||[x.title,x.label,x.path,x.category].join(' ').toLowerCase().includes(q)));$('count').textContent=rows.length+'件／'+manifest.length+'件';$('articles').replaceChildren(...rows.map(x=>{const b=document.createElement('button');b.className=item?.path===x.path?'selected':'';const t=document.createElement('span');t.textContent=x.title;const p=document.createElement('small');p.textContent=x.path+(x.editable?'':' ・ 本文保護');b.append(t,p);b.onclick=()=>openArticle(x);return b}))}
function isDirty(){return !!original&&($('title').value!==original.title||$('description').value!==original.description||bodyDirty)}
function updateSave(){const ok=!!item&&ready&&!busy&&isDirty();$('save').disabled=!ok;$('title').disabled=busy||!ready;$('description').disabled=busy||!ready;updateAuthControls()}
function changed(){if(selectedImage&&!frameDoc?.body.contains(selectedImage))selectImage(null);bodyDirty=true;pendingReview=null;$('review').hidden=true;message('未保存の変更があります。');updateSave()}
function capture(){if(!frameDoc)return;const s=frameDoc.getSelection();if(s&&s.rangeCount&&s.anchorNode&&frameDoc.body.contains(s.anchorNode))selection=s.getRangeAt(0).cloneRange()}
function selectSaved(){if(!frameDoc)return;frameDoc.body.focus();const s=frameDoc.getSelection();if(selection&&frameDoc.body.contains(selection.startContainer)){s.removeAllRanges();s.addRange(selection)}else{const r=frameDoc.createRange();r.selectNodeContents(frameDoc.body);r.collapse(false);s.removeAllRanges();s.addRange(r)}}
function serialBody(){if(!bodyDirty)return original.body;if(mode==='html'){validateBody($('html').value);return $('html').value}const c=frameDoc.body.cloneNode(true);for(const el of c.querySelectorAll('[data-editor-selected]'))el.removeAttribute('data-editor-selected');for(const el of c.querySelectorAll('img[data-editor-asset]')){const p=el.getAttribute('data-editor-asset');if(!IMAGE.test(p))throw new Error('画像パスが不正です。');el.setAttribute('src',p);el.removeAttribute('data-editor-asset');}const out=c.innerHTML;validateBody(out);return out}
function anchorAt(node){return (node?.nodeType===1?node:node?.parentElement)?.closest('a[href]')||null}
function closeLinkDialog(){linkTarget=null;if($('link-dialog').open)$('link-dialog').close()}
function openLinkDialog(forceImage=false){
 if(!ready||busy||mode!=='visual'||!frameDoc)return;
 const r=selection&&frameDoc.body.contains(selection.startContainer)&&frameDoc.body.contains(selection.endContainer)?selection.cloneRange():null;
 const img=selectedImage&&frameDoc.body.contains(selectedImage)&&(forceImage||!r||r.collapsed||!r.toString().trim())?selectedImage:null;
 const start=anchorAt(r?.startContainer),end=anchorAt(r?.endContainer);
 let anchor=img?img.closest('a[href]'):(start&&start===end?start:null);
 if(!img&&(!r||r.collapsed)&&!anchor&&clickedAnchor&&frameDoc.body.contains(clickedAnchor))anchor=clickedAnchor;
 if(!img&&!anchor&&(!r||r.collapsed||!r.toString().trim())){message('リンクを設定する文字を選択するか、画像をクリックしてください。','error');return}
 linkTarget={img,anchor,range:r,version};
 const hasLinks=!!anchor||!!(r&&!r.collapsed&&r.cloneContents().querySelector('a[href]'));
 $('link-target').textContent=img?'画像：'+(img.alt||'選択した画像'):'文字：'+(anchor?.textContent||r?.toString()||'').trim().slice(0,80);
 $('link-url').value=anchor?.getAttribute('href')||'';
 $('link-remove').disabled=!hasLinks;
 $('link-error').textContent='';
 $('link-dialog').showModal();$('link-url').focus();$('link-url').select();
}
function editLink(remove=false){
 const t=linkTarget;
 if(!t||t.version!==version||!ready||busy||mode!=='visual'||!frameDoc){closeLinkDialog();return}
 const url=$('link-url').value.trim();
 if(!remove&&(!url||!goodURL(url,'href'))){$('link-error').textContent='有効なURL（https://、サイト内の相対URLなど）を入力してください。';return}
 if((t.img&&!frameDoc.body.contains(t.img))||(t.anchor&&!frameDoc.body.contains(t.anchor))||(!t.img&&!t.anchor&&(!t.range||!frameDoc.body.contains(t.range.startContainer)||!frameDoc.body.contains(t.range.endContainer)))){closeLinkDialog();message('リンクの対象を選び直してください。','error');return}
 closeLinkDialog();
 if(t.anchor){
  if(remove){t.anchor.replaceWith(...t.anchor.childNodes);clickedAnchor=null}
  else{t.anchor.setAttribute('href',url);clickedAnchor=t.anchor}
 }else if(t.img){
  if(remove)return;
  const a=frameDoc.createElement('a');a.setAttribute('href',url);t.img.before(a);a.append(t.img);clickedAnchor=a;
 }else{
  selection=t.range;selectSaved();
  if(!frameDoc.execCommand(remove?'unlink':'createLink',false,remove?null:url)){message('リンクを変更できませんでした。文字を選び直してください。','error');return}
  capture();clickedAnchor=null;
 }
 if(t.img)selectImage(t.img);
 changed();message(remove?'リンクを解除しました。保存すると反映されます。':'リンクを設定しました。保存すると反映されます。');
}
function selectImage(img){
 if(selectedImage)selectedImage.removeAttribute('data-editor-selected');
 selectedImage=img&&frameDoc?.body.contains(img)?img:null;
 $('image-size-tools').hidden=!selectedImage;
 if(!selectedImage)return;
 selectedImage.setAttribute('data-editor-selected','true');
 const width=selectedImage.style.getPropertyValue('width');
 const current=selectedImage.getBoundingClientRect().width||selectedImage.naturalWidth||600;
 $('image-width').value=Math.min(2400,Math.max(20,Math.round(/^\d+(?:\.\d+)?px$/.test(width)?parseFloat(width):current)));
 $('image-size-label').textContent=width||'現在の幅 '+Math.round(current)+'px';
}
function resizeSelectedImage(width){
 if(!ready||busy||mode!=='visual'||!selectedImage||!frameDoc?.body.contains(selectedImage))return;
 if(!['auto','50%','75%','100%'].includes(width)&&!/^\d+px$/.test(width))return;
 // Inline important sizing overrides the legacy public img rule while preserving aspect ratio.
 selectedImage.style.setProperty('width',width,'important');
 selectedImage.style.setProperty('max-width',width==='auto'?'min(600px, 100%)':'100%','important');
 selectedImage.style.setProperty('height','auto','important');
 selectImage(selectedImage);changed();
}
function applyImageWidth(){
 const value=Number($('image-width').value);
 if(!Number.isInteger(value)||value<20||value>2400){$('image-size-label').textContent='20〜2400pxの整数を入力してください。';return;}
 resizeSelectedImage(value+'px');
}
function placeImage(doc,range,img){
 range.deleteContents();range.collapse(true);
 const node=range.startContainer;
 const heading=(node.nodeType===1?node:node.parentElement)?.closest('h1,h2,h3,h4,h5,h6');
 if(heading&&doc.body.contains(heading)){
  // Split a heading at the caret, never put an image into a heading decoration.
  const tail=doc.createRange();tail.setStart(range.startContainer,range.startOffset);tail.setEnd(heading,heading.childNodes.length);
  const remainder=tail.extractContents();
  const block=doc.createElement('div');block.append(img);
  const hasContent=el=>!!el.textContent.trim()||!!el.querySelector('img,iframe,svg,video,table');
  if(!hasContent(heading)){
   heading.append(remainder);heading.before(block);
   if(!hasContent(heading)&&!heading.id)heading.remove();
  }else{
   const after=heading.cloneNode(false);after.removeAttribute('id');after.append(remainder);
   heading.after(block);if(hasContent(after))block.after(after);
  }
  range.setStartAfter(block);
 }else{range.insertNode(img);range.setStartAfter(img);}
 range.collapse(true);
}
function decorateImages(doc){for(const el of doc.querySelectorAll('img')){const s=el.getAttribute('src');if(pendingImages.has(s)){el.dataset.editorAsset=s;el.src=pendingImages.get(s).url}}}
async function showVisual(raw){validateBody(raw);const f=$('visual');closeLinkDialog();clickedAnchor=null;selectImage(null);frameDoc=null;selection=null;await new Promise((resolve,reject)=>{f.onload=()=>resolve();f.onerror=()=>reject(new Error('本文の表示に失敗しました。'));f.srcdoc='<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\' \'self\'; img-src \'self\' blob: data:; frame-src \'none\'; form-action \'none\'; base-uri \'self\'"><base href="/"><style>body{margin:0;padding:20px;min-height:calc(100vh - 40px);font:16px/1.75 system-ui,sans-serif;color:#263238;overflow-wrap:anywhere;outline:none}img{display:block;width:auto!important;max-width:min(600px,100%)!important;height:auto!important;margin:0 auto;box-sizing:border-box;cursor:pointer}img[data-editor-selected]{outline:2px solid #17638b;outline-offset:3px}iframe{max-width:100%;border:2px dashed #b2c4cc;background:#eef5f8;min-height:100px}table{border-collapse:collapse;max-width:100%}td,th{border:1px solid #cbd5dd;padding:5px}h2{font-size:22px;color:#195878}h3{font-size:18px}a{color:#17638b}blockquote{border-left:3px solid #bbcfd8;margin-left:0;padding-left:12px}.article-warning{padding:10px;background:#fff2e7;border-left:4px solid #ca702c}.article-summary,.article-field-note{padding:10px;background:#edf5fa}</style></head><body contenteditable="true">'+raw+'</body></html>'});frameDoc=f.contentDocument;if(!frameDoc)throw new Error('本文を開けません。');decorateImages(frameDoc);frameDoc.addEventListener('selectionchange',capture);frameDoc.body.addEventListener('input',changed);frameDoc.body.addEventListener('click',e=>{clickedAnchor=e.target.closest('a[href]');if(e.target.closest('a,iframe'))e.preventDefault();selectImage(e.target.closest('img'))});frameDoc.body.addEventListener('paste',onPaste);frameDoc.body.addEventListener('dragover',e=>e.preventDefault());frameDoc.body.addEventListener('drop',e=>{e.preventDefault();const file=[...e.dataTransfer.files].find(x=>x.type.startsWith('image/'));if(file)insertImage(file)});frameDoc.body.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='k'&&(e.ctrlKey||e.metaKey)){e.preventDefault();capture();openLinkDialog();return}if(e.key==='Enter'&&e.ctrlKey)e.preventDefault();clickedAnchor=null})}
async function openArticle(x){if(busy)return;if(item?.path===x.path&&ready)return;if(isDirty()&&!confirm('未保存の変更を破棄して別の記事を開きますか？'))return;const v=++version;busy=true;ready=false;cleanImages();item=x;original=null;bodyDirty=false;selectImage(null);frameDoc=null;selection=null;mode='visual';$('workspace').hidden=false;$('welcome').hidden=true;$('review').hidden=true;$('commit-result').textContent='';$('article-path').textContent=x.path;$('article-title').textContent=x.title;$('public-view').href=x.path;renderList();message('読み込み中…');updateSave();
 try{const a=await json('/editor/articles/'+encodeURIComponent(x.path.slice(1,-4))+'.json');if(v!==version||a.path!==x.path||a.blob!==x.blob)throw new Error('記事一覧と本文の版が一致しません。再読み込みしてください。');original={...a,title:x.title,description:x.description,meta:x.meta||{}};$('title').value=x.title;$('description').value=x.description;$('body-tools').hidden=!a.editable;$('protected').hidden=a.editable;$('protected').textContent='この本文にはPHPまたは動的な機能があるため保護されています。タイトル・SEO説明文のみ編集できます。';if(a.editable){try{await showVisual(a.body);$('visual').hidden=false;$('html').hidden=true;$('toolbar').hidden=false;$('visual-btn').classList.add('selected');$('html-btn').classList.remove('selected')}catch(e){original.editable=false;$('body-tools').hidden=true;$('protected').hidden=false;$('protected').textContent='本文は保護されています。'+e.message+' タイトル・SEO説明文のみ更新できます。'}}ready=true;history.replaceState(null,'','/editor/?article='+encodeURIComponent(x.path));message(original.editable?'編集できます。':'SEO情報のみ編集できます。')}
 catch(e){message(e.message,'error')}finally{busy=false;updateSave()}}
async function switchMode(next){if(!ready||!original.editable||busy||mode===next)return;try{const current=serialBody();if(next==='html'){closeLinkDialog();clickedAnchor=null;selectImage(null);$('html').value=current;$('html').hidden=false;$('visual').hidden=true;$('toolbar').hidden=true}else{validateBody($('html').value);await showVisual($('html').value);$('visual').hidden=false;$('html').hidden=true;$('toolbar').hidden=false}mode=next;$('visual-btn').classList.toggle('selected',next==='visual');$('html-btn').classList.toggle('selected',next==='html')}catch(e){message(e.message,'error')}}
function command(cmd,value){if(!ready||busy||mode!=='visual'||!frameDoc)return;selectSaved();frameDoc.execCommand(cmd,false,value??null);capture();changed()}
function insertHTML(s){validateBody(s);command('insertHTML',s)}
async function onPaste(e){e.preventDefault();if(busy)return;capture();const file=[...e.clipboardData.items].find(x=>x.kind==='file'&&x.type.startsWith('image/'))?.getAsFile();if(file){await insertImage(file);return}const t=e.clipboardData.getData('text/plain');if(t)command('insertText',t)}
async function toWebP(file){if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>30*1024*1024)throw new Error('PNG・JPEG・WebP画像（30MB以下）を選択してください。');const bm=await createImageBitmap(file);try{let scale=Math.min(1,1600/Math.max(bm.width,bm.height));let result;const cv=document.createElement('canvas'),ctx=cv.getContext('2d');for(let step=0;step<4;step++){cv.width=Math.max(1,Math.round(bm.width*scale));cv.height=Math.max(1,Math.round(bm.height*scale));ctx.drawImage(bm,0,0,cv.width,cv.height);for(const q of [.88,.80,.72,.65]){result=await new Promise(resolve=>cv.toBlob(resolve,'image/webp',q));if(!result||result.type!=='image/webp')throw new Error('WebP圧縮に対応していません。');if(result.size<=350*1024)break}if(result.size<=350*1024||Math.max(cv.width,cv.height)<=900)break;scale*=.82}if(!result||result.size>900*1024)throw new Error('圧縮後も大きすぎます。画像を小さくして貼り付けてください。');return{blob:result,w:cv.width,h:cv.height}}finally{bm.close()}}
async function insertImage(file){if(!ready||busy||!frameDoc||mode!=='visual')return;const v=version;const range=selection?.cloneRange();$('image-status').textContent='画像を圧縮しています…';try{let {blob,w,h}=await toWebP(file),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join(''),p='/images/editor/'+hash+'.webp';if(v!==version||busy)return;let image=pendingImages.get(p);if(!image){image={blob,url:URL.createObjectURL(blob)};pendingImages.set(p,image)}let alt=prompt('画像の代替テキスト（画像の内容を短く記入）','');if(alt===null)alt='';selection=range;selectSaved();const im=frameDoc.createElement('img');im.src=image.url;im.dataset.editorAsset=p;im.alt=alt;im.width=w;im.height=h;im.loading='lazy';let sel=frameDoc.getSelection();let r=sel.getRangeAt(0);placeImage(frameDoc,r,im);sel.removeAllRanges();sel.addRange(r);capture();selectImage(im);changed();$('image-status').textContent='圧縮：'+Math.ceil(file.size/1024)+' KB → '+Math.ceil(blob.size/1024)+' KB（WebP・'+w+'×'+h+'）。圧縮画像のみ保存します。'}catch(e){$('image-status').textContent=e.message}}
function getChanges(){if(!ready||!original||!allowedPath(item.path))throw new Error('記事が読み込まれていません。');let title=flatten($('title').value),description=flatten($('description').value);if(!title||!description||title.length>200||description.length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(title+description))throw new Error('タイトル・説明文を確認してください。');const raw=original.editable?serialBody():null;let bodyChanged=original.editable&&bodyDirty&&raw!==original.body;let metaChanged=title!==original.title||description!==original.description;const used=bodyChanged?[...validateBody(raw).content.querySelectorAll('img')].map(e=>e.getAttribute('src')).filter(p=>pendingImages.has(p)):[];return {title,description,raw,bodyChanged,metaChanged,images:[...new Set(used)]}}
function showReview(){try{if(!token||authBusy){$('auth').hidden=false;message('GitHubに接続してから公開してください。','error');return}let c=getChanges();if(!c.bodyChanged&&!c.metaChanged){message('変更がありません。');return}pendingReview=c;const dl=$('review-details');dl.replaceChildren();for(const [l,v] of [['対象記事',item.path],['タイトル',c.title===original.title?'変更なし':original.title+' → '+c.title],['SEO説明文',c.description===original.description?'変更なし':original.description+' → '+c.description],['本文',c.bodyChanged?'変更あり':'変更なし'],['追加画像',c.images.length+'点（圧縮済みWebPのみ）']]){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=l;dd.textContent=v;dl.append(dt,dd)}$('review').hidden=false;$('review').scrollIntoView({block:'nearest',behavior:'smooth'})}catch(e){message(e.message,'error')}}
async function publish(){if(busy||authBusy||!pendingReview||!token)return;let c;try{c=getChanges();if(JSON.stringify(c)!==JSON.stringify(pendingReview))throw new Error('変更内容が更新されました。再確認してください。')}catch(e){message(e.message,'error');$('review').hidden=true;return}busy=true;updateSave();$('confirm-save').disabled=true;message('変更履歴と競合を確認中…');try{let ref=await api('/git/ref/heads/'+BRANCH);const parent=ref.object.sha,commit=await api('/git/commits/'+parent),sourcePath='source'+item.path;const [src,metaFile]=await Promise.all([fileAt(sourcePath,parent),fileAt(META,parent,true)]);if(src.sha!==original.blob)throw new Error('GitHubの記事は公開サイトより新しくなっています。公開反映後に再読み込みしてやり直してください。');const all=parseMeta(metaFile);if(!metaEqual(all[item.path],original.meta))throw new Error('タイトル・SEO説明文が他の更新で変更されました。再読み込みしてください。');let entries=[];if(c.bodyChanged){const source=splitSource(utf8(src.content));if(source.body!==original.body)throw new Error('元本文が一致しません。安全のため公開を中止しました。');validateBody(c.raw);entries.push({path:sourcePath,mode:'100644',type:'blob',content:source.prefix+c.raw+source.suffix})}if(c.metaChanged){const next={...(all[item.path]||{})};if(c.title!==original.title)next.title=c.title;if(c.description!==original.description)next.description=c.description;all[item.path]=next;entries.push({path:META,mode:'100644',type:'blob',content:JSON.stringify(all,null,2)+'\n'})}for(const path of c.images){if(!IMAGE.test(path))throw new Error('画像パスが不正です。');const old=await fileAt('source'+path,parent,true);if(!old){message('圧縮画像を保存中…');const b=await api('/git/blobs',{method:'POST',data:{content:await b64(pendingImages.get(path).blob),encoding:'base64'}});entries.push({path:'source'+path,mode:'100644',type:'blob',sha:b.sha})}}
 if(!entries.length)throw new Error('保存する変更がありません。');message('GitHubにコミット中…');const tree=await api('/git/trees',{method:'POST',data:{base_tree:commit.tree.sha,tree:entries}}),saved=await api('/git/commits',{method:'POST',data:{message:'Update article '+item.path,tree:tree.sha,parents:[parent]}});const updated=await api('/git/refs/heads/'+BRANCH,{method:'PATCH',data:{sha:saved.sha,force:false}});if(updated.object.sha!==saved.sha)throw new Error('更新の確認ができませんでした。GitHubで履歴を確認してください。');
 message('GitHubへの保存完了。Cloudflareへの反映を待っています。','success');$('review').hidden=true;const a=document.createElement('a');a.href='https://github.com/'+REPO+'/commit/'+saved.sha;a.target='_blank';a.rel='noopener noreferrer';a.textContent='変更履歴（コミット）を確認 ↗';$('commit-result').replaceChildren(a,document.createTextNode('　公開反映後に再読み込みすると次の編集ができます。'));$('article-title').textContent=c.title;bodyDirty=false;original.title=c.title;original.description=c.description;ready=false;pendingReview=null;
 }catch(e){message('公開できませんでした：'+e.message,'error')}finally{busy=false;$('confirm-save').disabled=false;updateSave()}}
// Only the browser's credential manager may store an opted-in token.
const pmSupported=window.isSecureContext&&typeof window.PasswordCredential==='function'&&!!navigator.credentials;
const canStore=pmSupported&&typeof navigator.credentials.store==='function', canGet=pmSupported&&typeof navigator.credentials.get==='function';
let savedHint=false;
try{savedHint=localStorage.getItem(SAVED_HINT)==='yes'}catch{}
function credentialMessage(s,kind=''){$('credential-status').textContent=s;$('credential-status').className=kind||'muted'}
function rememberHint(){savedHint=true;try{localStorage.setItem(SAVED_HINT,'yes')}catch{}}
function updateAuthControls(){
 const disabled=busy||authBusy;
 $('connect').disabled=disabled;$('disconnect').disabled=disabled||!token;$('token').disabled=disabled;$('remember-token').disabled=disabled;
 $('saved-connect').disabled=disabled;$('saved-connect-top').disabled=disabled;
 $('saved-connect-top').hidden=!canGet||!savedHint||!!token;
}
function endConnection(s='接続を解除しました。',kind=''){
 token='';$('token').value='';$('auth-toggle').textContent='GitHub接続';$('review').hidden=true;pendingReview=null;
 authMessage(s,kind);updateAuthControls();
}
async function requireMediation(){try{await navigator.credentials?.preventSilentAccess?.()}catch{}}
async function connect(candidate,{remember=false,fromSaved=false}={}){
 if(busy||authBusy)return;
 if(!TOKEN_PATTERN.test(candidate)){authMessage('Fine-grained personal access token を入力してください。','error');return}
 authBusy=true;updateAuthControls();credentialMessage('');authMessage('GitHubに接続しています…');
 try{
   const r=await api('',{credential:candidate});if(r.full_name!==REPO)throw new Error('リポジトリが異なります。');
   await api('/git/ref/heads/'+BRANCH,{credential:candidate});
   token=candidate;authMessage('接続済み：memo-labo/memo-labo（保存時に書き込み権限を確認）','success');$('auth-toggle').textContent='GitHub接続済み';
   if(remember&&canStore){
     try{await navigator.credentials.store(new PasswordCredential({id:ACCOUNT,name:'でんきメモ 記事管理',password:candidate}));await requireMediation();rememberHint();credentialMessage('ブラウザの保存確認に従ってください。次回は「保存済みで接続」から再接続できます。')}
     catch{credentialMessage('接続は成功しましたが、ブラウザへの保存はできませんでした。パスワードマネージャーの設定をご確認ください。','error')}
   }else if(fromSaved){rememberHint();await requireMediation();credentialMessage('保存済みトークンで再接続しました。','success')}
 }catch(e){endConnection(e.message,'error')}
 finally{candidate='';authBusy=false;updateAuthControls()}
}
async function connectSaved(){
 if(!canGet||busy||authBusy)return;
 $('auth').hidden=false;authBusy=true;updateAuthControls();credentialMessage('保存済みトークンを選択してください。');
 let candidate='';
 try{
   const c=await navigator.credentials.get({password:true,mediation:'required'});
   if(!c){credentialMessage('保存済みトークンが見つかりませんでした。初回は入力して保存してください。');return}
   if(c.type!=='password'||c.id!==ACCOUNT||!TOKEN_PATTERN.test(c.password||'')){credentialMessage('memo-labo 用の Fine-grained token を選択してください。','error');return}
   candidate=c.password;
 }catch{credentialMessage('保存済みトークンを取得できませんでした。ブラウザの自動入力または手動入力を使ってください。','error')}
 finally{authBusy=false;updateAuthControls()}
 if(candidate)await connect(candidate,{fromSaved:true});candidate='';
}
$('remember-option').hidden=!canStore;$('saved-connect').hidden=!canGet;
$('auth-toggle').onclick=()=>{$('auth').hidden=!$('auth').hidden};
$('auth-form').addEventListener('submit',e=>{e.preventDefault();if(busy||authBusy)return;const candidate=$('token').value.trim();$('token').value='';connect(candidate,{remember:$('remember-token').checked})});
$('saved-connect').onclick=$('saved-connect-top').onclick=connectSaved;
$('disconnect').onclick=()=>{if(busy||authBusy)return;endConnection();credentialMessage('保存済みトークンはブラウザに残ります。削除する場合はパスワードマネージャーから削除してください。');requireMediation()};
updateAuthControls();
$('search').oninput=renderList;$('category').onchange=renderList;try{$('admin-mode').checked=localStorage.getItem(MODE_KEY)==='on'}catch{}$('admin-mode').onchange=()=>{try{localStorage.setItem(MODE_KEY,$('admin-mode').checked?'on':'off')}catch{message('ブラウザの保存設定により管理モードを保持できません。','error')}};$('title').oninput=$('description').oninput=()=>{pendingReview=null;$('review').hidden=true;updateSave()};$('html').oninput=changed;$('visual-btn').onclick=()=>switchMode('visual');$('html-btn').onclick=()=>switchMode('html');$('toolbar').addEventListener('mousedown',e=>{if(e.target.closest('button')){capture();e.preventDefault()}});for(let b of $('toolbar').querySelectorAll('[data-cmd]'))b.onclick=()=>command(b.dataset.cmd,b.dataset.value);
$('insert-link').onclick=()=>openLinkDialog();$('image-link').onclick=()=>openLinkDialog(true);$('link-apply').onclick=()=>editLink();$('link-remove').onclick=()=>editLink(true);$('link-cancel').onclick=closeLinkDialog;$('link-dialog').addEventListener('close',()=>{linkTarget=null});$('link-url').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();editLink()}});$('insert-video').onclick=()=>{const v=youtube(prompt('YouTube動画URL','https://www.youtube.com/watch?v=')||'');if(!v){message('正しいYouTube動画URLを入力してください。','error');return}insertHTML('<div style="max-width:720px"><iframe width="560" height="315" src="https://www.youtube-nocookie.com/embed/'+v+'" title="YouTube動画" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>')};$('image-width-apply').onclick=applyImageWidth;$('image-width').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();applyImageWidth()}});for(const b of document.querySelectorAll('[data-image-width]'))b.onclick=()=>resizeSelectedImage(b.dataset.imageWidth);$('insert-image').onclick=()=>{$('image-file').click()};$('image-file').onchange=()=>{let f=$('image-file').files[0];$('image-file').value='';if(f)insertImage(f)};$('save').onclick=showReview;$('confirm-save').onclick=publish;$('cancel-save').onclick=()=>{$('review').hidden=true;pendingReview=null};window.addEventListener('beforeunload',e=>{if(isDirty()&&ready){e.preventDefault();e.returnValue=''}});
(async()=>{try{manifest=(await json('/editor/manifest.json')).filter(x=>allowedPath(x.path)&&typeof x.title==='string');const cats=[...new Set(manifest.map(x=>x.category).filter(Boolean))].sort();for(const c of cats){const option=document.createElement('option');option.value=c;option.textContent=c;$('category').append(option)}renderList();const wanted=new URLSearchParams(location.search).get('article');if(wanted){const x=manifest.find(x=>x.path===wanted);if(x)await openArticle(x);else $('count').textContent='指定記事は編集対象外です。'}}catch(e){$('count').textContent=e.message}})();
})();
