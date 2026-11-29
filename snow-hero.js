/* ============================================================
   Desktop Snow — 3D-сцена первого экрана (Three.js, ES module)
   Снег с деформацией, параллакс камеры, зимний пейзаж из GLB-моделей
   (Hyper3D Rodin), снежная пыль и объёмный снегопад.
   ============================================================ */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const canvas = document.getElementById('snowfield');
if (canvas) init();

function init() {
  const hero = canvas.parentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DEBUG = /[?&]debug/.test(location.search);
  const STILL = /[?&]still/.test(location.search); /* тестовый режим: рендер по требованию */

  /* ---------------- рендерер и детект софтверного GL ---------------- */

  let softGL = false;
  try {
    const probe = document.createElement('canvas');
    const pctx = probe.getContext('webgl2') || probe.getContext('webgl');
    if (pctx) {
      const ext = pctx.getExtension('WEBGL_debug_renderer_info');
      const name = ext ? String(pctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
      softGL = /swiftshader|llvmpipe|software|basic render/i.test(name);
      const lose = pctx.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    }
  } catch (e) { softGL = false; }

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !softGL,
    alpha: false,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, softGL ? 1 : 2));
  renderer.setClearColor(0x03060c, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.45;

  const scene = new THREE.Scene();
  const FOG_COLOR = new THREE.Color(0x0b192c);
  const FOG_DENSITY = 0.024;
  scene.fog = new THREE.FogExp2(FOG_COLOR.getHex(), FOG_DENSITY);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  const CAM_BASE = new THREE.Vector3(0, 4.4, 9.5);
  const PARALLAX_X = 0.25;
  const PARALLAX_Y = 0.08;
  camera.position.copy(CAM_BASE);
  camera.lookAt(0, 0.9, -12);
  const CAM_QUAT = camera.quaternion.clone();

  /* свет: луна + небесная подсветка (для GLB-моделей) */
  const moonLight = new THREE.DirectionalLight(0xdcecff, 3.0);
  moonLight.position.set(22, 16, -34);
  scene.add(moonLight);
  const hemi = new THREE.HemisphereLight(0x5a7ea8, 0x0c1420, 1.7);
  scene.add(hemi);

  const pointer = { x: 0, y: 0, active: false, last: -1e9 };
  let time = 0;

  /* ---------------- утилиты ---------------- */

  function softTexture(size, coreStop, edgeStop) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, coreStop);
    grad.addColorStop(0.5, edgeStop);
    grad.addColorStop(1, 'rgba(226,240,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function rand(seed) {
    let s = seed;
    return function () {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
  }

  /* ---------------- небо, луна, звёзды ---------------- */

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(260, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x03060c) },
        uBottom: { value: new THREE.Color(0x0c1b30) }
      },
      vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'uniform vec3 uTop; uniform vec3 uBottom; varying vec3 vPos;',
        'void main(){',
        '  float h = normalize(vPos).y;',
        '  float t = smoothstep(-0.06, 0.6, h);',
        '  gl_FragColor = vec4(mix(uBottom, uTop, pow(t, 0.9)), 1.0);',
        '}'
      ].join('\n')
    })
  );
  sky.frustumCulled = false;
  scene.add(sky);

  /* луна: диск с процедурными кратерами + аккуратный ореол без серой каймы */
  function moonTexture() {
    const s = 512;
    const c = document.createElement('canvas');
    c.width = c.height = s;
    const g = c.getContext('2d');
    g.fillStyle = '#d5e4f5';
    g.beginPath();
    g.arc(s / 2, s / 2, s / 2 - 2, 0, Math.PI * 2);
    g.fill();
    const rnd = rand(99);
    /* тёмные «моря» */
    for (let i = 0; i < 5; i++) {
      const r = 22 + rnd() * 34;
      const x = s * (0.25 + rnd() * 0.5), y = s * (0.25 + rnd() * 0.5);
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, 'rgba(150, 170, 198, 0.42)');
      grd.addColorStop(1, 'rgba(150, 170, 198, 0)');
      g.fillStyle = grd;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    /* кратеры */
    for (let i = 0; i < 60; i++) {
      const r = 2 + rnd() * 9;
      const x = rnd() * s, y = rnd() * s;
      if (Math.hypot(x - s / 2, y - s / 2) > s / 2 - r - 5) continue;
      const dark = g.createRadialGradient(x, y, 0, x, y, r);
      dark.addColorStop(0, 'rgba(126, 148, 178, 0.8)');
      dark.addColorStop(0.72, 'rgba(150, 170, 196, 0.35)');
      dark.addColorStop(1, 'rgba(160, 180, 205, 0)');
      g.fillStyle = dark;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      const lit = g.createRadialGradient(x - r * 0.25, y - r * 0.25, 0, x, y, r * 1.05);
      lit.addColorStop(0, 'rgba(255,255,255,0)');
      lit.addColorStop(0.85, 'rgba(246, 251, 255, 0.5)');
      lit.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lit;
      g.beginPath(); g.arc(x, y, r * 1.05, 0, Math.PI * 2); g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    /* затемнение к краю лимба */
    const limb = g.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s / 2);
    limb.addColorStop(0, 'rgba(216, 230, 246, 0)');
    limb.addColorStop(1, 'rgba(158, 178, 204, 0.55)');
    g.fillStyle = limb;
    g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 2, 0, Math.PI * 2); g.fill();
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const moonDisc = new THREE.Mesh(
    new THREE.CircleGeometry(2.6, 56),
    new THREE.MeshBasicMaterial({ map: moonTexture(), fog: false, transparent: true, opacity: 0.97, side: THREE.DoubleSide })
  );
  moonDisc.position.set(30, 21, -72);
  scene.add(moonDisc);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: softTexture(256, 'rgba(186, 214, 245, 0.55)', 'rgba(150, 190, 235, 0.16)'),
    color: 0xffffff, transparent: true, opacity: 0.3,
    depthWrite: false, fog: false, blending: THREE.AdditiveBlending
  }));
  halo.position.set(30, 21, -72.6);
  halo.scale.set(26, 26, 1);
  scene.add(halo);

  (function addStars() {
    const N = 420;
    const pos = new Float32Array(N * 3);
    const rnd = rand(4242);
    for (let i = 0; i < N; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 130 + rnd() * 70;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = 14 + rnd() * 95;
      pos[i * 3 + 2] = Math.sin(a) * r - 40;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.9, map: softTexture(32, 'rgba(255,255,255,1)', 'rgba(255,255,255,0.35)'),
      transparent: true, opacity: 0.7, depthWrite: false,
      sizeAttenuation: true, color: 0xcfe4ff, fog: false
    }));
    stars.frustumCulled = false;
    scene.add(stars);
  })();

  /* ---------------- снежное поле ---------------- */

  const SEG_X = softGL ? 220 : 480;
  const SEG_Z = softGL ? 150 : 320;
  const FIELD_W = 120, FIELD_D = 60;

  /* heightmap высокой точности */
  const HM_COLS = 768, HM_ROWS = 480;
  const HM_MIN = -0.75, HM_RANGE = 1.25;

  const hmData = new Float32Array(HM_COLS * HM_ROWS);

  /* half-float, если он фильтруемый; иначе 16-бит в R+G */
  let useHalf = false;
  try {
    useHalf = !softGL && (renderer.capabilities.isWebGL2
      ? true
      : !!renderer.extensions.get('OES_texture_half_float_linear'));
  } catch (e) { useHalf = false; }

  const hmHalf = useHalf ? new Uint16Array(HM_COLS * HM_ROWS) : null;
  const hmBytes = useHalf ? null : new Uint8Array(HM_COLS * HM_ROWS * 4);

  let hmTex;
  if (useHalf) {
    hmTex = new THREE.DataTexture(hmHalf, HM_COLS, HM_ROWS, THREE.RedFormat, THREE.HalfFloatType);
    hmTex.minFilter = THREE.LinearFilter;
    hmTex.magFilter = THREE.LinearFilter;
  } else {
    hmTex = new THREE.DataTexture(hmBytes, HM_COLS, HM_ROWS, THREE.RGBAFormat, THREE.UnsignedByteType);
    hmTex.minFilter = THREE.NearestFilter;   /* билинейно интерполируем в шейдере */
    hmTex.magFilter = THREE.NearestFilter;
  }
  hmTex.wrapS = hmTex.wrapT = THREE.ClampToEdgeWrapping;

  const f32 = new Float32Array(1), i32 = new Int32Array(f32.buffer);
  function toHalf(v) {
    f32[0] = v;
    const x = i32[0];
    const sign = (x >> 16) & 0x8000;
    const exp = (x >> 23) & 0xff;
    let man = x & 0x7fffff;
    if (exp === 0xff) return sign | 0x7c00 | (man ? 0x200 : 0);
    const e = exp - 127 + 15;
    if (e >= 31) return sign | 0x7c00;
    if (e <= 0) {
      if (e < -10) return sign;
      man = (man | 0x800000) >> (1 - e);
      return sign | (man >> 13);
    }
    return sign | (e << 10) | (man >> 13);
  }

  function encodeHm(full) {
    const r0 = (full || hmHi < 0) ? 0 : Math.max(0, hmLo);
    const r1 = (full || hmHi < 0) ? HM_ROWS - 1 : Math.min(HM_ROWS - 1, hmHi);
    const i0 = r0 * HM_COLS, i1 = (r1 + 1) * HM_COLS;
    if (useHalf) {
      for (let i = i0; i < i1; i++) hmHalf[i] = toHalf(hmData[i]);
    } else {
      /* 16 бит: R — старший байт, G — младший; B/A не используются */
      for (let i = i0; i < i1; i++) {
        let e = (hmData[i] - HM_MIN) / HM_RANGE;
        e = e < 0 ? 0 : (e > 1 ? 1 : e);
        const q = Math.round(e * 65535);
        const o = i * 4;
        hmBytes[o] = q >> 8;
        hmBytes[o + 1] = q & 255;
        hmBytes[o + 2] = 0;
        hmBytes[o + 3] = 255;
      }
    }
    hmTex.needsUpdate = true;
  }

  /* начальное заполнение = 0 */
  encodeHm(true);

  /* ---------------- рельеф: sastrugi + микрорельеф ---------------- */

  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    function h(ix, iy) {
      let n = (ix * 374761393 + iy * 668265263) | 0;
      n = (n ^ (n >> 13)) | 0;
      n = (n * 1274126177) | 0;
      return (((n ^ (n >> 16)) >>> 0) / 4294967296);
    }
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
  }

  function sastrugi(x, z) {
    /* рельеф снега: изотропный fbm + мягкий ветровой дрейф, без параллельных волн */
    const wx = x + (vnoise(x * 0.13 + 5.3, z * 0.13 - 2.7) - 0.5) * 3.6;
    const wz = z + (vnoise(x * 0.11 - 7.1, z * 0.11 + 3.9) - 0.5) * 3.6;
    let h = 0;
    h += (vnoise(wx * 0.11 + 3.7, wz * 0.11 - 1.2) - 0.5) * 1.5;
    h += (vnoise(wx * 0.27 - 8.1, wz * 0.27 + 4.6) - 0.5) * 0.62;
    h += (vnoise(wx * 0.63 + 21.4, wz * 0.63 - 2.2) - 0.5) * 0.24;
    h += (vnoise(wx * 1.5 - 8.6, wz * 1.5 + 13.1) - 0.5) * 0.1;
    /* редкие сугробы-нарывы */
    h += Math.max(0, (vnoise(wx * 0.05 + 31.7, wz * 0.05 + 9.4) - 0.62) * 4.2);
    return h;
  }

  const snowGeo = new THREE.PlaneGeometry(FIELD_W, FIELD_D, SEG_X, SEG_Z);
  snowGeo.rotateX(-Math.PI / 2);
  (function bakeRelief() {
    const pos = snowGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const far = THREE.MathUtils.smoothstep(z, -FIELD_D / 2, -FIELD_D / 2 + 14);
      pos.setY(i, sastrugi(x, z) * 0.55 + far * 1.2);
    }
    snowGeo.computeVertexNormals();
  })();

  const decoders = [
    'vec2 hmUv(vec2 uv) { return uv; }',
    useHalf
      ? 'float hmRaw(vec2 uv) { return texture2D(uHm, uv).r; }'
      : 'float hmRaw(vec2 uv) { vec4 t = texture2D(uHm, uv); return (t.r * 255.0 * 256.0 + t.g * 255.0) / 65535.0; }'
  ].join('\n');

  const hmSample = useHalf
    ? 'float hmAt(vec2 uv) { return hmRaw(uv) * ' + HM_RANGE.toFixed(4) + ' + (' + HM_MIN.toFixed(4) + '); }'
    : [
      'float hmAt(vec2 uv) {',
      '  vec2 st = uv * vec2(768.0, 480.0) - 0.5;',
      '  vec2 f = fract(st);',
      '  vec2 base = (floor(st) + 0.5) / vec2(768.0, 480.0);',
      '  vec2 px = vec2(1.0 / 768.0, 1.0 / 480.0);',
      '  float a = hmRaw(base);',
      '  float b = hmRaw(base + vec2(px.x, 0.0));',
      '  float c = hmRaw(base + vec2(0.0, px.y));',
      '  float d = hmRaw(base + px);',
      '  float v = mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
      '  return v * ' + HM_RANGE.toFixed(4) + ' + (' + HM_MIN.toFixed(4) + ');',
      '}'
    ].join('\n');

  const snowMat = new THREE.ShaderMaterial({
    extensions: { derivatives: true },
    uniforms: {
      uHm: { value: hmTex },
      uTime: { value: 0 },
      uLit: { value: new THREE.Color(0xeef7ff) },
      uMid: { value: new THREE.Color(0x6d97c4) },
      uShade: { value: new THREE.Color(0x213a60) },
      uIce: { value: new THREE.Color(0x6ea8dd) },
      uFogColor: { value: FOG_COLOR },
      uFogDensity: { value: FOG_DENSITY },
      uLightDir: { value: new THREE.Vector3(0.6, 0.55, -0.58).normalize() },
      uAmp: { value: 1.45 }
    },
    vertexShader: [
      'uniform sampler2D uHm;',
      'uniform float uAmp;',
      'varying vec2 vUv;',
      'varying vec3 vWorld;',
      'varying vec3 vNrm;',
      'varying float vH;',
      decoders,
      hmSample,
      'void main(){',
      '  vUv = uv;',
      '  vec3 p = position;',
      '  float d = hmAt(uv);',
      '  vH = d;',
      '  p.y += d * uAmp;',
      /* градиент следа для нормали */
      '  vNrm = normalize(mat3(modelMatrix) * normal);',
      '  vec4 wp = modelMatrix * vec4(p, 1.0);',
      '  vWorld = wp.xyz;',
      '  gl_Position = projectionMatrix * viewMatrix * wp;',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform float uTime;',
      'uniform vec3 uLit; uniform vec3 uMid; uniform vec3 uShade; uniform vec3 uIce;',
      'uniform vec3 uFogColor; uniform float uFogDensity;',
      'uniform vec3 uLightDir;',
      'uniform float uAmp;',
      'uniform sampler2D uHm;',
      'varying vec2 vUv; varying vec3 vWorld; varying vec3 vNrm; varying float vH;',
      decoders,
      hmSample,
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }',
      'float vnoise(vec2 p){',
      '  vec2 i = floor(p); vec2 f = fract(p);',
      '  vec2 u = f * f * (3.0 - 2.0 * f);',
      '  float a = hash(i), b = hash(i + vec2(1.0, 0.0));',
      '  float c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));',
      '  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);',
      '}',
      'void main(){',
      '  vec2 tpx = vec2(1.0 / 768.0, 1.0 / 480.0);',
      '  float hC = hmAt(vUv);',
      '  float hL = hmAt(vUv - vec2(tpx.x, 0.0));',
      '  float hR = hmAt(vUv + vec2(tpx.x, 0.0));',
      '  float hD = hmAt(vUv - vec2(0.0, tpx.y));',
      '  float hU = hmAt(vUv + vec2(0.0, tpx.y));',
      '  float sx = (hR - hL) * uAmp / (2.0 * 0.1563);',
      '  float sz = (hU - hD) * uAmp / (2.0 * 0.125);',
      '  vec3 N = normalize(vNrm + vec3(-sx, 0.0, sz));',
      '  vec3 V = normalize(cameraPosition - vWorld);',
      '  vec3 L = normalize(uLightDir);',
      /* микрорельеф крупинок: только рядом, чтобы не было мерцания вдали */
      '  float dist = length(vWorld - cameraPosition);',
      '  float microFade = smoothstep(4.0, 7.0, dist);',
      '  vec2 mp = vWorld.xz * 2.6;',
      '  float m1 = vnoise(mp) - 0.5;',
      '  float m2 = vnoise(mp * 2.7 + 13.0) - 0.5;',
      '  vec2 grad = vec2(dFdx(m1 + 0.5 * m2), dFdy(m1 + 0.5 * m2));',
      '  float fw = max(fwidth(mp.x), fwidth(mp.y));',
      '  float gfade = clamp(1.0 - fw * 0.55, 0.0, 1.0);',
      '  float gfade2 = clamp(1.0 - fw * 1.1, 0.0, 1.0);',
      '  vec3 Nm = normalize(N + vec3(-grad.x, 0.0, -grad.y) * microFade * 0.7);',
      '  float grain = (vnoise(mp * 2.6) - 0.5) * 0.14 * microFade;',
      '  grain += (vnoise(mp * 5.6 + 37.0) - 0.5) * 0.05 * microFade * gfade;',
      '  float diff = dot(Nm, L);',
      '  float wrap = clamp((diff + 0.42) / 1.42, 0.0, 1.0);',
      '  float blotch = vnoise(vWorld.xz * 0.14) - 0.5;',
      '  vec3 col = mix(uShade, uMid, smoothstep(0.02, 0.55, wrap));',
      '  col *= 1.0 + blotch * 0.22;',
      '  col = mix(col, uLit, smoothstep(0.42, 0.86, wrap));',
      /* мягкое подповерхностное рассеивание — снег не «пластик» */
      '  float sss = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.2);',
      '  col += uIce * sss * 0.10;',
      /* лунный блик по склонам */
      '  float spec = pow(max(dot(reflect(-L, Nm), V), 0.0), 12.0);',
      '  col += uLit * spec * 0.08;',
      '  col += grain;',
      /* след: мягкая вмятина и деликатный край (без пересвета) */
      '  float dentT = clamp(-vH * 2.4, 0.0, 1.0);',
      '  float ridgeT = clamp(vH * 5.0, 0.0, 1.0);',
      '  col = mix(col, vec3(0.020, 0.038, 0.078), dentT * 0.34);',
      '  col = mix(col, uLit, ridgeT * 0.2);',
      /* туман */
      '  float f = 1.0 - exp(-pow(dist * uFogDensity, 2.0));',
      '  col = mix(col, uFogColor, clamp(f, 0.0, 1.0));',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  });

  const snow = new THREE.Mesh(snowGeo, snowMat);
  snow.position.set(0, 0, -16);
  snow.frustumCulled = false;
  scene.add(snow);

  /* ---------------- GLB-модели (Hyper3D Rodin) ---------------- */

  const models = { tower: null, trees: [], ridge: null, loaded: 0, failed: [] };
  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath('https://unpkg.com/three@0.160.0/examples/jsm/libs/draco/');
  loader.setDRACOLoader(draco);

  function tintModel(root, tint, emissiveWindow) {
    root.traverse(function (o) {
      if (!o.isMesh) return;
      o.castShadow = false;
      o.receiveShadow = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(function (m) {
        if (!m) return;
        if (m.color) m.color.multiply(new THREE.Color(tint));
        if ('roughness' in m) m.roughness = 0.95;
        if ('metalness' in m) { m.metalness = 0.0; m.metalnessMap = null; }
        if ('envMapIntensity' in m) m.envMapIntensity = 0.0;
        m.fog = true;
        if (emissiveWindow && /window|glass|glow|light/i.test(m.name || '')) {
          m.emissive = new THREE.Color(0x7fb6e6);
          m.emissiveIntensity = 1.4;
        }
      });
    });
    return root;
  }

  function fitScale(root, targetHeight) {
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    box.getSize(size);
    const s = targetHeight / Math.max(0.0001, size.y);
    root.scale.setScalar(s);
    const box2 = new THREE.Box3().setFromObject(root);
    root.position.y -= box2.min.y;
    return root;
  }

  function loadModel(url, onDone) {
    loader.load(url, function (gltf) {
      models.loaded++;
      if (onDone) onDone(gltf.scene);
    }, undefined, function () {
      models.failed.push(url);
    });
  }

  loadModel('assets/models/tower.glb', function (root) {
    tintModel(root, 0xcfe0f0, true);
    fitScale(root, 13);
    const holder = new THREE.Group();
    holder.add(root);
    holder.position.set(-15, 0, -32);

    /* мягкое свечение окна: спрайт + точечный свет */
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: softTexture(128, 'rgba(196, 228, 255, 0.9)', 'rgba(120, 176, 236, 0.3)'),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85
    }));
    glow.scale.set(3.0, 3.8, 1);
    glow.position.set(0, 7.4, 1.05);
    holder.add(glow);
    const windowLight = new THREE.PointLight(0x9ecdf5, 22, 26, 2);
    windowLight.position.set(0, 7.6, 1.6);
    holder.add(windowLight);

    scene.add(holder);
    models.tower = holder;
  });

  loadModel('assets/models/ridge.glb', function (root) {
    tintModel(root, 0xc2d6ea);
    const holder = new THREE.Group();
    holder.add(root);
    fitScale(root, 24);
    holder.scale.set(4.0, 1, 1.4);
    holder.position.set(0, -9.5, -64);
    scene.add(holder);
    models.ridge = holder;
  });

  function placeTrees(proto) {
    const rnd = rand(31337);
    const spots = [];
    for (let i = 0; i < 14; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (8 + rnd() * 22);
      const z = -10 - rnd() * 20;
      const dx = x + 14, dz = z + 30;
      if (dx * dx + dz * dz < 60) continue;
      spots.push({ x: x, z: z, s: 0.75 + rnd() * 0.8, r: rnd() * Math.PI * 2 });
    }
    spots.forEach(function (sp) {
      const inst = proto.clone();
      fitScale(inst, 7.5 * sp.s);
      inst.position.set(sp.x, 0, sp.z);
      inst.rotation.y = sp.r;
      scene.add(inst);
      models.trees.push(inst);
    });
  }

  ['assets/models/tree-a.glb', 'assets/models/tree-b.glb'].forEach(function (url) {
    loadModel(url, function (root) {
      tintModel(root, 0xd6e6f6);
      placeTrees(root);
    });
  });

  /* ---------------- снегопад и пыль ---------------- */

  const FLAKES = 1500;
  const flakePos = new Float32Array(FLAKES * 3);
  const flakeVel = new Float32Array(FLAKES);
  const flakeScale = new Float32Array(FLAKES);
  const rndF = rand(777);
  const BOX = { x: 52, y: 28, z: 64 };

  for (let i = 0; i < FLAKES; i++) {
    flakePos[i * 3] = (rndF() - 0.5) * BOX.x;
    flakePos[i * 3 + 1] = rndF() * BOX.y;
    flakePos[i * 3 + 2] = -BOX.z / 2 + rndF() * BOX.z;
    flakeVel[i] = 0.7 + rndF() * 1.6;
    flakeScale[i] = 0.5 + rndF() * 1.5;
  }

  const flakeGeo = new THREE.BufferGeometry();
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
  flakeGeo.setAttribute('aScale', new THREE.BufferAttribute(flakeScale, 1));

  const snowfallLayers = [];
  function addFlakeLayer(count, from, size, opacity) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(flakePos.subarray(from * 3, (from + count) * 3), 3));
    const mat = new THREE.PointsMaterial({
      size: size,
      map: softTexture(64, 'rgba(255,255,255,1)', 'rgba(255,255,255,0.22)'),
      transparent: true, opacity: opacity, depthWrite: false,
      sizeAttenuation: true, color: 0xdfeeff
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    snowfallLayers.push(geo);
  }
  addFlakeLayer(650, 0, 0.055, 0.6);
  addFlakeLayer(550, 650, 0.095, 0.62);
  addFlakeLayer(300, 1200, 0.15, 0.55);

  const DUST = 220;
  const dustPos = new Float32Array(DUST * 3);
  const dustVel = new Float32Array(DUST * 3);
  const dustLife = new Float32Array(DUST);
  let dustCursor = 0;
  for (let i = 0; i < DUST; i++) dustPos[i * 3 + 1] = -999;

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 0.09,
    map: softTexture(64, 'rgba(255,255,255,1)', 'rgba(255,255,255,0.2)'),
    transparent: true, opacity: 0.55, depthWrite: false,
    sizeAttenuation: true, color: 0xeaf5ff
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  scene.add(dust);

  function spawnDust(p) {
    for (let k = 0; k < 2; k++) {
      const i = dustCursor;
      dustCursor = (dustCursor + 1) % DUST;
      dustPos[i * 3] = p.x + (Math.random() - 0.5) * 0.5;
      dustPos[i * 3 + 1] = p.y + 0.1;
      dustPos[i * 3 + 2] = p.z + (Math.random() - 0.5) * 0.5;
      dustVel[i * 3] = (Math.random() - 0.5) * 0.9;
      dustVel[i * 3 + 1] = 0.7 + Math.random() * 1.1;
      dustVel[i * 3 + 2] = (Math.random() - 0.5) * 0.9;
      dustLife[i] = 0.5 + Math.random() * 0.45;
    }
  }

  /* ---------------- след: капсула между кадрами ---------------- */

  let hmDirty = false;
  let hmLo = HM_ROWS, hmHi = -1;

  const TRAIL_R = 1.15;                       /* радиус в мировых единицах */
  const rc = TRAIL_R / (FIELD_W / HM_COLS);  /* радиус в текселях */
  const rr = TRAIL_R / (FIELD_D / HM_ROWS);

  function stampOne(u, v, strength) {
    const gc = u * (HM_COLS - 1);
    const gr = v * (HM_ROWS - 1);

    const c0 = Math.max(0, Math.floor(gc - rc * 1.9));
    const c1 = Math.min(HM_COLS - 1, Math.ceil(gc + rc * 1.9));
    const r0 = Math.max(0, Math.floor(gr - rr * 1.9));
    const r1 = Math.min(HM_ROWS - 1, Math.ceil(gr + rr * 1.9));

    for (let r = r0; r <= r1; r++) {
      const base = r * HM_COLS;
      const dy = (r - gr) / rr;
      for (let c = c0; c <= c1; c++) {
        const dx = (c - gc) / rc;
        const d2 = dx * dx + dy * dy;
        if (d2 > 3.4) continue;
        const kk = Math.sqrt(d2);
        const i = base + c;
        let val = hmData[i];

        const dent = -0.62 * strength * Math.exp(-d2 * 1.15);
        if (dent < val) val = dent;
        else if (kk > 1.25 && val > -0.05) {
          const ring = 0.22 * strength * Math.exp(-Math.pow((kk - 1.5) * 1.7, 2));
          if (ring > val) val = ring;
        }
        if (val < -0.8) val = -0.8;
        if (val > 0.3) val = 0.3;
        hmData[i] = val;
      }
    }

    if (r0 < hmLo) hmLo = r0;
    if (r1 > hmHi) hmHi = r1;
    hmDirty = true;
  }

  /* капсула: непрерывная борозда вдоль отрезка prev -> cur */
  function stampSegment(u0, v0, u1, v1) {
    const du = (u1 - u0) * HM_COLS;
    const dv = (v1 - v0) * HM_ROWS;
    const dist = Math.hypot(du, dv);
    const step = Math.max(1, rc * 0.22);
    const n = Math.min(180, Math.max(1, Math.round(dist / step)));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const jx = (Math.sin(i * 12.9898 + u0 * 78.233) * 43758.5453 % 1) * 0.0045;
      const jy = (Math.sin(i * 39.346 + v0 * 11.135) * 24634.6345 % 1) * 0.0045;
      stampOne(u0 + (u1 - u0) * t + jx, v0 + (v1 - v0) * t + jy, 1);
    }
  }

  function relax(dt) {
    if (hmHi < hmLo) return;
    const decay = Math.exp(-dt / 3.6);
    let alive = false;

    for (let r = hmLo; r <= hmHi; r++) {
      const base = r * HM_COLS;
      for (let c = 1; c < HM_COLS - 1; c++) {
        const i = base + c;
        let v = hmData[i];
        if (v === 0) continue;
        v *= decay;
        if (Math.abs(v) < 0.0012) hmData[i] = 0;
        else { hmData[i] = v; alive = true; }
      }
    }
    /* мягкая диффузия к соседям — только живые ячейки */
    for (let r = hmLo; r <= hmHi; r++) {
      const base = r * HM_COLS;
      for (let c = 1; c < HM_COLS - 1; c++) {
        const i = base + c;
        const v = hmData[i];
        if (v > -1e-5 && v < 1e-5) continue;
        const s = hmData[i - 1] + hmData[i + 1] + hmData[i - HM_COLS] + hmData[i + HM_COLS];
        hmData[i] = v + (s * 0.25 - v) * 0.018;
      }
    }
    if (!alive) {
      for (let r = hmLo; r <= hmHi; r++) {
        const base = r * HM_COLS;
        for (let c = 1; c < HM_COLS - 1; c++) hmData[base + c] = 0;
      }
      hmLo = HM_ROWS; hmHi = -1;
    }
    hmDirty = true;
  }

  /* ---------------- курсор ---------------- */

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitPoint = new THREE.Vector3();
  let prevUv = null;

  function onPointerMove(e) {
    const el = e.target;
    if (el && el.closest && el.closest('a, button, input, select, textarea')) {
      prevUv = null;
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    pointer.x = (px / rect.width) * 2 - 1;
    pointer.y = -(py / rect.height) * 2 + 1;
    pointer.last = time;

    ndc.set(pointer.x, pointer.y);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObject(snow, false);
    if (!hits.length) { prevUv = null; return; }

    const hit = hits[0];
    hitPoint.copy(hit.point);
    if (!hit.uv) return;

    if (prevUv) {
      stampSegment(prevUv.x, prevUv.y, hit.uv.x, hit.uv.y);
    } else {
      stampOne(hit.uv.x, hit.uv.y, 1);
    }
    prevUv = { x: hit.uv.x, y: hit.uv.y };

    if (!reduceMotion) spawnDust(hit.point);
  }

  hero.addEventListener('pointermove', onPointerMove, { passive: true });
  hero.addEventListener('pointerleave', function () { prevUv = null; }, { passive: true });

  /* ---------------- resize ---------------- */

  function resize() {
    const rect = hero.getBoundingClientRect();
    const W = Math.max(320, Math.round(rect.width));
    const H = Math.max(280, Math.round(rect.height));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, softGL ? 1 : 2));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = W < 700 ? 64 : 50;
    camera.updateProjectionMatrix();
  }

  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(function () { clearTimeout(resize._t); resize._t = setTimeout(resize, 120); });
    ro.observe(hero);
  } else {
    window.addEventListener('resize', resize);
  }

  /* ---------------- цикл ---------------- */

  let raf = 0, lastTs = 0, fps = 0, fpsAcc = 0, fpsFrames = 0;

  function stepLogic(dt) {
    /* мягкий кинематографичный параллакс */
    const tx = CAM_BASE.x + pointer.x * PARALLAX_X;
    const ty = CAM_BASE.y + pointer.y * PARALLAX_Y;
    camera.position.x += (tx - camera.position.x) * 0.045;
    camera.position.y += (ty - camera.position.y) * 0.045;
    camera.quaternion.copy(CAM_QUAT);

    const windX = pointer.x * 0.28;
    for (let i = 0; i < FLAKES; i++) {
      const i3 = i * 3;
      flakePos[i3] += (windX + Math.sin(time * 0.55 + i) * 0.08) * dt * 2.0;
      flakePos[i3 + 1] -= flakeVel[i] * dt;
      if (flakePos[i3 + 1] < -0.4) {
        flakePos[i3 + 1] = BOX.y;
        flakePos[i3] = (Math.random() - 0.5) * BOX.x;
        flakePos[i3 + 2] = -BOX.z / 2 + Math.random() * BOX.z;
      }
    }
    snowfallLayers.forEach(function (g) { g.attributes.position.needsUpdate = true; });

    let dustAlive = 0;
    for (let i = 0; i < DUST; i++) {
      if (dustLife[i] <= 0) continue;
      dustAlive++;
      dustLife[i] -= dt;
      const i3 = i * 3;
      dustVel[i3 + 1] -= 2.2 * dt;
      dustPos[i3] += dustVel[i3] * dt;
      dustPos[i3 + 1] += dustVel[i3 + 1] * dt;
      dustPos[i3 + 2] += dustVel[i3 + 2] * dt;
      if (dustLife[i] <= 0) dustPos[i3 + 1] = -999;
    }
    dustGeo.attributes.position.needsUpdate = true;
    dustMat.opacity = dustAlive ? Math.min(0.55, 0.15 + dustAlive / DUST * 1.6) : 0;

    relax(dt);
    if (hmDirty) { encodeHm(); hmDirty = false; }

    snowMat.uniforms.uTime.value = time;
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    let dt = lastTs ? (ts - lastTs) / 1000 : 0.016;
    lastTs = ts;
    if (dt > 0.06) dt = 0.06;
    if (dt <= 0) dt = 0.016;
    time += dt;

    fpsAcc += dt; fpsFrames++;
    if (fpsAcc >= 0.5) { fps = fpsFrames / fpsAcc; fpsAcc = 0; fpsFrames = 0; }

    stepLogic(dt);
    renderer.render(scene, camera);
  }

  resize();

  if (reduceMotion || STILL) renderer.render(scene, camera);
  else raf = requestAnimationFrame(frame);

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    } else if (!reduceMotion && !raf) {
      lastTs = 0;
      raf = requestAnimationFrame(frame);
    }
  });

  if (DEBUG) {
    window.__snowHero = {
      stats: function () {
        return {
          mode: 'three:' + THREE.REVISION,
          hm: useHalf ? 'halffloat' : 'rgba16',
          softGL: softGL,
          fps: Math.round(fps * 10) / 10,
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          flakes: FLAKES,
          models: { loaded: models.loaded, failed: models.failed, trees: models.trees.length },
          cam: [Math.round(camera.position.x * 1000) / 1000, Math.round(camera.position.y * 1000) / 1000]
        };
      },
      hit: function () {
        return [Math.round(hitPoint.x * 100) / 100, Math.round(hitPoint.y * 100) / 100, Math.round(hitPoint.z * 100) / 100];
      },
      setPointer: function (x, y) { pointer.x = x; pointer.y = y; return [pointer.x, pointer.y]; },
      advance: function (n) {
        for (let i = 0; i < n; i++) stepLogic(0.016);
        if (STILL) renderer.render(scene, camera);
        return true;
      },
      probe: function (u, v) {
        const c = Math.round(u * (HM_COLS - 1)), r = Math.round(v * (HM_ROWS - 1));
        stampOne(u, v, 1);
        const idx = r * HM_COLS + c;
        return { c: c, r: r, before: 0, after: Math.round(hmData[idx] * 1000) / 1000, lo: hmLo, hi: hmHi, cols: HM_COLS, rows: HM_ROWS };
      },
      drawTrail: function (x0, y0, x1, y1, steps) {
        const rect = canvas.getBoundingClientRect();
        function rayAt(x, y) {
          ndc.set((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1);
          raycaster.setFromCamera(ndc, camera);
          const h = raycaster.intersectObject(snow, false);
          return h.length && h[0].uv ? h[0].uv : null;
        }
        const a = rayAt(x0, y0), b = rayAt(x1, y1);
        if (!a || !b) return 'no-hit';
        stampSegment(a.x, a.y, b.x, b.y);
        relax(0.05);
        if (hmDirty) { encodeHm(); hmDirty = false; }
        if (STILL) renderer.render(scene, camera);
        return 'ok ' + Math.round(a.x * 100) + ',' + Math.round(a.y * 100) + ' -> ' + Math.round(b.x * 100) + ',' + Math.round(b.y * 100);
      },
      renderNow: function () { if (hmDirty) { encodeHm(); hmDirty = false; } renderer.render(scene, camera); return 'ok'; },
      toggle: function (name, on) {
        const target = name === 'ridge' ? models.ridge : (name === 'tower' ? models.tower : null);
        if (target) target.visible = on !== false;
        if (name === 'trees') models.trees.forEach(function (t) { t.visible = on !== false; });
        return 'ok';
      },
      maxDeform: function () {
        let mn = 0, mx = 0, nz = 0;
        for (let i = 0; i < hmData.length; i++) {
          const v = hmData[i];
          if (v < mn) mn = v;
          if (v > mx) mx = v;
          if (v !== 0) nz++;
        }
        return { min: Math.round(mn * 1000) / 1000, max: Math.round(mx * 1000) / 1000, cells: nz };
      }
    };
  }
}
