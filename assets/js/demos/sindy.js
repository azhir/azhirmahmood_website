/*
 * Sparse identification of nonlinear dynamics (SINDy): sequentially
 * thresholded least squares over a polynomial library.
 * Markup: _includes/demos/sindy.html
 */
(function () {
  'use strict';
  var K = window.DemoKit;
  var C = K.C, reduced = K.reduced, rng = K.rng, gaussians = K.gaussians, gauss = K.gauss,
      surface = K.surface, clear = K.clear, label = K.label, solve = K.solve, ramp = K.ramp,
      onVisible = K.onVisible, out = K.out;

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
