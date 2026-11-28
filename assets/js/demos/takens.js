/*
 * Takens delay embedding of a noisy Lorenz coordinate, with singular spectrum
 * analysis (SSA) denoising. Markup: _includes/demos/takens.html
 */
(function () {
  'use strict';
  var K = window.DemoKit;
  var C = K.C, reduced = K.reduced, rng = K.rng, gaussians = K.gaussians, gauss = K.gauss,
      surface = K.surface, clear = K.clear, label = K.label, solve = K.solve, ramp = K.ramp,
      onVisible = K.onVisible, out = K.out;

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
})();
