import { recordPageView, servePopularPages } from "./popular-pages.js";

const LEGACY_REDIRECTS = new Map([
  ["/pas_himo2.php", "/pas_himo.php"],
  ["/pas_himo2.html", "/pas_himo.php"],
  ["/3e_s.php", "/3e.php"],
  ["/3e_s.html", "/3e.php"],
  ["/dgr_jiko.php", "/dgr_syun.php"],
  ["/dgr_jiko.html", "/dgr_syun.php"],
  ["/lbs_b.php", "/lbs.php"],
  ["/lbs_b.html", "/lbs.php"],
  ["/ocr_gimon2.php", "/ocr_gimon.php"],
  ["/ocr3.php", "/ocr_gimon.php"],
  ["/ocr_shiken2.php", "/ocr_gimon.php"],
  ["/ocr_shiken.php", "/ocr.php"],
  ["/j2.php", "/ocr_gimon.php"],
  ["/uvr-ocr.php", "/ocr_v.php"],
  ["/dgr2.php", "/dgr.php"],
  ["/vt-tr.php", "/dgr.php"],
  ["/qa9.php", "/koutei.php"],
]);

const J_COLLISIONS = {"bou":"j-bou","denki-1":"j-denki-1","denki-2":"j-denki-2","kanki":"j-kanki","remote":"j-remote","timer":"j-timer","z1":"j-z1"};

const B_COLLISIONS = {"air":"b-air","dokuritu":"b-dokuritu","gaishi":"b-gaishi","pomp":"b-pomp","suidou":"b-suidou","wh":"b-wh"};

const LOGO_STYLE = `<style>
header .site-logo {
  position: relative;
  display: inline-block;
  margin: 0;
  padding: 5px 18px 14px 18px;
  background: transparent;
  border: none;
  box-shadow: none;
  color: #263238;
  font-size: 40px;
  font-weight: 800;
  line-height: 1.3;
  letter-spacing: 0.08em;
  text-align: center;
}
header .site-logo::after {
  content: "";
  display: block;
  width: 100%;
  height: 4px;
  margin: 10px auto 0 auto;
  background: linear-gradient(90deg,#1565c0 0%,#1976d2 45%,#26c6da 100%);
  border-radius: 4px;
}
header .site-logo a,
header .site-logo a:link,
header .site-logo a:visited,
header .site-logo a:hover,
header .site-logo a:active {
  color: #263238 !important;
  text-decoration: none !important;
}
@media (max-width: 767px) {
  header .site-logo {
    font-size: 30px;
    padding: 4px 12px 11px 12px;
    letter-spacing: 0.07em;
  }
  header .site-logo::after {
    height: 3px;
    margin-top: 8px;
  }
}
</style>`;

async function serveHtml(response, request) {
  if (!response.ok) return response;
  const type = response.headers.get("content-type") || "";
  if (!type.includes("text/html")) return response;
  const publicUrl = new URL(request.url);
  // Generated HTML files and section directories are aliases of legacy URLs.
  // Read their declared canonical so standalone HTML files remain untouched.
  if (/\.html$/i.test(publicUrl.pathname) ||
      (publicUrl.pathname !== "/" && publicUrl.pathname.endsWith("/"))) {
    const markup = await response.clone().text();
    const match = markup.match(/<link rel="canonical" href="([^"]+)">/i);
    if (match) {
      const canonical = new URL(match[1]);
      if (canonical.origin === "https://memo-labo.com" &&
          canonical.pathname !== publicUrl.pathname) {
        publicUrl.pathname = canonical.pathname;
        return Response.redirect(publicUrl.toString(), 301);
      }
    }
  }
  // The error template must never become a soft 404 in search results.
  if (publicUrl.pathname === "/404.php" || publicUrl.pathname === "/404.html") {
    response = new Response(response.body, { status: 404, headers: response.headers });
  }
  return new HTMLRewriter()
    .on("head", { element(element) { element.append(LOGO_STYLE, { html: true }); } })
    .transform(response);
}

// Management pages have no advertising, analytics or third-party scripts.
const EDITOR_HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' https://api.github.com; frame-src 'self' about:; frame-ancestors 'none'; base-uri 'self'; form-action 'none'; object-src 'none'",
  'X-Robots-Tag': 'noindex, nofollow',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
};

