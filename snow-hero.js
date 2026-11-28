/* ============================================================
   Desktop Snow — снежное поле первого экрана
   WebGL: heightmap в текстуре (R16F / float, LINEAR) + GLSL-шейдер.
   Fallback: гладкий Canvas2D (билинейная выборка, без сетки).
   Без зависимостей.
   ============================================================ */
(function () {
  'use strict';

  var canvas = document.getElementById('snowfield');
  if (!canvas) return;
  var hero = canvas.parentElement;
  var snowCanvas = document.getElementById('snowfall');
  var sctx = snowCanvas ? snowCanvas.getContext('2d', { alpha: true }) : null;

  /* ---------------- сцена ---------------- */

  var HORIZON = 0.42;
  var COLS = 256;
  var ROWS = 160;
  var Z_NEAR = 1;
  var Z_FAR = 20;
  var INV_NEAR = 1 / Z_NEAR;
  var INV_FAR = 1 / Z_FAR;

  var SLOPE = 0.72;          // усиление нормали от следов
  var DUNE_SLOPE = 0.78;     // усиление нормали от заструг
  var TAU = 1.70;            // заметание: 5 c → ~5 %
  var DIFFUSE_K = 0.022;    // лёгкая диффузия высот (бархатные края)

  var PRESETS = {
    light:  { r: 0.020, d: 0.014, lift: 0.009 },
    medium: { r: 0.030, d: 0.026, lift: 0.021 },
    deep:   { r: 0.045, d: 0.031, lift: 0.019 }
  };
  var level = 'medium';

  var C_FAR = [0.106, 0.180, 0.271];    // #1B2E45
  var C_NEAR = [0.427, 0.557, 0.690];   // #6D8EB0
  var C_DENT = [0.047, 0.094, 0.160];   // #0C1829
  var C_RIDGE = [0.839, 0.902, 0.969];  // #D6E6F7
  var C_SKY = [0.043, 0.082, 0.141];    // #0B1524

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var debug = /[?&]debug/.test(location.search);
  var forceNoGL = /[?&]nogl/.test(location.search);

  /* ---------------- состояние ---------------- */

  var W = 0, H = 0, DPR = 1;
  var Z = new Float32Array(ROWS);
  var CS = new Float32Array(ROWS);
  var CD = new Float32Array(ROWS);

  var ht = new Float32Array(COLS * ROWS);      // деформация (мировые единицы)
  var dune = new Float32Array(COLS * ROWS);    // статичный рельеф

  var gLo = ROWS, gHi = -1;
  var dirtyLo = 0, dirtyHi = 0, dirty = true;

  var time = 0, lastTs = 0, raf = 0;
  var lastMove = -1e9;
  var fps = 0, fpsAcc = 0, fpsFrames = 0;
  var peakShadeMs = 0, avgShadeMs = 0;
  var frozen = false;
  var simTime = 0, frameCount = 0;

  var pointer = { x: 0, y: 0, active: false, vx: 0 };
  var dbg = { events: 0, stamps: 0, skipped: 0, writes: 0, gcMin: 1e9, gcMax: -1e9 };

  /* ---------------- геометрия ---------------- */

  function buildRows() {
    for (var r = 0; r < ROWS; r++) {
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

  /* ---------------- шум и рельеф ---------------- */

  function hash2(ix, iy) {
    var h = (ix * 374761393 + iy * 668265263) | 0;
    h = (h ^ (h >> 13)) | 0;
    h = (h * 1274126177) | 0;
    return ((h ^ (h >> 16)) >>> 0) / 4294967296;
  }
  function smoothT(t) { return t * t * (3 - 2 * t); }
  function vnoise(x, y) {
    var x0 = Math.floor(x), y0 = Math.floor(y);
    var fx = smoothT(x - x0), fy = smoothT(y - y0);
    var a = hash2(x0, y0), b = hash2(x0 + 1, y0);
    var c = hash2(x0, y0 + 1), d = hash2(x0 + 1, y0 + 1);
    var t1 = a + (b - a) * fx, t2 = c + (d - c) * fx;
    return t1 + (t2 - t1) * fy;
  }
  function fbm(x, y) {
    return vnoise(x, y) * 0.62 +
           vnoise(x * 2.17 + 13.7, y * 2.17 - 8.1) * 0.26 +
           vnoise(x * 4.9 - 5.3, y * 4.9 + 3.9) * 0.12;
  }

  function buildDunes() {
    var ca = Math.cos(0.44), sa = Math.sin(0.44);
    for (var r = 0; r < ROWS; r++) {
      var t = r / (ROWS - 1);
      var wz = Z[r];
      var base = r * COLS;
      for (var c = 0; c < COLS; c++) {
        var wx = ((c / (COLS - 1)) * 2 - 1) * wz * 0.9;
        var u = wx * ca - wz * sa;
        var v = wx * sa + wz * ca;
        var h = (fbm(u * 3.6, v * 1.25) - 0.5) * 0.075 +
                (fbm(u * 11.5 + 3.7, v * 5.2 + 7.3) - 0.5) * 0.024 +
                (fbm(u * 27 + 11.1, v * 13 + 5.9) - 0.5) * 0.009;
        dune[base + c] = h * (0.55 + 0.45 * t);
      }
    }
  }

  /* ---------------- симуляция ---------------- */

  function clampH(v) {
    if (v > 0.075) return 0.075;
    if (v < -0.09) return -0.09;
    return v;
  }

  function markRows(g0, g1) {
    if (g1 < g0) return;
    if (g0 < gLo) gLo = g0;
    if (g1 > gHi) gHi = g1;
    var y0 = Math.max(0, g0 - 2);
    var y1 = Math.min(ROWS - 1, g1 + 2);
    if (dirty) {
      if (y0 < dirtyLo) dirtyLo = y0;
      if (y1 > dirtyHi) dirtyHi = y1;
    } else {
      dirtyLo = y0; dirtyHi = y1; dirty = true;
    }
  }

  function markAll() {
    dirtyLo = 0; dirtyHi = ROWS - 1; dirty = true;
    gLo = 0; gHi = ROWS - 1;
  }

  function stamp(gc, gr) {
    var cfg = PRESETS[level];
    var rr = gr < 0 ? 0 : (gr > ROWS - 1 ? ROWS - 1 : Math.round(gr));
    var dc = Math.max(1.0, cfg.r / (CS[rr] || 0.01));
    var dr = Math.max(1.0, cfg.r / (CD[rr] || 0.01));

    var c0 = Math.max(0, Math.floor(gc - dc * 2.8));
    var c1 = Math.min(COLS - 1, Math.ceil(gc + dc * 2.8));
    var r0 = Math.max(0, Math.floor(gr - dr * 2.8));
    var r1 = Math.min(ROWS - 1, Math.ceil(gr + dr * 2.8));

    for (var j = r0; j <= r1; j++) {
      var base = j * COLS;
      var dy = (j - gr) / dr;
      var dy2 = dy * dy;
      for (var i = c0; i <= c1; i++) {
        var dx = (i - gc) / dc;
        var d2 = dx * dx + dy2;
        var k = d2 * 1.9;
        var kk = Math.sqrt(d2);
        var v = ht[base + i];

        /* вмятина: гауссов профиль, углубляем (min) по перекрытиям */
        var dent = -cfg.d * Math.exp(-k);
        if (dent < v) {
          v = dent;
        } else if (kk > 1.75 && v > -0.003) {
          /* валик только на нетронутом снегу, иначе он затирал бы чужой след */
          var rg = (kk - 2.15) * 1.1;
          var ridge = cfg.lift * Math.exp(-rg * rg);
          if (ridge > v) v = ridge;
        }

        ht[base + i] = clampH(v);
      }
    }

    dbg.writes += (c1 - c0 + 1) * (r1 - r0 + 1);
    dbg.gcMin = Math.min(dbg.gcMin, gc);
    dbg.gcMax = Math.max(dbg.gcMax, gc);
    markRows(r0, r1);
  }

  function stepSim(dt) {
    if (frozen || gHi < gLo) return;

    var dec = Math.exp(-dt / TAU);
    var alive = false;
    var r, c, base;

    /* заметание */
    for (r = gLo; r <= gHi; r++) {
      base = r * COLS;
      for (c = 0; c < COLS; c++) {
        var v = ht[base + c];
        if (v === 0) continue;
        v *= dec;
        if (v < 0.0002 && v > -0.0002) { ht[base + c] = 0; }
        else { ht[base + c] = v; alive = true; }
      }
    }

    /* диффузия к соседям — края всегда мягкие */
    if (alive && DIFFUSE_K > 0) {
      for (r = gLo; r <= gHi; r++) {
        base = r * COLS;
        var up = r > 0 ? -COLS : 0;
        var dn = r < ROWS - 1 ? COLS : 0;
        for (c = 1; c < COLS - 1; c++) {
          var i0 = base + c;
          var s = ht[i0 - 1] + ht[i0 + 1] + ht[i0 + up] + ht[i0 + dn];
          ht[i0] += (s * 0.25 - ht[i0]) * DIFFUSE_K;
        }
      }
    }

    markRows(gLo, gHi);
    if (!alive) { gLo = ROWS; gHi = -1; }
  }

  /* ---------------- WebGL ---------------- */

  var gl = null, isGL2 = false, prog = null, uniforms = {};
  var texDeform = null, texDune = null, glReady = false;
  var halfBuf = null, floatBuf = null;
  var f32 = new Float32Array(1), i32 = new Int32Array(f32.buffer), u16 = new Uint16Array(f32.buffer);

  function toHalf(v) {
    f32[0] = v;
    var x = i32[0];
    var sign = (x >> 16) & 0x8000;
    var exp = (x >> 23) & 0xff;
    var man = x & 0x7fffff;
    if (exp === 0xff) return sign | 0x7c00 | (man ? 0x200 : 0);
    var e = exp - 127 + 15;
    if (e >= 31) return sign | 0x7c00;
    if (e <= 0) {
      if (e < -10) return sign;
      man = (man | 0x800000) >> (1 - e);
      return sign | (man >> 13);
    }
    return sign | (e << 10) | (man >> 13);
  }

  var VERT = [
    'attribute vec2 aPos;',
    'void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }'
  ].join('\n');

  var FRAG = [
    'precision highp float;',
    'uniform sampler2D uDeform;',
    'uniform sampler2D uDune;',
    'uniform vec2 uRes;',
    'uniform vec2 uTexel;',
    'uniform vec2 uGrid;',
    'uniform float uHorizon;',
    'uniform float uTime;',
    'uniform float uNear;',
    'uniform float uFar;',
    'uniform float uSlope;',
    'uniform vec3 uColFar;',
    'uniform vec3 uColNear;',
    'uniform vec3 uColDent;',
    'uniform vec3 uColRidge;',
    'uniform vec3 uColSky;',
    'uniform float uShowH;',
    '',
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }',
    '',
    'void main(){',
    '  vec2 uv = gl_FragCoord.xy / uRes;',
    '  float sx = uv.x;',
    '  float sy = 1.0 - uv.y;',
    '  float a = smoothstep(uHorizon, uHorizon + 0.0022, sy);',
    '  if (a <= 0.001) { gl_FragColor = vec4(0.0); return; }',
    '',
    '  float t = clamp((sy - uHorizon) / (1.0 - uHorizon), 0.0, 1.0);',
    '  float invZ = 1.0 / uFar + t * (1.0 / uNear - 1.0 / uFar);',
    '  float Z = 1.0 / invZ;',
    '  float wx = (sx - 0.5) * 2.0 * Z;',
    '  float wz = Z;',
    '',
    '  vec2 hm = vec2(sx, t);',
    '  float h  = texture2D(uDeform, hm).r;',
    '  float hl = texture2D(uDeform, hm - vec2(uTexel.x, 0.0)).r;',
    '  float hr = texture2D(uDeform, hm + vec2(uTexel.x, 0.0)).r;',
    '  float hu = texture2D(uDeform, hm - vec2(0.0, uTexel.y)).r;',
    '  float hd = texture2D(uDeform, hm + vec2(0.0, uTexel.y)).r;',
    '',
    '  float dwx = max(2.0 * Z / uGrid.x, 1e-5);',
    '  float dwz = max(abs(Z * Z * (1.0 / uNear - 1.0 / uFar)) / uGrid.y, 1e-5);',
    '  float dhdx = (hr - hl) / (2.0 * dwx);',
    '  float dhdz = (hd - hu) / (2.0 * dwz);',
    '',
    '  vec2 dn = texture2D(uDune, hm).xy * 2.0 - 1.0;',
    '  vec3 N = normalize(vec3(dn.x - dhdx * uSlope, 1.0, dn.y - dhdz * uSlope));',
    '',
    '  vec3 L = normalize(vec3(-0.45, 0.78, 0.42));',
    '  float diff = clamp(dot(N, L), 0.0, 1.0);',
    '  float lum = 0.72 + 0.42 * diff;',
    '',
    '  vec3 base = mix(uColFar, uColNear, pow(t, 0.72));',
    '  vec3 col = base * lum;',
    '',
    '  float shadow = clamp(-h * 30.0, 0.0, 1.0);',
    '  float ridgeT = clamp(h * 55.0, 0.0, 1.0);',
    '  col = mix(col, uColDent, shadow * 0.66);',
    '',
    '  col = mix(col, uColRidge, ridgeT * 0.5);',
    '',
    '  vec2 cell = floor(vec2(wx, wz) * 85.0);',
    '  float rnd = hash(cell);',
    '  float tw = 0.5 + 0.5 * sin(uTime * 2.1 + rnd * 43.0);',
    '  float spark = smoothstep(0.9968, 1.0, rnd) * tw * smoothstep(0.06, 0.35, t);',
    '  col += spark * vec3(0.65, 0.80, 0.95) * 0.85;',
    '',
    '  col = mix(uColSky, col, smoothstep(0.0, 0.13, t));',
    '  col += (hash(gl_FragCoord.xy + uTime) - 0.5) / 255.0;',
    '',
    '  if (uShowH > 0.5) { col = vec3(clamp(-h * 40.0, 0.0, 1.0), clamp(h * 40.0, 0.0, 1.0), 0.0); }',
    '  gl_FragColor = vec4(col, a);',
    '}'
  ].join('\n');

  function compile(type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('shader: ' + log);
    }
    return sh;
  }

  function initGL() {
    try {
      gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
      isGL2 = !!gl;
      if (!gl) {
        gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: false });
        if (gl) {
          var f = gl.getExtension('OES_texture_float');
          var fl = gl.getExtension('OES_texture_float_linear');
          if (!f || !fl) { gl = null; }
        }
      }
      if (!gl) return false;

      var vs = compile(gl.VERTEX_SHADER, VERT);
      var fs = compile(gl.FRAGMENT_SHADER, FRAG);
      prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
      gl.useProgram(prog);

      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      ['uDeform', 'uDune', 'uRes', 'uTexel', 'uGrid', 'uHorizon', 'uTime', 'uNear', 'uFar',
       'uSlope', 'uColFar', 'uColNear', 'uColDent', 'uColRidge', 'uColSky', 'uShowH'
      ].forEach(function (n) { uniforms[n] = gl.getUniformLocation(prog, n); });

      gl.uniform3fv(uniforms.uColFar, C_FAR);
      gl.uniform3fv(uniforms.uColNear, C_NEAR);
      gl.uniform3fv(uniforms.uColDent, C_DENT);
      gl.uniform3fv(uniforms.uColRidge, C_RIDGE);
      gl.uniform3fv(uniforms.uColSky, C_SKY);
      gl.uniform1f(uniforms.uHorizon, HORIZON);
      gl.uniform1f(uniforms.uNear, Z_NEAR);
      gl.uniform1f(uniforms.uFar, Z_FAR);
      gl.uniform1f(uniforms.uSlope, SLOPE);
      gl.uniform2f(uniforms.uGrid, COLS, ROWS);
      gl.uniform2f(uniforms.uTexel, 1 / COLS, 1 / ROWS);
      gl.uniform1i(uniforms.uDeform, 0);
      gl.uniform1i(uniforms.uDune, 1);
      gl.uniform1f(uniforms.uShowH, 0);

      texDeform = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texDeform);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      if (isGL2) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, COLS, ROWS, 0, gl.RED, gl.HALF_FLOAT, null);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, COLS, ROWS, 0, gl.LUMINANCE, gl.FLOAT, null);
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      /* нормали заструг: RGBA8, запекаются один раз */
      var duneBytes = new Uint8Array(COLS * ROWS * 4);
      buildDuneTexture(duneBytes);
      texDune = gl.createTexture();
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, texDune);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, COLS, ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, duneBytes);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      halfBuf = new Uint16Array(COLS * ROWS);
      floatBuf = new Float32Array(COLS * ROWS);
      glReady = true;
      return true;
    } catch (e) {
      gl = null;
      glReady = false;
      replaceCanvas();
      return false;
    }
  }

  /* WebGL-контекст нельзя заменить на 2d на том же элементе — делаем новый */
  function replaceCanvas() {
    var fresh = canvas.cloneNode(false);
    canvas.parentNode.replaceChild(fresh, canvas);
    canvas = fresh;
    hero = canvas.parentElement;
  }

  function buildDuneTexture(out) {
    var invCw = new Float32Array(ROWS), invCd = new Float32Array(ROWS);
    for (var r = 0; r < ROWS; r++) {
      invCw[r] = 1 / Math.max(1e-5, CS[r] * DUNE_SLOPE);
      invCd[r] = 1 / Math.max(1e-5, CD[r] * DUNE_SLOPE);
    }
    for (r = 0; r < ROWS; r++) {
      var c0 = r > 0 ? -COLS : 0;
      var c1 = r < ROWS - 1 ? COLS : 0;
      var base = r * COLS;
      for (var c = 0; c < COLS; c++) {
        var ci = Math.min(COLS - 1, c + 1);
        var cp = Math.max(0, c - 1);
        var dhdc = (dune[base + ci] - dune[base + cp]) / 2;
        var dhdr = (dune[base + c + c1] - dune[base + c + c0]) / 2;
        var nx = -dhdc * (invCw[r] + invCw[Math.min(ROWS - 1, r + 1)]) * 0.5;
        var nz = -dhdr * (invCd[r] + invCd[Math.min(ROWS - 1, r + 1)]) * 0.5;
        nx = Math.max(-1, Math.min(1, nx));
        nz = Math.max(-1, Math.min(1, nz));
        var o = (base + c) * 4;
        out[o] = (nx * 0.5 + 0.5) * 255;
        out[o + 1] = (nz * 0.5 + 0.5) * 255;
        out[o + 2] = 0;
        out[o + 3] = 255;
      }
    }
  }

  function uploadDeform(y0, y1) {
    if (!glReady) return;
    var n = (y1 - y0 + 1) * COLS;
    var off = y0 * COLS;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texDeform);
    if (isGL2) {
      for (var i = 0; i < n; i++) halfBuf[i] = toHalf(ht[off + i]);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y0, COLS, y1 - y0 + 1, gl.RED, gl.HALF_FLOAT, halfBuf.subarray(0, n));
    } else {
      for (i = 0; i < n; i++) floatBuf[i] = ht[off + i];
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y0, COLS, y1 - y0 + 1, gl.LUMINANCE, gl.FLOAT, floatBuf.subarray(0, n));
    }
  }

  function renderGL() {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uniforms.uRes, canvas.width, canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* ---------------- Canvas2D fallback (гладкий) ---------------- */

  var fb = null;

  function initFallback() {
    var ctx = canvas.getContext('2d');
    if (!ctx) return false;
    var off = document.createElement('canvas');
    fb = { ctx: ctx, off: off, octx: off.getContext('2d'), S: 0.42, bw: 0, bh: 0, img: null, data: null, u32: null,
           sR: null, sG: null, sB: null, sNx: null, sNz: null, sDim: null,
           colA: null, colN: null, colF: null, rowA: null, rowB: null, rowF: null, rowG: null };
    return true;
  }

  function fallbackBake() {
    var S = fb.S;
    var bw = Math.max(300, Math.round(W * S));
    var bh = Math.max(220, Math.round(H * S));
    fb.bw = bw; fb.bh = bh;
    fb.off.width = bw; fb.off.height = bh;
    fb.img = fb.octx.createImageData(bw, bh);
    fb.data = fb.img.data;
    fb.u32 = new Uint32Array(fb.data.buffer);

    var n = bw * bh;
    fb.sR = new Uint8ClampedArray(n);
    fb.sG = new Uint8ClampedArray(n);
    fb.sB = new Uint8ClampedArray(n);
    fb.sNx = new Float32Array(n);
    fb.sNz = new Float32Array(n);
    fb.sDim = new Float32Array(n);

    fb.colA = new Int32Array(bw);
    fb.colN = new Int32Array(bw);
    fb.colF = new Float32Array(bw);
    fb.rowA = new Int32Array(bh);
    fb.rowB = new Int32Array(bh);
    fb.rowF = new Float32Array(bh);
    fb.rowG = new Int32Array(bh);

    var x, y, i;
    for (x = 0; x < bw; x++) {
      var gx = (x / (bw - 1)) * (COLS - 1);
      var i0 = Math.min(COLS - 1, Math.floor(gx));
      fb.colA[x] = i0;
      fb.colN[x] = i0 + 1 <= COLS - 1 ? 1 : 0;
      fb.colF[x] = gx - i0;
    }

    var hz = Math.round(bh * HORIZON);
    for (y = hz; y < bh; y++) {
      var t = (y - hz) / (bh - hz);
      var gr = t * (ROWS - 1);
      var r0 = Math.min(ROWS - 1, Math.floor(gr));
      var r1 = Math.min(r0 + 1, ROWS - 1);
      fb.rowA[y] = r0 * COLS;
      fb.rowB[y] = r1 * COLS;
      fb.rowF[y] = gr - r0;
      fb.rowG[y] = r0;
    }

    var Lx = -0.45, Ly = 0.78, Lz = 0.42;
    var ll = Math.sqrt(Lx * Lx + Ly * Ly + Lz * Lz);
    Lx /= ll; Ly /= ll; Lz /= ll;

    for (y = hz; y < bh; y++) {
      var tt = Math.pow((y - hz) / (bh - hz), 0.72);
      var br = C_FAR[0] + (C_NEAR[0] - C_FAR[0]) * tt;
      var bg = C_FAR[1] + (C_NEAR[1] - C_FAR[1]) * tt;
      var bb = C_FAR[2] + (C_NEAR[2] - C_FAR[2]) * tt;
      var ia0 = fb.rowA[y], ib0 = fb.rowB[y], fy = fb.rowF[y];
      var g = fb.rowG[y];
      var iw = 1 / Math.max(1e-5, CS[g] * DUNE_SLOPE);
      var id = 1 / Math.max(1e-5, CD[g] * DUNE_SLOPE);
      var p = y * bw;

      for (x = 0; x < bw; x++, p++) {
        var ca = fb.colA[x], na = fb.colN[x], fx = fb.colF[x];
        var a = dune[ia0 + ca], b = dune[ia0 + ca + na];
        var c = dune[ib0 + ca], d = dune[ib0 + ca + na];
        var dhdc = (b - a) * (1 - fy) + (d - c) * fy;
        var dhdr = (c - a) * (1 - fx) + (d - b) * fx;
        var nx = -dhdc * iw, nz = -dhdr * id;
        var invLen = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
        var diff = (nx * Lx + Ly + nz * Lz) * invLen;
        var dim = 0.72 + 0.42 * Math.max(0, diff);
        i = p;
        fb.sNx[i] = nx; fb.sNz[i] = nz; fb.sDim[i] = dim;
        var grain = (hash2(x * 7 + 11, y * 13 + 5) - 0.5) * 6;
        fb.sR[i] = br * dim * 255 + grain;
        fb.sG[i] = bg * dim * 255 + grain;
        fb.sB[i] = bb * dim * 255 + grain * 0.9;
      }
    }
    fb.hz = hz;
    fb.dirty = true;
  }

  function fallbackDraw(force) {
    if (!fb) return;
    if (!force && !dirty) return;
    var bw = fb.bw, bh = fb.bh, u32 = fb.u32;
    var hz = fb.hz;
    var y0 = force ? hz : Math.max(hz, Math.floor(hz + (dirtyLo / (ROWS - 1)) * (bh - hz)) - 2);
    var y1 = force ? bh - 1 : Math.min(bh - 1, Math.ceil(hz + (dirtyHi / (ROWS - 1)) * (bh - hz)) + 2);

    var Lx = -0.45, Ly = 0.78, Lz = 0.42;
    var ll = Math.sqrt(Lx * Lx + Ly * Ly + Lz * Lz);
    Lx /= ll; Ly /= ll; Lz /= ll;

    for (var y = y0; y <= y1; y++) {
      var ia0 = fb.rowA[y], ib0 = fb.rowB[y], fy = fb.rowF[y];
      var g = fb.rowG[y];
      var iw = 1 / Math.max(1e-5, CS[g] * SLOPE);
      var id = 1 / Math.max(1e-5, CD[g] * SLOPE);
      var p = y * bw;
      for (var x = 0; x < bw; x++, p++) {
        var ca = fb.colA[x], na = fb.colN[x];
        var a = ht[ia0 + ca], b = ht[ia0 + ca + na];
        var c = ht[ib0 + ca], d = ht[ib0 + ca + na];
        var sr = fb.sR[p], sg = fb.sG[p], sb = fb.sB[p];

        if (a === 0 && b === 0 && c === 0 && d === 0) {
          u32[p] = 0xff000000 | (sb << 16) | (sg << 8) | sr;
          continue;
        }

        var fx = fb.colF[x];
        var dhdc = (b - a) * (1 - fy) + (d - c) * fy;
        var dhdr = (c - a) * (1 - fx) + (d - b) * fx;
        var nx = fb.sNx[p] - dhdc * iw;
        var nz = fb.sNz[p] - dhdr * id;
        var invLen = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
        var diff = Math.max(0, (nx * Lx + Ly + nz * Lz) * invLen);
        var factor = (0.72 + 0.42 * diff) / (fb.sDim[p] || 1);

        var h = a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
        var cr = sr * factor, cg = sg * factor, cb = sb * factor;

        if (h < 0) {
          var sm = Math.min(1, -h * 26) * 0.62;
          cr += (C_DENT[0] * 255 - cr) * sm;
          cg += (C_DENT[1] * 255 - cg) * sm;
          cb += (C_DENT[2] * 255 - cb) * sm;
        } else if (h > 0) {
          var fr = Math.pow(diff, 5) * Math.min(1, h * 30) * 0.9;
          cr += (C_RIDGE[0] * 255 - cr) * fr;
          cg += (C_RIDGE[1] * 255 - cg) * fr;
          cb += (C_RIDGE[2] * 255 - cb) * fr;
        }

        cr = cr < 0 ? 0 : (cr > 255 ? 255 : cr | 0);
        cg = cg < 0 ? 0 : (cg > 255 ? 255 : cg | 0);
        cb = cb < 0 ? 0 : (cb > 255 ? 255 : cb | 0);
        u32[p] = 0xff000000 | (cb << 16) | (cg << 8) | cr;
      }
    }

    /* буфер низкого разрешения → апскейл с билинейным сглаживанием */
    if (force) fb.octx.putImageData(fb.img, 0, 0);
    else fb.octx.putImageData(fb.img, 0, 0, 0, y0, bw, y1 - y0 + 1);

    fb.ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    fb.ctx.clearRect(0, 0, W, H);
    fb.ctx.imageSmoothingEnabled = true;
    fb.ctx.drawImage(fb.off, 0, 0, bw, bh, 0, 0, W, H);
  }

  /* ---------------- снегопад (2D-канва поверх) ---------------- */

  var flakes = [];
  var sprites = [];
  var windX = 0;

  function makeSprite(size, soft) {
    var c = document.createElement('canvas');
    c.width = c.height = size;
    var x = c.getContext('2d');
    var g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(236, 246, 255, ' + soft + ')');
    g.addColorStop(0.45, 'rgba(224, 238, 255, ' + (soft * 0.5) + ')');
    g.addColorStop(1, 'rgba(224, 238, 255, 0)');
    x.fillStyle = g;
    x.fillRect(0, 0, size, size);
    return c;
  }

  function buildSnow() {
    sprites = [makeSprite(10, 0.6), makeSprite(16, 0.55), makeSprite(26, 0.45)];
    flakes.length = 0;
    var total = Math.round(Math.min(180, Math.max(60, (W * H) / 9000)));
    for (var i = 0; i < total; i++) {
      var l = Math.random();
      var layer = l < 0.5 ? 0 : (l < 0.82 ? 1 : 2);
      flakes.push({
        x: Math.random() * W,
        y: Math.random() * H,
        layer: layer,
        r: [2.6, 5, 9][layer] * (0.7 + Math.random() * 0.7),
        vy: [14, 28, 46][layer] * (0.8 + Math.random() * 0.5),
        sway: [6, 11, 18][layer],
        ph: Math.random() * 6.2832,
        sp: 0.4 + Math.random() * 0.9
      });
    }
  }

  function drawSnow(dt) {
    if (!sctx) return;
    sctx.clearRect(0, 0, W, H);
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      var depth = [0.45, 0.85, 1.3][f.layer];
      f.y += f.vy * dt;
      f.x += (windX * depth + Math.sin(time * f.sp + f.ph) * f.sway) * dt;
      if (f.y > H + 20) { f.y = -20; f.x = Math.random() * W; }
      if (f.x > W + 24) f.x -= W + 48;
      if (f.x < -24) f.x += W + 48;
      var s = sprites[f.layer];
      var d = f.r * 2;
      sctx.globalAlpha = [0.42, 0.5, 0.56][f.layer];
      sctx.drawImage(s, f.x - f.r, f.y - f.r, d, d);
    }
    sctx.globalAlpha = 1;
    windX *= 0.94;
  }

  /* ---------------- resize ---------------- */

  function resize() {
    var rect = hero.getBoundingClientRect();
    W = Math.max(320, Math.round(rect.width));
    H = Math.max(280, Math.round(rect.height));
    DPR = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);

    if (snowCanvas) {
      snowCanvas.width = Math.round(W * DPR);
      snowCanvas.height = Math.round(H * DPR);
      sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }

    if (glReady) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      markAll();
      uploadDeform(0, ROWS - 1);
      renderGL();
      dirty = false;
    } else if (fb) {
      fallbackBake();
      fallbackDraw(true);
      dirty = false;
    }

    buildSnow();
    if (reduceMotion) drawSnow(0);
  }

  /* ---------------- ввод ---------------- */

  function isInteractive(el) {
    return !!(el && el.closest && el.closest('a, button, input, select, textarea'));
  }

  function stampScreen(x, y) {
    var hz = H * HORIZON;
    if (y < hz + 3 || y > H) return;
    var bx = x / W;
    var by = (y - hz) / (H - hz);
    if (by < 0 || by > 1) return;
    stamp(bx * (COLS - 1), by * (ROWS - 1));
  }

  function onPointer(e) {
    dbg.events++;
    if (isInteractive(e.target)) { pointer.active = false; dbg.skipped++; return; }
    var rect = hero.getBoundingClientRect();
    var x = e.clientX - rect.left;
    var y = e.clientY - rect.top;

    if (pointer.active) {
      var dx = x - pointer.x, dy = y - pointer.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var steps = Math.min(48, Math.max(1, Math.round(dist / 5)));
      for (var i = 1; i <= steps; i++) {
        stampScreen(pointer.x + (dx * i) / steps, pointer.y + (dy * i) / steps);
      }
      dbg.stamps += steps;
      windX += dx * 6;
      if (windX > 90) windX = 90;
      if (windX < -90) windX = -90;
    } else {
      stampScreen(x, y);
      dbg.stamps += 1;
    }

    pointer.x = x; pointer.y = y; pointer.active = true;
    lastMove = time;
  }

  function onLeave() { pointer.active = false; }

  /* ---------------- цикл ---------------- */

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    var dt = lastTs ? (ts - lastTs) / 1000 : 0.016;
    lastTs = ts;
    if (dt > 0.05) dt = 0.05;
    if (dt <= 0) dt = 0.016;
    time += dt;

    fpsAcc += dt; fpsFrames++;
    if (fpsAcc >= 0.5) { fps = fpsFrames / fpsAcc; fpsAcc = 0; fpsFrames = 0; }

    stepSim(dt);
    simTime += dt; frameCount++;
    drawSnow(dt);

    if (dirty) {
      var t0 = performance.now();
      if (glReady) {
        uploadDeform(dirtyLo, dirtyHi);
        renderGL();
      } else if (fb) {
        fallbackDraw(false);
      }
      var ms = performance.now() - t0;
      if (ms > peakShadeMs) peakShadeMs = ms;
      avgShadeMs = avgShadeMs ? avgShadeMs * 0.9 + ms * 0.1 : ms;
      dirty = false;
    }
  }

  /* ---------------- события ---------------- */

  hero.addEventListener('pointermove', onPointer, { passive: true });
  hero.addEventListener('pointerdown', onPointer, { passive: true });
  hero.addEventListener('pointerleave', onLeave, { passive: true });
  hero.addEventListener('pointercancel', onLeave, { passive: true });

  var rt = 0;
  function onResize() {
    clearTimeout(rt);
    rt = setTimeout(resize, 140);
  }
  if ('ResizeObserver' in window) new ResizeObserver(onResize).observe(hero);
  else window.addEventListener('resize', onResize);

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    } else if (!reduceMotion && !raf) {
      lastTs = 0;
      raf = requestAnimationFrame(frame);
    }
  });

  /* ---------------- запуск ---------------- */

  buildRows();
  buildDunes();

  if (forceNoGL || !initGL()) initFallback();

  resize();

  if (!reduceMotion) raf = requestAnimationFrame(frame);

  if (debug) {
    window.__snowHero = {
      mode: function () { return glReady ? (isGL2 ? 'webgl2' : 'webgl1') : 'canvas2d'; },
      preset: function (n) { if (PRESETS[n]) level = n; return level; },
      stampAt: function (x, y) { stampScreen(x, y); },
      resetPeak: function () { peakShadeMs = 0; avgShadeMs = 0; return 'ok'; },
      rowStats: function (g) {
        var base = g * COLS, mn = 9, mx = -9, nz = 0, sum = 0;
        for (var c = 0; c < COLS; c++) {
          var v = ht[base + c];
          if (v < mn) mn = v;
          if (v > mx) mx = v;
          if (v !== 0) { nz++; sum += Math.abs(v); }
        }
        return { row: g, min: Math.round(mn * 1e4) / 1e4, max: Math.round(mx * 1e4) / 1e4, nonZero: nz, sumAbs: Math.round(sum * 1e4) / 1e4 };
      },
      reupload: function (a, b) {
        if (typeof a === 'number') uploadDeform(a, b);
        else uploadDeform(0, ROWS - 1);
        renderGL();
        return 'ok';
      },
      paint: function (r0, r1, c0, c1, v) {
        for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) ht[r * COLS + c] = v;
        return 'painted';
      },
      freeze: function (on) { frozen = !!on; return frozen; },
      debugStep: function (dt, n) {
        for (var i = 0; i < n; i++) stepSim(dt);
        return JSON.stringify({ maxDent: this.stats().maxDent, sum: this.stats().sumAbs });
      },
      fbInfo: function () {
        if (!fb) return 'no fb';
        var mid = Math.floor(fb.bh * 0.8) * fb.bw + 10;
        return JSON.stringify({ bw: fb.bw, bh: fb.bh, hz: fb.hz,
          sR: fb.sR ? fb.sR[mid] : 'null', u32: fb.u32 ? (fb.u32[mid] >>> 0).toString(16) : 'null',
          img: fb.img ? fb.img.width + 'x' + fb.img.height : 'null',
          Z100: Z[100], CS100: CS[100], dune100: dune[100 * COLS + 50],
          sNx: fb.sNx ? fb.sNx[mid] : 'null', sDim: fb.sDim ? fb.sDim[mid] : 'null' });
      },
      cells: function (g, c0, c1) {
        var out = [];
        for (var c = c0; c <= c1; c += 2) out.push(Math.round(ht[g * COLS + c] * 1000));
        return out.join(',');
      },
      slice: function (g) {
        var out = [];
        for (var c = 0; c < COLS; c += 8) out.push(Math.round(ht[g * COLS + c] * 1000));
        return out;
      },
      paintTest: function () {
        ht.fill(0);
        for (var r = 70; r <= 90; r++) {
          for (var c = 40; c < 200; c++) ht[r * COLS + c] = -0.05;
        }
        gLo = 68; gHi = 92;
        uploadDeform(0, ROWS - 1);
        renderGL();
        return 'painted';
      },
      showH: function (on) { gl.uniform1f(uniforms.uShowH, on ? 1 : 0); renderGL(); return !!on; },
      stats: function () {
        var maxDent = 0, maxRidge = 0, sum = 0, nonZero = 0;
        for (var i = 0; i < ht.length; i++) {
          var v = ht[i];
          if (v < maxDent) maxDent = v;
          if (v > maxRidge) maxRidge = v;
          if (v !== 0) { nonZero++; sum += Math.abs(v); }
        }
        return {
          mode: glReady ? (isGL2 ? 'webgl2' : 'webgl1') : 'canvas2d',
          fps: Math.round(fps * 10) / 10,
          frameCostMs: Math.round((avgShadeMs || 0) * 100) / 100,
          peakCostMs: Math.round(peakShadeMs * 100) / 100,
          nonZeroCells: nonZero,
          maxDent: Math.round(maxDent * 10000) / 10000,
          maxRidge: Math.round(maxRidge * 10000) / 10000,
          sumAbs: Math.round(sum * 10000) / 10000,
          simTime: Math.round(simTime * 100) / 100,
          frames: frameCount,
          band: [gLo, gHi],
          view: [W, H, Math.round(DPR * 100) / 100],
          grid: [COLS, ROWS],
          flakes: flakes.length,
          dbg: { events: dbg.events, stamps: dbg.stamps, skipped: dbg.skipped, writes: dbg.writes, gc: [Math.round(dbg.gcMin), Math.round(dbg.gcMax)] }
        };
      }
    };
  }
})();
