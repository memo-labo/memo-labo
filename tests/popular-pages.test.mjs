import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { PopularPageStore, eligibleView } from '../popular-pages.js';
import worker from '../worker.js';

function db() {
  const conn = new DatabaseSync(':memory:');
  return {exec(q,...args) { const statement = conn.prepare(q); return /^SELECT/i.test(q) ? statement.all(...args) : statement.run(...args); }};
}
test('rolling ranking aggregates counts, breaks ties, expires previous buckets',()=>{
  const s=new PopularPageStore(db()), now=2000*60000;
  s.record('/old.php',now-1440*60000);
  s.record('/edge.php',now-1439*60000);
  s.record('/ctd.php',now-60*60000);
  s.record('/ctd.php',now-60000);
  s.record('/ctd.php',now); s.record('/ocr.php',now);
  assert.equal(s.record('/404.php',now),false);
  assert.deepEqual(s.top(now).map(x=>[x.path,x.views]),[['/ctd.php',3],['/edge.php',1],['/ocr.php',1]]);
  assert.deepEqual(s.top(now+60000).map(x=>[x.path,x.views]),[['/ctd.php',3],['/ocr.php',1]]);
  assert.deepEqual(s.top(now+1440*60000),[]);
});
const html = new Response('<html>', {headers:{'content-type':'text/html'}});
const navigation = (path,headers={},method='GET') => new Request('https://memo-labo.com'+path,{method,headers:{'sec-fetch-dest':'document','user-agent':'Mozilla/5.0',...headers}});
test('only successful article document GETs are counted',()=>{
  assert.equal(eligibleView(navigation('/ctd.php?q=1'),html),true);
  for(const req of [navigation('/'),navigation('/editor/'),navigation('/404.php'),navigation('/ctd.php',{'sec-purpose':'prefetch'}),navigation('/ctd.php',{'user-agent':'Googlebot'}),navigation('/ctd.php',{'sec-fetch-dest':'image'}),navigation('/ctd.php',{},'HEAD')]) assert.equal(eligibleView(req,html),false);
  assert.equal(eligibleView(navigation('/ctd.php'),new Response('not found',{status:404})),false);
});
test('public endpoint returns ten real rows and titles, not arbitrary paths',async()=>{
  const rows=Array.from({length:15},(_,i)=>({path:'/article'+i+'.php',views:20-i}));
  rows.unshift({path:'/unknown.php',views:999});
  const env={POPULAR_PAGES:{getByName:()=>({fetch:async()=>Response.json({items:rows,updatedAt:'2026-12-25T00:00:00Z'})})},ASSETS:{fetch:async()=>Response.json(Object.fromEntries(rows.slice(1).map(x=>[x.path,'Title '+x.path])))}};
  const result=await worker.fetch(new Request('https://memo-labo.com/api/popular-pages'),env);
  assert.equal(result.status,200); const data=await result.json();
  assert.equal(data.windowMinutes,1440); assert.equal(data.items.length,10); assert.equal(data.items[0].path,'/article0.php');
  assert.equal(data.items[0].title,'Title /article0.php');
  assert.equal((await worker.fetch(new Request('https://memo-labo.com/api/popular-pages',{method:'POST'}),env)).status,405);
  assert.equal((await worker.fetch(new Request('https://memo-labo.com/api/popular-pages'),{})).status,503);
});
test('article response survives analytics failure and counts via waitUntil',async()=>{
  globalThis.HTMLRewriter=class {on(){return this;} transform(r){return r;}};
  let body, pending;
  const env={ASSETS:{fetch:async()=>new Response('<html>article</html>',{headers:{'content-type':'text/html'}})},POPULAR_PAGES:{getByName:()=>({fetch:async(_url,options)=>{body=options.body;throw Error('offline');}})}};
  const res=await worker.fetch(navigation('/ctd.php?x=1'),env,{waitUntil(p){pending=p;}});
  assert.equal(res.status,200); await pending; assert.equal(body,'/ctd.php');
});
