import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../worker.js';
import {cleanConfig,selectAds,affiliateURL,officialImage,localImage,articleGroup,REPO_CONFIG_PATH} from '../source/assets/amazon-ads.js';
const cfg=cleanConfig(JSON.parse(readFileSync(new URL('../source/assets/amazon-ads/config.json',import.meta.url),'utf8')));
test('eight existing ads imported with original links and description',()=>{
 assert.equal(cfg.ads.length,8);
 assert.equal(cfg.ads[0].url,'https://amzn.to/4fJ2QUA');
 assert.equal(cfg.ads[0].description,'新人電気主任技術者 必読！');
 assert.equal(cfg.ads[0].image,'/images/hon1.jpg');
 assert.equal(REPO_CONFIG_PATH,'source/assets/amazon-ads/config.json');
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
