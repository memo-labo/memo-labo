// Remove only failed image elements from individual article pages.
// Existing external links, captions and successfully loaded images are preserved.
(() => {
 const inArticle = img => img instanceof HTMLImageElement && img.closest('.portal-article .article-portal-layout > main') && !img.closest('.nb-amazon-ad');
 function removeFailed(img) {
  if (!inArticle(img) || !img.isConnected) return;
  const item = img.closest('picture') || img;
  const link = item.closest('a');
  item.remove();
  // Unwrap an image-only link, but preserve links with other content or anchor IDs.
  if (link && !link.id && !link.name && !link.textContent.trim() && !link.querySelector('img,svg,video,canvas,button,input')) link.replaceWith(...link.childNodes);
 }
 document.addEventListener('error', event => {
  if (!inArticle(event.target)) return;
  if (document.readyState !== 'loading') removeFailed(event.target);
 }, true);
 function removeAlreadyFailed() {
  document.querySelectorAll('.portal-article .article-portal-layout > main img').forEach(img => {
   if (img.complete && img.naturalWidth === 0 && (img.currentSrc || img.getAttribute('src'))) removeFailed(img);
  });
 }
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', removeAlreadyFailed, {once:true});
 else removeAlreadyFailed();
})();
