/* ============================================================
   Desktop Snow — перспективное снежное поле первого экрана
   Canvas 2D + heightmap в экранно-перспективной сетке.
   Без зависимостей. Цель: стабильные 60 FPS.

   Слои:
     1. статичный «запечённый» снег: градиент глубины + дюны
        (value-noise в мировых координатах) + зерно — считается
        один раз на resize, поэтому кадр стоит почти ничего;
     2. деформация от курсора: вмятина + валик, с заметанием;
     3. снегопад (3 слоя) и редкие искры.
   ============================================================ */
(function () {
  'use strict';

  var canvas = document.getElementById('snowfield');
  if (!canvas) return;
  var hero = canvas.parentElement;
  var ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  var snowCanvas = document.getElementById('snowfall');
  var sctx = snowCanvas ? snowCanvas.getContext('2d', { alpha: true }) : null;

  /* ---------------- сцена ---------------- */

  var HORIZON = 0.36;
  var COLS = 320;
  var ROWS = 176;
  var Z_NEAR = 1;
  var Z_FAR = 18;
  var INV_NEAR = 1 / Z_NEAR;
  var INV_FAR = 1 / Z_FAR;

  var LX = -0.45, LY = 0.78, LZ = 0.42;
  var LLEN = Math.sqrt(LX * LX + LY * LY + LZ * LZ);
  LX /= LLEN; LY /= LLEN; LZ /= LLEN;

  var SLOPE_K = 0.65;     // крутизна рельефа в нормалях
  var DUNE_GAIN = 1.85;   // усиление статичных дюн (только для нормалей)
  var DENT_K = 34;        // тень внутри следа
  var RIDGE_K = 30;       // блик на валике
  var AMBIENT = 0.66;
  var DIFFUSE = 0.42;

  var C_NEAR = [214, 236, 255];   // #d6ecff — передний план
  var C_FAR = [16, 37, 60];       // #10253c — у горизонта
  var C_SKY = [13, 34, 56];       // #0d2238 — небо на линии горизонта
  var C_DENT = [29, 59, 92];      // #1d3b5c
  var C_DENT_DEEP = [43, 82, 122];// #2b527a
  var C_FROST = [244, 250, 255];  // #f4faff

  var PRESETS = {
    light:  { r: 0.019, d: 0.016, lift: 0.013, wind: 0.55, decay: 1.9 },
    medium: { r: 0.031, d: 0.026, lift: 0.019, wind: 1.0,  decay: 1.55 },
    deep:   { r: 0.046, d: 0.038, lift: 0.027, wind: 1.35, decay: 1.25 }
  };
  var level = 'medium';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var debug = /[?&]debug/.test(location.search);

  /* ---------------- состояние ---------------- */

  var W = 0, H = 0, DPR = 1;
  var bw = 0, bh = 0, bhz = 0;
  var S = 0.5;

  var field = new Float32Array(COLS * ROWS);     // деформация, мировые единицы
  var dune = new Float32Array(COLS * ROWS);      // запечённый рельеф
  var nX = new Float32Array(COLS * ROWS);        // нормаль деформации по X (узлы)
  var nZ = new Float32Array(COLS * ROWS);        // нормаль деформации по Z (узлы)

  var Z = new Float32Array(ROWS);
  var CS = new Float32Array(ROWS);               // ширина ячейки в мире
  var CD = new Float32Array(ROWS);               // глубина ячейки в мире

  /* запечённый кадр поля (цвет + нормаль + базовая яркость) */
  var sR = null, sG = null, sB = null;           // цвета
  var sNx = null, sNz = null;                    // нормали рельефа
  var sDim = null;                               // базовая яркость (AMBIENT + DIFFUSE*diff)

  var colA = new Int32Array(1);
  var colN = new Int32Array(1);
  var colF = new Float32Array(1);
  var rowA = new Int32Array(1);
  var rowB = new Int32Array(1);
  var rowF = new Float32Array(1);
  var rowG = new Int32Array(1);
  var rowW = new Float32Array(1);
  var rowD = new Float32Array(1);

  var off = document.createElement('canvas');
  var octx = off.getContext('2d');
  var imgData = null;
  var data = null;
  var data32 = null;

  var drifts = document.createElement('canvas');
  var dctx = drifts.getContext('2d');

  var gLo = ROWS, gHi = -1;
  var dirtyLo = 0, dirtyHi = 0;
  var dirty = true;

  var flakes = [];
  var sparkles = [];
  var time = 0;
  var raf = 0;
  var lastTs = 0;
  var lastMove = -1e9;
  var fps = 0, fpsAcc = 0, fpsFrames = 0;
  var idleSkip = 0;
  var peakShadeMs = 0;

  var pointer = { x: 0, y: 0, active: false };

  /* ---------------- шум ---------------- */

  function hash2(ix, iy) {
    var h = (ix * 374761393 + iy * 668265263) | 0;
    h = (h ^ (h >> 13)) | 0;
    h = (h * 1274126177) | 0;
    h = h ^ (h >> 16);
    return (h >>> 0) / 4294967296;
  }

  function smoothT(t) { return t * t * (3 - 2 * t); }

  function vnoise(x, y) {
    var x0 = Math.floor(x), y0 = Math.floor(y);
    var fx = smoothT(x - x0), fy = smoothT(y - y0);
    var a = hash2(x0, y0), b = hash2(x0 + 1, y0);
    var c = hash2(x0, y0 + 1), d = hash2(x0 + 1, y0 + 1);
    var t1 = a + (b - a) * fx;
    var t2 = c + (d - c) * fx;
    return t1 + (t2 - t1) * fy;
  }

  function fbm(x, y) {
    return vnoise(x, y) * 0.62 +
           vnoise(x * 2.17 + 13.7, y * 2.17 - 8.1) * 0.26 +
           vnoise(x * 4.9 - 5.3, y * 4.9 + 3.9) * 0.12;
  }

  /* ---------------- геометрия ---------------- */

  function buildRows() {
    var r;
    for (r = 0; r < ROWS; r++) {
      var t = r / (ROWS - 1);
      Z[r] = 1 / (INV_FAR + t * (INV_NEAR - INV_FAR));
    }
    for (r = 0; r < ROWS; r++) {
      CS[r] = (2 * Z[r]) / COLS;
      var zp = Z[Math.max(0, r - 1)];
      var zn = Z[Math.min(ROWS - 1, r + 1)];
      CD[r] = Math.abs(zn - zp) / 2;
    }
  }

  /* рельеф: дюны в мировых координатах — перспектива получается сама */
  function buildDunes() {
    for (var r = 0; r < ROWS; r++) {
      var t = r / (ROWS - 1);
      var wz = Z[r];
      var base = r * COLS;
      /* косые заструги: домен шума повёрнут, поэтому гребни уходят в перспективу */
      var ca = Math.cos(0.46), sa = Math.sin(0.46);
      for (var c = 0; c < COLS; c++) {
        var wx = ((c / (COLS - 1)) * 2 - 1) * wz * 0.9;
        var u = wx * ca - wz * sa;
        var v = wx * sa + wz * ca;
        var big = fbm(u * 3.6, v * 1.25) - 0.5;
        var small = fbm(u * 11.5 + 3.7, v * 5.2 + 7.3) - 0.5;
        var fine = fbm(u * 27 + 11.1, v * 13 + 5.9) - 0.5;
        var h = big * 0.17 + small * 0.055 + fine * 0.020;
        /* у горизонта снег ровнее — дюны «замываются» дымкой */
        dune[base + c] = h * (0.55 + 0.45 * t);
      }
    }
  }

  function buildTables() {
    var x, y;

    colA = new Int32Array(bw);
    colN = new Int32Array(bw);
    colF = new Float32Array(bw);
    for (x = 0; x < bw; x++) {
      var gx = (x / (bw - 1 || 1)) * (COLS - 1);
      var i0 = Math.floor(gx);
      if (i0 > COLS - 1) i0 = COLS - 1;
      colA[x] = i0;
      colN[x] = (i0 + 1 <= COLS - 1) ? 1 : 0;
      colF[x] = gx - i0;
    }

    rowA = new Int32Array(bh);
    rowB = new Int32Array(bh);
    rowF = new Float32Array(bh);
    rowG = new Int32Array(bh);
    rowW = new Float32Array(bh);
    rowD = new Float32Array(bh);
    for (y = bhz; y < bh; y++) {
      var t = (y - bhz) / (bh - bhz || 1);
      var gr = t * (ROWS - 1);
      var r0 = Math.floor(gr);
      if (r0 > ROWS - 1) r0 = ROWS - 1;
      var r1 = Math.min(r0 + 1, ROWS - 1);
      rowA[y] = r0 * COLS;
      rowB[y] = r1 * COLS;
      rowF[y] = gr - r0;
      rowG[y] = r0;
      rowW[y] = Math.max(0.0001, CS[r0] * SLOPE_K);
      rowD[y] = Math.max(0.0001, CD[r0] * SLOPE_K);
    }
  }

  /* ---------------- запекание статичного снега ---------------- */

  function bakeStatic() {
    var n = bw * bh;
    if (!sR || sR.length !== n) {
      sR = new Uint8ClampedArray(n);
      sG = new Uint8ClampedArray(n);
      sB = new Uint8ClampedArray(n);
      sNx = new Float32Array(n);
      sNz = new Float32Array(n);
      sDim = new Float32Array(n);
    }

    for (var y = bhz; y < bh; y++) {
      var ia0 = rowA[y], ib0 = rowB[y], fy = rowF[y];
      var g = rowG[y];
      var invCw = 1 / rowW[y];
      var invCd = 1 / rowD[y];
      var t = (y - bhz) / (bh - bhz || 1);

      /* цвет поверхности по глубине */
      var tt = Math.pow(t, 0.72);
      var cr0 = C_FAR[0] + (C_NEAR[0] - C_FAR[0]) * tt;
      var cg0 = C_FAR[1] + (C_NEAR[1] - C_FAR[1]) * tt;
      var cb0 = C_FAR[2] + (C_NEAR[2] - C_FAR[2]) * tt;

      /* дымка у горизонта: цвет сходится с небом, шва нет */
      var haze = Math.pow(1 - t, 7) * 0.9;
      var skyMix = 1 - Math.min(1, t / 0.06);
      var mixSky = skyMix * 0.9 + haze * 0.1;
      cr0 += (C_SKY[0] - cr0) * mixSky;
      cg0 += (C_SKY[1] - cg0) * mixSky;
      cb0 += (C_SKY[2] - cb0) * mixSky;

      var p = (y * bw) << 2;
      var i = y * bw;

      for (var x = 0; x < bw; x++, p += 4, i++) {
        var ca = colA[x], na = colN[x], fx = colF[x];

        var a = dune[ia0 + ca];
        var b = dune[ia0 + ca + na];
        var c = dune[ib0 + ca];
        var d = dune[ib0 + ca + na];

        var dhdc = ((b - a) * (1 - fy) + (d - c) * fy) * DUNE_GAIN;
        var dhdr = ((c - a) * (1 - fx) + (d - b) * fx) * DUNE_GAIN;

        var nx = -dhdc * invCw;
        var nz = -dhdr * invCd;
        var invLen = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
        var diff = (nx * LX + LY + nz * LZ) * invLen;
        var dim = AMBIENT + DIFFUSE * diff;

        sNx[i] = nx;
        sNz[i] = nz;
        sDim[i] = dim;

        var grain = (hash2(x * 7 + 11, y * 13 + 5) - 0.5) * 9;
        var fine = (hash2(x * 31 + 3, y * 17 + 29) - 0.5) * 5;

        sR[i] = cr0 * dim + grain + fine;
        sG[i] = cg0 * dim + grain + fine;
        sB[i] = cb0 * dim + grain * 0.9 + fine * 0.9;
      }
    }
  }

  function buildDrifts() {
    drifts.width = Math.max(2, Math.round(bw * 0.62));
    drifts.height = Math.max(2, Math.round((bh - bhz) * 0.62));
    var w = drifts.width, h = drifts.height;
    dctx.clearRect(0, 0, w, h);

    var blobs = [
      [0.16, 0.46, 0.30, 0.22, 0.045],
      [0.54, 0.34, 0.40, 0.26, 0.038],
      [0.87, 0.56, 0.26, 0.22, 0.042],
      [0.34, 0.82, 0.44, 0.30, 0.032]
    ];
    for (var i = 0; i < blobs.length; i++) {
      var b = blobs[i];
      var grd = dctx.createRadialGradient(b[0] * w, b[1] * h, 0, b[0] * w, b[1] * h, b[2] * w);
      grd.addColorStop(0, 'rgba(226, 242, 255, ' + b[4] + ')');
      grd.addColorStop(0.65, 'rgba(226, 242, 255, ' + (b[4] * 0.3) + ')');
      grd.addColorStop(1, 'rgba(226, 242, 255, 0)');
      dctx.fillStyle = grd;
      dctx.fillRect(0, 0, w, h);
    }

    /* мягкое свечение над линией горизонта */
    var hz = dctx.createLinearGradient(0, 0, 0, h * 0.30);
    hz.addColorStop(0, 'rgba(125, 211, 252, 0)');
    hz.addColorStop(0.45, 'rgba(125, 211, 252, 0.17)');
    hz.addColorStop(1, 'rgba(125, 211, 252, 0)');
    dctx.fillStyle = hz;
    dctx.fillRect(0, 0, w, h * 0.22);

    /* нижняя кромка темнее — контент читается */
    var bot = dctx.createLinearGradient(0, h * 0.78, 0, h);
    bot.addColorStop(0, 'rgba(4, 11, 22, 0)');
    bot.addColorStop(1, 'rgba(4, 11, 22, 0.16)');
    dctx.fillStyle = bot;
    dctx.fillRect(0, h * 0.78, w, h * 0.22);
  }

  /* ---------------- resize ---------------- */

  function resize() {
    var rect = hero.getBoundingClientRect();
    W = Math.max(320, Math.round(rect.width));
    H = Math.max(280, Math.round(rect.height));
    DPR = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.imageSmoothingEnabled = true;

    if (snowCanvas) {
      snowCanvas.width = Math.round(W * DPR);
      snowCanvas.height = Math.round(H * DPR);
      sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }

    S = W > 1500 ? 0.46 : 0.52;
    var nw = Math.max(300, Math.round(W * S));
    var nh = Math.max(220, Math.round(H * S));

    if (nw !== bw || nh !== bh) {
      bw = nw;
      bh = nh;
      bhz = Math.round(nh * HORIZON);
      off.width = bw;
      off.height = bh;
      imgData = octx.createImageData(bw, bh);
      data = imgData.data;
      data32 = new Uint32Array(data.buffer);
      sR = null;
      buildRows();
      buildDunes();
      buildTables();
      bakeStatic();
    } else {
      buildRows();
      buildTables();
      bakeStatic();
    }

    buildDrifts();
    buildFlakes();
    buildSparkles();

    markAllDirty();

    if (reduceMotion) {
      flush();
      drawStatic();
    }
  }

  /* ---------------- деформация ---------------- */

  function clampH(v) {
    if (v > 0.075) return 0.075;
    if (v < -0.09) return -0.09;
    return v;
  }

  function markRows(g0, g1) {
    if (g1 < g0) return;
    var y0 = Math.floor(bhz + (g0 / (ROWS - 1)) * (bh - bhz)) - 1;
    var y1 = Math.ceil(bhz + ((g1 + 1) / (ROWS - 1)) * (bh - bhz)) + 1;
    if (y0 < bhz) y0 = bhz;
    if (y1 > bh - 1) y1 = bh - 1;
    if (dirty) {
      if (y0 < dirtyLo) dirtyLo = y0;
      if (y1 > dirtyHi) dirtyHi = y1;
    } else {
      dirtyLo = y0;
      dirtyHi = y1;
      dirty = true;
    }
  }

  function markAllDirty() {
    dirtyLo = bhz;
    dirtyHi = bh - 1;
    dirty = true;
  }

  function stampScreen(x, y) {
    var hz = H * HORIZON;
    if (y < hz + 4 || y > H) return;

    var bx = (x / W) * bw;
    var by = bhz + ((y - hz) / (H - hz)) * (bh - bhz);
    if (by < bhz || by > bh - 1) return;

    var gc = (bx / bw) * (COLS - 1) + (Math.random() - 0.5) * 0.12;
    var gr = ((by - bhz) / (bh - bhz)) * (ROWS - 1) + (Math.random() - 0.5) * 0.12;
    stamp(gc, gr, 0.96 + Math.random() * 0.08);
  }

  function stamp(gc, gr, mul) {
    var cfg = PRESETS[level];
    mul = mul || 1;
    var rr = gr < 0 ? 0 : (gr > ROWS - 1 ? ROWS - 1 : Math.round(gr));
    var dc = Math.max(0.9, cfg.r / (CS[rr] || 0.01));
    var dr = Math.max(0.9, cfg.r / (CD[rr] || 0.01));

    var c0 = Math.max(0, Math.floor(gc - dc * 2.1));
    var c1 = Math.min(COLS - 1, Math.ceil(gc + dc * 2.1));
    var r0 = Math.max(0, Math.floor(gr - dr * 2.1));
    var r1 = Math.min(ROWS - 1, Math.ceil(gr + dr * 2.1));

    for (var j = r0; j <= r1; j++) {
      var base = j * COLS;
      var dy = (j - gr) / dr;
      var dy2 = dy * dy;
      for (var i = c0; i <= c1; i++) {
        var dx = (i - gc) / dc;
        var d2 = dx * dx + dy2;
        if (d2 > 2.7) continue;
        var v = field[base + i];
        if (d2 < 1) {
          /* вмятина: максимум по штампам, иначе перекрытия дают «гофру» */
          var dent = cfg.d * mul * Math.pow(1 - d2, 1.5);
          if (v > -dent) v = -dent;
        } else if (d2 < 4.2) {
          /* валик вытесненного снега по внешнему краю */
          var k = Math.sqrt(d2);
          /* валик — гладкий гауссов валок вокруг вмятины, набирается как
             максимум (перекрывающиеся штампы не суммируются в «бусины») */
          var gk = (k - 1.5) * 1.7;
          var ridge = cfg.lift * mul * Math.exp(-gk * gk);
          if (v < ridge) v = ridge;
        }
        field[base + i] = clampH(v);
      }
    }

    if (r0 < gLo) gLo = r0;
    if (r1 > gHi) gHi = r1;
    markRows(r0, r1);
  }

  function decay(dt) {
    if (gHi < gLo) return;
    var k = Math.exp(-dt / PRESETS[level].decay);
    var alive = false;

    for (var r = gLo; r <= gHi; r++) {
      var base = r * COLS;
      for (var c = 0; c < COLS; c++) {
        var v = field[base + c];
        if (v === 0) continue;
        v *= k;
        if (v < 0.00022 && v > -0.00022) {
          field[base + c] = 0;
        } else {
          field[base + c] = v;
          alive = true;
        }
      }
    }

    markRows(gLo, gHi);
    if (!alive) { gLo = ROWS; gHi = -1; }
  }

  /* ---------------- композит: запечённый снег + следы ---------------- */

  function shade(y0, y1) {
    if (y0 < bhz) y0 = bhz;
    if (y1 > bh - 1) y1 = bh - 1;
    var t0 = performance.now();
    var u32 = data32;

    for (var y = y0; y <= y1; y++) {
      var ia0 = rowA[y], ib0 = rowB[y], fy = rowF[y];
      var p = y * bw;
      var i = y * bw;

      for (var x = 0; x < bw; x++, p++, i++) {
        var ca = colA[x], na = colN[x];
        var a = field[ia0 + ca];
        var b = field[ia0 + ca + na];
        var c = field[ib0 + ca];
        var d = field[ib0 + ca + na];

        var sr = sR[i], sg = sG[i], sb = sB[i];

        if ((a === 0) && (b === 0) && (c === 0) && (d === 0)) {
          u32[p] = 0xff000000 | (sb << 16) | (sg << 8) | sr;
          continue;
        }

        var fx = colF[x];
        var il = rowA[y] + ca;
        var ir = rowB[y] + ca;

        /* билинейная интерполяция нормалей узлов — гладко по всей клетке */
        var nxa = nX[il], nxb = nX[il + na], nxc = nX[ir], nxd = nX[ir + na];
        var nza = nZ[il], nzb = nZ[il + na], nzc = nZ[ir], nzd = nZ[ir + na];
        var nx = sNx[i] + (nxa + (nxb - nxa) * fx) * (1 - fy) + (nxc + (nxd - nxc) * fx) * fy;
        var nz = sNz[i] + (nza + (nzb - nza) * fx) * (1 - fy) + (nzc + (nzd - nzc) * fx) * fy;
        var invLen = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
        var diff = (nx * LX + LY + nz * LZ) * invLen;

        var factor = (AMBIENT + DIFFUSE * diff) / (sDim[i] || 1);

        var h = a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
        var shadow = 0, frost = 0;

        if (h < 0) {
          shadow = -h * DENT_K;
          if (shadow > 1) shadow = 1;
          factor *= 1 - 0.16 * shadow;
        } else if (h > 0) {
          var rel = h * RIDGE_K;
          if (rel > 1) rel = 1;
          factor *= 1 + 0.14 * rel;
          if (diff > 0) {
            var s2 = diff * diff;
            frost = rel * s2 * s2 * diff * 1.7;
            if (frost > 1) frost = 1;
          }
        }

        var cr = sr * factor;
        var cg = sg * factor;
        var cb = sb * factor;

        if (shadow > 0) {
          var sm = shadow * 0.7;
          var dR = C_DENT[0] + (C_DENT_DEEP[0] - C_DENT[0]) * shadow;
          var dG = C_DENT[1] + (C_DENT_DEEP[1] - C_DENT[1]) * shadow;
          var dB = C_DENT[2] + (C_DENT_DEEP[2] - C_DENT[2]) * shadow;
          cr += (dR - cr) * sm;
          cg += (dG - cg) * sm;
          cb += (dB - cb) * sm;
        }
        if (frost > 0) {
          cr += (C_FROST[0] - cr) * frost;
          cg += (C_FROST[1] - cg) * frost;
          cb += (C_FROST[2] - cb) * frost;
        }

        cr = cr < 0 ? 0 : (cr > 255 ? 255 : cr | 0);
        cg = cg < 0 ? 0 : (cg > 255 ? 255 : cg | 0);
        cb = cb < 0 ? 0 : (cb > 255 ? 255 : cb | 0);

        u32[p] = 0xff000000 | (cb << 16) | (cg << 8) | cr;
      }
    }

    var ms = performance.now() - t0;
    if (ms > peakShadeMs) peakShadeMs = ms;
  }

  /* нормали деформации в УЗЛАХ сетки: билинейные разности по пикселям давали
     ромбовидную «гофру» с периодом клетки */
  function updateNormals() {
    if (gHi < gLo) return;
    var r0 = Math.max(1, gLo - 1);
    var r1 = Math.min(ROWS - 2, gHi + 1);
    for (var r = r0; r <= r1; r++) {
      var base = r * COLS;
      var kx = 1 / (2 * CS[r] * SLOPE_K);
      var kz = 1 / (2 * CD[r] * SLOPE_K);
      for (var c = 1; c < COLS - 1; c++) {
        var dhdc = (field[base + c + 1] - field[base + c - 1]) * 0.5;
        var dhdr = (field[base + COLS + c] - field[base - COLS + c]) * 0.5;
        nX[base + c] = -dhdc * kx;
        nZ[base + c] = -dhdr * kz;
      }
    }
  }

  function flush() {
    if (!dirty) return;
    var y0 = dirtyLo, y1 = dirtyHi;
    updateNormals();
    shade(y0, y1);
    octx.putImageData(imgData, 0, 0, 0, y0, bw, y1 - y0 + 1);
    blitRange(y0, y1);
    dirty = false;
  }

  /* ---------------- снегопад и искры ---------------- */

  function buildFlakes() {
    flakes.length = 0;
    var total = Math.round(Math.min(320, Math.max(90, (W * H) / 6200)));
    for (var i = 0; i < total; i++) {
      var l = Math.random();
      var layer = l < 0.44 ? 0 : (l < 0.76 ? 1 : 2);
      var rnd = Math.random();
      flakes.push({
        x: Math.random() * W,
        y: Math.random() * H,
        layer: layer,
        r: [0.55, 1.15, 2.0][layer] * (0.55 + rnd * 1.35),
        vy: [15, 32, 58][layer] * (0.78 + rnd * 0.5),
        sway: [6, 12, 22][layer],
        sp: 0.5 + rnd * 0.9,
        ph: Math.random() * Math.PI * 2
      });
    }
  }

  function buildSparkles() {
    sparkles.length = 0;
    var n = Math.round(Math.min(64, Math.max(16, (W * H) / 26000)));
    for (var i = 0; i < n; i++) {
      var t = Math.pow(Math.random(), 0.8);
      sparkles.push({
        x: Math.random() * W,
        y: H * HORIZON + t * (H - H * HORIZON),
        r: 0.5 + t * 1.2 + Math.random() * 0.5,
        ph: Math.random() * Math.PI * 2,
        sp: 0.5 + Math.random() * 1.6
      });
    }
  }

  function updateFlakes(dt) {
    var wind = (12 + 10 * Math.sin(time * 0.11)) * PRESETS[level].wind;
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      var depthK = f.layer === 0 ? 0.45 : (f.layer === 1 ? 0.85 : 1.3);
      f.y += f.vy * dt;
      f.x += (wind * depthK + Math.sin(time * f.sp + f.ph) * f.sway) * dt;
      if (f.y > H + 8) { f.y = -8; f.x = Math.random() * W; }
      if (f.x > W + 14) f.x -= W + 28;
      if (f.x < -14) f.x += W + 28;
    }
  }

  function drawFlakes() {
    if (!sctx) return;
    for (var layer = 0; layer < 3; layer++) {
      sctx.beginPath();
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        if (f.layer !== layer) continue;
        sctx.moveTo(f.x + f.r, f.y);
        sctx.arc(f.x, f.y, f.r, 0, 6.2832);
      }
      sctx.fillStyle = ['rgba(226,242,255,0.30)', 'rgba(232,246,255,0.5)', 'rgba(244,250,255,0.78)'][layer];
      sctx.fill();
    }
  }

  function drawSparkles() {
    if (!sctx) return;
    sctx.save();
    sctx.fillStyle = 'rgba(250, 253, 255, 1)';
    for (var i = 0; i < sparkles.length; i++) {
      var s = sparkles[i];
      var a = Math.sin(time * s.sp + s.ph);
      a = a * a * a;
      if (a < 0.03) continue;
      sctx.globalAlpha = 0.6 * a;
      sctx.beginPath();
      sctx.arc(s.x, s.y, s.r, 0, 6.2832);
      sctx.fill();
    }
    sctx.restore();
  }

  /* ---------------- отрисовка ---------------- */

  /* блит только изменившейся полосы heightmap — кадр стоит почти ничего */
  function blitRange(y0, y1) {
    if (y0 < bhz) y0 = bhz;
    if (y1 > bh - 1) y1 = bh - 1;
    if (y1 < y0) return;

    var sy = H * HORIZON;
    var sh = H - sy;
    var t0 = (y0 - bhz) / (bh - bhz);
    var t1 = (y1 + 1 - bhz) / (bh - bhz);
    var dy = Math.floor(sy + t0 * sh);
    var dh = Math.ceil((t1 - t0) * sh) + 1;
    if (dy + dh > H) dh = H - dy;

    ctx.drawImage(off, 0, y0, bw, y1 - y0 + 1, 0, dy, W, dh);
    ctx.drawImage(drifts, 0, Math.floor(t0 * drifts.height),
      drifts.width, Math.max(1, Math.ceil((t1 - t0) * drifts.height)),
      0, dy, W, dh);
  }

  function blitField() {
    blitRange(bhz, bh - 1);
  }

  function drawSnow() {
    if (!sctx) return;
    sctx.clearRect(0, 0, W, H);
    drawSparkles();
    drawFlakes();
  }

  function drawStatic() {
    blitField();
    if (sctx) sctx.clearRect(0, 0, W, H);
  }

  /* ---------------- цикл ---------------- */

  function frame(ts) {
    raf = requestAnimationFrame(frame);

    var dt = lastTs ? (ts - lastTs) / 1000 : 0.016;
    lastTs = ts;
    if (dt > 0.05) dt = 0.05;
    if (dt <= 0) dt = 0.016;
    time += dt;

    fpsAcc += dt;
    fpsFrames++;
    if (fpsAcc >= 0.5) {
      fps = fpsFrames / fpsAcc;
      fpsAcc = 0;
      fpsFrames = 0;
    }

    decay(dt);
    updateFlakes(dt);

    var idle = (time * 1000 - lastMove) > 420;
    if (dirty) {
      if (idle) {
        idleSkip++;
        if (idleSkip % 2 === 0) flush();
      } else {
        idleSkip = 0;
        flush();
      }
    }

    drawSnow();
  }

  /* ---------------- ввод ---------------- */

  function isInteractive(el) {
    return !!(el && el.closest && el.closest('a, button, input, select, textarea'));
  }

  function onPointer(e) {
    if (isInteractive(e.target)) { pointer.active = false; return; }

    var rect = hero.getBoundingClientRect();
    var x = e.clientX - rect.left;
    var y = e.clientY - rect.top;
    var hz = H * HORIZON;
    if (y < hz + 4 || y > H) { pointer.active = false; return; }

    if (pointer.active) {
      var dx = x - pointer.x;
      var dy = y - pointer.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var steps = Math.min(48, Math.max(1, Math.round(dist / 5)));
      for (var i = 1; i <= steps; i++) {
        stampScreen(pointer.x + (dx * i) / steps, pointer.y + (dy * i) / steps);
      }
    } else {
      stampScreen(x, y);
    }

    pointer.x = x;
    pointer.y = y;
    pointer.active = true;
    lastMove = time * 1000;
  }

  function onLeave() { pointer.active = false; }

  /* ---------------- события ---------------- */

  hero.addEventListener('pointermove', onPointer, { passive: true });
  hero.addEventListener('pointerdown', onPointer, { passive: true });
  hero.addEventListener('pointerleave', onLeave, { passive: true });
  hero.addEventListener('pointercancel', onLeave, { passive: true });

  window.addEventListener('snowdepth', function (e) {
    var next = e.detail && e.detail.level;
    if (PRESETS[next]) level = next;
  });

  var resizeTimer = 0;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 140);
  }

  if ('ResizeObserver' in window) {
    new ResizeObserver(onResize).observe(hero);
  } else {
    window.addEventListener('resize', onResize);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    } else if (!reduceMotion && !raf) {
      lastTs = 0;
      raf = requestAnimationFrame(frame);
    }
  });

  /* ---------------- запуск ---------------- */

  resize();

  if (!reduceMotion) raf = requestAnimationFrame(frame);

  if (debug) {
    window.__snowHero = {
      preset: function (name) { if (PRESETS[name]) level = name; return level; },
      stampAt: function (x, y) { stampScreen(x, y); },
      resetPeak: function () { peakShadeMs = 0; return 'ok'; },
      bench: function (runs) {
        runs = runs || 5;
        var t0 = performance.now();
        for (var k = 0; k < runs; k++) shade(bhz, bh - 1);
        return Math.round(((performance.now() - t0) / runs) * 100) / 100;
      },
      probe: function () {
        var mn = 9, mx = -9, sum = 0, n = 0;
        for (var i = 0; i < dune.length; i++) {
          var v = dune[i];
          if (v < mn) mn = v;
          if (v > mx) mx = v;
          sum += v; n++;
        }
        var out = { duneMin: mn, duneMax: mx, duneMean: sum / n };
        var gr = Math.round(ROWS * 0.9);
        var dm = 0, dm2 = 0, kk = 0;
        for (var c2 = 10; c2 < COLS - 10; c2++) { var vv = dune[gr * COLS + c2]; dm += vv; dm2 += vv * vv; kk++; }
        dm /= kk; dm2 /= kk;
        out.duneRowStd = Math.sqrt(dm2 - dm * dm);
        var ny = Math.round(bhz + 0.85 * (bh - bhz));
        var nm = 0, nm2 = 0, k3 = 0;
        for (var x3 = 40; x3 < bw - 40; x3 += 3) { var q = sNx[ny * bw + x3]; nm += q; nm2 += q * q; k3++; }
        nm /= k3; nm2 /= k3;
        out.sNxStd = Math.sqrt(nm2 - nm * nm);
        out.sNxMean = nm;
        /* разброс яркости в запечённом слое на трёх полосах */
        var bands = [0.3, 0.55, 0.85];
        out.lum = bands.map(function (t) {
          var y = Math.round(bhz + t * (bh - bhz));
          var m = 0, m2 = 0, k = 0;
          for (var x = 40; x < bw - 40; x += 3) {
            var v2 = sR[y * bw + x];
            m += v2; m2 += v2 * v2; k++;
          }
          m /= k; m2 /= k;
          return { t: t, mean: Math.round(m * 10) / 10, std: Math.round(Math.sqrt(m2 - m * m) * 100) / 100 };
        });
        return out;
      },
      stats: function () {
        var maxDent = 0, maxRidge = 0, sum = 0, nonZero = 0;
        for (var i = 0; i < field.length; i++) {
          var v = field[i];
          if (v < maxDent) maxDent = v;
          if (v > maxRidge) maxRidge = v;
          if (v !== 0) { nonZero++; sum += Math.abs(v); }
        }
        return {
          level: level,
          fps: Math.round(fps * 10) / 10,
          peakShadeMs: Math.round(peakShadeMs * 10) / 10,
          nonZeroCells: nonZero,
          maxDent: Math.round(maxDent * 10000) / 10000,
          maxRidge: Math.round(maxRidge * 10000) / 10000,
          sumAbs: Math.round(sum * 10000) / 10000,
          band: [gLo, gHi],
          buffer: [bw, bh, bhz],
          view: [W, H, Math.round(DPR * 100) / 100],
          flakes: flakes.length
        };
      }
    };
  }
})();
