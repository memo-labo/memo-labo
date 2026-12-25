import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const script=readFileSync(new URL('../source/assets/logo-illustration.js',import.meta.url),'utf8');
function run(random, reducedMotion=false, count=1){
  const slots=Array.from({length:count},()=>{
    const urls=[],handlers={};
    const img={hidden:true,addEventListener:(event,fn)=>{handlers[event]=fn},set src(value){urls.push(value)}};
    return {img,urls,handlers};
  });
  runInNewContext(script,{document:{querySelectorAll:()=>slots.map(s=>s.img)},Math:{random:()=>random,floor:Math.floor},window:{matchMedia:()=>({matches:reducedMotion})}});
  return {...slots[0],slots};
}
test('random logo selects just one illustration and exposes it after loading',()=>{
  const first=run(0),last=run(.999);
  assert.equal(first.urls.length,1);
  assert.notEqual(first.urls[0],last.urls[0]);
  assert.match(first.urls[0],/^\/images\/202110.*\.png$/);
  first.handlers.load();
  assert.equal(first.img.hidden,false);
});
test('missing illustration retries remaining candidates without repeating any',()=>{
  const {img,urls,handlers}=run(0);
  for(let i=0;i<28;i++)handlers.error();
  assert.equal(urls.length,28);
  assert.equal(new Set(urls).size,28);
  assert.deepEqual(urls,["/images/20211010-5.png","/images/20211010-6.png","/images/20211010-8.png","/images/20211010-9.png","/images/20211011-1.png","/images/cri.png","/images/cri2.png","/images/hello.png","/images/hello2.png","/images/suya.png","/images/jyosi1.png","/images/jyosi2.png","/material/metabo.png","/material/metabo1.png","/material/metabo2.png","/images/osouji.png","/images/jyosei1.png","/material/keibi.png","/material/nogineko.png","/material/taiko.png","/images/20211011-2.png","/images/20211012-1.png","/images/20211009-5.png","/material/d3.gif","/material/nandemo1.gif","/material/clamp.png","/material/pas.png","/material/kendenki.svg"]);
  assert.equal(img.hidden,true);
});

test('reduced motion excludes animated GIFs',()=>{
  const {urls,handlers}=run(0,true);
  for(let i=0;i<28;i++)handlers.error();
  assert.equal(urls.length,26);
  assert.ok(urls.every(src=>!src.endsWith('.gif')));
});

test('header and profile each display a different random image from the shared pool',()=>{
  const {slots}=run(0,false,2);
  assert.equal(slots[0].urls.length,1);
  assert.equal(slots[1].urls.length,1);
  assert.notEqual(slots[0].urls[0],slots[1].urls[0]);
  for(const s of slots){s.handlers.load();assert.equal(s.img.hidden,false);}
  slots[1].handlers.error();
  assert.notEqual(slots[1].urls[1],slots[0].urls[0]);
  assert.equal(slots[1].img.hidden,true);
});
