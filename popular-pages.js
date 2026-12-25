const WINDOW_MINUTES = 24 * 60;
const ARTICLE_PATH = /^\/[A-Za-z0-9_-]+\.php$/;
const NON_ARTICLES = new Set(["/404.php", "/index.php", "/search.php", "/config.php", "/header.php", "/footer.php"]);

export function isArticle(path) {
  return ARTICLE_PATH.test(path) && !NON_ARTICLES.has(path.toLowerCase());
}

export function eligibleView(request, response) {
  const path = new URL(request.url).pathname;
  const h = request.headers;
  return isArticle(path) && request.method === "GET" && response.status === 200 &&
    (response.headers.get("content-type") || "").includes("text/html") &&
    h.get("sec-fetch-dest") === "document" &&
    !/prefetch|prerender/i.test((h.get("purpose") || "") + " " + (h.get("sec-purpose") || "")) &&
    !/bot|crawler|spider|headless|preview|slurp|facebookexternalhit/i.test(h.get("user-agent") || "") &&
    !request.cf?.botManagement?.verifiedBot;
}
function stub(env) {
  return env.POPULAR_PAGES.getByName("site");
}

// Failure to collect a view must not delay or prevent the article response.
export function recordPageView(request, response, env, ctx) {
  if (!env.POPULAR_PAGES || !ctx?.waitUntil || !eligibleView(request, response)) return;
  const path = new URL(request.url).pathname;
  ctx.waitUntil((async () => {
    try {
      await stub(env).fetch("https://ranking.internal/view", {method:"POST", body:path});
    } catch { /* optional ranking, fail open */ }
  })());
}

export class PopularPageStore {
  constructor(sql) {
    this.sql = sql;
    this.prunedMinute = -1;
    sql.exec("CREATE TABLE IF NOT EXISTS views (minute INTEGER NOT NULL, path TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (minute, path))");
  }
  prune(minute) {
    if (this.prunedMinute === minute) return;
    this.sql.exec("DELETE FROM views WHERE minute < ?", minute - WINDOW_MINUTES + 1);
    this.prunedMinute = minute;
  }
  record(path, now = Date.now()) {
    if (!isArticle(path)) return false;
    const minute = Math.floor(now / 60000);
    this.prune(minute);
    this.sql.exec("INSERT INTO views (minute,path,count) VALUES (?,?,1) ON CONFLICT(minute,path) DO UPDATE SET count=count+1", minute, path);
    return true;
  }
  top(now = Date.now()) {
    const minute = Math.floor(now / 60000);
    this.prune(minute);
    return [...this.sql.exec("SELECT path, SUM(count) AS views FROM views WHERE minute BETWEEN ? AND ? GROUP BY path ORDER BY views DESC,path ASC LIMIT 40", minute - WINDOW_MINUTES + 1, minute)];
  }
}
const headers = {"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex"};
export async function servePopularPages(request, env) {
  if (request.method !== "GET") return new Response("Method not allowed", {status:405, headers:{...headers,Allow:"GET"}});
  if (!env.POPULAR_PAGES) return Response.json({error:"unavailable"},{status:503,headers});
  try {
    const [counts, titles] = await Promise.all([
      stub(env).fetch("https://ranking.internal/top"),
      env.ASSETS.fetch(new Request(new URL("/popular-index.json", request.url)))
    ]);
    if (!counts.ok || !titles.ok) throw new Error("ranking data unavailable");
    const result = await counts.json();
    const index = await titles.json();
    const items = result.items.filter(row => isArticle(row.path) && Object.hasOwn(index,row.path) && Number.isSafeInteger(row.views) && row.views > 0)
      .slice(0,10).map(row => ({path:row.path,title:index[row.path],views:row.views}));
    return Response.json({windowMinutes:WINDOW_MINUTES, updatedAt:result.updatedAt, items},
      {headers:{...headers,"Cache-Control":"public, max-age=30"}});
  } catch {
    return Response.json({error:"unavailable"},{status:503,headers});
  }
}
