/*
 * Homepage lab. Three live figures, one per direction of the research programme.
 *   Fig. 1  Takens delay embedding of a noisy Lorenz coordinate, with singular
 *           spectrum analysis (SSA) denoising.
 *   Fig. 2  Feigenbaum universality: bifurcation diagrams and the ratio of
 *           successive period-doubling gaps for three unimodal maps.
 *   Fig. 3  Sparse identification of nonlinear dynamics (SINDy): sequentially
 *           thresholded least squares over a polynomial library.
 * Everything is computed in the browser; nothing is pre-rendered.
 */
(function () {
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

  // =====================================================================
  // Fig. 1 · Takens embedding + SSA denoising
  // =====================================================================
  (function () {
    var fig = document.querySelector('[data-fig="takens"]'); if (!fig) return;
    var cvSig = fig.querySelector('[data-canvas="signal"]'), cvTru = fig.querySelector('[data-canvas="truth"]'), cvEmb = fig.querySelector('[data-canvas="embed"]');
    var inNoise = fig.querySelector('[data-in="noise"]'), inTau = fig.querySelector('[data-in="tau"]'), inDen = fig.querySelector('[data-in="denoise"]');

    // Lorenz system, RK4, dt = 0.01, sampled every 0.02
    var N = 5000, DT = 0.02, X = new Float64Array(N), Y = new Float64Array(N), Z = new Float64Array(N);
    (function () {
      var s = [1, 1, 1], h = 0.01;
      function f(v) { return [10 * (v[1] - v[0]), v[0] * (28 - v[2]) - v[1], v[0] * v[1] - 8 / 3 * v[2]]; }
      function step(v) {
        var k1 = f(v), k2 = f([v[0] + h / 2 * k1[0], v[1] + h / 2 * k1[1], v[2] + h / 2 * k1[2]]);
        var k3 = f([v[0] + h / 2 * k2[0], v[1] + h / 2 * k2[1], v[2] + h / 2 * k2[2]]), k4 = f([v[0] + h * k3[0], v[1] + h * k3[1], v[2] + h * k3[2]]);
        return [0, 1, 2].map(function (i) { return v[i] + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]); });
      }
      for (var i = 0; i < 1500; i++) s = step(s);
      for (var j = 0; j < N; j++) { X[j] = s[0]; Y[j] = s[1]; Z[j] = s[2]; s = step(step(s)); }
    })();
    var mean = 0, sd = 0, zm = 0;
    for (var i = 0; i < N; i++) { mean += X[i]; zm += Z[i]; } mean /= N; zm /= N;
    for (i = 0; i < N; i++) sd += (X[i] - mean) * (X[i] - mean); sd = Math.sqrt(sd / N);
    var G = gaussians(N, 9137);

    // symmetric eigendecomposition (cyclic Jacobi); returns eigenvectors sorted by eigenvalue, descending
    function eigSym(A, n) {
      var a = A.slice(), V = new Float64Array(n * n), p, q, k;
      for (p = 0; p < n; p++) V[p * n + p] = 1;
      for (var sweep = 0; sweep < 40; sweep++) {
        var off = 0;
        for (p = 0; p < n; p++) for (q = p + 1; q < n; q++) off += a[p * n + q] * a[p * n + q];
        if (off < 1e-18) break;
        for (p = 0; p < n; p++) for (q = p + 1; q < n; q++) {
          var apq = a[p * n + q]; if (Math.abs(apq) < 1e-15) continue;
          var th = (a[q * n + q] - a[p * n + p]) / (2 * apq);
          var t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
          for (k = 0; k < n; k++) {
            var akp = a[k * n + p], akq = a[k * n + q];
            a[k * n + p] = c * akp - s * akq; a[k * n + q] = s * akp + c * akq;
          }
          for (k = 0; k < n; k++) {
            var apk = a[p * n + k], aqk = a[q * n + k];
            a[p * n + k] = c * apk - s * aqk; a[q * n + k] = s * apk + c * aqk;
          }
          for (k = 0; k < n; k++) {
            var vkp = V[k * n + p], vkq = V[k * n + q];
            V[k * n + p] = c * vkp - s * vkq; V[k * n + q] = s * vkp + c * vkq;
          }
        }
      }
      var order = []; for (p = 0; p < n; p++) order.push(p);
      order.sort(function (u, v) { return a[v * n + v] - a[u * n + u]; });
      return order.map(function (col) { var vec = new Float64Array(n); for (var r = 0; r < n; r++) vec[r] = V[r * n + col]; return vec; });
    }
    // singular spectrum analysis: window m, keep k components
    function ssa(z, m, k) {
      var n = z.length - m + 1, Cm = new Float64Array(m * m), a, b, t;
      for (a = 0; a < m; a++) for (b = a; b < m; b++) {
        var s = 0; for (t = 0; t < n; t++) s += z[t + a] * z[t + b];
        Cm[a * m + b] = Cm[b * m + a] = s / n;
      }
      var vecs = eigSym(Cm, m).slice(0, k), res = new Float64Array(z.length), cnt = new Float64Array(z.length);
      for (t = 0; t < n; t++) {
        var coef = vecs.map(function (v) { var s2 = 0; for (var j = 0; j < m; j++) s2 += z[t + j] * v[j]; return s2; });
        for (var j2 = 0; j2 < m; j2++) {
          var r = 0; for (var q = 0; q < k; q++) r += coef[q] * vecs[q][j2];
          res[t + j2] += r; cnt[t + j2]++;
        }
      }
      for (t = 0; t < z.length; t++) res[t] /= cnt[t];
      return res;
    }

    var state = { noise: 0.25, tau: 4, denoise: true }, meas, used, errRaw, errDen, cacheKey = '';
    function compute() {
      var key = state.noise + '|' + state.denoise;
      if (key !== cacheKey) {
        cacheKey = key;
        meas = new Float64Array(N);
        for (var j = 0; j < N; j++) meas[j] = (X[j] - mean) / sd + state.noise * G[j];
        used = state.denoise && state.noise > 0 ? ssa(meas, 30, 6) : meas;
        var e1 = 0, e2 = 0;
        for (j = 0; j < N; j++) { var tr = (X[j] - mean) / sd; e1 += (meas[j] - tr) * (meas[j] - tr); e2 += (used[j] - tr) * (used[j] - tr); }
        errRaw = Math.sqrt(e1 / N); errDen = Math.sqrt(e2 / N);
      }
    }

    function drawSignal() {
      var s = surface(cvSig), c = s.ctx, M = 900, start = N - M, pad = 10;
      clear(s);
      var yS = function (v) { return s.h / 2 - v * (s.h / 2 - pad) / 3.2; };
      c.strokeStyle = C.grid; c.lineWidth = 1; c.beginPath(); c.moveTo(0, s.h / 2); c.lineTo(s.w, s.h / 2); c.stroke();
      function line(arr, col, wid, alpha) {
        c.strokeStyle = col; c.lineWidth = wid; c.globalAlpha = alpha; c.beginPath();
        for (var j = 0; j < M; j++) { var x = pad + j / (M - 1) * (s.w - 2 * pad), y = yS(arr[start + j]); if (j) c.lineTo(x, y); else c.moveTo(x, y); }
        c.stroke(); c.globalAlpha = 1;
      }
      line(meas, C.orange, 0.8, state.denoise ? 0.55 : 0.95);
      if (state.denoise && state.noise > 0) line(used, C.white, 1.4, 1);
      label(s, 'time →', s.w - 8, s.h - 8, 'right');
    }

    var angle = 0.25;
    function project(s, A, B, Cc, colour, alpha) {
      // A: horizontal coordinate, (B, Cc) rotated about the horizontal axis
      var c = s.ctx, n = A.length, ca = Math.cos(angle), sa = Math.sin(angle), maxA = 0, maxR = 0, j;
      for (j = 0; j < n; j++) { maxA = Math.max(maxA, Math.abs(A[j])); maxR = Math.max(maxR, Math.hypot(B[j], Cc[j])); }
      var sx = (s.w / 2 - 14) / maxA, sy = (s.h / 2 - 12) / maxR; // axes scaled independently: the copy is only defined up to a change of coordinates
      c.strokeStyle = colour; c.lineWidth = 0.7; c.globalAlpha = alpha; c.beginPath();
      for (j = 0; j < n; j++) {
        var x = s.w / 2 + A[j] * sx, y = s.h / 2 - (B[j] * ca - Cc[j] * sa) * sy;
        if (j) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.stroke(); c.globalAlpha = 1;
    }
    var TA, TB, TC;
    (function () {
      TA = new Float64Array(N); TB = new Float64Array(N); TC = new Float64Array(N);
      for (var j = 0; j < N; j++) { TA[j] = X[j]; TB[j] = Z[j] - zm; TC[j] = Y[j]; }
    })();
    function drawTruth() { var s = surface(cvTru); clear(s); project(s, TA, TB, TC, C.sky, 0.55); }
    var embKey = '', EA, EB, EC;
    function embed() {
      var key = cacheKey + '|' + state.tau;
      if (key === embKey) return;
      embKey = key;
      // delay vectors (s(t), s(t - tau), s(t - 2 tau)), expressed in their own principal axes
      var tau = state.tau, n = N - 2 * tau, U = [new Float64Array(n), new Float64Array(n), new Float64Array(n)], mu = [0, 0, 0], j, a2, b2;
      for (j = 0; j < n; j++) { U[0][j] = used[j + 2 * tau]; U[1][j] = used[j + tau]; U[2][j] = used[j]; }
      for (a2 = 0; a2 < 3; a2++) { for (j = 0; j < n; j++) mu[a2] += U[a2][j]; mu[a2] /= n; for (j = 0; j < n; j++) U[a2][j] -= mu[a2]; }
      var cov = new Float64Array(9);
      for (a2 = 0; a2 < 3; a2++) for (b2 = 0; b2 < 3; b2++) { var sum = 0; for (j = 0; j < n; j++) sum += U[a2][j] * U[b2][j]; cov[a2 * 3 + b2] = sum / n; }
      var pcs = eigSym(cov, 3);
      pcs.forEach(function (v) { if (v[0] + v[1] + v[2] < 0) { v[0] = -v[0]; v[1] = -v[1]; v[2] = -v[2]; } });
      EA = new Float64Array(n); EB = new Float64Array(n); EC = new Float64Array(n);
      for (j = 0; j < n; j++) {
        var p0 = U[0][j], p1 = U[1][j], p2 = U[2][j];
        EA[j] = pcs[0][0] * p0 + pcs[0][1] * p1 + pcs[0][2] * p2;
        EB[j] = pcs[1][0] * p0 + pcs[1][1] * p1 + pcs[1][2] * p2;
        EC[j] = pcs[2][0] * p0 + pcs[2][1] * p1 + pcs[2][2] * p2;
      }
    }
    function drawEmbed() {
      embed();
      var s = surface(cvEmb); clear(s);
      project(s, EA, EB, EC, state.denoise && state.noise > 0 ? C.white : C.orange, 0.5);
    }
    function render() {
      compute(); drawSignal(); drawTruth(); drawEmbed();
      out(fig, 'noise', Math.round(state.noise * 100) + '% of signal');
      out(fig, 'tau', (state.tau * DT).toFixed(2) + ' time units');
      out(fig, 'stat', state.noise === 0 ? 'no noise: error 0%' :
        'error vs hidden signal ' + Math.round(errRaw * 100) + '%' + (state.denoise ? ' → ' + Math.round(errDen * 100) + '%' : ''));
    }
    function rotateOnly() { drawTruth(); drawEmbed(); }

    inNoise.addEventListener('input', function () { state.noise = parseFloat(inNoise.value); render(); });
    inTau.addEventListener('input', function () { state.tau = parseInt(inTau.value, 10); render(); });
    inDen.addEventListener('change', function () { state.denoise = inDen.checked; render(); });
    window.addEventListener('resize', render);
    render();

    if (!reduced) {
      var visible = false, last = 0;
      onVisible(fig, function (v) { visible = v; });
      (function loop(t) {
        requestAnimationFrame(loop);
        if (!visible || t - last < 33) return;
        last = t; angle += 0.012; rotateOnly();
      })(0);
    }
  })();

  // =====================================================================
  // Fig. 2 · Feigenbaum universality
  // =====================================================================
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

  // =====================================================================
  // Fig. 3 · Sparse identification of nonlinear dynamics
  // =====================================================================
  (function () {
    var fig = document.querySelector('[data-fig="sindy"]'); if (!fig) return;
    var cv = fig.querySelector('[data-canvas="phase"]'), libEl = fig.querySelector('[data-out="lib"]');
    var inNoise = fig.querySelector('[data-in="noise"]'), inLam = fig.querySelector('[data-in="lam"]'), buttons = fig.querySelectorAll('[data-sys]');
    var TERMS = ['1', 'x', 'y', 'x²', 'xy', 'y²', 'x³', 'x²y', 'xy²', 'y³'];
    function lib(x, y) { return [1, x, y, x * x, x * y, y * y, x * x * x, x * x * y, x * y * y, y * y * y]; }
    var SYS = {
      lv: { f: function (s) { return [1.0 * s[0] - 0.5 * s[0] * s[1], 0.25 * s[0] * s[1] - 0.75 * s[1]]; }, ics: [[3, 1], [2, 3], [4, 2]], T: 9,
        truth: [[0, 1, 0, 0, -0.5, 0, 0, 0, 0, 0], [0, 0, -0.75, 0, 0.25, 0, 0, 0, 0, 0]] },
      osc: { f: function (s) { return [s[1], -2.0 * s[0] - 0.2 * s[1]]; }, ics: [[2, 0], [0, 1.5], [-1, -1]], T: 9,
        truth: [[0, 0, 1, 0, 0, 0, 0, 0, 0, 0], [0, -2, -0.2, 0, 0, 0, 0, 0, 0, 0]] },
      vdp: { f: function (s) { return [s[1], (1 - s[0] * s[0]) * s[1] - s[0]]; }, ics: [[2, 0], [0.5, 0.5], [-1, 2]], T: 7.5,
        truth: [[0, 0, 1, 0, 0, 0, 0, 0, 0, 0], [0, -1, 1, 0, 0, 0, 0, -1, 0, 0]] }
    };
    function rk4(f, s, h) {
      var k1 = f(s), k2 = f([s[0] + h / 2 * k1[0], s[1] + h / 2 * k1[1]]), k3 = f([s[0] + h / 2 * k2[0], s[1] + h / 2 * k2[1]]), k4 = f([s[0] + h * k3[0], s[1] + h * k3[1]]);
      return [s[0] + h / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]), s[1] + h / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])];
    }
    var SAMPLE = 0.05;
    function trajectory(f, ic, T) {
      var s = ic.slice(), pts = [], steps = Math.round(T / 0.01);
      for (var i = 0; i <= steps; i++) { if (i % 5 === 0) pts.push(s); s = rk4(f, s, 0.01); }
      return pts;
    }
    Object.keys(SYS).forEach(function (k) {
      var S = SYS[k]; S.clean = S.ics.map(function (ic) { return trajectory(S.f, ic, S.T); });
      var all = [].concat.apply([], S.clean), mx = [0, 0], vx = [0, 0];
      all.forEach(function (p) { mx[0] += p[0]; mx[1] += p[1]; }); mx[0] /= all.length; mx[1] /= all.length;
      all.forEach(function (p) { vx[0] += (p[0] - mx[0]) * (p[0] - mx[0]); vx[1] += (p[1] - mx[1]) * (p[1] - mx[1]); });
      S.sd = [Math.sqrt(vx[0] / all.length), Math.sqrt(vx[1] / all.length)];
      S.g = S.clean.map(function (tr, i) { return [gaussians(tr.length, 101 + 7 * i), gaussians(tr.length, 503 + 11 * i)]; });
    });

    // Savitzky-Golay (window 21, cubic) smoothing and derivative weights
    var HW = 10, SG = (function () {
      var rows = [];
      for (var t = -HW; t <= HW; t++) { var u = t * SAMPLE; rows.push([1, u, u * u, u * u * u]); }
      var AtA = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
      rows.forEach(function (r) { for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) AtA[i][j] += r[i] * r[j]; });
      var w0 = [], w1 = [];
      rows.forEach(function (r) { var c = solve(AtA, r); w0.push(c[0]); w1.push(c[1]); });
      return { w0: w0, w1: w1 };
    })();

    var state = { sys: 'lv', noise: 0.05, lam: 0.1 }, data, Xi, fits;
    function discover() {
      var S = SYS[state.sys], Th = [], dX = [[], []];
      data = S.clean.map(function (tr, ti) {
        return tr.map(function (p, j) { return [p[0] + state.noise * S.sd[0] * S.g[ti][0][j], p[1] + state.noise * S.sd[1] * S.g[ti][1][j]]; });
      });
      data.forEach(function (tr) {
        for (var j = HW; j < tr.length - HW; j++) {
          var sx = 0, sy = 0, dx = 0, dy = 0;
          for (var k = -HW; k <= HW; k++) { var p = tr[j + k], w0 = SG.w0[k + HW], w1 = SG.w1[k + HW]; sx += w0 * p[0]; sy += w0 * p[1]; dx += w1 * p[0]; dy += w1 * p[1]; }
          Th.push(lib(sx, sy)); dX[0].push(dx); dX[1].push(dy);
        }
      });
      var P = TERMS.length;
      function lsq(cols, target) {
        var A = cols.map(function () { return cols.map(function () { return 0; }); }), b = cols.map(function () { return 0; });
        for (var r = 0; r < Th.length; r++) {
          var row = Th[r];
          for (var i = 0; i < cols.length; i++) { b[i] += row[cols[i]] * target[r]; for (var j = 0; j < cols.length; j++) A[i][j] += row[cols[i]] * row[cols[j]]; }
        }
        for (var d = 0; d < cols.length; d++) A[d][d] += 1e-9;
        return solve(A, b);
      }
      Xi = [0, 1].map(function (e) {
        var active = []; for (var i = 0; i < P; i++) active.push(i);
        var coef = new Array(P).fill(0), sol = lsq(active, dX[e]);
        active.forEach(function (c, i) { coef[c] = sol[i]; });
        for (var it = 0; it < 10; it++) {
          active = active.filter(function (c) { return Math.abs(coef[c]) >= state.lam; });
          coef = new Array(P).fill(0);
          if (!active.length) break;
          sol = lsq(active, dX[e]); active.forEach(function (c, i) { coef[c] = sol[i]; });
        }
        return coef;
      });
      // roll out the discovered law from each initial condition
      var rhs = function (s) { var L = lib(s[0], s[1]), o = [0, 0]; for (var i = 0; i < P; i++) { o[0] += Xi[0][i] * L[i]; o[1] += Xi[1][i] * L[i]; } return o; };
      fits = S.ics.map(function (ic) {
        var s = ic.slice(), pts = [s], steps = Math.round(S.T / 0.01);
        for (var i = 1; i <= steps; i++) {
          s = rk4(rhs, s, 0.01);
          if (!isFinite(s[0]) || !isFinite(s[1]) || Math.abs(s[0]) > 1e3 || Math.abs(s[1]) > 1e3) break;
          if (i % 5 === 0) pts.push(s);
        }
        return pts;
      });
    }
    function fmt(coef) {
      var parts = [];
      coef.forEach(function (c, i) {
        if (!c) return;
        var mag = Math.abs(c).toFixed(2), term = TERMS[i] === '1' ? '' : ' ' + TERMS[i];
        parts.push((parts.length ? (c < 0 ? '− ' : '+ ') : (c < 0 ? '−' : '')) + mag + term);
      });
      return parts.length ? parts.join(' ') : '0';
    }
    function verdict() {
      var T = SYS[state.sys].truth, missing = 0, spurious = 0, worst = 0;
      for (var e = 0; e < 2; e++) for (var i = 0; i < TERMS.length; i++) {
        var t = T[e][i], c = Xi[e][i];
        if (t && !c) missing++; else if (!t && c) spurious++; else if (t && c) worst = Math.max(worst, Math.abs(c - t) / Math.abs(t));
      }
      if (!missing && !spurious) return worst < 0.05 ? 'law recovered exactly: every term, coefficients within ' + Math.max(1, Math.round(worst * 100)) + '%' : 'right terms, coefficients off by up to ' + Math.round(worst * 100) + '%';
      return 'wrong law: ' + (spurious ? spurious + ' spurious term' + (spurious > 1 ? 's' : '') : '') + (spurious && missing ? ', ' : '') + (missing ? missing + ' missing' : '');
    }
    function drawPhase() {
      var s = surface(cv), c = s.ctx, pad = 14, S = SYS[state.sys];
      clear(s);
      var xs = [], ys = [];
      data.forEach(function (tr) { tr.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); }); });
      S.clean.forEach(function (tr) { tr.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); }); });
      var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      var sc = Math.min((s.w - 2 * pad) / (x1 - x0), (s.h - 2 * pad) / (y1 - y0)), ox = (s.w - (x1 - x0) * sc) / 2, oy = (s.h - (y1 - y0) * sc) / 2;
      var P = function (p) { return [ox + (p[0] - x0) * sc, s.h - oy - (p[1] - y0) * sc]; };
      label(s, 'x →', s.w - 8, s.h - 6, 'right'); label(s, '↑ y', 8, 14, 'left');
      c.fillStyle = C.orange; c.globalAlpha = 0.7;
      data.forEach(function (tr) { tr.forEach(function (p) { var q = P(p); c.fillRect(q[0] - 1.2, q[1] - 1.2, 2.4, 2.4); }); });
      c.globalAlpha = 1; c.strokeStyle = C.white; c.lineWidth = 1.6;
      fits.forEach(function (tr) {
        c.beginPath();
        tr.forEach(function (p, i) { var q = P(p); if (q[0] < -50 || q[0] > s.w + 50 || q[1] < -50 || q[1] > s.h + 50) return; if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); });
        c.stroke();
      });
    }
    function drawLib() {
      var T = SYS[state.sys].truth, html = '';
      ['dx/dt', 'dy/dt'].forEach(function (lhs, e) {
        html += '<div class="lib__row"><span class="lib__lhs">' + lhs + '</span>';
        TERMS.forEach(function (t, i) {
          var c = Xi[e][i], cls = c ? (T[e][i] ? 'chip chip--on' : 'chip chip--spurious') : 'chip';
          html += '<span class="' + cls + '">' + t + (c ? '<small>' + (c < 0 ? '−' : '') + Math.abs(c).toFixed(2) + '</small>' : '') + '</span>';
        });
        html += '</div>';
      });
      libEl.innerHTML = html;
      var found = fig.querySelector('[data-out="found"]'), truth = fig.querySelector('[data-out="truth"]');
      found.innerHTML = '<span>dx/dt = ' + fmt(Xi[0]) + '</span><span>dy/dt = ' + fmt(Xi[1]) + '</span>';
      truth.innerHTML = '<span>dx/dt = ' + fmt(T[0]) + '</span><span>dy/dt = ' + fmt(T[1]) + '</span>';
    }
    function render() {
      discover(); drawPhase(); drawLib();
      out(fig, 'noise', Math.round(state.noise * 100) + '% of signal');
      out(fig, 'lam', state.lam.toFixed(2));
      out(fig, 'stat', verdict());
    }
    Array.prototype.forEach.call(buttons, function (b) {
      b.addEventListener('click', function () {
        state.sys = b.getAttribute('data-sys');
        Array.prototype.forEach.call(buttons, function (o) { o.setAttribute('aria-pressed', String(o === b)); });
        render();
      });
    });
    inNoise.addEventListener('input', function () { state.noise = parseFloat(inNoise.value); render(); });
    inLam.addEventListener('input', function () { state.lam = parseFloat(inLam.value); render(); });
    var pending = false;
    window.addEventListener('resize', function () { if (pending) return; pending = true; setTimeout(function () { pending = false; render(); }, 150); });
    render();
  })();
})();
