// Selected complete illustrations and GIFs from /sozai.php; load one for each visible illustration slot.
(() => {
  const images = document.querySelectorAll('.portal-brand-illustration img, .portal-profile-illustration img');
  if (!images.length) return;
  const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const candidates = [
    "/images/20211010-5.png",
    "/images/20211010-6.png",
    "/images/20211010-8.png",
    "/images/20211010-9.png",
    "/images/20211011-1.png",
    "/images/cri.png",
    "/images/cri2.png",
    "/images/hello.png",
    "/images/hello2.png",
    "/images/suya.png",
    "/images/jyosi1.png",
    "/images/jyosi2.png",
    "/material/metabo.png",
    "/material/metabo1.png",
    "/material/metabo2.png",
    "/images/osouji.png",
    "/images/jyosei1.png",
    "/material/keibi.png",
    "/material/nogineko.png",
    "/material/taiko.png",
    "/images/20211011-2.png",
    "/images/20211012-1.png",
    "/images/20211009-5.png",
    "/material/d3.gif",
    "/material/nandemo1.gif",
    "/material/clamp.png",
    "/material/pas.png",
    "/material/kendenki.svg"
  ].filter(src => !reduceMotion || !src.endsWith('.gif'));
  const assigned = new Set();
  for (const img of images) {
    const remaining = candidates.slice();
    const showNext = () => {
      if (!remaining.length) { img.hidden = true; return; }
      const unused = remaining.filter(src => !assigned.has(src));
      const pool = unused.length ? unused : remaining;
      const src = pool[Math.floor(Math.random() * pool.length)];
      remaining.splice(remaining.indexOf(src), 1);
      assigned.add(src);
      img.src = src;
    };
    img.addEventListener('load', () => { img.hidden = false; });
    img.addEventListener('error', () => { img.hidden = true; showNext(); });
    showNext();
  }
})();