async function serveEditor(request, env, url) {
  if (!['GET','HEAD'].includes(request.method)) return new Response('Method not allowed', {status:405, headers:EDITOR_HEADERS});
  if (url.pathname === '/editor' || url.pathname === '/editor/index.html') {
    url.pathname='/editor/';
    return Response.redirect(url.toString(),301);
  }
  if (url.pathname === '/editor/') url.pathname='/editor/index.html';
  else if (!/^\/editor\/(?:editor\.(?:js|css)|ads\.(?:html|js|css)|admin-mode\.js|manifest\.json|articles\/[A-Za-z0-9_-]+\.json)$/.test(url.pathname))
    return new Response('Not found',{status:404,headers:EDITOR_HEADERS});
  const asset=await env.ASSETS.fetch(new Request(url.toString(),request));
  const headers=new Headers(asset.headers);
  for(const [key,value] of Object.entries(EDITOR_HEADERS)) headers.set(key,value);
  if (url.pathname === '/editor/ads.html') {
    headers.set('Content-Security-Policy', EDITOR_HEADERS['Content-Security-Policy'].replace("img-src 'self' blob: data:", "img-src 'self' blob: data: https://m.media-amazon.com https://images-na.ssl-images-amazon.com https://images-fe.ssl-images-amazon.com https://images-eu.ssl-images-amazon.com https://images.amazon.com https://images.amazon.co.jp"));
  }
  return new Response(asset.body,{status:asset.status,headers});
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Keep one canonical public origin for SEO.
    if (url.hostname === "www.memo-labo.com" || url.protocol !== "https:") {
      url.protocol = "https:";
      url.hostname = "memo-labo.com";
      return Response.redirect(url.toString(), 301);
    }

    const path = url.pathname;
    if (path === "/api/popular-pages") return servePopularPages(request, env);
    if (path === "/editor" || path.startsWith("/editor/")) return serveEditor(request, env, url);
    if (path === "/b/" || path === "/b/index.php" || path === "/b/index.html") {
      url.pathname = "/";
      return Response.redirect(url.toString(), 301);
    }
    const oldB = path.match(/^\/b\/([^/]+)\.php$/i);
    if (oldB) {
      url.pathname = "/" + (B_COLLISIONS[oldB[1]] || oldB[1]) + ".php";
      return Response.redirect(url.toString(), 301);
    }
    if (path.startsWith("/b/images/")) {
      url.pathname = "/images/building-maintenance/" + path.slice("/b/images/".length);
      return Response.redirect(url.toString(), 301);
    }
    if (/^\/b\/(?:gas[12]|mizumore[12])\.jpg$/i.test(path)) {
      url.pathname = "/images/building-maintenance/" + path.slice("/b/".length);
      return Response.redirect(url.toString(), 301);
    }
    if (path === "/j/" || path === "/j/index.php" || path === "/j/index.html") {
      url.pathname = "/";
      return Response.redirect(url.toString(), 301);
    }
    const oldJ = path.match(/^\/j\/([^/]+)\.php$/i);
    if (oldJ) {
      url.pathname = "/" + (J_COLLISIONS[oldJ[1]] || oldJ[1]) + ".php";
      return Response.redirect(url.toString(), 301);
    }
    if (path.startsWith("/j/images/")) {
      url.pathname = "/images/electric-work/" + path.slice("/j/images/".length);
      return Response.redirect(url.toString(), 301);
    }
    if (path.startsWith("/j/icon/")) {
      const name = path.slice("/j/icon/".length);
      const slug = name.replace(/\.jpg$/i, "");
      url.pathname = "/icon/" + (J_COLLISIONS[slug] || slug) + name.slice(slug.length);
      return Response.redirect(url.toString(), 301);
    }

    // The home page and legacy search endpoint each have one public URL.
    if (path === "/index.php" || path === "/search.php") {
      url.pathname = path === "/index.php" ? "/" : "/search";
      return Response.redirect(url.toString(), 301);
    }

    // Match the URL corrections used by the original Apache site.
    const doubledExtension = path.match(/^(.+)\.php\.php\/?$/i);
    if (doubledExtension) {
      url.pathname = doubledExtension[1] + ".php";
      return Response.redirect(url.toString(), 301);
    }

    // Preserve the redirects that already exist on the Lolipop site.
    const legacyTarget = LEGACY_REDIRECTS.get(path);
    if (legacyTarget) {
      url.pathname = legacyTarget;
      return Response.redirect(url.toString(), 301);
    }

    // Remove historical PATH_INFO after the first .php component.
    const pathInfo = path.match(/^(.*?\.php)\/(.*)$/i);
    if (pathInfo) {
      // /v0.php/zpd.php points at zpd.php; /st.php/index.php stays st.php.
      const nestedArticle = pathInfo[2].match(/^([^/]+\.php)\/?$/i);
      url.pathname = nestedArticle && nestedArticle[1].toLowerCase() !== "index.php"
        ? "/" + nestedArticle[1]
        : pathInfo[1];
      return Response.redirect(url.toString(), 301);
    }

    // The static build creates index.html files, while html_handling is "none".
    if (path.endsWith("/")) {
      url.pathname = path + "index.html";
      return serveHtml(await env.ASSETS.fetch(new Request(url.toString(), request)), request);
    }

    // Static replacement for the old PHP search endpoint.
    if (path === "/search") {
      url.pathname = "/search.html";
      return serveHtml(await env.ASSETS.fetch(new Request(url.toString(), request)), request);
    }

    // Keep the visible/public .php URL, but serve the generated .html asset.
    if (/\.php$/i.test(path)) {
      url.pathname = path.replace(/\.php$/i, ".html");
      const response = await serveHtml(await env.ASSETS.fetch(new Request(url.toString(), request)), request);
      recordPageView(request, response, env, ctx);
      return response;
    }

    return serveHtml(await env.ASSETS.fetch(request), request);
  }
};
