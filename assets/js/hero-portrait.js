/*
 * Hero figure: a pixel-art self-portrait resolved by quadtree subdivision
 * ("fractal pixels"). Purely decorative.
 *
 * The portrait is sampled onto a W x H pixel grid (data-grid) and, if
 * data-palette > 0, flattened to that many colours with k-means. Playback
 * starts from a single block of the average colour and repeatedly splits the
 * block with the most colour detail (largest squared error from its mean) into
 * four, so faces and edges resolve first and flat areas stay chunky. It ends
 * on the finished pixel art. Summed-area tables give each block's mean and
 * error in constant time; the whole split order is computed once up front.
 */
(function () {
  'use strict';
  var fig = document.getElementById('portrait');
  if (!fig) return;
  var canvas = fig.querySelector('canvas');
  var ctx = canvas.getContext('2d');
  var label = fig.querySelector('[data-portrait-label]');
  var replay = fig.querySelector('[data-portrait-replay]');
  var attr = function (k, d) { var v = fig.getAttribute('data-' + k); return v == null ? d : v; };
  var grid = attr('grid', '96x120').split('x').map(Number), W = grid[0], H = grid[1];
  var K = parseInt(attr('palette', '32'), 10) || 0;
  var DURATION = parseFloat(attr('duration', '4800'));
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var pix, pal = null, palCss = [], sat;            // pixels (RGB 0-255), palette, summed-area tables
  var blocks = [], order = [];                       // all blocks; split sequence (block indices)

  // ---------- image to pixel grid ----------
  function sample(img) {
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var cx = c.getContext('2d');
    cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
    cx.drawImage(img, 0, 0, W, H);
    var d = cx.getImageData(0, 0, W, H).data, n = W * H;
    pix = new Float32Array(3 * n);
    for (var i = 0; i < n; i++) { pix[3 * i] = d[4 * i]; pix[3 * i + 1] = d[4 * i + 1]; pix[3 * i + 2] = d[4 * i + 2]; }
    if (K > 0) quantise();
  }

  function nearest(r, g, b) {
    var best = 0, bd = Infinity;
    for (var j = 0; j < pal.length; j++) {
      var p = pal[j], dr = r - p[0], dg = g - p[1], db = b - p[2], dd = 0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db;
      if (dd < bd) { bd = dd; best = j; }
    }
    return best;
  }

  function quantise() {
    var n = W * H, i, j, q;
    var idx = []; for (i = 0; i < n; i++) idx.push(i);
    idx.sort(function (a, b) { return lum(a) - lum(b); });
    pal = [];
    for (j = 0; j < K; j++) { var s = idx[Math.floor((j + 0.5) / K * n)]; pal.push([pix[3 * s], pix[3 * s + 1], pix[3 * s + 2]]); }
    var assign = new Uint16Array(n);
    for (var it = 0; it < 10; it++) {
      var acc = pal.map(function () { return [0, 0, 0, 0]; });
      for (i = 0; i < n; i++) {
        var b2 = nearest(pix[3 * i], pix[3 * i + 1], pix[3 * i + 2]); assign[i] = b2;
        for (q = 0; q < 3; q++) acc[b2][q] += pix[3 * i + q];
        acc[b2][3]++;
      }
      for (j = 0; j < K; j++) if (acc[j][3]) for (q = 0; q < 3; q++) pal[j][q] = acc[j][q] / acc[j][3];
    }
    for (i = 0; i < n; i++) for (q = 0; q < 3; q++) pix[3 * i + q] = pal[assign[i]][q];
    palCss = pal.map(css);
  }
  function lum(i) { return 0.3 * pix[3 * i] + 0.59 * pix[3 * i + 1] + 0.11 * pix[3 * i + 2]; }
  function css(c) { return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; }

  // ---------- quadtree ----------
  function tables() {
    var S = (W + 1) * (H + 1);
    sat = [new Float64Array(S), new Float64Array(S), new Float64Array(S), new Float64Array(S)];
    for (var y = 0; y < H; y++) {
      var rs = [0, 0, 0, 0];
      for (var x = 0; x < W; x++) {
        var i = y * W + x, r = pix[3 * i], g = pix[3 * i + 1], b = pix[3 * i + 2];
        rs[0] += r; rs[1] += g; rs[2] += b; rs[3] += r * r + g * g + b * b;
        var o = (y + 1) * (W + 1) + (x + 1), up = y * (W + 1) + (x + 1);
        for (var q = 0; q < 4; q++) sat[q][o] = sat[q][up] + rs[q];
      }
    }
  }
  function sum(q, x, y, w, h) {
    var a = y * (W + 1) + x, b = y * (W + 1) + x + w, c = (y + h) * (W + 1) + x, d = (y + h) * (W + 1) + x + w;
    return sat[q][d] - sat[q][b] - sat[q][c] + sat[q][a];
  }
  function makeBlock(x, y, w, h) {
    var n = w * h, r = sum(0, x, y, w, h) / n, g = sum(1, x, y, w, h) / n, b = sum(2, x, y, w, h) / n;
    var err = sum(3, x, y, w, h) - n * (r * r + g * g + b * b);
    var colour = pal ? palCss[nearest(r, g, b)] : css([r, g, b]);
    blocks.push({ x: x, y: y, w: w, h: h, err: err > 1e-6 && n > 1 ? err : 0, col: colour, kids: null });
    return blocks.length - 1;
  }
  function buildOrder() {
    blocks = []; order = [];
    var heap = [makeBlock(0, 0, W, H)];
    var less = function (a, b) { return blocks[a].err > blocks[b].err; };
    var push = function (v) { heap.push(v); var i = heap.length - 1; while (i > 0) { var p = (i - 1) >> 1; if (less(heap[i], heap[p])) { var t = heap[i]; heap[i] = heap[p]; heap[p] = t; i = p; } else break; } };
    var pop = function () {
      var top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last; var i = 0;
        for (;;) { var l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && less(heap[l], heap[m])) m = l; if (r < heap.length && less(heap[r], heap[m])) m = r; if (m === i) break; var t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m; }
      }
      return top;
    };
    while (heap.length) {
      var bi = pop(), bl = blocks[bi];
      if (bl.err <= 0) continue;
      var w1 = Math.ceil(bl.w / 2), h1 = Math.ceil(bl.h / 2), kids = [];
      [[0, 0, w1, h1], [w1, 0, bl.w - w1, h1], [0, h1, w1, bl.h - h1], [w1, h1, bl.w - w1, bl.h - h1]].forEach(function (k) {
        if (k[2] > 0 && k[3] > 0) kids.push(makeBlock(bl.x + k[0], bl.y + k[1], k[2], k[3]));
      });
      blocks[bi].kids = kids; order.push(bi);
      kids.forEach(function (k) { if (blocks[k].err > 0) push(k); });
    }
  }

  // ---------- drawing ----------
  var CW = 0, CH = 0, dpr = 1, leaves, applied = 0;
  function resize() {
    var rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    CW = Math.max(1, Math.round(rect.width * dpr)); CH = Math.max(1, Math.round(rect.height * dpr));
    canvas.width = CW; canvas.height = CH;
  }
  function reset() { leaves = new Set([0]); applied = 0; }
  function applyTo(s) {
    while (applied < s) {
      var bi = order[applied++];
      leaves.delete(bi);
      blocks[bi].kids.forEach(function (k) { leaves.add(k); });
    }
  }
  function draw(gapScale) {
    ctx.fillStyle = '#070D16'; ctx.fillRect(0, 0, CW, CH);
    var paths = {};
    leaves.forEach(function (bi) {
      var b = blocks[bi];
      var x0 = Math.round(b.x * CW / W), x1 = Math.round((b.x + b.w) * CW / W);
      var y0 = Math.round(b.y * CH / H), y1 = Math.round((b.y + b.h) * CH / H);
      var gap = (x1 - x0) > 6 * dpr ? gapScale * dpr : 0;
      (paths[b.col] || (paths[b.col] = new Path2D())).rect(x0 + gap / 2, y0 + gap / 2, Math.max(1, x1 - x0 - gap), Math.max(1, y1 - y0 - gap));
    });
    for (var col in paths) { ctx.fillStyle = col; ctx.fill(paths[col]); }
  }
  function say(t) { if (label && label.textContent !== t) label.textContent = t; }
  function count() { return leaves.size.toLocaleString('en-GB'); }

  // ---------- playback ----------
  var t0 = 0, playing = false, HOLD = 450;
  function ease(u) { var k = 4.2; return (Math.exp(k * u) - 1) / (Math.exp(k) - 1); }
  function frame(now) {
    if (!playing) return;
    if (!t0) t0 = now;
    var t = now - t0 - HOLD;
    var u = Math.max(0, Math.min(1, t / DURATION));
    applyTo(Math.round(order.length * ease(u)));
    draw(u < 0.85 ? 1 : Math.max(0, 1 - (u - 0.85) / 0.15));
    say(u < 1 ? 'Quadtree · ' + count() + ' blocks' : 'Resolved · ' + W + ' × ' + H + ' pixels');
    if (u >= 1) { playing = false; if (replay) replay.hidden = false; return; }
    requestAnimationFrame(frame);
  }
  function start() { reset(); t0 = 0; playing = true; if (replay) replay.hidden = true; requestAnimationFrame(frame); }
  function showFinal() { reset(); applyTo(order.length); draw(0); say('Resolved · ' + W + ' × ' + H + ' pixels'); if (replay) replay.hidden = false; }

  function boot(img) {
    resize(); sample(img); tables(); buildOrder(); reset();
    if (window.PORTRAIT_DEBUG) { applyTo(Math.round(order.length * window.PORTRAIT_DEBUG.at)); draw(window.PORTRAIT_DEBUG.at < 1 ? 1 : 0); say('debug ' + count() + ' blocks, ' + order.length + ' splits'); return; }
    if (replay) replay.addEventListener('click', start);
    window.addEventListener('resize', function () { resize(); if (!playing) draw(0); });
    if (reduced) { showFinal(); return; }
    var started = false, go = function () { if (!started) { started = true; start(); } };
    if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { if (e[0].isIntersecting) go(); }, { threshold: 0.3 }).observe(canvas);
    else go();
  }

  var img = new Image();
  img.onload = function () { boot(img); };
  img.src = canvas.getAttribute('data-src');
})();
