import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const script=readFileSync(new URL('../source/assets/logo-illustration.js',import.meta.url),'utf8');
function run(random){
  const urls=[],handlers={};
  const img={hidden:true,addEventListener:(event,fn)=>{handlers[event]=fn},set src(value){urls.push(value)}};
  runInNewContext(script,{document:{querySelector:()=>img},Math:{random:()=>random,floor:Math.floor}});
  return {img,urls,handlers};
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
  for(let i=0;i<8;i++)handlers.error();
  assert.equal(urls.length,8);
  assert.equal(new Set(urls).size,8);
  assert.equal(img.hidden,true);
});
