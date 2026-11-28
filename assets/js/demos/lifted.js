/*
 * Illustration for the lifted-training chapter: the method of auxiliary
 * coordinates untangling two interleaved classes through three 2-D layers;
 * springs show the penalties. Markup: _includes/demos/lifted.html
 */
(function () {
  'use strict';
  var K = window.DemoKit;
  var C = K.C, reduced = K.reduced, rng = K.rng, gaussians = K.gaussians, gauss = K.gauss,
      surface = K.surface, clear = K.clear, label = K.label, solve = K.solve, ramp = K.ramp,
      onVisible = K.onVisible, out = K.out;

  (function () {
    var fig = document.querySelector('[data-pub="lifted"]'); if (!fig) return;
    var cvs = [0, 1, 2, 3].map(function (k) { return fig.querySelector('[data-canvas="l' + k + '"]'); });
    var btnPlay = fig.querySelector('[data-act="play"]'), btnReset = fig.querySelector('[data-act="reset"]');
    var N = 120, LAYERS = 3, RHO = 1.0, LR = 0.05, ZLR = 0.1, ITERS = 3000;
    var SEEDS = window.LIFT_SEEDS || [13, 9, 17], seedIdx = 0;
    var X, Y, W, B, w, c, Z, it;
    var tanh = Math.tanh;

    function layer(l, p) { var Wl = W[l], b = B[l]; return [tanh(Wl[0][0] * p[0] + Wl[0][1] * p[1] + b[0]), tanh(Wl[1][0] * p[0] + Wl[1][1] * p[1] + b[1])]; }
    function inputOf(l) { return l === 0 ? X : Z[l - 1]; }
    function setup(seed) {
      var r = rng(seed), k, l; X = []; Y = [];
      for (k = 0; k < N; k++) {
        var half = k < N / 2, th = (half ? k : k - N / 2) / (N / 2 - 1) * Math.PI;
        var px = half ? Math.cos(th) : 1 - Math.cos(th), py = half ? Math.sin(th) : 0.5 - Math.sin(th);
        X.push([px + 0.08 * gauss(r), py + 0.08 * gauss(r)]); Y.push(half ? 1 : -1);
      }
      var m = [0, 0], v = [0, 0];
      X.forEach(function (p) { m[0] += p[0]; m[1] += p[1]; }); m[0] /= N; m[1] /= N;
      X.forEach(function (p) { v[0] += (p[0] - m[0]) * (p[0] - m[0]); v[1] += (p[1] - m[1]) * (p[1] - m[1]); });
      v = [Math.sqrt(v[0] / N), Math.sqrt(v[1] / N)];
      X = X.map(function (p) { return [(p[0] - m[0]) / v[0], (p[1] - m[1]) / v[1]]; });
      W = []; B = [];
      for (l = 0; l < LAYERS; l++) { W.push([[0.8 * gauss(r), 0.8 * gauss(r)], [0.8 * gauss(r), 0.8 * gauss(r)]]); B.push([0, 0]); }
      w = [0.5 * gauss(r), 0.5 * gauss(r)]; c = 0;
      Z = []; var h = X;
      for (l = 0; l < LAYERS; l++) { var ll = l; h = h.map(function (p) { return layer(ll, p); }); Z.push(h.map(function (p) { return p.slice(); })); }
      it = 0;
    }

    // one sweep of block-coordinate descent on
    //   sum (w.z3 + c - y)^2 + rho sum_l |z_l - tanh(W_l z_{l-1} + b_l)|^2
    function sweep() {
      var k, l, q;
      var gw = [0, 0], gc = 0;
      for (k = 0; k < N; k++) { var z3 = Z[LAYERS - 1][k], r = w[0] * z3[0] + w[1] * z3[1] + c - Y[k]; gw[0] += 2 * r * z3[0]; gw[1] += 2 * r * z3[1]; gc += 2 * r; }
      w[0] -= LR * gw[0] / N; w[1] -= LR * gw[1] / N; c -= LR * gc / N;
      // each layer's weights, from its own input and target only (these could run in parallel)
      for (l = 0; l < LAYERS; l++) {
        var P = inputOf(l), gW = [[0, 0], [0, 0]], gB = [0, 0];
        for (k = 0; k < N; k++) {
          var o = layer(l, P[k]);
          for (q = 0; q < 2; q++) { var d = (o[q] - Z[l][k][q]) * (1 - o[q] * o[q]); gW[q][0] += d * P[k][0]; gW[q][1] += d * P[k][1]; gB[q] += d; }
        }
        for (q = 0; q < 2; q++) { W[l][q][0] -= LR * RHO * 2 * gW[q][0] / N; W[l][q][1] -= LR * RHO * 2 * gW[q][1] / N; B[l][q] -= LR * RHO * 2 * gB[q] / N; }
      }
      // each layer's targets z
      var newZ = [];
      for (l = 0; l < LAYERS; l++) {
        var P2 = inputOf(l), nz = [];
        for (k = 0; k < N; k++) {
          var z = Z[l][k], own = layer(l, P2[k]), g = [2 * RHO * (z[0] - own[0]), 2 * RHO * (z[1] - own[1])];
          if (l < LAYERS - 1) {
            var nxt = layer(l + 1, z), e = [nxt[0] - Z[l + 1][k][0], nxt[1] - Z[l + 1][k][1]];
            for (q = 0; q < 2; q++) { var dd = e[q] * (1 - nxt[q] * nxt[q]); g[0] += 2 * RHO * dd * W[l + 1][q][0]; g[1] += 2 * RHO * dd * W[l + 1][q][1]; }
          } else {
            var rr = w[0] * z[0] + w[1] * z[1] + c - Y[k]; g[0] += 2 * rr * w[0]; g[1] += 2 * rr * w[1];
          }
          nz.push([z[0] - ZLR * g[0], z[1] - ZLR * g[1]]);
        }
        newZ.push(nz);
      }
      Z = newZ; it++;
    }
    function metrics() {
      var correct = 0, gap = 0, k, l;
      for (k = 0; k < N; k++) { var h = X[k]; for (l = 0; l < LAYERS; l++) h = layer(l, h); if ((w[0] * h[0] + w[1] * h[1] + c > 0 ? 1 : -1) === Y[k]) correct++; }
      for (l = 0; l < LAYERS; l++) { var P = inputOf(l); for (k = 0; k < N; k++) { var o = layer(l, P[k]); gap += (o[0] - Z[l][k][0]) * (o[0] - Z[l][k][0]) + (o[1] - Z[l][k][1]) * (o[1] - Z[l][k][1]); } }
      return { acc: correct / N, gap: gap / (N * LAYERS) };
    }

    function draw() {
      for (var p = 0; p < 4; p++) {
        var s = surface(cvs[p]), cx = s.ctx, half = Math.min(s.w, s.h) / 2, sc = half / (p === 0 ? 2.9 : 1.18);
        cx.fillStyle = C.bg; cx.fillRect(0, 0, s.w, s.h);
        var T = function (q) { return [s.w / 2 + q[0] * sc, s.h / 2 - q[1] * sc]; };
        var pts = p === 0 ? X : Z[p - 1], k;
        if (p > 0) {
          var P = inputOf(p - 1);
          cx.strokeStyle = 'rgba(141,155,173,0.6)'; cx.lineWidth = 1; cx.beginPath();
          for (k = 0; k < N; k++) { var a = T(layer(p - 1, P[k])), b = T(pts[k]); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); }
          cx.stroke();
          cx.fillStyle = 'rgba(141,155,173,0.7)';
          for (k = 0; k < N; k++) { var g = T(layer(p - 1, P[k])); cx.fillRect(g[0] - 1, g[1] - 1, 2, 2); }
        }
        for (k = 0; k < N; k++) {
          var q = T(pts[k]); cx.fillStyle = Y[k] > 0 ? C.sky : C.orange;
          cx.beginPath(); cx.arc(q[0], q[1], 2.6, 0, 6.2832); cx.fill();
        }
      }
      var m = metrics();
      out(fig, 'stat', 'sweep ' + it + ' · classified correctly ' + Math.round(m.acc * 100) + '% · spring tension ' + m.gap.toFixed(4));
    }

    var playing = !reduced, visible = false;
    function loop() {
      requestAnimationFrame(loop);
      if (!visible) return;
      if (playing && it < ITERS) {
        var n = it < 200 ? 2 : it < 800 ? 6 : 16;
        for (var k = 0; k < n && it < ITERS; k++) sweep();
        if (it >= ITERS) { playing = false; btnPlay.textContent = 'Replay'; }
      }
      draw();
    }
    btnPlay.addEventListener('click', function () {
      if (reduced) { setup(SEEDS[seedIdx]); while (it < ITERS) sweep(); draw(); return; }
      if (it >= ITERS) { setup(SEEDS[seedIdx]); playing = true; } else playing = !playing;
      btnPlay.textContent = playing ? 'Pause' : 'Play';
    });
    btnReset.addEventListener('click', function () {
      seedIdx = (seedIdx + 1) % SEEDS.length; setup(SEEDS[seedIdx]);
      if (reduced) { while (it < ITERS) sweep(); } else { playing = true; btnPlay.textContent = 'Pause'; }
      draw();
    });
    window.addEventListener('resize', draw);

    setup(SEEDS[seedIdx]);
    if (window.LIFT_DEBUG) { var target = window.LIFT_DEBUG.sweeps; while (it < target) sweep(); draw(); return; }
    if (reduced) { while (it < ITERS) sweep(); btnPlay.textContent = 'Replay'; draw(); return; }
    onVisible(fig, function (v) { visible = v; });
    draw(); requestAnimationFrame(loop);
  })();
})();
