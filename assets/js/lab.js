/*
 * Homepage lab: Fig. 1 (early stopping in an inverse problem), Fig. 2 (gradient
 * descent on a quadratic) and Fig. 3 (random-feature GP regression).
 *
 * The markup lives in _includes/home/*.html. Elements declare what they show:
 *   data-bind="attr:key;attr2:key2"   sets attributes from the computed values
 *   data-t="key"                      sets text content
 *   data-click / data-input="key"     wires a handler from the computed values
 * Component.renderVals() computes every value from the component state.
 */
(function () {
  'use strict';
  if (!document.querySelector('[data-bind]')) return;

  var pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(render);
  }

  class DCLogic {
    constructor() { this.state = {}; this.props = {}; }
    setState(patch) { Object.assign(this.state, patch); schedule(); }
  }

  class Component extends DCLogic {
    componentDidMount() {
      var reduced = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) { this.setState({ playing: false }); return; }
      this.setState({ playing: true, s: 0 });
      this.startTimer();
    }

    componentWillUnmount() {
      if (this._timer) { clearInterval(this._timer); this._timer = null; }
    }

    startTimer() {
      if (this._timer) return;
      this._hold = 0;
      this._timer = setInterval(() => this.tick(), 50);
    }

    st() { return this.state || {}; }

    cur() {
      var M = this.model();
      var st = this.st();
      return { s: st.s == null ? M.sStar : st.s, playing: !!st.playing };
    }

    tick() {
      var M = this.model();
      var c = this.cur();
      if (!c.playing || this._offscreen) return;
      if (c.s >= M.S) {
        this._hold = (this._hold || 0) + 1;
        if (this._hold > 34) { this._hold = 0; this.setState({ s: 0 }); }
        return;
      }
      this.setState({ s: Math.min(M.S, c.s + M.S / 190) });
    }

    model() {
      if (this._m) return this._m;
      var n = 128, half = 64, sb = 1.8, sigma = 0.02, S = 6, eta = 0.02;
      var seed = 20261127;
      var rand = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      var gauss = function () { var u = Math.max(rand(), 1e-9), v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
      var TAU = 2 * Math.PI;
      var cosT = [], sinT = [];
      for (var q = 0; q < n; q++) { cosT.push(Math.cos(TAU * q / n)); sinT.push(Math.sin(TAU * q / n)); }
      var dft = function (a) {
        var re = [], im = [];
        for (var k = 0; k < n; k++) {
          var r = 0, i2 = 0;
          for (var j = 0; j < n; j++) { var idx = (j * k) % n; r += a[j] * cosT[idx]; i2 -= a[j] * sinT[idx]; }
          re.push(r); im.push(i2);
        }
        return { re: re, im: im };
      };
      var idft = function (re, im) {
        var out = [];
        for (var j = 0; j < n; j++) {
          var v = 0;
          for (var k = 0; k < n; k++) { var idx = (j * k) % n; v += re[k] * cosT[idx] - im[k] * sinT[idx]; }
          out.push(v / n);
        }
        return out;
      };
      var x = [];
      for (var j = 0; j < n; j++) {
        var u = j / n;
        x.push(0.9 * Math.exp(-Math.pow((u - 0.2) / 0.045, 2)) + 0.5 * Math.exp(-Math.pow((u - 0.42) / 0.1, 2)) + ((u > 0.62 && u < 0.8) ? 0.7 : 0));
      }
      var lam = [], l2 = [];
      for (var k = 0; k < n; k++) {
        var kk = Math.min(k, n - k);
        var l = Math.exp(-2 * Math.PI * Math.PI * sb * sb * (kk / n) * (kk / n));
        lam.push(l); l2.push(l * l);
      }
      var X = dft(x);
      var axRe = [], axIm = [];
      for (var k2 = 0; k2 < n; k2++) { axRe.push(lam[k2] * X.re[k2]); axIm.push(lam[k2] * X.im[k2]); }
      var ax = idft(axRe, axIm);
      var y = ax.map(function (v) { return v + sigma * gauss(); });
      var Y = dft(y);
      var filt = function (k, t) { return -Math.expm1(t * Math.log1p(-eta * l2[k])); };
      var normX = 0;
      for (var k3 = 0; k3 < n; k3++) normX += X.re[k3] * X.re[k3] + X.im[k3] * X.im[k3];
      var err = function (s) {
        var t = Math.pow(10, s), e = 0;
        for (var k = 0; k < n; k++) {
          var f = filt(k, t);
          var rr = f * Y.re[k] / lam[k] - X.re[k], ri = f * Y.im[k] / lam[k] - X.im[k];
          if (!isFinite(rr) || !isFinite(ri)) { rr = -X.re[k]; ri = -X.im[k]; }
          e += rr * rr + ri * ri;
        }
        return Math.sqrt(e / normX);
      };
      var grid = [], sStar = 0, eMin = Infinity, eMax = 0;
      for (var g = 0; g <= 200; g++) {
        var sg = S * g / 200, eg = err(sg);
        grid.push([sg, eg]);
        if (eg < eMin) { eMin = eg; sStar = sg; }
        if (eg > eMax) eMax = eg;
      }
      var lo = Math.log10(eMin) - 0.15, hi = Math.log10(Math.min(eMax, 50)) + 0.05;
      var EX = function (s) { return 30 + s / S * 312; };
      var EY = function (e) { var L = Math.log10(Math.max(e, 1e-9)); L = Math.max(lo, Math.min(hi, L)); return 200 - (L - lo) / (hi - lo) * 172; };
      var errPath = grid.map(function (p, i) { return (i ? 'L' : 'M') + EX(p[0]).toFixed(1) + ',' + EY(p[1]).toFixed(1); }).join('');
      var PX = function (u) { return 16 + u * 328; };
      var PY = function (v) { v = Math.max(-0.7, Math.min(1.7, v)); return 186 - v * 120; };
      var line = function (arr) { return arr.map(function (v, i) { return (i ? 'L' : 'M') + PX(i / (n - 1)).toFixed(1) + ',' + PY(v).toFixed(1); }).join(''); };
      var noise = sigma * Math.sqrt(n);
      var MLo = -2.5, MHi = 1.8;
      var SX = function (k) { return 34 + k * (306 / half); };
      var SY = function (m) { var L = Math.log10(Math.max(m, 1e-12)); L = Math.max(MLo, Math.min(MHi, L)); return 192 - (L - MLo) / (MHi - MLo) * 164; };
      var dot = function (cx, cy, r) { return 'M' + (cx - r).toFixed(1) + ',' + cy.toFixed(1) + 'a' + r + ',' + r + ' 0 1,0 ' + (2 * r) + ',0a' + r + ',' + r + ' 0 1,0 ' + (-2 * r) + ',0'; };
      var cleanDots = '', measDots = '';
      for (var k4 = 0; k4 <= half; k4++) {
        var cm = lam[k4] * Math.sqrt(X.re[k4] * X.re[k4] + X.im[k4] * X.im[k4]);
        var mm = Math.sqrt(Y.re[k4] * Y.re[k4] + Y.im[k4] * Y.im[k4]);
        measDots += dot(SX(k4), SY(mm), 1.6);
        cleanDots += dot(SX(k4), SY(cm), 2);
      }
      this._m = {
        n: n, half: half, S: S, lam: lam, Y: Y, filt: filt, idft: idft, err: err,
        sStar: sStar, EX: EX, EY: EY, errPath: errPath,
        truePath: line(x), measPath: line(y), PX: PX, PY: PY, line: line,
        SX: SX, cleanDots: cleanDots, measDots: measDots, dot: dot,
        noiseY: SY(noise), zeroY: PY(0)
      };
      return this._m;
    }

    simA() {
      var st = this.st();
      var kv = st.aK == null ? 1.2 : st.aK;
      var eh = st.aE == null ? 0.9 : st.aE;
      var starts = [[-1.3, 0.75], [1.2, 0.85], [-0.4, -0.9], [1.4, -0.5]];
      var w0 = st.aW || starts[0];
      var key = kv + '|' + eh + '|' + w0[0] + '|' + w0[1];
      if (this._aKey === key) return this._a;
      var kappa = Math.pow(10, kv), l1 = 1, l2 = 1 / kappa, th = Math.PI / 6;
      var c = Math.cos(th), s = Math.sin(th);
      var h11 = l1 * c * c + l2 * s * s, h12 = (l1 - l2) * c * s, h22 = l1 * s * s + l2 * c * c;
      var eta = eh / l1;
      var X = function (w) { return 180 + Math.max(-20, Math.min(20, w)) * 110; };
      var Y = function (w) { return 120 - Math.max(-20, Math.min(20, w)) * 110; };
      var levels = [0.01, 0.04, 0.1, 0.2, 0.36, 0.6, 0.95];
      var cont = '';
      for (var li = 0; li < levels.length; li++) {
        var r1 = Math.sqrt(2 * levels[li] / l1), r2 = Math.sqrt(2 * levels[li] / l2);
        for (var q = 0; q <= 60; q++) {
          var ang = q / 60 * 2 * Math.PI, u1 = r1 * Math.cos(ang), u2 = r2 * Math.sin(ang);
          cont += (q ? 'L' : 'M') + X(u1 * c - u2 * s).toFixed(1) + ',' + Y(u1 * s + u2 * c).toFixed(1);
        }
      }
      var loss = function (w) { return 0.5 * (h11 * w[0] * w[0] + 2 * h12 * w[0] * w[1] + h22 * w[1] * w[1]); };
      var T = 80, w = [w0[0], w0[1]], traj = '', dots = '', losses = [], reach = -1;
      for (var t = 0; t <= T; t++) {
        var L = loss(w);
        losses.push(L);
        if (reach < 0 && L < 1e-4) reach = t;
        traj += (t ? 'L' : 'M') + X(w[0]).toFixed(1) + ',' + Y(w[1]).toFixed(1);
        if (t <= 40) dots += this.model().dot(X(w[0]), Y(w[1]), 1.6);
        var g0 = h11 * w[0] + h12 * w[1], g1 = h12 * w[0] + h22 * w[1];
        w = [w[0] - eta * g0, w[1] - eta * g1];
        if (Math.abs(w[0]) > 1e6 || Math.abs(w[1]) > 1e6) break;
      }
      var lo = -6, hi = Math.log10(Math.max(losses[0], 1e-6)) + 1;
      var LX = function (t) { return 30 + t / T * 312; };
      var LY = function (v) { var lg = Math.log10(Math.max(v, 1e-12)); lg = Math.max(lo, Math.min(hi, lg)); return 200 - (lg - lo) / (hi - lo) * 172; };
      var lossPath = losses.map(function (v, i) { return (i ? 'L' : 'M') + LX(i).toFixed(1) + ',' + LY(v).toFixed(1); }).join('');
      var msg;
      if (eh >= 2) msg = 'Unstable: the step is larger than 2/λ₁, so the iterates overshoot along the steep direction and diverge.';
      else if (eh > 1) msg = 'Stable, but oscillating along the steep direction (the step is above 1/λ₁). Along the flat direction the error shrinks by only (1 − ηλ₂) each step.';
      else msg = 'Smooth along the steep direction. Progress along the flat direction is set by λ₂: the larger the condition number, the slower training converges.';
      var R = 1.55;
      this._aKey = key;
      this._a = {
        cont: cont, traj: traj, dots: dots, lossPath: lossPath, msg: msg,
        v1: [X(-R * c), Y(-R * s), X(R * c), Y(R * s)], v2: [X(R * s), Y(-R * c), X(-R * s), Y(R * c)],
        v1l: [X(R * c) - 52, Y(R * s) - 6], v2l: [X(-R * s) + 6, Y(R * c) + 12],
        start: [X(w0[0]), Y(w0[1])],
        stat: 'λ₁ = 1 · λ₂ = ' + l2.toFixed(3) + ' · ' + (reach >= 0 ? 'loss below 10⁻⁴ after ' + reach + ' steps' : (eh >= 2 ? 'diverged' : 'not converged in 80 steps')),
        kLabel: kappa.toFixed(kappa < 10 ? 1 : 0), eLabel: eh.toFixed(2), kv: kv, eh: eh, starts: starts
      };
      return this._a;
    }

    truth(x, y) {
      return 0.9 * Math.exp(-((x - 0.45) * (x - 0.45) + (y - 0.38) * (y - 0.38)) / 0.02)
        - 0.75 * Math.exp(-((x - 1.15) * (x - 1.15) + (y - 0.62) * (y - 0.62)) / 0.035)
        + 0.35 * Math.sin(2 * Math.PI * (0.7 * x + 0.6 * y));
    }

    rng() {
      if (!this._bSeed) this._bSeed = 777;
      var self = this;
      var r = function () { self._bSeed = (self._bSeed * 16807) % 2147483647; return self._bSeed / 2147483647; };
      var gz = function () { var u = Math.max(r(), 1e-9), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
      return { r: r, g: gz };
    }

    bInit() {
      if (!this._bInitPts) {
        var R = this.rng(), pts = [];
        for (var i = 0; i < 60; i++) pts.push({ x: R.r() * 1.8, y: R.r(), e: R.g() });
        this._bInitPts = pts;
      }
      return this._bInitPts;
    }

    bFeat() {
      if (this._bF) return this._bF;
      var seed = 4242, D = 120;
      var r = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      var g = function () { var u = Math.max(r(), 1e-9), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
      var om = [], b = [];
      for (var d = 0; d < D; d++) { om.push([g(), g()]); b.push(r() * 2 * Math.PI); }
      var NX = 36, NY = 20, cells = [];
      for (var j = 0; j < NY; j++) for (var i = 0; i < NX; i++) cells.push({ i: i, j: j, x: (i + 0.5) / NX * 1.8, y: (j + 0.5) / NY });
      var self = this;
      var levels = function (vals, nl, toLevel) {
        var out = [];
        for (var k = 0; k < nl; k++) out.push('');
        for (var c = 0; c < cells.length; c++) {
          var lv = toLevel(vals[c]);
          out[lv] += 'M' + (cells[c].i * 10) + ',' + ((NY - 1 - cells[c].j) * 10) + 'h10v10h-10z';
        }
        return out;
      };
      var fieldLevel = function (v) { var l = Math.round(v / 0.25); l = Math.max(-4, Math.min(4, l)); return l + 4; };
      var truthVals = cells.map(function (c) { return self.truth(c.x, c.y); });
      this._bF = { D: D, om: om, b: b, cells: cells, levels: levels, fieldLevel: fieldLevel, truthVals: truthVals, tf: levels(truthVals, 9, fieldLevel) };
      return this._bF;
    }

    simB() {
      var st = this.st();
      var noise = st.bN == null ? 0.1 : st.bN;
      var ell = st.bL == null ? 0.15 : st.bL;
      var pts = st.bP || this.bInit();
      var key = noise + '|' + ell + '|' + pts.length + '|' + (st.bV || 0);
      if (this._bKey === key) return this._b;
      var F = this.bFeat(), D = F.D, self = this;
      var amp = Math.sqrt(2 / D);
      var phi = function (x, y) {
        var out = new Array(D);
        for (var d = 0; d < D; d++) out[d] = amp * Math.cos((F.om[d][0] * x + F.om[d][1] * y) / ell + F.b[d]);
        return out;
      };
      var sn2 = noise * noise + 1e-3;
      var A = new Float64Array(D * D), bv = new Float64Array(D);
      for (var d0 = 0; d0 < D; d0++) A[d0 * D + d0] = 1;
      for (var p = 0; p < pts.length; p++) {
        var f = phi(pts[p].x, pts[p].y);
        var yv = self.truth(pts[p].x, pts[p].y) + noise * pts[p].e;
        for (var i = 0; i < D; i++) {
          bv[i] += f[i] * yv / sn2;
          var fi = f[i] / sn2;
          for (var j = 0; j <= i; j++) A[i * D + j] += fi * f[j];
        }
      }
      var Lm = new Float64Array(D * D);
      for (var i2 = 0; i2 < D; i2++) {
        for (var j2 = 0; j2 <= i2; j2++) {
          var sum = A[i2 * D + j2];
          for (var k = 0; k < j2; k++) sum -= Lm[i2 * D + k] * Lm[j2 * D + k];
          if (i2 === j2) Lm[i2 * D + i2] = Math.sqrt(Math.max(sum, 1e-12));
          else Lm[i2 * D + j2] = sum / Lm[j2 * D + j2];
        }
      }
      var fwd = function (v) {
        var z = new Float64Array(D);
        for (var i = 0; i < D; i++) { var s = v[i]; for (var k = 0; k < i; k++) s -= Lm[i * D + k] * z[k]; z[i] = s / Lm[i * D + i]; }
        return z;
      };
      var z = fwd(bv), m = new Float64Array(D);
      for (var i3 = D - 1; i3 >= 0; i3--) { var s3 = z[i3]; for (var k3 = i3 + 1; k3 < D; k3++) s3 -= Lm[k3 * D + i3] * m[k3]; m[i3] = s3 / Lm[i3 * D + i3]; }
      var means = [], sds = [], se = 0;
      for (var c = 0; c < F.cells.length; c++) {
        var fc = phi(F.cells[c].x, F.cells[c].y), mu = 0;
        for (var d1 = 0; d1 < D; d1++) mu += fc[d1] * m[d1];
        var zc = fwd(fc), v2 = 0;
        for (var d2 = 0; d2 < D; d2++) v2 += zc[d2] * zc[d2];
        means.push(mu); sds.push(Math.sqrt(v2));
        se += (mu - F.truthVals[c]) * (mu - F.truthVals[c]);
      }
      var rmse = Math.sqrt(se / F.cells.length);
      var rf = F.levels(means, 9, F.fieldLevel);
      var un = F.levels(sds, 6, function (v) { return Math.max(0, Math.min(5, Math.floor(v / 0.15))); });
      var dot = this.model().dot, obs = '';
      for (var q = 0; q < pts.length; q++) obs += dot(pts[q].x / 1.8 * 360, (1 - pts[q].y) * 200, 2.6);
      this._bKey = key;
      this._b = { rf: rf, un: un, obs: obs, stat: pts.length + ' observations · error vs true field (RMSE) ' + rmse.toFixed(2), noise: noise, ell: ell };
      return this._b;
    }

    handlers() {
      if (this._h) return this._h;
      var self = this;
      var M = this.model();
      this._h = {
        toggle: function () {
          var cc = self.cur();
          if (!cc.playing && cc.s >= M.S) self.setState({ s: 0, playing: true });
          else self.setState({ playing: !cc.playing });
          self.startTimer();
        },
        scrub: function (ev) { self.setState({ s: parseFloat(ev.target.value), playing: false }); },
        aOnK: function (ev) { self.setState({ aK: parseFloat(ev.target.value) }); },
        aOnE: function (ev) { self.setState({ aE: parseFloat(ev.target.value) }); },
        aNext: function () {
          var starts = self.simA().starts;
          var i = ((self.st().aI || 0) + 1) % starts.length;
          self.setState({ aI: i, aW: starts[i] });
        },
        aClick: function (ev) {
          var r = ev.currentTarget.getBoundingClientRect();
          var px = (ev.clientX - r.left) / r.width * 360, py = (ev.clientY - r.top) / r.height * 240;
          self.setState({ aW: [(px - 180) / 110, (120 - py) / 110] });
        },
        bOnN: function (ev) { self.setState({ bN: parseFloat(ev.target.value) }); },
        bOnL: function (ev) { self.setState({ bL: parseFloat(ev.target.value) }); },
        bClick: function (ev) {
          var r = ev.currentTarget.getBoundingClientRect();
          var fx = (ev.clientX - r.left) / r.width, fy = (ev.clientY - r.top) / r.height;
          var R = self.rng();
          var pts = (self.st().bP || self.bInit()).concat([{ x: Math.max(0, Math.min(1, fx)) * 1.8, y: 1 - Math.max(0, Math.min(1, fy)), e: R.g() }]);
          self.setState({ bP: pts, bV: (self.st().bV || 0) + 1 });
        },
        bAdd: function () {
          var R = self.rng(), extra = [];
          for (var i = 0; i < 10; i++) extra.push({ x: R.r() * 1.8, y: R.r(), e: R.g() });
          self.setState({ bP: (self.st().bP || self.bInit()).concat(extra), bV: (self.st().bV || 0) + 1 });
        },
        bReset: function () { self.setState({ bP: null, bV: (self.st().bV || 0) + 1 }); }
      };
      return this._h;
    }

    renderVals() {
      var M = this.model();
      var H = this.handlers();
      var c = this.cur();
      var s = c.s, t = Math.pow(10, s);
      var re = [], im = [], buckets = ['', '', '', ''];
      for (var k = 0; k < M.n; k++) {
        var f = M.filt(k, t);
        var gr = f * M.Y.re[k] / M.lam[k], gi = f * M.Y.im[k] / M.lam[k];
        if (!isFinite(gr) || !isFinite(gi)) { gr = 0; gi = 0; }
        re.push(gr); im.push(gi);
        if (k <= M.half && f > 0.05) {
          var b = f > 0.875 ? 3 : f > 0.625 ? 2 : f > 0.375 ? 1 : 0;
          var x0 = M.SX(k) - 2.2;
          buckets[b] += 'M' + x0.toFixed(1) + ',206h4.4v10h-4.4z';
        }
      }
      var recon = M.idft(re, im);
      var e = M.err(s);
      var d = s - M.sStar;
      var phase;
      if (d < -1.2) phase = 'Early iterations: gradient descent recovers the components with the largest eigenvalues first, which gives the broad shape of the signal.';
      else if (d < -0.25) phase = 'It works down the spectrum, adding finer detail wherever the measurements still carry more signal than noise.';
      else if (d <= 0.25) phase = 'The best stopping point: the components above the noise floor have been learned, and those below it have not.';
      else if (d < 1.3) phase = 'Past the noise floor, it starts fitting the corruption. Small eigenvalues amplify noise, and the error rises.';
      else phase = 'Late iterations: the reconstruction is dominated by amplified noise. Stopping early acts as regularisation.';
      var bestX = M.EX(M.sStar);
      var A = this.simA();
      var B = this.simB();
      var F = this.bFeat();
      return {
      
        truePath: M.truePath, measPath: M.measPath, reconPath: M.line(recon), zeroY: M.zeroY,
        cleanDots: M.cleanDots, measDots: M.measDots, noiseY: M.noiseY, noiseLabelY: M.noiseY - 5,
        strip1: buckets[0], strip2: buckets[1], strip3: buckets[2], strip4: buckets[3],
        errPath: M.errPath, bestX: bestX, bestLabelX: bestX > 230 ? bestX - 104 : bestX + 6,
        curX: M.EX(s), curY: M.EY(e),
        iterLabel: 'iteration ' + Math.round(t).toLocaleString('en-US') + ' · error ' + e.toFixed(2),
        phase: phase, playLabel: c.playing ? 'Pause' : 'Play',
        sValue: s, sMax: M.S, togglePlay: H.toggle, onScrub: H.scrub,

        aCont: A.cont, aTraj: A.traj, aDots: A.dots, aLoss: A.lossPath, aMsg: A.msg, aStat: A.stat,
        aV1x1: A.v1[0], aV1y1: A.v1[1], aV1x2: A.v1[2], aV1y2: A.v1[3],
        aV2x1: A.v2[0], aV2y1: A.v2[1], aV2x2: A.v2[2], aV2y2: A.v2[3],
        aV1lx: A.v1l[0], aV1ly: A.v1l[1], aV2lx: A.v2l[0], aV2ly: A.v2l[1],
        aSx: A.start[0], aSy: A.start[1],
        aKLabel: A.kLabel, aELabel: A.eLabel, aKVal: A.kv, aEVal: A.eh,
        aOnK: H.aOnK, aOnE: H.aOnE, aNext: H.aNext, aClick: H.aClick,

        tf0: F.tf[0], tf1: F.tf[1], tf2: F.tf[2], tf3: F.tf[3], tf4: F.tf[4], tf5: F.tf[5], tf6: F.tf[6], tf7: F.tf[7], tf8: F.tf[8],
        rf0: B.rf[0], rf1: B.rf[1], rf2: B.rf[2], rf3: B.rf[3], rf4: B.rf[4], rf5: B.rf[5], rf6: B.rf[6], rf7: B.rf[7], rf8: B.rf[8],
        un0: B.un[0], un1: B.un[1], un2: B.un[2], un3: B.un[3], un4: B.un[4], un5: B.un[5],
        bObs: B.obs, bStat: B.stat,
        bNLabel: B.noise.toFixed(2), bLLabel: B.ell.toFixed(2), bNVal: B.noise, bLVal: B.ell,
        bOnN: H.bOnN, bOnL: H.bOnL, bClick: H.bClick, bAdd: H.bAdd, bReset: H.bReset
      };
    }
  }

  var comp = new Component();

  var bound = Array.prototype.map.call(document.querySelectorAll('[data-bind]'), function (el) {
    return { el: el, pairs: el.getAttribute('data-bind').split(';').map(function (p) { return p.split(':'); }) };
  });
  var texts = Array.prototype.slice.call(document.querySelectorAll('[data-t]'));
  var vals = null;

  function render() {
    pending = false;
    vals = comp.renderVals();
    for (var i = 0; i < bound.length; i++) {
      var b = bound[i];
      for (var j = 0; j < b.pairs.length; j++) {
        var attr = b.pairs[j][0], v = vals[b.pairs[j][1]];
        if (attr === 'value') { if (String(b.el.value) !== String(v)) b.el.value = v; }
        else b.el.setAttribute(attr, v);
      }
    }
    for (var k = 0; k < texts.length; k++) {
      var t = vals[texts[k].getAttribute('data-t')];
      if (texts[k].textContent !== String(t)) texts[k].textContent = t;
    }
  }

  function wire(attr, type) {
    document.querySelectorAll('[' + attr + ']').forEach(function (el) {
      var key = el.getAttribute(attr);
      el.addEventListener(type, function (ev) { if (vals && vals[key]) vals[key](ev); });
    });
  }
  wire('data-click', 'click');
  wire('data-input', 'input');

  var fig1 = document.getElementById('fig-1');
  if (fig1 && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      comp._offscreen = !entries[0].isIntersecting;
    }).observe(fig1);
  }

  render();
  comp.componentDidMount();
})();
