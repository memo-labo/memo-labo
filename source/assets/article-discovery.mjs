// Choose distinct articles uniformly, then a random image from each.
export function selectArticles(rows, limit=18, random=Math.random) {
  if (!Array.isArray(rows)) return [];
  const pool=rows.filter(row=>row&&/^\/[A-Za-z0-9_-]+\.php$/.test(row.path)&&typeof row.title==='string'&&row.title.trim()&&Array.isArray(row.images)).slice();
  const usedPaths=new Set(),usedImages=new Set(),result=[];
  while(pool.length && result.length<limit) {
    const row=pool.splice(Math.floor(random()*pool.length),1)[0];
    if(usedPaths.has(row.path)) continue;
    const images=[...new Set(row.images)].filter(src=>typeof src==='string'&&/^\/(?!\/)[^?#\\\s]+\.(?:jpe?g|png|webp|avif|svg)$/i.test(src)&&!usedImages.has(src));
    if(!images.length) continue;
    const image=images[Math.floor(random()*images.length)];
    usedPaths.add(row.path);usedImages.add(image);
    result.push({path:row.path,title:row.title,image});
  }
  return result;
}

export async function initDiscovery(section) {
  const viewport=section.querySelector('.discovery-viewport');
  const track=section.querySelector('.discovery-track');
  const status=section.querySelector('.discovery-status');
  const controls=section.querySelector('.discovery-controls');
  const toggle=section.querySelector('[data-discovery-toggle]');
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused=reduced.matches, hovered=false, touching=false, focus=false, inView=true;
  let lastTime=0, carry=0, manualUntil=0, loopWidth=0, group, copy;
  const syncToggle=()=>{
    toggle.textContent=paused?'再生':'停止';
    toggle.setAttribute('aria-label',paused?'自動スクロールを再開':'自動スクロールを停止');
  };
  const measure=()=>{
    if(!group) return;
    const canScroll=group.scrollWidth>viewport.clientWidth+2;
    copy.hidden=!canScroll;
    loopWidth=canScroll?copy.offsetLeft-group.offsetLeft:0;
    controls.hidden=!canScroll;
    if(!canScroll) viewport.scrollLeft=0;
  };
  try {
    const response=await fetch('/article-discovery.json');
    if(!response.ok) throw Error('unavailable');
    const cards=selectArticles(await response.json());
    if(!cards.length) {status.textContent='表示できる記事画像がありません。';return;}
    group=document.createElement('div');group.className='discovery-group';
    copy=document.createElement('div');copy.className='discovery-group copy';copy.setAttribute('aria-hidden','true');
    function appendCard(parent,row,index,duplicate) {
      const card=document.createElement('a');
      card.className='discovery-card';card.href=row.path;card.dataset.discoveryPath=row.path;
      if(duplicate) card.tabIndex=-1;
      const frame=document.createElement('span');frame.className='discovery-image';
      const img=document.createElement('img');img.alt='';img.loading=index<5&&!duplicate?'eager':'lazy';img.decoding='async';
      img.src=row.image;frame.append(img);
      const title=document.createElement('span');title.className='discovery-title';title.textContent=row.title;
      card.append(frame,title);parent.append(card);
      img.addEventListener('error',()=>{
        for(const elem of track.querySelectorAll('.discovery-card')) if(elem.dataset.discoveryPath===row.path) elem.remove();
        if(!group.children.length) {status.textContent='表示できる記事画像がありません。';status.hidden=false;}
        measure();
      });
    }
    cards.forEach((row,index)=>{appendCard(group,row,index,false);appendCard(copy,row,index,true);});
    track.replaceChildren(group,copy);status.hidden=true;
    // A second, unfocusable copy provides a continuous loop, while the primary list remains keyboard accessible.
    measure();syncToggle();
    new ResizeObserver(measure).observe(viewport);
    if('IntersectionObserver' in window) new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;},{threshold:0}).observe(viewport);
    const manual=()=>{manualUntil=performance.now()+2500;carry=0;};
    viewport.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')hovered=true;});
    viewport.addEventListener('pointerleave',()=>{hovered=false;touching=false;});
    viewport.addEventListener('pointerdown',()=>{touching=true;manual();});
    window.addEventListener('pointerup',()=>{touching=false;manual();});
    window.addEventListener('pointercancel',()=>{touching=false;manual();});
    viewport.addEventListener('wheel',manual,{passive:true});
    viewport.addEventListener('focusin',()=>{focus=true;});
    viewport.addEventListener('focusout',e=>{focus=viewport.contains(e.relatedTarget);});
    viewport.addEventListener('keydown',manual);
    reduced.addEventListener('change',e=>{paused=e.matches;syncToggle();});
    toggle.addEventListener('click',()=>{paused=!paused;syncToggle();});
    function step(direction) {
      manual();
      const amount=(group.firstElementChild?.getBoundingClientRect().width||184)+12;
      if(direction<0&&viewport.scrollLeft<amount&&loopWidth) viewport.scrollLeft+=loopWidth;
      if(direction>0&&loopWidth&&viewport.scrollLeft>=loopWidth) viewport.scrollLeft-=loopWidth;
      viewport.scrollBy({left:direction*amount,behavior:reduced.matches?'instant':'smooth'});
    }
    section.querySelector('[data-discovery-prev]').addEventListener('click',()=>step(-1));
    section.querySelector('[data-discovery-next]').addEventListener('click',()=>step(1));
    function tick(now) {
      const delta=Math.min(now-(lastTime||now),50);lastTime=now;
      if(!paused&&!hovered&&!touching&&!focus&&inView&&!document.hidden&&loopWidth&&now>=manualUntil) {
        carry+=delta*0.022; // 22 pixels per second; intentionally gentle.
        if(carry>=1) {
          const distance=Math.floor(carry);carry-=distance;
          viewport.scrollLeft=(viewport.scrollLeft+distance)%loopWidth;
        }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  } catch {
    status.textContent='記事画像を読み込めませんでした。';
  }
}
if(typeof document!=='undefined') {
  const section=document.querySelector('.article-discovery');
  if(section) initDiscovery(section);
}
