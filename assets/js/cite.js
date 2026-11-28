/*
 * Citations: open a BibTeX block when a link to it is followed, and offer a
 * copy button where the clipboard API is available. Without JavaScript the
 * <details> element still works and the BibTeX can be selected by hand.
 */
(function () {
  'use strict';
  if (window.__citeReady) return;  // publication.html loads this once per paper
  window.__citeReady = true;
  function openFromHash() {
    var id = decodeURIComponent(location.hash.slice(1)); if (!id) return;
    var el = document.getElementById(id);
    if (el && el.tagName === 'DETAILS') el.open = true;
  }
  window.addEventListener('hashchange', openFromHash);
  openFromHash();

  if (!navigator.clipboard || !window.isSecureContext) return;
  Array.prototype.forEach.call(document.querySelectorAll('[data-copy]'), function (btn) {
    btn.hidden = false;
    btn.addEventListener('click', function () {
      var code = btn.parentNode.querySelector('code');
      navigator.clipboard.writeText(code.textContent).then(function () {
        btn.textContent = 'Copied';
        setTimeout(function () { btn.textContent = 'Copy'; }, 1600);
      }, function () { btn.textContent = 'Select and copy'; });
    });
  });
})();
