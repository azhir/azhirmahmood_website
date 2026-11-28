/*
 * demo-kit.js: shared helpers for the live figures in assets/js/demos/.
 *
 * Each demo include (_includes/demos/*.html) loads this file and then its own
 * script. Loading it more than once is harmless. A demo script starts with:
 *   var K = window.DemoKit;
 *
 *   K.C            colour palette (matches the CSS variables)
 *   K.reduced      true if the visitor prefers reduced motion
 *   K.rng(seed)    deterministic random numbers in [0, 1)
 *   K.gaussians(n, seed), K.gauss(rng)   normal samples
 *   K.surface(canvas)  sizes a canvas for the screen; returns {ctx, w, h, d}
 *   K.clear(s), K.label(s, text, x, y, align, colour)   drawing shortcuts
 *   K.solve(A, b)  small dense linear solve
 *   K.ramp(stops)  colour lookup table for heatmaps
 *   K.onVisible(el, cb)  runs cb(true/false) as the figure enters or leaves view
 *   K.out(fig, key, text)  writes text into [data-out="key"] inside a figure
 */
window.DemoKit = window.DemoKit || (function () {
  'use strict';

  var C = { bg: '#070D16', axis: '#2A3A4E', grid: '#16222F', text: '#7D8DA0', sky: '#7FB2FF', orange: '#FF8A65', white: '#F3F6FA', green: '#8FD6A8' };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- shared helpers ----------
  function rng(seed) {
    var s = seed % 2147483647; if (s <= 0) s += 2147483646;
    return function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
  }
  function gaussians(n, seed) {
    var r = rng(seed), out = new Float64Array(n);
    for (var i = 0; i < n; i++) { var u = Math.max(r(), 1e-12), v = r(); out[i] = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
    return out;
  }
  function surface(cv) {
    var r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, r.width), h = Math.max(1, r.height);
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    var ctx = cv.getContext('2d'); ctx.setTransform(d, 0, 0, d, 0, 0);
    return { ctx: ctx, w: w, h: h, d: d };
  }
  function clear(s) { s.ctx.fillStyle = C.bg; s.ctx.fillRect(0, 0, s.w, s.h); }
  function label(s, text, x, y, align, colour) {
    var c = s.ctx; c.font = '10px "JetBrains Mono", monospace'; c.fillStyle = colour || C.text; c.textAlign = align || 'left'; c.fillText(text, x, y);
  }
  // solve A x = b (n x n, row-major array of arrays), Gaussian elimination with partial pivoting
  function solve(A, b) {
    var n = b.length, M = A.map(function (row, i) { return row.slice().concat([b[i]]); });
    for (var k = 0; k < n; k++) {
      var p = k; for (var i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
      var t = M[k]; M[k] = M[p]; M[p] = t;
      var piv = M[k][k]; if (Math.abs(piv) < 1e-14) piv = 1e-14;
      for (var r = k + 1; r < n; r++) { var f = M[r][k] / piv; if (!f) continue; for (var c = k; c <= n; c++) M[r][c] -= f * M[k][c]; }
    }
    var x = new Array(n);
    for (var r2 = n - 1; r2 >= 0; r2--) { var s = M[r2][n]; for (var c2 = r2 + 1; c2 < n; c2++) s -= M[r2][c2] * x[c2]; x[r2] = s / (Math.abs(M[r2][r2]) < 1e-14 ? 1e-14 : M[r2][r2]); }
    return x;
  }
  function onVisible(el, cb) {
    if (!('IntersectionObserver' in window)) { cb(true); return; }
    new IntersectionObserver(function (e) { cb(e[0].isIntersecting); }).observe(el);
  }
  function out(fig, key, text) { var el = fig.querySelector('[data-out="' + key + '"]'); if (el && el.textContent !== text) el.textContent = text; }
  function gauss(r) { var u = Math.max(r(), 1e-12), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function onVisible(el, cb) { if (!('IntersectionObserver' in window)) { cb(true); return; } new IntersectionObserver(function (e) { cb(e[0].isIntersecting); }).observe(el); }
  function ramp(stops) {
    var lut = new Uint8ClampedArray(256 * 3);
    for (var i = 0; i < 256; i++) {
      var t = i / 255, k = 0; while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
      var a = stops[k], b = stops[k + 1], u = (t - a[0]) / (b[0] - a[0]);
      for (var q = 0; q < 3; q++) { var ca = parseInt(a[1].substr(1 + 2 * q, 2), 16), cb = parseInt(b[1].substr(1 + 2 * q, 2), 16); lut[3 * i + q] = ca + (cb - ca) * u; }
    }
    return lut;
  }

  return { C: C, reduced: reduced, rng: rng, gaussians: gaussians, gauss: gauss, surface: surface,
           clear: clear, label: label, solve: solve, ramp: ramp, onVisible: onVisible, out: out };
})();
