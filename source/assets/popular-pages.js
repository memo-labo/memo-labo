(() => {
  const list = document.getElementById("popular-list");
  const status = document.getElementById("popular-status");
  if (!list || !status) return;
  let busy = false, loaded = false;
  async function refresh() {
    if (busy || document.hidden) return;
    busy = true;
    try {
      const response = await fetch("/api/popular-pages");
      if (!response.ok) throw new Error("ranking unavailable");
      const data = await response.json();
      if (!Array.isArray(data.items)) throw new Error("invalid ranking");
      const rows = data.items.slice(0,10).filter(row => /^\/[A-Za-z0-9_-]+\.php$/.test(row.path) && typeof row.title === "string" && Number.isSafeInteger(row.views) && row.views > 0);
      const fragment = document.createDocumentFragment();
      rows.forEach((row, i) => {
        const li = document.createElement("li");
        const rank = document.createElement("span");
        rank.className = "popular-rank";
        rank.textContent = String(i+1);
        rank.setAttribute("aria-hidden","true");
        const link = document.createElement("a");
        link.href = row.path; link.textContent = row.title;
        const count = document.createElement("span");
        count.className = "popular-count";
        count.textContent = row.views.toLocaleString("ja-JP") + " PV";
        li.append(rank,link,count); fragment.append(li);
      });
      list.replaceChildren(fragment); list.hidden = rows.length === 0;
      loaded = true;
      const timestamp = new Date(data.updatedAt).toLocaleTimeString("ja-JP",{timeZone:"Asia/Tokyo",hour:"2-digit",minute:"2-digit"});
      status.textContent = rows.length ? "最終更新 " + timestamp + "（日本時間）" : "集計中です。閲覧があると表示されます。";
    } catch {
      status.textContent = loaded && !list.hidden ? "更新できませんでした。直前のランキングを表示しています。" : "ランキングを取得できませんでした。しばらくしてから再度ご確認ください。";
    } finally { busy = false; }
  }
  refresh();
  setInterval(refresh,60000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden) refresh();});
})();
