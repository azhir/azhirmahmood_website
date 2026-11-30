/*
 * Play-in-place videos (_includes/video.html). Each still image is a link to the
 * video; with JavaScript, pressing it swaps in YouTube's privacy-enhanced player
 * (youtube-nocookie.com) and starts playback, so the visitor stays on the page.
 * Nothing from YouTube loads until that click. Safe to load more than once.
 */
(function () {
  'use strict';
  if (window.__videoReady) return;
  window.__videoReady = true;
  Array.prototype.forEach.call(document.querySelectorAll('a[data-youtube]'), function (link) {
    link.addEventListener('click', function (e) {
      e.preventDefault();
      var frame = document.createElement('iframe');
      frame.className = 'video__frame';
      frame.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(link.getAttribute('data-youtube')) + '?autoplay=1&rel=0';
      frame.title = link.getAttribute('data-title') || 'Video';
      frame.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
      frame.setAttribute('allowfullscreen', '');
      frame.style.aspectRatio = link.style.aspectRatio;
      link.parentNode.replaceChild(frame, link);
      frame.focus();
    });
  });
})();
