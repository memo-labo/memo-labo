// Existing transparent illustrations from /sozai.php; load just one per page.
(() => {
  const img = document.querySelector('.portal-brand-illustration img');
  if (!img) return;
  const candidates = [
  "/images/20211010-5.png",
  "/images/20211010-6.png",
  "/images/20211010-8.png",
  "/images/20211010-9.png",
  "/images/20211010-3.png",
  "/images/20211010-4.png",
  "/images/20211010-7.png",
  "/images/20211011-1.png"
];
  const showNext = () => {
    if (!candidates.length) { img.hidden = true; return; }
    const index = Math.floor(Math.random() * candidates.length);
    img.src = candidates.splice(index, 1)[0];
  };
  img.addEventListener('load', () => { img.hidden = false; });
  img.addEventListener('error', () => { img.hidden = true; showNext(); });
  showNext();
})();
