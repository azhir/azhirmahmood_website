/*
 * Chapter list (Industry page): marks the chapter currently being read, so
 * readers always know where they are. The current chapter is the last one whose
 * top has passed the upper third of the screen. Without JavaScript the list
 * still works as plain links. Markup: .chapters__nav links to sections by id.
 */
(function () {
  'use strict';
  var nav = document.querySelector('.chapters__nav');
  if (!nav) return;
  var items = Array.prototype.map.call(nav.querySelectorAll('a[href^="#"]'), function (a) {
    return { link: a, section: document.getElementById(a.getAttribute('href').slice(1)) };
  }).filter(function (item) { return item.section; });
  if (!items.length) return;

  var current = null, pending = false;
  function update() {
    pending = false;
    var line = window.innerHeight / 3, active = items[0];
    items.forEach(function (item) {
      if (item.section.getBoundingClientRect().top <= line) active = item;
    });
    if (active === current) return;
    current = active;
    items.forEach(function (item) {
      if (item === active) item.link.setAttribute('aria-current', 'true');
      else item.link.removeAttribute('aria-current');
    });
  }
  function schedule() {
    if (!pending) { pending = true; window.requestAnimationFrame(update); }
  }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  update();
})();
