import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../worker.js';
import { readFileSync } from 'node:fs';

for (const [path, target] of [
  ['/index.php', '/'],
  ['/search.php?q=OCR', '/search?q=OCR'],
  ['/ocr.php.php', '/ocr.php'],
  ['/sog.php/', '/sog.php'],
  ['/vtest2.php/1000', '/vtest2.php'],
  ['/st.php/index.php', '/st.php'],
  ['/v0.php/zpd.php', '/zpd.php'],
  ['/j/ve.php/1000', '/j/ve.php'],
  ['/j/', '/'],
  ['/j/index.php', '/'],
  ['/j/index.html', '/'],
  ['/j/tanshi1.php', '/tanshi1.php'],
  ['/j/remote.php', '/j-remote.php'],
  ['/j/images/remote1.jpg', '/images/electric-work/remote1.jpg'],
  ['/b/', '/'],
  ['/b/index.php', '/'],
  ['/b/index.html', '/'],
  ['/b/boi.php', '/boi.php'],
  ['/b/pomp.php', '/b-pomp.php'],
  ['/b/images/boiler1.svg', '/images/building-maintenance/boiler1.svg'],
  ['/b/gas1.jpg', '/images/building-maintenance/gas1.jpg'],
  ['/dgr2.php', '/dgr.php'],
  ['/pas_himo2.php', '/pas_himo.php'],
  ['/pas_himo2.html?ref=test', '/pas_himo.php?ref=test'],
  ['/3e_s.php', '/3e.php'],
  ['/3e_s.html?ref=test', '/3e.php?ref=test'],
  ['/dgr_jiko.php', '/dgr_syun.php'],
  ['/dgr_jiko.html?ref=test', '/dgr_syun.php?ref=test'],
  ['/lbs_b.php', '/lbs.php'],
  ['/lbs_b.html?ref=test', '/lbs.php?ref=test'],
]) {
  test(`${path} redirects permanently to ${target}`, async () => {
    const response = await worker.fetch(new Request('https://memo-labo.com' + path), {});
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('location'), 'https://memo-labo.com' + target);
  });
}

test('canonical PHP URL serves its static asset without redirecting', async () => {
  let fetched;
  const response = await worker.fetch(new Request('https://memo-labo.com/dt.php'), {
    ASSETS: { fetch: async (request) => {
      fetched = request.url;
      // Non-HTML response keeps this test independent of HTMLRewriter.
      return new Response('asset', { headers: { 'content-type': 'text/plain' } });
    } },
  });
  assert.equal(fetched, 'https://memo-labo.com/dt.html');
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'asset');
});

test('unknown pages keep the asset 404 status', async () => {
  const response = await worker.fetch(new Request('https://memo-labo.com/unknown.php'), {
    ASSETS: { fetch: async () => new Response('Not found', { status: 404 }) },
  });
  assert.equal(response.status, 404);
});

// Cloudflare supplies this API; routing tests only need a pass-through transform.
globalThis.HTMLRewriter = class {
  on() { return this; }
  transform(response) { return response; }
};

function htmlAssets(canonical) {
  return { ASSETS: { fetch: async () => new Response(
    `<!doctype html><link rel="canonical" href="${canonical}"><h1>Article</h1>`,
    { headers: { 'content-type': 'text/html; charset=utf-8' } },
  ) } };
}

for (const [path, canonical, target] of [
  ['/dt.html?ref=test', '/dt.php', '/dt.php?ref=test'],
  ['/index.html', '/', '/'],
]) {
  test(`static alias ${path} redirects to its declared canonical`, async () => {
    const response = await worker.fetch(new Request('https://memo-labo.com' + path),
      htmlAssets('https://memo-labo.com' + canonical));
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('location'), 'https://memo-labo.com' + target);
  });
}

test('canonical article and standalone HTML do not redirect', async () => {
  for (const path of ['/dt.php', '/standalone.html', '/']) {
    const response = await worker.fetch(new Request('https://memo-labo.com' + path),
      htmlAssets('https://memo-labo.com' + path));
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Article/);
  }
});

test('canonical on another origin cannot redirect visitors off site', async () => {
  const response = await worker.fetch(new Request('https://memo-labo.com/example.html'),
    htmlAssets('https://example.com/elsewhere'));
  assert.equal(response.status, 200);
});

test('direct error template returns HTTP 404 with its body', async () => {
  const response = await worker.fetch(new Request('https://memo-labo.com/404.php'),
    htmlAssets('https://memo-labo.com/404.php'));
  assert.equal(response.status, 404);
  assert.match(await response.text(), /Article/);
});


test('deployment routes HTML aliases through the canonical redirect handler', () => {
  const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
  assert.deepEqual(config.assets.run_worker_first, ['/*.html', '/*/', '/editor', '/editor/*', '/api/popular-pages']);
  assert.equal(config.assets.html_handling, 'none');
});

test('admin has noindex and a separate CSP, never HTMLRewriter or ad injection', async () => {
  let fetched;
  const r=await worker.fetch(new Request('https://memo-labo.com/editor/?article=%2Fzpd.php'),{ASSETS:{fetch: async req=>{fetched=req.url;return new Response('<h1>Editor</h1>',{headers:{'content-type':'text/html'}})}}});
  assert.match(fetched,/\/editor\/index.html/);
  assert.equal(r.status,200);
  assert.match(r.headers.get('Content-Security-Policy'),/connect-src 'self' https:\/\/api.github.com/);
  assert.match(r.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
  assert.equal(r.headers.get('X-Robots-Tag'),'noindex, nofollow');
  assert.equal(r.headers.get('Cache-Control'),'no-store');
  assert.equal(await r.text(),'<h1>Editor</h1>');
});
test('admin cannot read paths outside its allowlist', async () => {
  const r=await worker.fetch(new Request('https://memo-labo.com/editor/config.php'),{});
  assert.equal(r.status,404);
});
