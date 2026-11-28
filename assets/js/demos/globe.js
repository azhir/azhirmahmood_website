/*
 * Illustration for the ICLR 2025 paper: a satellite orbits a rotating planet;
 * after every pass a random-feature model repaints the globe and shows its
 * uncertainty as fog. Markup: _includes/demos/globe.html
 */
(function () {
  'use strict';
  var K = window.DemoKit;
  var C = K.C, reduced = K.reduced, rng = K.rng, gaussians = K.gaussians, gauss = K.gauss,
      surface = K.surface, clear = K.clear, label = K.label, solve = K.solve, ramp = K.ramp,
      onVisible = K.onVisible, out = K.out;

  (function () {
    var fig = document.querySelector('[data-pub="globe"]'); if (!fig) return;
    var cvS = fig.querySelector('[data-canvas="seen"]'), cvM = fig.querySelector('[data-canvas="map"]');
    var btnPlay = fig.querySelector('[data-act="play"]'), btnReset = fig.querySelector('[data-act="reset"]'), chkTruth = fig.querySelector('[data-in="truth"]');
    var LUT = ramp([[0, '#13254A'], [0.3, '#2E6FB7'], [0.55, '#7FB2FF'], [0.78, '#F3E9D2'], [1, '#FF8A65']]);
    var D = 400, ELL = 0.2, SN = 0.08, TW = 160, TH = 80, VW = 48, VH = 24, MAXORB = 14;
    var TILT = 0.38, ORB_FRAMES = 150, INCL = 98 * Math.PI / 180, NODE_SHIFT = 0.42;

    // a smooth "planet": warm tropics, cold poles, planetary waves and a few features
    function rawTruth(lat, lon) {
      var v = 1.6 * Math.cos(lat) * Math.cos(lat) - 0.6;
      v += 0.45 * Math.sin(3 * lon + 0.6) * Math.cos(lat) * Math.cos(lat);
      v += 0.35 * Math.sin(2 * lat) * Math.cos(2 * lon - 1.1);
      [[0.5, 1.2, 0.35, 0.7], [-0.6, -1.8, 0.3, -0.6], [0.15, -0.4, 0.28, 0.5], [-0.25, 2.6, 0.3, 0.55]].forEach(function (e) {
        var c = Math.sin(lat) * Math.sin(e[0]) + Math.cos(lat) * Math.cos(e[0]) * Math.cos(lon - e[1]);
        v += e[3] * Math.exp(-(1 - c) / (e[2] * e[2]));
      });
      return v;
    }
    var TRUTH = new Float64Array(TW * TH), mu = 0, sd = 0, i, j;
    for (j = 0; j < TH; j++) for (i = 0; i < TW; i++) { var vv = rawTruth(Math.PI / 2 - (j + 0.5) / TH * Math.PI, -Math.PI + (i + 0.5) / TW * 2 * Math.PI); TRUTH[j * TW + i] = vv; mu += vv; }
    mu /= TRUTH.length; for (i = 0; i < TRUTH.length; i++) sd += (TRUTH[i] - mu) * (TRUTH[i] - mu); sd = Math.sqrt(sd / TRUTH.length);
    for (i = 0; i < TRUTH.length; i++) TRUTH[i] = (TRUTH[i] - mu) / sd;
    function truth(lat, lon) { return (rawTruth(lat, lon) - mu) / sd; }

    // random Fourier features of the 3-D unit vector: random waves restricted to the sphere
    var fr = rng(2025), OM = new Float64Array(3 * D), PH = new Float64Array(D);
    for (i = 0; i < D; i++) { OM[3 * i] = gauss(fr); OM[3 * i + 1] = gauss(fr); OM[3 * i + 2] = gauss(fr); PH[i] = fr() * 2 * Math.PI; }
    var AMP = Math.sqrt(2 / D);
    function feat(lat, lon, o) {
      var x = Math.cos(lat) * Math.cos(lon), y = Math.cos(lat) * Math.sin(lon), z = Math.sin(lat);
      for (var d = 0; d < D; d++) o[d] = AMP * Math.cos((OM[3 * d] * x + OM[3 * d + 1] * y + OM[3 * d + 2] * z) / ELL + PH[d]);
    }

    var A, rhs, obs, noiseR, MEAN, SDG, confident, orbitsDone, t;
    function reset() {
      A = new Float64Array(D * D); for (var a = 0; a < D; a++) A[a * D + a] = 1;
      rhs = new Float64Array(D); obs = []; noiseR = rng(31); orbitsDone = 0; t = 0;
      MEAN = new Float64Array(TW * TH); SDG = new Float64Array(VW * VH).fill(1); confident = 0;
    }
    var fbuf = new Float64Array(D);
    function observe(lat, lon) {
      var yv = truth(lat, lon) + SN * gauss(noiseR); obs.push([lat, lon, yv]);
      feat(lat, lon, fbuf); var s2 = SN * SN;
      for (var a = 0; a < D; a++) { var fa = fbuf[a] / s2; rhs[a] += fa * yv; var row = a * D; for (var b = 0; b <= a; b++) A[row + b] += fa * fbuf[b]; }
    }
    function refit() {
      var L = new Float64Array(D * D), a, b, k;
      for (a = 0; a < D; a++) for (b = 0; b <= a; b++) {
        var s = A[a * D + b], ra = a * D, rb = b * D;
        for (k = 0; k < b; k++) s -= L[ra + k] * L[rb + k];
        L[ra + b] = a === b ? Math.sqrt(Math.max(s, 1e-12)) : s / L[rb + b];
      }
      function fwd(v) { var z = new Float64Array(D); for (var p = 0; p < D; p++) { var s3 = v[p], rp = p * D; for (var q = 0; q < p; q++) s3 -= L[rp + q] * z[q]; z[p] = s3 / L[rp + p]; } return z; }
      var z0 = fwd(rhs), m = new Float64Array(D);
      for (a = D - 1; a >= 0; a--) { var s2 = z0[a]; for (b = a + 1; b < D; b++) s2 -= L[b * D + a] * m[b]; m[a] = s2 / L[a * D + a]; }
      for (j = 0; j < TH; j++) for (i = 0; i < TW; i++) {
        feat(Math.PI / 2 - (j + 0.5) / TH * Math.PI, -Math.PI + (i + 0.5) / TW * 2 * Math.PI, fbuf);
        var mv = 0; for (a = 0; a < D; a++) mv += fbuf[a] * m[a]; MEAN[j * TW + i] = mv;
      }
      var conf = 0, wsum = 0;
      for (j = 0; j < VH; j++) for (i = 0; i < VW; i++) {
        var lat = Math.PI / 2 - (j + 0.5) / VH * Math.PI;
        feat(lat, -Math.PI + (i + 0.5) / VW * 2 * Math.PI, fbuf);
        var zz = fwd(fbuf), v2 = 0; for (a = 0; a < D; a++) v2 += zz[a] * zz[a];
        var sdv = Math.sqrt(v2); SDG[j * VW + i] = sdv;
        var wgt = Math.cos(lat); wsum += wgt; if (sdv < 0.3) conf += wgt;
      }
      confident = conf / wsum;
    }

    // satellite on an inclined circular orbit; the planet turns beneath it, so each orbit's track shifts west
    function satellite(time) {
      var th = time / ORB_FRAMES * 2 * Math.PI;
      var x = Math.cos(th), y = Math.sin(th) * Math.cos(INCL), z = Math.sin(th) * Math.sin(INCL);
      var lat = Math.asin(z), lon = Math.atan2(y, x) - time / ORB_FRAMES * NODE_SHIFT;
      lon = ((lon + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      return [lat, lon];
    }

    function sampleTex(tex, W, H, lat, lon) {
      var u = (lon + Math.PI) / (2 * Math.PI) * W - 0.5, v = (Math.PI / 2 - lat) / Math.PI * H - 0.5;
      var i0 = Math.floor(u), vf = Math.floor(v), j0 = Math.max(0, Math.min(H - 1, vf)), fu = u - i0, fv = Math.max(0, Math.min(1, v - vf));
      var i1 = ((i0 + 1) % W + W) % W; i0 = (i0 % W + W) % W; var j1 = Math.max(0, Math.min(H - 1, vf + 1));
      return (tex[j0 * W + i0] * (1 - fu) + tex[j0 * W + i1] * fu) * (1 - fv) + (tex[j1 * W + i0] * (1 - fu) + tex[j1 * W + i1] * fu) * fv;
    }

    var spin = 0.6, offS = document.createElement('canvas'), offM = document.createElement('canvas');
    // draw a globe into an offscreen buffer; 'seen' = dark planet with graticule, 'map' = coloured field with fog
    function globe(off, R, mode) {
      var N2 = 2 * R; if (off.width !== N2) { off.width = N2; off.height = N2; }
      var ctx = off.getContext('2d'), img = ctx.createImageData(N2, N2), data = img.data;
      var ct = Math.cos(TILT), st = Math.sin(TILT), cs = Math.cos(spin), ss = Math.sin(spin), showTruth = chkTruth.checked;
      for (var py = 0; py < N2; py++) for (var px = 0; px < N2; px++) {
        var X = (px + 0.5 - R) / R, Y = (R - py - 0.5) / R, r2 = X * X + Y * Y, o = 4 * (py * N2 + px);
        if (r2 > 1) { data[o + 3] = 0; continue; }
        var Z = Math.sqrt(1 - r2);
        var y1 = Y * ct + Z * st, z1 = -Y * st + Z * ct;
        var x2 = X * cs + z1 * ss, z2 = -X * ss + z1 * cs;
        var lat = Math.asin(Math.max(-1, Math.min(1, y1))), lon = Math.atan2(x2, z2);
        var shade = 0.5 + 0.5 * Z, edge = Math.min(1, (1 - Math.sqrt(r2)) * R * 0.9);
        var r, g, b;
        if (mode === 'seen') {
          var la = lat * 57.2958, lo = lon * 57.2958;
          var grid = (Math.abs(((la % 30) + 30) % 30 - 15) > 14.2 || Math.abs(((lo % 30) + 30) % 30 - 15) > 14.2) ? 1 : 0;
          r = 18 + 16 * grid; g = 30 + 22 * grid; b = 50 + 30 * grid;
        } else {
          var val = showTruth ? sampleTex(TRUTH, TW, TH, lat, lon) : sampleTex(MEAN, TW, TH, lat, lon);
          var k = Math.max(0, Math.min(255, Math.round((val + 2.2) / 4.4 * 255)));
          r = LUT[3 * k]; g = LUT[3 * k + 1]; b = LUT[3 * k + 2];
          if (!showTruth) {
            var fog = Math.max(0, Math.min(1, (sampleTex(SDG, VW, VH, lat, lon) - 0.15) / 0.75));
            fog = fog * fog * (3 - 2 * fog);
            r = r + (52 - r) * fog * 0.92; g = g + (66 - g) * fog * 0.92; b = b + (88 - b) * fog * 0.92;
          }
        }
        data[o] = r * shade; data[o + 1] = g * shade; data[o + 2] = b * shade; data[o + 3] = 255 * edge;
      }
      ctx.putImageData(img, 0, 0);
    }
    function project(lat, lon) {
      var x = Math.cos(lat) * Math.sin(lon), y = Math.sin(lat), z = Math.cos(lat) * Math.cos(lon);
      var cs = Math.cos(spin), ss = Math.sin(spin), ct = Math.cos(TILT), st = Math.sin(TILT);
      var X = x * cs - z * ss, z1 = x * ss + z * cs;
      var Y = y * ct - z1 * st, Z = y * st + z1 * ct;
      return [X, Y, Z];
    }

    function draw() {
      var R = 110;
      [[cvS, offS, 'seen'], [cvM, offM, 'map']].forEach(function (g) {
        var s = surface(g[0]), c = s.ctx, size = Math.min(s.w, s.h) * 0.86, cx = s.w / 2, cy = s.h / 2;
        c.fillStyle = C.bg; c.fillRect(0, 0, s.w, s.h);
        var glow = c.createRadialGradient(cx, cy, size * 0.45, cx, cy, size * 0.58);
        glow.addColorStop(0, 'rgba(127,178,255,0.12)'); glow.addColorStop(1, 'rgba(127,178,255,0)');
        c.fillStyle = glow; c.fillRect(0, 0, s.w, s.h);
        globe(g[1], R, g[2]);
        c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
        c.drawImage(g[1], cx - size / 2, cy - size / 2, size, size);
        if (g[2] === 'seen') {
          obs.forEach(function (o) {
            var p = project(o[0], o[1]); if (p[2] <= 0.02) return;
            var k = Math.max(0, Math.min(255, Math.round((o[2] + 2.2) / 4.4 * 255)));
            c.fillStyle = 'rgb(' + LUT[3 * k] + ',' + LUT[3 * k + 1] + ',' + LUT[3 * k + 2] + ')';
            c.globalAlpha = 0.35 + 0.65 * p[2];
            c.beginPath(); c.arc(cx + p[0] * size / 2, cy - p[1] * size / 2, 1.5, 0, 6.2832); c.fill();
          });
          c.globalAlpha = 1;
          if (orbitsDone < MAXORB) {
            var sp = satellite(t), p2 = project(sp[0], sp[1]), alt = 1.1;
            if (p2[2] > -0.25) {
              var sx = cx + p2[0] * alt * size / 2, sy = cy - p2[1] * alt * size / 2;
              c.fillStyle = 'rgba(243,246,250,0.22)'; c.beginPath(); c.arc(sx, sy, 8, 0, 6.2832); c.fill();
              c.fillStyle = C.white; c.beginPath(); c.arc(sx, sy, 3.2, 0, 6.2832); c.fill();
            }
          }
        }
      });
    }
    function stat() {
      out(fig, 'stat', orbitsDone + ' orbit' + (orbitsDone === 1 ? '' : 's') + ' · ' + obs.length + ' observations · ' + Math.round(confident * 100) + '% of the planet mapped with confidence');
      out(fig, 'rightlabel', chkTruth.checked ? 'b · the true field, for comparison' : 'b · the model’s map (fog = still unsure)');
    }

    var playing = !reduced, visible = false, lastObs = -1;
    function step() {
      if (orbitsDone >= MAXORB) return;
      t++;
      var sp = satellite(t); observe(sp[0], sp[1]);
      if (t % (ORB_FRAMES / 2) === 0) { refit(); if (t % ORB_FRAMES === 0) orbitsDone++; stat(); }
    }
    function loop() {
      requestAnimationFrame(loop);
      if (!visible) return;
      if (playing) { step(); step(); spin += 0.004; }
      draw();
    }
    btnPlay.addEventListener('click', function () {
      if (reduced) { while (orbitsDone < MAXORB) step(); stat(); draw(); return; }
      playing = !playing; btnPlay.textContent = playing ? 'Pause' : 'Play';
    });
    btnReset.addEventListener('click', function () {
      reset(); lastObs = -1;
      if (reduced) { while (orbitsDone < 6) step(); }
      stat(); draw();
    });
    chkTruth.addEventListener('change', function () { stat(); draw(); });
    window.addEventListener('resize', draw);

    reset(); stat();
    if (window.GLOBE_DEBUG) { while (orbitsDone < window.GLOBE_DEBUG.orbits) step(); t += window.GLOBE_DEBUG.extra || 0; stat(); draw(); return; }
    if (reduced) { while (orbitsDone < 6) step(); btnPlay.textContent = 'Play'; stat(); draw(); return; }
    onVisible(fig, function (v) { visible = v; });
    draw(); requestAnimationFrame(loop);
  })();
})();
