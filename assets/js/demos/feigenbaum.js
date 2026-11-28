/*
 * Feigenbaum universality: bifurcation diagrams and the ratio of successive
 * period-doubling gaps for the logistic, sine and Ricker maps.
 * Markup: _includes/demos/feigenbaum.html
 */
(function () {
  'use strict';
  var K = window.DemoKit;
  var C = K.C, reduced = K.reduced, rng = K.rng, gaussians = K.gaussians, gauss = K.gauss,
      surface = K.surface, clear = K.clear, label = K.label, solve = K.solve, ramp = K.ramp,
      onVisible = K.onVisible, out = K.out;

  (function () {
    var fig = document.querySelector('[data-fig="feigenbaum"]'); if (!fig) return;
    var cvBif = fig.querySelector('[data-canvas="bif"]'), cvDel = fig.querySelector('[data-canvas="delta"]');
    var inZoom = fig.querySelector('[data-in="zoom"]'), buttons = fig.querySelectorAll('[data-map]');
    var DELTA = 4.669201609, ALPHA = 2.502907875;
    var MAPS = {
      logistic: { f: function (r, x) { return r * x * (1 - x); }, xc: function () { return 0.5; }, R0: 2, g1: 3.2, r: [2.9, 4.0], x: [0, 1], colour: C.sky, name: 'logistic' },
      sine: { f: function (r, x) { return r * Math.sin(Math.PI * x); }, xc: function () { return 0.5; }, R0: 0.5, g1: 0.78, r: [0.72, 1.0], x: [0, 1], colour: C.orange, name: 'sine' },
      ricker: { f: function (r, x) { return x * Math.exp(r * (1 - x)); }, xc: function (r) { return 1 / r; }, R0: 1, g1: 2.5, r: [1.9, 3.3], x: [0, 2.6], colour: C.green, name: 'Ricker' }
    };
    var NMAX = 11;

    // superstable parameters R_n: the critical point lies on a 2^n-cycle
    function superstable(m) {
      function g(r, n) { var x = m.xc(r); for (var i = 0, p = 1 << n; i < p; i++) x = m.f(r, x); return x - m.xc(r); }
      function newton(r, n) {
        for (var it = 0; it < 60; it++) {
          var h = 1e-9, d = (g(r + h, n) - g(r - h, n)) / (2 * h); if (!d) break;
          var step = g(r, n) / d; r -= step; if (Math.abs(step) < 1e-14) break;
        }
        return r;
      }
      var R = [m.R0, newton(m.g1, 1)];
      for (var n = 2; n <= NMAX; n++) R.push(newton(R[n - 1] + (R[n - 1] - R[n - 2]) / DELTA, n));
      var d = []; for (var k = 1; k < R.length - 1; k++) d.push((R[k] - R[k - 1]) / (R[k + 1] - R[k]));
      return { R: R, d: d, rinf: R[R.length - 1] };
    }
    Object.keys(MAPS).forEach(function (k) { var s = superstable(MAPS[k]); MAPS[k].R = s.R; MAPS[k].d = s.d; MAPS[k].rinf = s.rinf; });

    var state = { map: 'logistic', zoom: 0 };
    function windowFor(m, z) {
      if (z === 0) return { r: m.r.slice(), x: m.x.slice() };
      var left = m.rinf - (m.rinf - m.r[0]) / Math.pow(DELTA, z), right = m.rinf + (m.r[1] - m.rinf) / Math.pow(DELTA, z);
      var xc = m.xc(m.rinf), half = (m.x[1] - m.x[0]) / 2 / Math.pow(ALPHA, z);
      return { r: [left, right], x: [xc - half, xc + half] };
    }
    function drawBif() {
      var s = surface(cvBif), m = MAPS[state.map], win = windowFor(m, state.zoom);
      var W = Math.round(s.w * s.d), H = Math.round(s.h * s.d), padL = 6 * s.d, padB = 18 * s.d;
      var img = s.ctx.createImageData(W, H), hits = new Uint16Array(W * H), dataH = H - padB, cols = W - padL;
      var transient = 400 + 300 * state.zoom, keep = 260, maxHit = 1;
      for (var c = 0; c < cols; c++) {
        var r = win.r[0] + (c + 0.5) / cols * (win.r[1] - win.r[0]), x = m.xc(r) * 0.9 + 0.01;
        for (var i = 0; i < transient; i++) x = m.f(r, x);
        for (i = 0; i < keep; i++) {
          x = m.f(r, x);
          var yy = Math.round((1 - (x - win.x[0]) / (win.x[1] - win.x[0])) * (dataH - 1));
          if (yy >= 0 && yy < dataH) { var idx = yy * W + Math.round(padL + c); var hv = ++hits[idx]; if (hv > maxHit) maxHit = hv; }
        }
      }
      var col = m.colour, rr = parseInt(col.slice(1, 3), 16), gg = parseInt(col.slice(3, 5), 16), bb = parseInt(col.slice(5, 7), 16);
      for (var p = 0; p < W * H; p++) {
        var o = 4 * p, h = hits[p];
        if (!h) { img.data[o] = 7; img.data[o + 1] = 13; img.data[o + 2] = 22; img.data[o + 3] = 255; continue; }
        var a = Math.min(1, 0.35 + 0.65 * Math.log(1 + h) / Math.log(1 + Math.min(maxHit, 40)));
        img.data[o] = 7 + (rr - 7) * a; img.data[o + 1] = 13 + (gg - 13) * a; img.data[o + 2] = 22 + (bb - 22) * a; img.data[o + 3] = 255;
      }
      s.ctx.setTransform(1, 0, 0, 1, 0, 0); s.ctx.putImageData(img, 0, 0); s.ctx.setTransform(s.d, 0, 0, s.d, 0, 0);
      // mark the doubling points visible in this window
      var c2 = s.ctx, shown = 0;
      for (var n = 1; n < m.R.length; n++) {
        var R = m.R[n]; if (R < win.r[0] || R > win.r[1]) continue;
        var px = 6 + (R - win.r[0]) / (win.r[1] - win.r[0]) * (s.w - 6);
        if (shown && px - shown < 22) continue;
        c2.strokeStyle = C.axis; c2.setLineDash([2, 3]); c2.beginPath(); c2.moveTo(px, 0); c2.lineTo(px, s.h - 18); c2.stroke(); c2.setLineDash([]);
        label(s, 'R' + String(n).split('').map(function (ch) { return String.fromCharCode(0x2080 + Number(ch)); }).join(''), px, s.h - 5, 'center'); shown = px;
      }
      label(s, 'parameter →', s.w - 6, s.h - 5, 'right');
    }
    function drawDelta() {
      var s = surface(cvDel), c = s.ctx, padL = 34, padB = 20, padT = 10, padR = 8;
      clear(s);
      var lo = 3.6, hi = 4.9, n0 = 1, n1 = MAPS.logistic.d.length;
      var X = function (n) { return padL + (n - n0) / (n1 - n0) * (s.w - padL - padR); };
      var Y = function (v) { return padT + (1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (s.h - padT - padB); };
      c.strokeStyle = C.axis; c.lineWidth = 1; c.beginPath(); c.moveTo(padL, padT); c.lineTo(padL, s.h - padB); c.lineTo(s.w - padR, s.h - padB); c.stroke();
      c.strokeStyle = C.white; c.globalAlpha = 0.5; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(padL, Y(DELTA)); c.lineTo(s.w - padR, Y(DELTA)); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
      label(s, '4.6692…', s.w - padR, Y(DELTA) - 6, 'right', C.white);
      [4.0, 4.5].forEach(function (v) { label(s, v.toFixed(1), padL - 6, Y(v) + 3, 'right'); });
      for (var n = 2; n <= n1; n += 2) label(s, String(n), X(n), s.h - 6, 'center');
      label(s, 'n', padL - 6, s.h - 6, 'right');
      ['ricker', 'sine', 'logistic'].forEach(function (k) {
        var m = MAPS[k], on = k === state.map;
        c.strokeStyle = m.colour; c.fillStyle = m.colour; c.lineWidth = on ? 2 : 1.2; c.globalAlpha = on ? 1 : 0.55;
        c.beginPath(); m.d.forEach(function (v, i) { var x = X(i + 1), y = Y(v); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.stroke();
        m.d.forEach(function (v, i) { c.beginPath(); c.arc(X(i + 1), Y(v), on ? 2.6 : 1.8, 0, 6.2832); c.fill(); });
        c.globalAlpha = 1;
      });
    }
    function render() {
      drawBif(); drawDelta();
      var m = MAPS[state.map];
      out(fig, 'zoom', ['off', '×δ ≈ 4.7', '×δ² ≈ 22', '×δ³ ≈ 102'][state.zoom]);
      out(fig, 'stat', 'δ (n = ' + m.d.length + '): logistic ' + MAPS.logistic.d[MAPS.logistic.d.length - 1].toFixed(4) + ' · sine ' + MAPS.sine.d[MAPS.sine.d.length - 1].toFixed(4) + ' · Ricker ' + MAPS.ricker.d[MAPS.ricker.d.length - 1].toFixed(4));
    }
    Array.prototype.forEach.call(buttons, function (b) {
      b.addEventListener('click', function () {
        state.map = b.getAttribute('data-map');
        Array.prototype.forEach.call(buttons, function (o) { o.setAttribute('aria-pressed', String(o === b)); });
        render();
      });
    });
    inZoom.addEventListener('input', function () { state.zoom = parseInt(inZoom.value, 10); render(); });
    var pending = false;
    window.addEventListener('resize', function () { if (pending) return; pending = true; setTimeout(function () { pending = false; render(); }, 150); });
    render();
  })();
})();
