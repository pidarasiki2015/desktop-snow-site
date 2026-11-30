/* ============================================================
   Desktop Snow — сцена первого экрана (Three.js r160)
   • снег с деформацией: симуляция следа в GPU (FBO ping-pong 512×512)
   • курсор: аналитическое пересечение с рельефом (без Raycaster)
   • перспективно-плотная сетка 240×160, InstancedMesh для елей
   • GLB-модели Hyper3D Rodin, низкий лунный свет, дымка на горизонте
   ============================================================ */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const canvas = document.getElementById('snowfield');
if (canvas) init();

function init() {
  const hero = canvas.parentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DEBUG = /[?&]debug/.test(location.search);
  const STILL = /[?&]still/.test(location.search);

  /* ---------------- детект программного рендерера ---------------- */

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

  /* ---------------- рендерер ---------------- */

  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: !softGL, alpha: false, powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, softGL ? 1 : 1.5));
  renderer.setClearColor(0x03060c, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;   /* сцена статична: одна карта на загрузку */

  const scene = new THREE.Scene();
  const FOG = new THREE.Color(0x071120);
  const FOG_DENSITY = 0.019;
  scene.fog = new THREE.FogExp2(FOG.getHex(), FOG_DENSITY);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 400);
  const CAM_BASE = new THREE.Vector3(0, 3.0, 9.0);
  const PARALLAX_X = 0.25;
  const PARALLAX_Y = 0.08;
  camera.position.copy(CAM_BASE);
  camera.lookAt(0, 1.15, -14);
  const CAM_QUAT = camera.quaternion.clone();

  /* ночное небо как процедурная карта окружения: PBR-материалы получают
     холодные отражения вместо «глухого пластилина» в тенях */
  (function buildEnvironment() {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 128;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.00, '#091529');   /* зенит */
    grad.addColorStop(0.44, '#14294a');
    grad.addColorStop(0.52, '#2a4d7a');   /* холодный горизонт */
    grad.addColorStop(0.57, '#070d18');
    grad.addColorStop(1.00, '#040811');   /* земля */
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    scene.environment = pmrem.fromEquirectangular(tex).texture;
    tex.dispose();
    pmrem.dispose();
  })();

  /* низкий скользящий лунный свет: жёсткий контровой ключ сбоку-сзади */
  const MOON_DIR = new THREE.Vector3(-34, 15, -18).normalize();
  const moonLight = new THREE.DirectionalLight(0xd8ebff, 2.8);
  moonLight.position.copy(MOON_DIR).multiplyScalar(70);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(2048, 2048);
  moonLight.shadow.camera.near = 1;
  moonLight.shadow.camera.far = 140;
  moonLight.shadow.camera.left = -42;
  moonLight.shadow.camera.right = 42;
  moonLight.shadow.camera.top = 34;
  moonLight.shadow.camera.bottom = -30;
  moonLight.shadow.camera.updateProjectionMatrix();
  moonLight.shadow.bias = -0.0005;
  moonLight.shadow.normalBias = 0.035;
  scene.add(moonLight);
  /* небесная подсветка убрана до минимума: тени должны быть глубокими */
  const hemi = new THREE.HemisphereLight(0x264673, 0x040811, 0.15);
  scene.add(hemi);
  /* слабый заполняющий: только чтобы теневые стороны не были абсолютно чёрными */
  const fill = new THREE.DirectionalLight(0x9cc0e4, 0.5);
  fill.position.set(16, 9, 24);   /* мягкий фронтальный подъём теней */
  scene.add(fill);

  const pointer = { x: 0, y: 0, inside: false };
  let time = 0;

  /* ---------------- утилиты ---------------- */

  function rand(seed) {
    let s = seed;
    return function () {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
  }

  function radialTex(size, stops) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(function (st) { grad.addColorStop(st[0], st[1]); });
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /* ---------------- рельеф: крупные барханы, без мелкой ряби ---------------- */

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
    const ab = a + (b - a) * u;
    return ab + ((c + (d - c) * u) - ab) * v;
  }

  /* мягкие округлые сугробы: две изотропные октавы + слабый warp */
  function terrainHeight(x, z) {
    const wx = x + (vnoise(x * 0.033 + 3.1, z * 0.033 - 1.7) - 0.5) * 11.0;
    const wz = z + (vnoise(x * 0.030 - 2.3, z * 0.030 + 4.9) - 0.5) * 11.0;
    let h = 0;
    h += (vnoise(wx * 0.050 + 11.0, wz * 0.050 - 3.0) - 0.5) * 3.05;
    h += (vnoise(wx * 0.112 - 5.0, wz * 0.112 + 7.0) - 0.5) * 0.95;
    /* долина: плавный подъём к боковым краям кадра + мягкие холмы вдали */
    const ex = Math.max(0, Math.abs(x) - 15);
    h += Math.min(10.0, Math.pow(ex / 26, 1.55) * 13.0);
    const far = Math.max(0, Math.min(1, (-42 - z) / 38));
    h += far * far * (2.6 + vnoise(x * 0.05 + 7.0, 3.0) * 1.6);
    return h;
  }

  /* ---------------- геометрия поля: плотность у камеры ---------------- */

  const NEAR_Z = 7.0, FAR_Z = -74.0;
  const FIELD_W = 150;
  const SEG_X = softGL ? 170 : 240;
  const SEG_Z = softGL ? 110 : 160;

  const snowGeo = (function buildGrid() {
    const cols = SEG_X + 1, rows = SEG_Z + 1;
    const pos = new Float32Array(cols * rows * 3);
    const uvs = new Float32Array(cols * rows * 2);
    const idx = new Uint32Array(SEG_X * SEG_Z * 6);
    let k = 0;

    for (let r = 0; r < rows; r++) {
      const vES = r / SEG_Z;
      const t = Math.pow(vES, 1.85);            /* линейная доля по z */
      const z = NEAR_Z + (FAR_Z - NEAR_Z) * t;
      for (let c = 0; c < cols; c++) {
        const u = c / SEG_X;
        const x = (u - 0.5) * FIELD_W;
        const i = (r * cols + c);
        pos[i * 3] = x;
        pos[i * 3 + 1] = terrainHeight(x, z);
        pos[i * 3 + 2] = z;
        uvs[i * 2] = u;
        uvs[i * 2 + 1] = t;
      }
    }
    for (let r = 0; r < SEG_Z; r++) {
      for (let c = 0; c < SEG_X; c++) {
        const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
        idx[k++] = a; idx[k++] = b; idx[k++] = d;
        idx[k++] = b; idx[k++] = e; idx[k++] = d;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  })();

  /* ---------------- симуляция следа на GPU (ping-pong) ---------------- */

  const SIM = softGL ? 320 : 512;
  let simOK = true;
  let rtA = null, rtB = null;
  try {
    const opts = {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false
    };
    rtA = new THREE.WebGLRenderTarget(SIM, SIM, opts);
    rtB = new THREE.WebGLRenderTarget(SIM, SIM, opts);
    renderer.setRenderTarget(rtA);
    renderer.clear();
    renderer.setRenderTarget(rtB);
    renderer.clear();
    renderer.setRenderTarget(null);
  } catch (e) {
    simOK = false;
  }

  const simScene = new THREE.Scene();
  const simCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const simMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      uPrev: { value: null },
      uSegA: { value: new THREE.Vector2(0, 0) },
      uSegB: { value: new THREE.Vector2(0, 0) },
      uActive: { value: 0 },
      uRadius: { value: 0.0136 },
      uDepth: { value: 0.30 },
      uRim: { value: 0.07 },
      uTau: { value: 3.4 },
      uDiff: { value: 0.16 },
      uDt: { value: 0.016 },
      uAspect: { value: FIELD_W / (NEAR_Z - FAR_Z) }
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: [
      'uniform sampler2D uPrev;',
      'uniform vec2 uSegA; uniform vec2 uSegB;',
      'uniform float uActive; uniform float uRadius; uniform float uDepth; uniform float uRim;',
      'uniform float uTau; uniform float uDiff; uniform float uDt; uniform float uAspect;',
      'varying vec2 vUv;',
      /* расстояние до отрезка в координатах (u, v*aspect) */
      'float segDist(vec2 p, vec2 a, vec2 b) {',
      '  vec2 pa = p - a, ba = b - a;',
      '  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);',
      '  return length(pa - ba * h);',
      '}',
      'void main(){',
      '  float h = texture2D(uPrev, vUv).r;',
      /* затухание и мягкая диффузия */
      '  vec2 tx = vec2(1.0 / 512.0, 1.0 / 512.0);',
      '  float lap = (texture2D(uPrev, vUv + vec2(tx.x, 0.0)).r + texture2D(uPrev, vUv - vec2(tx.x, 0.0)).r',
      '             + texture2D(uPrev, vUv + vec2(0.0, tx.y)).r + texture2D(uPrev, vUv - vec2(0.0, tx.y)).r) * 0.25 - h;',
      '  h += lap * uDiff;',
      '  h *= exp(-uDt / uTau);',
      '  if (abs(h) < 0.0009) h = 0.0;',
      /* вмятина: гауссов профиль вдоль капсулы, только новые сегменты */
      '  if (uActive > 0.5) {',
      '    vec2 p = vec2(vUv.x * uAspect, vUv.y);',
      '    vec2 a = vec2(uSegA.x * uAspect, uSegA.y);',
      '    vec2 b = vec2(uSegB.x * uAspect, uSegB.y);',
      '    float d = segDist(p, a, b) / uRadius;',
      '    float bmask = step(0.0039, vUv.x) * step(0.0039, vUv.y) * step(vUv.x, 0.9961) * step(vUv.y, 0.9961);',
      '    float dent = -uDepth * exp(-d * d * 1.5) * bmask;',
      '    h = min(h, dent);',
      /* валик только на нетронутом снегу и только снаружи вмятины */
      '    float rim = uRim * exp(-pow((d - 1.7) * 1.5, 2.0)) * smoothstep(1.0, 1.7, d) * bmask;',
      '    if (h >= 0.0) h = max(h, rim);',
      '  }',
      '  gl_FragColor = vec4(h, 0.0, 0.0, 1.0);',
      '}'
    ].join('\n')
  });
  const simQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), simMat);
  simQuad.frustumCulled = false;
  simScene.add(simQuad);

  let simRead = rtA, simWrite = rtB;
  simMat.uniforms.uPrev.value = simRead.texture;

  /* ---------------- снег ---------------- */

  /* снег: MeshStandardMaterial + собственные инъекции (рельеф, нормали следа,
     микрорельеф кристаллов, искры) — так работают реальные тени и PBR */
  const snowUniforms = {
    uHm: { value: null },
    uAmp: { value: 1.0 },
    uNear: { value: NEAR_Z },
    uFar: { value: FAR_Z },
    uFieldW: { value: FIELD_W },
    uLightDir: { value: MOON_DIR },
    uGlint: { value: new THREE.Color(0xdfeeff) }
  };

  const snowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xa8bdd4),
    roughness: 0.78,
    metalness: 0.02,
    envMapIntensity: 0.8,
    dithering: true
  });

  const SNOW_NOISE = [
    'float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'float vn(vec2 p){',
    '  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);',
    '  float a = h21(i), b = h21(i + vec2(1.0, 0.0));',
    '  float c = h21(i + vec2(0.0, 1.0)), d = h21(i + vec2(1.0, 1.0));',
    '  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);',
    '}'
  ].join('\n');

  snowMat.onBeforeCompile = function (shader) {
    Object.assign(shader.uniforms, snowUniforms);

    shader.vertexShader = [
      'uniform sampler2D uHm;',
      'uniform float uAmp;',
      'varying vec2 vHmUv;',
      'varying float vDef;',
      'varying vec3 vWPos;',
      'varying vec3 vWNrm;'
    ].join('\n') + '\n' + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      [
        'vec3 objectNormal = vec3( normal );',
        'vWNrm = normalize( mat3( modelMatrix ) * objectNormal );'
      ].join('\n')
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      [
        'vec3 transformed = vec3( position );',
        'vHmUv = uv;',
        'float hDef = texture2D( uHm, uv ).r;',
        'vDef = hDef;',
        'float edgeMask = smoothstep(0.05, 0.18, uv.x) * (1.0 - smoothstep(0.82, 0.95, uv.x)) * smoothstep(0.0, 0.015, uv.y) * (1.0 - smoothstep(0.82, 0.95, uv.y));',
        'transformed.y += hDef * uAmp * edgeMask;',
        'vWPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;'
      ].join('\n')
    );

    shader.fragmentShader = [
      'uniform sampler2D uHm;',
      'uniform float uNear; uniform float uFar; uniform float uFieldW;',
      'uniform vec3 uLightDir; uniform vec3 uGlint;',
      'varying vec2 vHmUv; varying float vDef; varying vec3 vWPos; varying vec3 vWNrm;',
      SNOW_NOISE
    ].join('\n') + '\n' + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      [
        '#include <normal_fragment_begin>',
        '{',
        '  vec2 texel = vec2(1.0 / 512.0);',
        '  float dX = texture2D(uHm, vHmUv + vec2(texel.x, 0.0)).r - texture2D(uHm, vHmUv - vec2(texel.x, 0.0)).r;',
        '  float dZ = texture2D(uHm, vHmUv + vec2(0.0, texel.y)).r - texture2D(uHm, vHmUv - vec2(0.0, texel.y)).r;',
        '  float wx = (uFieldW / 512.0) * 2.0;',
        '  float wz = ((uNear - uFar) / 512.0) * 2.0;',
        '  float edgeMask = smoothstep(0.05, 0.18, vHmUv.x) * (1.0 - smoothstep(0.82, 0.95, vHmUv.x)) * smoothstep(0.0, 0.015, vHmUv.y) * (1.0 - smoothstep(0.82, 0.95, vHmUv.y));',
        '  vec3 nW = normalize(vWNrm + vec3(-dX / wx * 1.5, 0.0, dZ / wz * 1.5) * edgeMask);',
        '  vec2 mp = vWPos.xz * 26.0;',
        '  float fw = max(fwidth(mp.x), fwidth(mp.y));',
        '  float mFade = 1.0 - smoothstep(0.16, 0.62, fw);',
        '  vec2 gq = vec2(vn(mp) - 0.5, vn(mp + 19.7) - 0.5);',
        '  nW = normalize(nW + vec3(gq.x, 0.0, gq.y) * 0.06 * mFade);',
        '  normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);',
        '}'
      ].join('\n')
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      [
        '#include <dithering_fragment>',
        '{',
        '  vec3 Vv = normalize(vViewPosition);',
        '  vec3 Lv = normalize((viewMatrix * vec4(uLightDir, 0.0)).xyz);',
        '  vec3 nV = normalize(normal);',
        '  float spec = pow(max(dot(reflect(-Lv, nV), Vv), 0.0), 220.0);',
        '  float hs = fract(sin(dot(floor(vWPos.xz * 150.0), vec2(12.9898, 78.233))) * 43758.5453);',
        '  float dcam = length(vViewPosition);',
        '  float mask = step(0.982, hs) * (1.0 - smoothstep(8.0, 24.0, dcam));',
        '  gl_FragColor.rgb += uGlint * mask * (0.30 + spec * 9.0);',
        '}'
      ].join('\n')
    );
  };
  snowMat.customProgramCacheKey = function () { return 'snow-standard-v1'; };

  snowUniforms.uHm.value = simRead.texture;

  const snow = new THREE.Mesh(snowGeo, snowMat);
  snow.frustumCulled = false;
  snow.receiveShadow = true;
  scene.add(snow);

  /* ---------------- небо, луна, звёзды ---------------- */

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(240, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x02050c) },
        uMid: { value: new THREE.Color(0x0a172b) },
        uBottom: { value: new THREE.Color(0x071120) },
        uMoonDir: { value: new THREE.Vector3(0.75, 0.375, -0.516) },
        uGlow: { value: new THREE.Color(0x35597f) }
      },
      vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBottom; uniform vec3 uMoonDir; uniform vec3 uGlow;',
        'varying vec3 vPos;',
        'vec3 aces(vec3 x){ x *= 0.6; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }',
        'void main(){',
        '  vec3 dr = normalize(vPos);',
        '  float h = dr.y;',
        '  vec3 c = mix(uBottom, uMid, smoothstep(-0.02, 0.18, h));',
        '  c = mix(c, uTop, smoothstep(0.14, 0.78, h));',
        /* широкое рассеянное лунное свечение: без диска, только мягкий градиент */
        '  float m = max(dot(dr, normalize(uMoonDir)), 0.0);',
        '  float sky = pow(m, 3.2) * 0.55 + pow(m, 1.35) * 0.14;',
        '  sky *= smoothstep(-0.10, 0.16, h);',
        '  c += uGlow * sky;',
        /* лёгкая дымка у горизонта */
        '  c += vec3(0.022, 0.035, 0.052) * smoothstep(0.20, 0.0, abs(h));',
        '  gl_FragColor = vec4(pow(aces(c * 1.15), vec3(1.0 / 2.2)), 1.0);',
        '}'
      ].join('\n')
    })
  );
  sky.frustumCulled = false;
  scene.add(sky);

  (function stars() {
    const N = 360;
    const p = new Float32Array(N * 3);
    const rnd = rand(717);
    for (let i = 0; i < N; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 150 + rnd() * 60;
      p[i * 3] = Math.cos(a) * r;
      p[i * 3 + 1] = 26 + rnd() * 96;
      p[i * 3 + 2] = Math.sin(a) * r - 30;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.85, map: radialTex(32, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]),
      transparent: true, opacity: 0.42, depthWrite: false, sizeAttenuation: true,
      color: 0xbfd6ef, fog: false
    }));
    pts.frustumCulled = false;
    scene.add(pts);
  })();

  /* перистые облака: тонкое ночное свечение в верхней правой части неба */
  (function cirrus() {
    const tex = radialTex(256, [
      [0, 'rgba(64, 96, 146, 0.55)'],
      [0.5, 'rgba(44, 70, 112, 0.22)'],
      [1, 'rgba(30, 50, 80, 0)']
    ]);
    const spots = [
      { x: 62, y: 62, z: -190, sx: 230, sy: 74, o: 0.26 },
      { x: 104, y: 82, z: -200, sx: 180, sy: 52, o: 0.18 },
      { x: 18, y: 88, z: -210, sx: 210, sy: 46, o: 0.12 }
    ];
    spots.forEach(function (sp) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        opacity: sp.o, fog: false
      }));
      s.scale.set(sp.sx, sp.sy, 1);
      s.position.set(sp.x, sp.y, sp.z);
      scene.add(s);
    });
  })();

  /* приземная дымка: слой над дальним краем поля и у подножия гор */
  function mistLayer(zPos, yPos, w, hExtra, opacity, colorHex) {
    const geo = new THREE.PlaneGeometry(w, 1, 1, 1);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uOpacity: { value: opacity }
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;',
        'void main(){',
        '  float a = smoothstep(0.0, 0.62, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));',
        '  a *= uOpacity;',
        '  gl_FragColor = vec4(pow(max(uColor, 0.0), vec3(1.0 / 2.2)), a);',
        '}'
      ].join('\n')
    });
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(1, hExtra, 1);
    m.position.set(0, yPos, zPos);
    scene.add(m);
    return m;
  }
  mistLayer(-44, 1.2, 260, 8.0, 0.55, 0x0e1c2e);
  mistLayer(-56, 1.8, 300, 10.5, 0.5, 0x0e1c2e);
  mistLayer(-68, 2.4, 340, 13.0, 0.45, 0x0d1a2a);

  /* ---------------- GLB-модели ---------------- */

  const models = { loaded: 0, failed: [], trees: 0, instances: 0 };
  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath('https://unpkg.com/three@0.160.0/examples/jsm/libs/draco/');
  loader.setDRACOLoader(draco);

  /* плавные нормали: усредняем по совпадающим позициям (Rodin отдаёт фасетку) */
  function smoothNormals(geo) {
    const pos = geo.attributes.position;
    const nrm = geo.attributes.normal;
    if (!pos) return geo;
    if (!nrm) { geo.computeVertexNormals(); return geo; }
    const keyOf = function (i) {
      return Math.round(pos.getX(i) * 2000) + ',' + Math.round(pos.getY(i) * 2000) + ',' + Math.round(pos.getZ(i) * 2000);
    };
    const buckets = new Map();
    for (let i = 0; i < pos.count; i++) {
      const k = keyOf(i);
      let arr = buckets.get(k);
      if (!arr) { arr = []; buckets.set(k, arr); }
      arr.push(i);
    }
    const out = new Float32Array(pos.count * 3);
    buckets.forEach(function (list) {
      let x = 0, y = 0, z = 0;
      for (let j = 0; j < list.length; j++) {
        const i = list[j];
        x += nrm.getX(i); y += nrm.getY(i); z += nrm.getZ(i);
      }
      const l = Math.sqrt(x * x + y * y + z * z) || 1;
      x /= l; y /= l; z /= l;
      for (let j = 0; j < list.length; j++) {
        const i = list[j];
        out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z;
      }
    });
    geo.setAttribute('normal', new THREE.BufferAttribute(out, 3));
    return geo;
  }

  function dimMaterials(root, tint, opts) {
    const o = opts || {};
    root.traverse(function (o2) {
      if (!o2.isMesh) return;
      if (o2.geometry && o.keepNormals !== true) smoothNormals(o2.geometry);
      const mats = Array.isArray(o2.material) ? o2.material : [o2.material];
      mats.forEach(function (m) {
        if (!m) return;
        if ('flatShading' in m) m.flatShading = false;
        if (m.color) m.color.multiplyScalar(0.92);
        if ('roughness' in m) m.roughness = (o.roughness != null ? o.roughness : 0.85);
        if ('metalness' in m) { m.metalness = 0.03; m.metalnessMap = null; }
        if (m.emissive && m.emissive.getHex() !== 0 && o.keepEmissive !== true) m.emissive.setHex(0x000000);
        if ('envMapIntensity' in m) m.envMapIntensity = (o.env != null ? o.env : 0.25);
        m.fog = true;
        m.needsUpdate = true;
      });
      o2.castShadow = true;
      o2.receiveShadow = true;
    });
    return root;
  }

  function boxOf(root) {
    const b = new THREE.Box3().setFromObject(root);
    const s = new THREE.Vector3();
    b.getSize(s);
    return { box: b, size: s };
  }

  /* контактная тень: мягкое тёмное пятно под объектом */
  const contactTex = radialTex(128, [
    [0, 'rgba(2, 5, 10, 0.62)'],
    [0.55, 'rgba(2, 5, 10, 0.28)'],
    [1, 'rgba(2, 5, 10, 0)']
  ]);
  const contactGeo = new THREE.PlaneGeometry(1, 1);
  const SHADOW_DIR_X = -MOON_DIR.x, SHADOW_DIR_Z = -MOON_DIR.z;
  const SHADOW_LEN = Math.hypot(SHADOW_DIR_X, SHADOW_DIR_Z) || 1;
  const SHADOW_ANGLE = Math.atan2(SHADOW_DIR_X / SHADOW_LEN, SHADOW_DIR_Z / SHADOW_LEN);

  function contactShadow(x, z, size, op, stretch) {
    const st = stretch || 2.6;
    const m = new THREE.Mesh(contactGeo, new THREE.MeshBasicMaterial({
      map: contactTex, transparent: true, depthWrite: false, opacity: op, color: 0xffffff
    }));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -SHADOW_ANGLE;
    m.position.set(x + (SHADOW_DIR_X / SHADOW_LEN) * size * 0.22, terrainHeight(x, z) + 0.07,
                   z + (SHADOW_DIR_Z / SHADOW_LEN) * size * 0.22);
    m.scale.set(size * 0.85, size * st, 1);
    scene.add(m);
  }

  /* ели: все меши прототипа → InstancedMesh по варианту */
  /* ---------- ветки: локальные импульсы (vertex) и зоны очистки снега (fragment) ---------- */

  const BRANCH_N = 10, CLEAR_N = 16;
  const uBranchPosArr = [];
  const uBranchDirArr = [];
  const uSnowClearArr = [];
  for (let i = 0; i < BRANCH_N; i++) {
    uBranchPosArr.push(new THREE.Vector4(0, 0, 0, 0));
    uBranchDirArr.push(new THREE.Vector4(0, 1, 0, 2.2));
  }
  for (let i = 0; i < CLEAR_N; i++) uSnowClearArr.push(new THREE.Vector4(0, 0, 0, 0));
  const branchUniforms = {
    uBranchPos: { value: uBranchPosArr },
    uBranchDir: { value: uBranchDirArr },
    uSnowClear: { value: uSnowClearArr },
    uBranchCount: { value: 0 },
    uClearCount: { value: 0 }
  };

  const swayTrees = [];
  const snowMats = [];
  function snowLevelMaterial(mat) {
    if (mat.__snowHook) return mat;
    mat.__snowHook = true;
    snowMats.push(mat);
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (shader, renderer2) {
      if (prev) prev.call(mat, shader, renderer2);
      if (shader.vertexShader.indexOf('uBranchPos') !== -1) return;
      mat.userData.shader = shader;
      shader.uniforms.uBranchPos = branchUniforms.uBranchPos;
      shader.uniforms.uBranchDir = branchUniforms.uBranchDir;
      shader.uniforms.uSnowClear = branchUniforms.uSnowClear;
      shader.uniforms.uBranchCount = branchUniforms.uBranchCount;
      shader.uniforms.uClearCount = branchUniforms.uClearCount;

      shader.vertexShader = 'uniform vec4 uBranchPos[10];\nuniform vec4 uBranchDir[10];\nuniform vec4 uSnowClear[16];\nuniform int uBranchCount;\nuniform int uClearCount;\nvarying vec3 vWorldPosP;\nvarying float vNrmY;\nvarying vec3 vWNrm;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        [
          '#include <begin_vertex>',
          '#ifdef USE_INSTANCING',
          '  vec4 wpB = modelMatrix * instanceMatrix * vec4(transformed, 1.0);',
          '#else',
          '  vec4 wpB = modelMatrix * vec4(transformed, 1.0);',
          '#endif',
          '  vec3 bDispW = vec3(0.0);',
          '  float radW = smoothstep(0.2, 1.0, length(position.xz));',
          '  float bestW = 0.0;',
          '  vec3 bestDir = vec3(0.0, 1.0, 0.0);',
          '  for (int bi = 0; bi < 10; bi++) {',
          '    if (bi >= uBranchCount) break;',
          '    float ampB = uBranchPos[bi].w;',
          '    if (ampB <= 0.0001) continue;',
          '    vec4 bd = uBranchDir[bi];',
          '    float fall = 1.0 - smoothstep(bd.w * 0.4, bd.w, distance(wpB.xyz, uBranchPos[bi].xyz));',
          '    if (fall <= 0.0) continue;',
          '    float wgt = fall * radW * ampB;',
          '    if (wgt > bestW) { bestW = wgt; bestDir = normalize(bd.xyz); }',
          '  }',
          '  if (bestW > 0.0) {',
          '    float capped = min(bestW, 1.0) * 0.10;',
          '    bDispW = capped * normalize(vec3(bestDir.x, 0.55, bestDir.z));',
          '  }',
          '#ifdef USE_INSTANCING',
          '  transformed += transpose(mat3(instanceMatrix)) * bDispW / max(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), 1e-4);',
          '#endif',
          '#ifdef USE_INSTANCING',
          '  vWorldPosP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;',
          '#else',
          '  vWorldPosP = (modelMatrix * vec4(transformed, 1.0)).xyz;',
          '#endif',
          '  vNrmY = normal.y;',
          '#ifdef USE_INSTANCING',
          '  vWNrm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);',
          '#else',
          '  vWNrm = normalize(mat3(modelMatrix) * normal);',
          '#endif'
        ].join('\n')
      );

      shader.fragmentShader = 'uniform vec4 uSnowClear[16];\nuniform int uClearCount;\nvarying vec3 vWorldPosP;\nvarying float vNrmY;\nvarying vec3 vWNrm;\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        [
          '#include <map_fragment>',
          '  float lumS = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));',
          '  float snowMask = smoothstep(0.2, 0.6, vWNrm.y) * smoothstep(0.25, 0.6, lumS);',
          '  float clearW = 0.0;',
          '  float clearD = 1e9;',
          '  for (int ci = 0; ci < 16; ci++) {',
          '    if (ci >= uClearCount) break;',
          '    float cw = uSnowClear[ci].w;',
          '    if (cw <= 0.001) continue;',
          '    float ddc = distance(vWorldPosP, uSnowClear[ci].xyz);',
          '    float f = 1.0 - smoothstep(0.35, 1.15, ddc);',
          '    if (cw * f > clearW) { clearW = cw * f; clearD = ddc; }',
          '  }',
          '#ifdef SNOW_BASE_LAYER',
          '  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.03, 0.05, 0.035), diffuseColor.rgb * 0.32, 0.45), snowMask);',
          '#elif defined(SNOW_FLAT_DARK)',
          '  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.05, 0.035), clamp(clearW, 0.0, 1.0) * snowMask);',
          '#else',
          '  if (snowMask < 0.02) discard;',
          '  float dth = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);',
          '  float thr = clearW * (1.0 - smoothstep(0.35, 1.15, clearD));',
          '  if (dth < thr) discard;',
          '#endif'
        ].join('\n')
      );
    };
    mat.customProgramCacheKey = function () { return 'branchSpringV1'; };
    return mat;
  }

  function instanceTrees(proto, spots, heightBase, tintMul, shadowMul) {
    if (!spots || !spots.length) return;             /* пустой список — не создаём InstancedMesh */
    proto.updateWorldMatrix(true, true);
    const parts = [];
    proto.traverse(function (o) {
      if (!o.isMesh || !o.geometry) return;
      const g = o.geometry.clone();
      let mat = o.material;
      if (tintMul && tintMul !== 1) {
        mat = o.material.clone();
        if (mat.color) mat.color.multiplyScalar(tintMul);
        mat.needsUpdate = true;
      }
      mat = snowLevelMaterial(mat);
      const dual = heightBase >= 12;
      mat.defines = Object.assign({}, mat.defines, dual ? { SNOW_SNOW_LAYER: '' } : { SNOW_FLAT_DARK: '' });
      mat.needsUpdate = true;
      parts.push({ geo: g, mat: mat, local: o.matrixWorld.clone(), dual: dual });
    });
    const b = boxOf(proto);
    const s = heightBase / Math.max(0.0001, b.size.y);
    const root = new THREE.Group();
    root.position.set(0, 0, 0);

    spots.forEach(function (sp) {
      parts.forEach(function (p) {
        if (!p.inst) {
          if (!p.dual) { p.inst = new THREE.InstancedMesh(p.geo, p.mat, spots.length); p.inst.frustumCulled = false; p.inst.castShadow = true; p.inst.receiveShadow = false; root.add(p.inst); models.instances++; return; }
          const baseMat = p.mat.clone();
          baseMat.defines = Object.assign({}, baseMat.defines, { SNOW_BASE_LAYER: '' });
          baseMat.onBeforeCompile = p.mat.onBeforeCompile;
          baseMat.customProgramCacheKey = function () { return 'branchSpringBaseV1'; };
          baseMat.needsUpdate = true;
          p.inst = new THREE.InstancedMesh(p.geo, p.mat, spots.length);
          p.inst.frustumCulled = false;
          p.inst.castShadow = true;
          p.inst.receiveShadow = false;
          p.inst.renderOrder = 2;
          p.inst2 = new THREE.InstancedMesh(p.geo, baseMat, spots.length);
          p.inst2.frustumCulled = false;
          p.inst2.castShadow = true;
          p.inst2.receiveShadow = false;
          p.inst2.renderOrder = 1;
          root.add(p.inst2);
          root.add(p.inst);
          models.instances += 2;
        }
      });
    });

    const mtx = new THREE.Matrix4();
    const place = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const eul = new THREE.Euler();
    spots.forEach(function (sp, i) {
      const sc = s * sp.s;
      eul.set(0, sp.r, 0);
      q.setFromEuler(eul);
      place.compose(
        new THREE.Vector3(sp.x, terrainHeight(sp.x, sp.z) - 0.35, sp.z),
        q,
        new THREE.Vector3(sc, sc, sc)
      );
      parts.forEach(function (p) {
        mtx.multiplyMatrices(place, p.local);
        p.inst.setMatrixAt(i, mtx);
        if (p.inst2) p.inst2.setMatrixAt(i, mtx);
      });
      const treeH = heightBase * sp.s;
      swayTrees.push({
        parts: parts.map(function (p) { return { inst: p.inst, local: p.local, base: place.clone() }; }),
        pos: new THREE.Vector3(sp.x, terrainHeight(sp.x, sp.z) - 0.35, sp.z),
        h: treeH, r: Math.max(1.2, treeH * 0.26),
        snowCool: 0,
        idx: i, cool: 0
      });
      contactShadow(sp.x, sp.z, (shadowMul || 5.4) * sp.s, 0.6, 3.2);
    });
    parts.forEach(function (p) { p.inst.instanceMatrix.needsUpdate = true; if (p.inst2) p.inst2.instanceMatrix.needsUpdate = true; });
    scene.add(root);
    models.trees += spots.length;
  }

  /* ---------- точки для леса, скал и гор ---------- */

  const CLIFF_X = -22.5, CLIFF_Z = -52;
  const CLIFF_TOP_Y = terrainHeight(CLIFF_X, CLIFF_Z) + 3.5;
  const CATH_H = 13.0;

  function farRow(seed, count) {
    const rnd = rand(seed);
    const out = [];
    for (let i = 0; i < count; i++) {
      const x = -44 + 88 * (i + 0.5) / count + (rnd() - 0.5) * 6;
      const z = -46 - rnd() * 9;
      out.push({ x: x, z: z, s: 0.7 + rnd() * 0.3, r: rnd() * Math.PI * 2 });
    }
    return out;
  }

  function midGroup(seed, count, side, zNear, zFar) {
    const rnd = rand(seed);
    const out = [];
    let guard = 0;
    while (out.length < count && guard++ < 300) {
      const z = zNear - rnd() * (zNear - zFar);
      const aDeg = side < 0 ? (24 + rnd() * 9) : (17 + rnd() * 15);
      const x = side * Math.tan(aDeg * Math.PI / 180) * (9 - z);
      if (Math.hypot(x - CLIFF_X, z - CLIFF_Z) < 16) continue;
      out.push({ x: x, z: z, s: 0.9 + rnd() * 0.35, r: rnd() * Math.PI * 2 });
    }
    return out;
  }



  /* ---------- лес: 34 ели + 12 у подножия (46) ---------- */

  function baseRow(seed, count) {
    const rnd = rand(seed);
    const out = [];
    for (let i = 0; i < count; i++) {
      const x = 2 + 40 * (i + 0.4) / count + (rnd() - 0.5) * 5;
      const z = -48 - rnd() * 12;
      out.push({ x: x, z: z, s: 0.75 + rnd() * 0.3, r: rnd() * Math.PI * 2 });
    }
    return out;
  }

  /* высокие ели-рамки строго у боковых краёв вьюпорта (угол 30–33°) */
  function frameRow(seed, side, count) {
    const rnd = rand(seed);
    const out = [];
    for (let i = 0; i < count; i++) {
      const z = -13 - rnd() * 7;
      const x = side * (0.58 + rnd() * 0.06) * (9 - z);
      out.push({ x: x, z: z, s: 0.95 + rnd() * 0.25, r: rnd() * Math.PI * 2 });
    }
    return out;
  }

  /* ели у правого подножия утёса: прикрывают переход скалы в долину */
  function cliffFootRow(seed, count) {
    const rnd = rand(seed);
    const out = [];
    let guard = 0;
    while (out.length < count && guard++ < 200) {
      const x = -14 + rnd() * 9.5;
      const z = -44 - rnd() * 9;
      if (x > -9 && z > -48) continue;           /* не залезаем на светлый склон */
      if (Math.hypot(x - CLIFF_X, z - CLIFF_Z) < 5.5) continue;
      out.push({ x: x, z: z, s: 0.9 + rnd() * 0.25, r: rnd() * Math.PI * 2 });
    }
    return out;
  }

  /* ели в дымке у подножия утёса и в разрыве до гор */
  function valleyRow(seed, count) {
    const rnd = rand(seed);
    const out = [];
    let guard = 0;
    while (out.length < count && guard++ < 200) {
      const x = -32 + rnd() * 46;
      const z = -34 - rnd() * 12;
      if (Math.hypot(x - CLIFF_X, z - CLIFF_Z) < 12) continue;
      out.push({ x: x, z: z, s: 0.8 + rnd() * 0.25, r: rnd() * Math.PI * 2 });
    }
    return out;
  }

  /* две тёмные ели у правого нижнего края (обрамление без предметов в центре) */
  function rightEdge(seed, count) {
    const rnd = rand(seed);
    const out = [];
    for (let i = 0; i < count; i++) {
      const z = -8 - rnd() * 4;
      const x = (0.60 + rnd() * 0.04) * (9 - z);
      out.push({ x: x, z: z, s: 0.9 + rnd() * 0.2, r: rnd() * Math.PI * 2 });
    }
    return out;
  }

  function cliffRow(seed, count) {
    const rnd = rand(seed);
    const out = [];
    for (let i = 0; i < count; i++) {
      const z = -42 - rnd() * 12;
      const x = -32 + rnd() * 16;
      if (Math.hypot(x - CLIFF_X, z - CLIFF_Z) < 7) continue;
      out.push({ x: x, z: z, s: 0.8 + rnd() * 0.3, r: rnd() * Math.PI * 2 });
    }
    return out;
  }

  loader.load('assets/models/snow-pine-a.glb?v=3', function (gltf) {
    models.loaded++;
    dimMaterials(gltf.scene, 0x8797ab, { roughness: 0.88, env: 0.25 });
    instanceTrees(gltf.scene, farRow(101, 9), 11.5, 0.5);            /* дальний силуэтный ряд */
    instanceTrees(gltf.scene, midGroup(102, 3, -1, -38, -54), 12.0); /* у подножия горы */
    instanceTrees(gltf.scene, midGroup(103, 5, 1, -28, -52), 11.0);  /* правый средний план */
    instanceTrees(gltf.scene, baseRow(104, 4), 9.5, 0.55);           /* подножие гор, центр-право */
    instanceTrees(gltf.scene, cliffRow(105, 5), 10.0, 0.5);          /* у основания утёса */
    instanceTrees(gltf.scene, cliffFootRow(110, 2), 9.8, 0.5);       /* правое подножие */
    instanceTrees(gltf.scene, frameRow(106, -1, 2), 13.5, 0.9);      /* ели-рамки слева */
    instanceTrees(gltf.scene, frameRow(107, 1, 2), 13.5, 0.9);       /* ели-рамки справа */
    instanceTrees(gltf.scene, valleyRow(108, 3), 10.0, 0.55);        /* дымка у подножия */
    instanceTrees(gltf.scene, rightEdge(109, 1), 11.0, 0.35);        /* правая кромка */
    renderer.shadowMap.needsUpdate = true;
    if (STILL) renderOnce();
  }, undefined, function (err) { models.failed.push('snow-pine-a'); if (err) console.error('pine-a', err); });

  loader.load('assets/models/snow-pine-b.glb?v=3', function (gltf) {
    models.loaded++;
    dimMaterials(gltf.scene, 0x7f8fa4, { roughness: 0.88, env: 0.25 });
    instanceTrees(gltf.scene, farRow(201, 9), 10.5, 0.45);
    instanceTrees(gltf.scene, midGroup(202, 3, -1, -36, -52), 10.5);
    instanceTrees(gltf.scene, midGroup(203, 5, 1, -26, -50), 9.5);
    instanceTrees(gltf.scene, baseRow(204, 4), 8.5, 0.5);
    instanceTrees(gltf.scene, cliffRow(205, 5), 9.0, 0.45);
    instanceTrees(gltf.scene, cliffFootRow(210, 2), 9.0, 0.45);
    instanceTrees(gltf.scene, frameRow(206, -1, 2), 12.0, 0.85);
    instanceTrees(gltf.scene, frameRow(207, 1, 2), 12.0, 0.85);
    instanceTrees(gltf.scene, valleyRow(208, 3), 9.5, 0.5);
    instanceTrees(gltf.scene, rightEdge(209, 1), 10.0, 0.3);
    renderer.shadowMap.needsUpdate = true;
    if (STILL) renderOnce();
  }, undefined, function (err) { models.failed.push('snow-pine-b'); if (err) console.error('pine-b', err); });

  /* ---------- заснеженная скала под собором ---------- */

  loader.load('assets/models/cathedral-cliff.glb?v=3', function (gltf) {
    models.loaded++;
    dimMaterials(gltf.scene, 0xffffff, { roughness: 0.9, env: 0.25 });
    const root = gltf.scene;
    const b = boxOf(root);
    const CLIFF_H = 16;
    const sc = CLIFF_H / Math.max(0.0001, b.size.y);
    root.scale.setScalar(sc);
    root.scale.x *= 1.12; root.scale.z *= 1.12;   /* узкая полка строго под собором */
    const b2 = boxOf(root);
    root.position.y = CLIFF_TOP_Y - b2.box.max.y;   /* вершина ровно под фундамент */
    const holder = new THREE.Group();
    holder.add(root);
    holder.position.set(CLIFF_X, 0, CLIFF_Z);
    holder.rotation.y = 0.22;
    root.traverse(function (o) {
      if (!o.isMesh) return;
      const mm = Array.isArray(o.material) ? o.material : [o.material];
      mm.forEach(function (m) { if (m && m.color) m.color.multiplyScalar(2.3); });
    });
    scene.add(holder);
    models.cliffTop = Math.round(CLIFF_TOP_Y * 100) / 100;
    contactShadow(CLIFF_X, CLIFF_Z, 21, 0.55, 2.4);
    renderer.shadowMap.needsUpdate = true;
    if (STILL) renderOnce();
  }, undefined, function () { models.failed.push('cathedral-cliff'); });

  /* ---------- собор на вершине скалы ---------- */

  loader.load('assets/models/gothic-cathedral.glb?v=3', function (gltf) {
    models.loaded++;
    dimMaterials(gltf.scene, 0x93a6bc, { keepNormals: true, roughness: 0.88, env: 0.25 });
    const root = gltf.scene;
    const b = boxOf(root);
    const sc = CATH_H / Math.max(0.0001, b.size.y);
    root.scale.setScalar(sc);
    const b2 = boxOf(root);
    root.position.y -= b2.box.min.y + 0.8;   /* фундамент слегка утоплен в скалу */

    const holder = new THREE.Group();
    holder.add(root);
    holder.position.set(CLIFF_X, CLIFF_TOP_Y, CLIFF_Z);
    holder.rotation.y = 0.30;

    /* собор светлее общего приглушения: детали фасада должны читаться в дымке */
    root.traverse(function (o) {
      if (!o.isMesh) return;
      const mm = Array.isArray(o.material) ? o.material : [o.material];
      mm.forEach(function (m) { if (m && m.color) m.color.multiplyScalar(2.9); });
    });

    /* тёплый свет только в окнах: мягкая подсветка фасада, без шара над крышей */
    const warmLight = new THREE.PointLight(0xff9d3b, 30, 20, 2);
    warmLight.position.set(0, CATH_H * 0.30, 3.4);
    holder.add(warmLight);

    scene.add(holder);
    const cb = new THREE.Box3().setFromObject(holder);
    models.cathTopY = Math.round(cb.max.y * 100) / 100;
    models.cathMinY = Math.round(cb.min.y * 100) / 100;

    /* мягкий отсвет окон на снегу перед фасадом */
    const spillPos = new THREE.Vector3(CLIFF_X, 0, CLIFF_Z).add(
      new THREE.Vector3(0, 0, 6.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.30)
    );
    const spill = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), new THREE.MeshBasicMaterial({
      map: radialTex(128, [[0, 'rgba(255, 160, 70, 0.5)'], [0.45, 'rgba(255, 130, 40, 0.16)'], [1, 'rgba(255, 120, 30, 0)']]),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55, fog: false
    }));
    spill.rotation.x = -Math.PI / 2;
    spill.position.set(spillPos.x, terrainHeight(spillPos.x, spillPos.z) + 0.09, spillPos.z);
    scene.add(spill);
    renderer.shadowMap.needsUpdate = true;
    if (STILL) renderOnce();
  }, undefined, function () { models.failed.push('gothic-cathedral'); });

  /* ---------- горный хребет на горизонте ---------- */

  loader.load('assets/models/mountain-range.glb?v=3', function (gltf) {
    models.loaded++;
    dimMaterials(gltf.scene, 0xffffff, { roughness: 0.9, env: 0.25 });
    const proto = gltf.scene;
    /* один раз осветляем общий материал: клоны делят его на всех */
    proto.traverse(function (o) {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(function (m) { if (m && m.color) m.color.multiplyScalar(3.2); });
    });
    const b = boxOf(proto);
    const s = 22 / Math.max(0.0001, b.size.y);
    const spots = [
      { x: -64, z: -92, mul: 1.15, r: 0.18 },
      { x: -21, z: -92, mul: 1.3, r: -0.1 },
      { x: 21, z: -92, mul: 1.25, r: 0.22 },
      { x: 64, z: -92, mul: 1.1, r: 0.4 }
    ];
    spots.forEach(function (sp) {
      const inst = proto.clone(true);
      inst.scale.setScalar(s * sp.mul);
      inst.scale.x *= 1.8;                     /* широкий хребет во всю ширину */
      inst.rotation.y = sp.r;
      inst.position.set(sp.x, 0, sp.z);
      const bb = new THREE.Box3().setFromObject(inst);
      inst.position.y = -7.5 - bb.min.y;       /* ниже на 4.5: только силуэт в дымке */
      scene.add(inst);
    });
    models.mountains = spots.length;
    renderer.shadowMap.needsUpdate = true;
    if (STILL) renderOnce();
  }, undefined, function () { models.failed.push('mountain-range'); });




  /* ---------- тёмный хребет сразу за утёсом ---------- */

  loader.load('assets/models/ridge.glb?v=5', function (gltf) {
    models.loaded++;
    dimMaterials(gltf.scene, 0xffffff, { keepNormals: true, roughness: 0.92, env: 0.2 });
    const root = gltf.scene;
    const b = boxOf(root);
    const s = 26 / Math.max(0.0001, b.size.y);
    root.scale.setScalar(s);
    root.traverse(function (o) {
      if (!o.isMesh) return;
      const mm = Array.isArray(o.material) ? o.material : [o.material];
      mm.forEach(function (m) { if (m && m.color) m.color.multiplyScalar(1.35); });
    });
    const holder = new THREE.Group();
    holder.add(root);
    holder.scale.set(4.6, 0.9, 1.6);
    holder.position.set(-14, -3.2, -63);
    scene.add(holder);
    renderer.shadowMap.needsUpdate = true;
    if (STILL) renderOnce();
  }, undefined, function () { models.failed.push('ridge'); });

  /* тени пересобираются один раз после полной загрузки всех GLB и матриц инстансов */
  setTimeout(function () {
    renderer.shadowMap.needsUpdate = true;
    if (STILL) renderOnce();
  }, 1500);

  /* ---------------- снежная пыль из-под курсора ---------------- */

  const DUST = softGL ? 90 : 220;
  const dustPos = new Float32Array(DUST * 3);
  const dustVel = new Float32Array(DUST * 3);
  const dustLife = new Float32Array(DUST);
  let dustCur = 0;
  for (let i = 0; i < DUST; i++) dustPos[i * 3 + 1] = -999;

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 0.07,
    map: radialTex(48, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,0.3)'], [1, 'rgba(255,255,255,0)']]),
    transparent: true, opacity: 0.42, depthWrite: false, sizeAttenuation: true, color: 0xe8f3ff
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  scene.add(dust);

  function spawnDust(x, y, z, n) {
    for (let k = 0; k < n; k++) {
      const i = dustCur;
      dustCur = (dustCur + 1) % DUST;
      dustPos[i * 3] = x + (Math.random() - 0.5) * 0.55;
      dustPos[i * 3 + 1] = y + 0.08;
      dustPos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.55;
      dustVel[i * 3] = (Math.random() - 0.5) * 1.1;
      dustVel[i * 3 + 1] = 0.8 + Math.random() * 1.3;
      dustVel[i * 3 + 2] = (Math.random() - 0.5) * 1.1;
      dustLife[i] = 0.55 + Math.random() * 0.5;
    }
  }

  /* ---------------- комки снега, импульсы веток и зоны очистки ---------------- */

  const SHED = 600;
  const shedPos = new Float32Array(SHED * 3);
  const shedVel = new Float32Array(SHED * 3);
  const shedLife = new Float32Array(SHED);
  let shedCur = 0, shedAlive = 0;
  for (let i = 0; i < SHED; i++) shedPos[i * 3 + 1] = -999;

  const shedGeo = new THREE.BufferGeometry();
  shedGeo.setAttribute('position', new THREE.BufferAttribute(shedPos, 3));
  const shedMat = new THREE.PointsMaterial({
    size: 0.36,
    map: radialTex(48, [[0, 'rgba(255,255,255,1)'], [0.55, 'rgba(255,255,255,0.9)'], [0.8, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]),
    color: 0xeaf4ff, transparent: true, opacity: 0.95,
    depthWrite: false, sizeAttenuation: true, alphaTest: 0.02
  });
  const shedPts = new THREE.Points(shedGeo, shedMat);
  shedPts.frustumCulled = false;
  scene.add(shedPts);

  const branchSlots = [];
  for (let i = 0; i < BRANCH_N; i++) branchSlots.push({ age: 99, strength: 0, x: 0, y: 0, z: 0, dx: 0, dy: 1, dz: 0 });
  const clearSlots = [];
  for (let i = 0; i < CLEAR_N; i++) clearSlots.push({ age: 99, x: 0, y: 0, z: 0 });
  let branchIdx = 0, clearIdx = 0;

  function pushBranch(hit, dir, strength) {
    const sB = branchSlots[branchIdx]; branchIdx = (branchIdx + 1) % BRANCH_N;
    sB.age = 0; sB.strength = strength;
    sB.x = hit.x; sB.y = hit.y; sB.z = hit.z;
    sB.dx = dir.x; sB.dy = dir.y + 0.35; sB.dz = dir.z;
    const sC = clearSlots[clearIdx]; clearIdx = (clearIdx + 1) % CLEAR_N;
    sC.age = 0; sC.x = hit.x; sC.y = hit.y; sC.z = hit.z;
  }

  function clearAt(x, y, z) {
    let m = 0;
    for (let i = 0; i < CLEAR_N; i++) {
      const c = clearSlots[i];
      if (c.age > 6.2) continue;
      const d = Math.hypot(x - c.x, y - c.y, z - c.z);
      const f = 1 - Math.min(1, d / 2.0);
      const cwNow = c.age < 0.18 ? c.age / 0.18 : (c.age < 2.68 ? 1.0 : Math.max(0, 1 - (c.age - 2.68) / 3.5));
      m = Math.max(m, cwNow * f);
    }
    return m;
  }

  function updateSway(dt) {
    for (let i = 0; i < BRANCH_N; i++) {
      const sB = branchSlots[i];
      if (sB.age > 2.5) { uBranchPosArr[i].w = 0; continue; }
      sB.age += dt;
      const amp = sB.strength * Math.exp(-4.5 * sB.age) * Math.cos(14.0 * sB.age);
      uBranchPosArr[i].set(sB.x, sB.y, sB.z, Math.max(0, amp));
      uBranchDirArr[i].set(sB.dx, sB.dy, sB.dz, 2.2);
    }
    let clearUsed = 0, branchUsed = 0;
    for (let i = 0; i < CLEAR_N; i++) {
      const c = clearSlots[i];
      if (c.age > 6.2) { uSnowClearArr[i].w = 0; continue; }
      c.age += dt;
      const cwRegrow = c.age < 0.18 ? c.age / 0.18 : (c.age < 2.68 ? 1.0 : Math.max(0, 1 - (c.age - 2.68) / 3.5));
      uSnowClearArr[i].set(c.x, c.y, c.z, cwRegrow);
      clearUsed = Math.max(clearUsed, i + 1);
    }
    for (let i = 0; i < BRANCH_N; i++) {
      if (branchSlots[i].age <= 2.5) branchUsed = Math.max(branchUsed, i + 1);
    }
    branchUniforms.uClearCount.value = clearUsed;
    branchUniforms.uBranchCount.value = branchUsed;
  }

  function spawnShed(hit, dir) {
    const n = 45 + Math.floor(Math.random() * 16);
    for (let k = 0; k < n; k++) {
      const i = shedCur; shedCur = (shedCur + 1) % SHED;
      const ang = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * 0.9;
      shedPos[i * 3] = hit.x + Math.cos(ang) * rr * 0.6;
      shedPos[i * 3 + 1] = hit.y + (Math.random() - 0.35) * 0.5;
      shedPos[i * 3 + 2] = hit.z + Math.sin(ang) * rr * 0.6;
      shedVel[i * 3] = dir.x * 0.9 + (Math.random() - 0.5) * 0.5;
      shedVel[i * 3 + 1] = 0.35 - Math.random() * 0.2;
      shedVel[i * 3 + 2] = dir.z * 0.9 + (Math.random() - 0.5) * 0.5;
      shedLife[i] = 3.2;
    }
    shedGeo.attributes.position.needsUpdate = true;
  }

  function updateShed(dt) {
    let alive = 0;
    for (let i = 0; i < SHED; i++) {
      if (shedLife[i] <= 0) continue;
      shedLife[i] -= dt;
      const i3 = i * 3;
      shedVel[i3 + 1] -= 6.5 * dt;
      shedPos[i3] += (shedVel[i3] + Math.sin(shedLife[i] * 5.0 + i) * 0.12) * dt;
      shedPos[i3 + 1] += shedVel[i3 + 1] * dt;
      shedPos[i3 + 2] += (shedVel[i3 + 2] + Math.cos(shedLife[i] * 4.0 + i) * 0.12) * dt;
      const ground = terrainHeight(shedPos[i3], shedPos[i3 + 2]) + 0.04;
      if (shedPos[i3 + 1] <= ground || shedLife[i] <= 0) {
        shedPos[i3 + 1] = -999;
        shedLife[i] = 0;
      } else alive++;
    }
    shedAlive = alive;
    shedGeo.attributes.position.needsUpdate = true;
  }

  const _rayO = new THREE.Vector3(), _rayD = new THREE.Vector3(), _rayV = new THREE.Vector3();
  const _swipe = new THREE.Vector3(), _hitP = new THREE.Vector3();
  const _camRight = new THREE.Vector3(), _camUp = new THREE.Vector3();

  function touchPines(nx, ny, dx, dy, power) {
    if (!swayTrees.length) return 0;
    _rayO.copy(camera.position);
    _rayV.set(nx, ny, 0.5).unproject(camera);
    _rayD.copy(_rayV).sub(_rayO).normalize();

    _camRight.setFromMatrixColumn(camera.matrixWorld, 0);
    _camUp.setFromMatrixColumn(camera.matrixWorld, 1);
    _swipe.copy(_camRight).multiplyScalar(dx).addScaledVector(_camUp, dy);
    if (_swipe.lengthSq() < 1e-8) _swipe.set(0, 0.2, 0);
    _swipe.normalize();

    const strength = Math.min(1.6, Math.max(0.7, Math.hypot(dx, dy) * 150) * (power || 1));
    let bestT = Infinity, bestTree = null, bestX = 0, bestY = 0, bestZ = 0;
    for (let k = 0; k < swayTrees.length; k++) {
      const t = swayTrees[k];
      const cy = t.pos.y + t.h * 0.55;
      _rayV.set(t.pos.x, cy, t.pos.z).sub(_rayO);
      const tt = Math.max(0, _rayV.dot(_rayD));
      const px = _rayO.x + _rayD.x * tt;
      const py = _rayO.y + _rayD.y * tt;
      const pz = _rayO.z + _rayD.z * tt;
      const d = Math.hypot(px - t.pos.x, py - cy, pz - t.pos.z);
      const hitR = t.r * 1.25 + 0.7;
      if (d > hitR) continue;
      if (tt < bestT) { bestT = tt; bestTree = t; bestX = px; bestY = py; bestZ = pz; }
    }
    if (!bestTree) return 0;
    _hitP.set(bestX, bestY, bestZ);
    if (clearAt(bestX, bestY, bestZ) < 0.35 && bestTree.snowCool <= 0) {
      spawnShed(_hitP, _swipe);
      pushBranch(_hitP, _swipe, strength);
      bestTree.snowCool = 0.35;
    } else {
      pushBranch(_hitP, _swipe, strength * 0.45);
    }
    return 1;
  }

  /* ---------------- снегопад: три слоя точек ---------------- */

  const FL = softGL ? [260, 200, 110] : [700, 450, 250];
  const flakes = [];
  (function buildSnowfall() {
    const sizes = [0.07, 0.11, 0.17];
    const opacity = [0.6, 0.58, 0.5];
    const rnd = rand(313);
    for (let li = 0; li < 3; li++) {
      const n = FL[li];
      const pos = new Float32Array(n * 3);
      const vel = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = (rnd() - 0.5) * 54;
        pos[i * 3 + 1] = rnd() * 20;
        pos[i * 3 + 2] = -46 + rnd() * 54;
        vel[i] = 0.55 + rnd() * 1.5;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({
        size: sizes[li],
        map: radialTex(48, [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,0.22)'], [1, 'rgba(255,255,255,0)']]),
        transparent: true, opacity: opacity[li], depthWrite: false,
        sizeAttenuation: true, color: 0xdceaff
      }));
      pts.frustumCulled = false;
      scene.add(pts);
      flakes.push({ pos: pos, vel: vel, geo: g, n: n });
    }
  })();

  /* ---------------- позёмка: низовой слой снега над сугробами ---------------- */

  const DRIFT = softGL ? 60 : 170;
  const driftPos = new Float32Array(DRIFT * 3);
  const driftGeo = new THREE.BufferGeometry();
  (function buildDrift() {
    const rnd = rand(911);
    for (let i = 0; i < DRIFT; i++) {
      const x = (rnd() - 0.5) * 60;
      const z = -2 - rnd() * 40;
      driftPos[i * 3] = x;
      driftPos[i * 3 + 1] = terrainHeight(x, z) + 0.12 + rnd() * 0.45;
      driftPos[i * 3 + 2] = z;
    }
    driftGeo.setAttribute('position', new THREE.BufferAttribute(driftPos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.16,
      map: radialTex(32, [[0, 'rgba(225,238,255,0.9)'], [1, 'rgba(225,238,255,0)']]),
      transparent: true, opacity: 0.22, depthWrite: false,
      sizeAttenuation: true, color: 0xcfe4ff
    });
    const pts = new THREE.Points(driftGeo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
  })();

  /* ---------------- курсор: аналитика, без Raycaster ---------------- */

  const cursorPt = new THREE.Vector3();
  let prevUv = null;
  const lastNdc = { x: null, y: null };
  let hasSegment = false;
  const segA = new THREE.Vector2(0, 0);
  const segB = new THREE.Vector2(0, 0);

  const rayDir = new THREE.Vector3();
  const rayTmp = new THREE.Vector3();

  function inStampZone(u, v) {
    /* v=0 is the camera-side edge of the field: only a micro margin there */
    return u >= 0.10 && u <= 0.90 && v >= 0.01 && v <= 0.90;
  }

  function projectToSnow(ndcX, ndcY) {
    rayTmp.set(ndcX, ndcY, 0.5).unproject(camera);
    rayDir.copy(rayTmp).sub(camera.position).normalize();
    if (rayDir.y > -0.02) return null;
    let t = (0 - camera.position.y) / rayDir.y;
    let x = 0, z = 0, h = 0;
    for (let i = 0; i < 3; i++) {
      x = camera.position.x + rayDir.x * t;
      z = camera.position.z + rayDir.z * t;
      if (z < FAR_Z || Math.abs(x) > FIELD_W * 0.5) return null;
      if (z > NEAR_Z - 0.05) z = NEAR_Z - 0.05;   /* bottom edge: clicks at the screen rim */
      /* рисуем только в центральной долине: боковые склоны и дальний вал не интерактивны */
      if (Math.abs(x) > 24 || z < -52) return null;
      h = terrainHeight(x, z);
      t = (h - camera.position.y) / rayDir.y;
    }
    cursorPt.set(x, h, z);
    return {
      u: x / FIELD_W + 0.5,
      v: (z - NEAR_Z) / (FAR_Z - NEAR_Z)
    };
  }

  function onMove(e) {
    if (e.target && e.target.closest && e.target.closest('a, button, input, select, textarea')) {
      prevUv = null;
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    pointer.x = nx;
    pointer.y = ny;
    pointer.inside = true;

    const dxp = lastNdc.x == null ? 0 : nx - lastNdc.x;
    const dyp = lastNdc.y == null ? 0 : ny - lastNdc.y;
    lastNdc.x = nx; lastNdc.y = ny;
    touchPines(nx, ny, dxp, dyp, 1);

    const uv = projectToSnow(nx, ny);
    if (!uv || !inStampZone(uv.u, uv.v)) { prevUv = null; return; }

    if (prevUv && simOK) {
      segA.set(prevUv.u, prevUv.v);
      segB.set(uv.u, uv.v);
      hasSegment = true;
      spawnDust(cursorPt.x, cursorPt.y, cursorPt.z, 2);
    }
    prevUv = uv;
  }

  hero.addEventListener('pointermove', onMove, { passive: true });
  hero.addEventListener('pointerleave', function () { prevUv = null; pointer.inside = false; lastNdc.x = null; }, { passive: true });
  hero.addEventListener('pointerdown', function (e) {
    const rect = canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    touchPines(nx, ny, 0.02, -0.02, 2.6);
  }, { passive: true });

  /* ---------------- resize ---------------- */

  function resize() {
    const rect = hero.getBoundingClientRect();
    const W = Math.max(320, Math.round(rect.width));
    const H = Math.max(280, Math.round(rect.height));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, softGL ? 1 : 1.5));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = W < 700 ? 58 : 46;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);   /* без мигания передних елей при ресайзе */
  }

  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(function () { clearTimeout(resize._t); resize._t = setTimeout(resize, 110); });
    ro.observe(hero);
  } else {
    window.addEventListener('resize', resize);
  }

  /* ---------------- кадр ---------------- */

  let raf = 0, lastTs = 0, fps = 0, fpsAcc = 0, fpsFrames = 0;
  let logicMs = 0;
  const t0 = performance.now();

  function stepSim(dt) {
    if (!simOK) return;
    simMat.uniforms.uPrev.value = simRead.texture;
    simMat.uniforms.uDt.value = dt;
    simMat.uniforms.uActive.value = hasSegment ? 1 : 0;
    simMat.uniforms.uSegA.value.copy(segA);
    simMat.uniforms.uSegB.value.copy(segB);
    renderer.setRenderTarget(simWrite);
    renderer.render(simScene, simCam);
    renderer.setRenderTarget(null);
    const tmp = simRead; simRead = simWrite; simWrite = tmp;
    snowUniforms.uHm.value = simRead.texture;
    hasSegment = false;
  }

  function stepLogic(dt) {
    const tA = performance.now();

    const tx = CAM_BASE.x + pointer.x * PARALLAX_X;
    const ty = CAM_BASE.y + pointer.y * PARALLAX_Y;
    camera.position.x += (tx - camera.position.x) * 0.05;
    camera.position.y += (ty - camera.position.y) * 0.05;
    camera.quaternion.copy(CAM_QUAT);

    stepSim(dt);

    for (let li = 0; li < flakes.length; li++) {
      const f = flakes[li];
      const wind = pointer.x * 0.2;
      for (let i = 0; i < f.n; i++) {
        const i3 = i * 3;
        f.pos[i3] += (wind + Math.sin(time * 0.4 + i * 0.7) * 0.05) * dt * 1.6;
        f.pos[i3 + 1] -= f.vel[i] * dt;
        if (f.pos[i3 + 1] < -0.5) {
          f.pos[i3 + 1] = 24;
          f.pos[i3] = (Math.random() - 0.5) * 70;
          f.pos[i3 + 2] = -60 + Math.random() * 70;
        }
      }
      f.geo.attributes.position.needsUpdate = true;
    }

    /* позёмка стелется по сугробам и реагирует на курсор */
    for (let i = 0; i < DRIFT; i++) {
      const i3 = i * 3;
      driftPos[i3] += (0.35 + pointer.x * 0.9) * dt * 2.4;
      if (driftPos[i3] > 30) {
        driftPos[i3] = -30;
        driftPos[i3 + 2] = -2 - Math.random() * 40;
      }
      driftPos[i3 + 1] = terrainHeight(driftPos[i3], driftPos[i3 + 2]) + 0.10 + (i % 7) * 0.05;
    }
    driftGeo.attributes.position.needsUpdate = true;

    let alive = 0;
    for (let i = 0; i < DUST; i++) {
      if (dustLife[i] <= 0) continue;
      alive++;
      dustLife[i] -= dt;
      const i3 = i * 3;
      dustVel[i3 + 1] -= 2.0 * dt;
      dustPos[i3] += dustVel[i3] * dt;
      dustPos[i3 + 1] += dustVel[i3 + 1] * dt;
      dustPos[i3 + 2] += dustVel[i3 + 2] * dt;
      if (dustLife[i] <= 0) dustPos[i3 + 1] = -999;
    }
    if (alive || dustMat.opacity > 0.01) {
      dustGeo.attributes.position.needsUpdate = true;
      dustMat.opacity = alive ? Math.min(0.42, 0.1 + alive / DUST * 1.2) : 0;
    }

    updateSway(dt);
    updateShed(dt);

    logicMs = logicMs * 0.9 + (performance.now() - tA) * 0.1;
  }

  function renderOnce() {
    renderer.render(scene, camera);
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    let dt = lastTs ? (ts - lastTs) / 1000 : 0.016;
    lastTs = ts;
    if (dt > 0.05) dt = 0.05;
    if (dt <= 0) dt = 0.016;
    time += dt;

    fpsAcc += dt; fpsFrames++;
    if (fpsAcc >= 0.5) { fps = fpsFrames / fpsAcc; fpsAcc = 0; fpsFrames = 0; }

    stepLogic(dt);
    renderOnce();
  }

  resize();

  if (reduceMotion || STILL) renderOnce();
  else raf = requestAnimationFrame(frame);

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
    else if (!reduceMotion && !STILL && !raf) { lastTs = 0; raf = requestAnimationFrame(frame); }
  });

  /* ---------------- debug ---------------- */

  if (DEBUG) {
    window.__snowHero = {
      stats: function () {
        return {
          mode: 'three:' + THREE.REVISION,
          sim: simOK ? 'gpu:' + SIM : 'off',
          softGL: softGL,
          fps: Math.round(fps * 10) / 10,
          logicMs: Math.round(logicMs * 100) / 100,
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          cathTop: models.cathTopY || null,
          cathMin: models.cathMinY || null,
          cliffTop: models.cliffTop || null,
          mountains: models.mountains || 0,
          trees: models.trees,
          treeInst: models.instances,
          models: models.loaded,
          failed: models.failed,
          cam: [Math.round(camera.position.x * 1000) / 1000, Math.round(camera.position.y * 1000) / 1000]
        };
      },
      /* след в world-координатах: ставит капсулу напрямую, без мыши */
      drawTrail: function (x0, z0, x1, z1, steps) {
        const n = steps || 10;
        for (let i = 0; i < n; i++) {
          const tA2 = i / n, tB2 = (i + 1) / n;
          const uA = (x0 + (x1 - x0) * tA2) / FIELD_W + 0.5;
          const vA = (z0 + (z1 - z0) * tA2 - NEAR_Z) / (FAR_Z - NEAR_Z);
          const uB = (x0 + (x1 - x0) * tB2) / FIELD_W + 0.5;
          const vB = (z0 + (z1 - z0) * tB2 - NEAR_Z) / (FAR_Z - NEAR_Z);
          if (!inStampZone(uA, vA) || !inStampZone(uB, vB)) continue;
          segA.set(uA, vA);
          segB.set(uB, vB);
          hasSegment = true;
          stepSim(0.016);
        }
        renderOnce();
        return 'ok';
      },
      /* клик в экранных координатах → капсула (для проверки аналитики) */
      drawAt: function (px, py) {
        const rect = canvas.getBoundingClientRect();
        const nx = ((px - rect.left) / rect.width) * 2 - 1;
        const ny = -((py - rect.top) / rect.height) * 2 + 1;
        const uv = projectToSnow(nx, ny);
        if (!uv) return 'miss';
        if (!inStampZone(uv.u, uv.v)) return 'outside';
        segA.set(uv.u - 0.004, uv.v);
        segB.set(uv.u + 0.004, uv.v);
        hasSegment = true;
        stepSim(0.016);
        renderOnce();
        return [Math.round(cursorPt.x * 100) / 100, Math.round(cursorPt.y * 100) / 100, Math.round(cursorPt.z * 100) / 100];
      },
      setPointer: function (x, y) { pointer.x = x; pointer.y = y; return [x, y]; },
      /* touch a pine at a screen point (checks sway + shed) */
      sway: function (px, py) {
        const rect = canvas.getBoundingClientRect();
        const nx = ((px - rect.left) / rect.width) * 2 - 1;
        const ny = -((py - rect.top) / rect.height) * 2 + 1;
        const n = touchPines(nx, ny, 0.03, -0.02, 2.4);
        updateSway(0.016); updateShed(0.016);
        renderOnce();
        return n;
      },
      /* advance physics without RAF (still mode) */
      advance: function (sec) {
        let left = sec || 0.2;
        while (left > 0.0001) {
          const step = Math.min(0.016, left);
          stepLogic(step);
          left -= step;
        }
        renderOnce();
        return { shed: shedAlive, branches: branchSlots.filter(function (b) { return b.age <= 2.5; }).length };
      },
      shedCount: function () { return shedAlive; },
      branchInfo: function () {
        return {
          active: branchSlots.filter(function (b) { return b.age <= 2.5; }).length,
          clear: clearSlots.filter(function (c) { return c.age <= 4.5; }).length,
          amp: uBranchPosArr.map(function (v) { return Math.round(v.w * 1000) / 1000; })
        };
      },
      treeInfo: function () {
        return swayTrees.filter(function (t) { return t.pos.x > 8; }).slice(0, 4).map(function (t) {
          return { x: Math.round(t.pos.x * 10) / 10, y: Math.round(t.pos.y * 10) / 10, z: Math.round(t.pos.z * 10) / 10, h: Math.round(t.h * 10) / 10, r: Math.round(t.r * 10) / 10 };
        });
      },
      uProbe: function () {
        const sh = snowMats[0] && snowMats[0].userData.shader;
        return {
          hasShader: !!sh,
          hasU: sh ? !!sh.uniforms.uBranchPos : false,
          hasInject: sh ? sh.vertexShader.indexOf('uBranchPos') : -1,
          frg: sh ? sh.fragmentShader.indexOf('uSnowClear') : -1,
          val: sh && sh.uniforms.uBranchPos ? sh.uniforms.uBranchPos.value[0].toArray() : null
        };
      },
      pulse: function (x, y, z, sx, sy, sz) {
        pushBranch(new THREE.Vector3(x, y, z), new THREE.Vector3(sx || 0, sy || 0.4, sz || 0).normalize(), 1.0);
        return 'ok';
      },
      /* экранная проекция мировой точки — для проверки кадрирования (debug) */
      project: function (x, y, z) {
        const v = new THREE.Vector3(x, y, z).project(camera);
        return [Math.round((v.x * 0.5 + 0.5) * window.innerWidth),
                Math.round((-v.y * 0.5 + 0.5) * window.innerHeight)];
      },
      advance: function (n) {
        for (let i = 0; i < n; i++) stepLogic(0.016);
        renderOnce();
        return true;
      },
      renderNow: function () { renderOnce(); return 'ok'; },
      simProbe: function (u, v) {
        if (!simOK) return 'no-sim';
        const buf = new Uint16Array(4);
        renderer.readRenderTargetPixels(simRead, Math.floor(u * (SIM - 1)), Math.floor(v * (SIM - 1)), 1, 1, buf);
        const half = (function (h) {
          const s = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 0x1f, f = h & 0x3ff;
          if (e === 0) return s * Math.pow(2, -14) * (f / 1024);
          if (e === 31) return f ? NaN : s * Infinity;
          return s * Math.pow(2, e - 15) * (1 + f / 1024);
        })(buf[0]);
        return Math.round(half * 10000) / 10000;
      }
    };
  }
}
