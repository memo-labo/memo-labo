// Selected complete illustrations and GIFs from /sozai.php; load just one per page.
(() => {
  const img = document.querySelector('.portal-brand-illustration img');
  if (!img) return;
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
  const showNext = () => {
    if (!candidates.length) { img.hidden = true; return; }
    const index = Math.floor(Math.random() * candidates.length);
    img.src = candidates.splice(index, 1)[0];
  };
  img.addEventListener('load', () => { img.hidden = false; });
  img.addEventListener('error', () => { img.hidden = true; showNext(); });
  showNext();
})();
