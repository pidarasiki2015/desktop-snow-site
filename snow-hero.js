/* ============================================================
   Desktop Snow — 3D-сцена первого экрана (Three.js, ES module)
   Снег, параллакс камеры за курсором, зимний готический пейзаж,
   следы на сугробах, снежная пыль и объёмный снегопад.
   ============================================================ */

import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';

const canvas = document.getElementById('snowfield');
if (canvas) init();

function init() {
  const hero = canvas.parentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DEBUG = /[?&]debug/.test(location.search);

  /* ---------------- размеры и рендерер ---------------- */

  let W = 1, H = 1;

  /* определяем программный растеризатор ДО создания рендерера:
     на SwiftShader/llvmpipe отключаем MSAA и режем геометрию */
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
  renderer.toneMappingExposure = 1.5;

  const scene = new THREE.Scene();
  const FOG_COLOR = new THREE.Color(0x0b192c);
  const FOG_DENSITY = 0.024;
  scene.fog = new THREE.FogExp2(FOG_COLOR.getHex(), FOG_DENSITY);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
  const CAM_BASE = new THREE.Vector3(0, 3.2, 9.5);
  camera.position.copy(CAM_BASE);
  camera.lookAt(0, 1.4, -12);
  const CAM_QUAT = camera.quaternion.clone();

  const pointer = { x: 0, y: 0, sx: 0, sy: 0, active: false, last: -1e9 };
  let time = 0;

  /* ---------------- утилиты ---------------- */

  function softTexture(size = 128, core = 'rgba(240,248,255,1)') {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, core);
    grad.addColorStop(0.35, 'rgba(226,240,255,0.55)');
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

  /* ---------------- небо ---------------- */

  const skyGeo = new THREE.SphereGeometry(240, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x03060c) },
      uBottom: { value: new THREE.Color(0x0c1b30) }
    },
    vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'uniform vec3 uTop; uniform vec3 uBottom; varying vec3 vPos;',
      'void main(){',
      '  float h = normalize(vPos).y;',
      '  float t = smoothstep(-0.05, 0.55, h);',
      '  vec3 col = mix(uBottom, uTop, pow(t, 0.85));',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  scene.add(sky);

  /* луна: ядро + ореол (верхняя правая часть, не за H1) */
  const moonTex = softTexture(256, 'rgba(248,252,255,1)');
  const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: moonTex, color: 0xbcd8f5, transparent: true, opacity: 0.30,
    depthWrite: false, fog: false, blending: THREE.AdditiveBlending
  }));
  moonHalo.position.set(26, 15.5, -71);
  moonHalo.scale.set(54, 54, 1);
  scene.add(moonHalo);

  const moonDisc = new THREE.Mesh(
    new THREE.CircleGeometry(3.4, 48),
    new THREE.MeshBasicMaterial({ color: 0xeaf6ff, fog: false, transparent: true, opacity: 0.98 })
  );
  moonDisc.position.set(26, 15.5, -70);
  scene.add(moonDisc);

  const moonHalo2 = new THREE.Sprite(new THREE.SpriteMaterial({
    map: moonTex, color: 0xbfe0ff, transparent: true, opacity: 0.28,
    depthWrite: false, fog: false, blending: THREE.AdditiveBlending
  }));
  moonHalo2.position.set(26, 15.5, -70.5);
  moonHalo2.scale.set(26, 26, 1);
  scene.add(moonHalo2);

  /* звёзды */
  (function addStars() {
    const N = 420;
    const pos = new Float32Array(N * 3);
    const rnd = rand(4242);
    for (let i = 0; i < N; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 120 + rnd() * 60;
      const y = 12 + rnd() * 90;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(a) * r - 40;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
      size: 1.1, map: softTexture(32, 'rgba(255,255,255,1)'),
      transparent: true, opacity: 0.75, depthWrite: false,
      sizeAttenuation: true, color: 0xcfe4ff, fog: false
    });
    const stars = new THREE.Points(g, m);
    stars.frustumCulled = false;
    scene.add(stars);
  })();

  /* ---------------- горы ---------------- */

  function ridgeLayer(z, color, seed, amp, baseY) {
    const rnd = rand(seed);
    const N = 42;
    const width = 300;
    const pts = [];
    let x = -width / 2;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const peak = Math.pow(Math.abs(Math.sin(i * 1.31 + seed * 0.7)), 1.6);
      const roll = 0.55 + 0.45 * Math.sin(i * 0.37 + seed);
      const y = baseY + amp * peak * (0.35 + 0.65 * roll);
      pts.push(new THREE.Vector2(x, y));
      x += width / N;
    }
    pts.push(new THREE.Vector2(width / 2, -30));
    pts.push(new THREE.Vector2(-width / 2, -30));
    const shape = new THREE.Shape(pts);
    const mesh = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      new THREE.MeshBasicMaterial({ color, fog: true })
    );
    mesh.position.z = z;
    return mesh;
  }

  scene.add(ridgeLayer(-38, 0x152b45, 3, 18, 1));
  scene.add(ridgeLayer(-27, 0x0b1826, 11, 12, 0));

  /* ---------------- ели (InstancedMesh) ---------------- */

  function addForest() {
    const rnd = rand(20261231);
    const trees = [];

    /* два кластера по краям, центр свободен под текст */
    for (let i = 0; i < 26; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (9 + rnd() * 20);
      const z = -8 - rnd() * 18;
      const s = 0.75 + rnd() * 1.25;
      /* поляна вокруг башни */
      const dx = x + 14, dz = z + 26;
      if (dx * dx + dz * dz < 70) continue;
      trees.push({ x, z, s });
    }

    const coneGeo = new THREE.ConeGeometry(1, 1, 7, 1);
    const matDark = new THREE.MeshBasicMaterial({ color: 0x060e1a, fog: true });
    const matFrost = new THREE.MeshBasicMaterial({ color: 0x24445f, fog: true });

    /* три яруса конусов на дерево */
    const tiers = [
      { y: 0.00, r: 1.00, h: 1.55, mat: matDark },
      { y: 0.85, r: 0.72, h: 1.35, mat: matDark },
      { y: 1.55, r: 0.46, h: 1.15, mat: matFrost }
    ];

    const dummy = new THREE.Object3D();

    tiers.forEach(function (tier) {
      const mesh = new THREE.InstancedMesh(coneGeo, tier.mat, trees.length);
      mesh.frustumCulled = false;
      trees.forEach(function (t, i) {
        const h = 5.2 * t.s * tier.h;
        dummy.position.set(t.x, tier.y * t.s * 3.1 + h * 0.5, t.z);
        dummy.rotation.set(0, (i * 1.7) % 6.283, 0);
        dummy.scale.set(tier.r * 1.45 * t.s, h, tier.r * 1.45 * t.s);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      scene.add(mesh);
    });
  }
  addForest();

  /* ---------------- готическая башня ---------------- */

  (function addTower() {
    const g = new THREE.Group();
    const dark = new THREE.MeshBasicMaterial({ color: 0x182b44, fog: true });

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 7.0, 2.6), dark);
    body.position.y = 3.5;
    g.add(body);

    const roofMat = new THREE.MeshBasicMaterial({ color: 0x223a58, fog: true });
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 5.0, 4), roofMat);
    roof.position.y = 9.5;
    roof.rotation.y = Math.PI / 4;
    g.add(roof);

    /* два пинакля по углам — готический силуэт */
    [-1, 1].forEach(function (sx) {
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.2, 4), roofMat);
      pin.position.set(sx * 1.35, 8.0, 0.9);
      pin.rotation.y = Math.PI / 4;
      g.add(pin);
    });

    const turret = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.4, 4), dark);
    turret.position.set(1.5, 8.3, 0.2);
    turret.rotation.y = Math.PI / 4;
    g.add(turret);

    /* контровой блик со стороны луны по правому ребру башни */
    const rimMat = new THREE.MeshBasicMaterial({
      color: 0x7fb0dc, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: true
    });
    const rim = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 6.8), rimMat);
    rim.position.set(1.36, 3.7, 0.1);
    g.add(rim);

    const rimRoof = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 4.4), rimMat);
    rimRoof.position.set(1.05, 9.4, 0.1);
    rimRoof.rotation.z = -0.18;
    g.add(rimRoof);

    /* холодный отблеск в окне */
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: softTexture(64, 'rgba(190,225,255,1)'),
      color: 0xbfe2ff, transparent: true, opacity: 0.85,
      depthWrite: false, fog: false, blending: THREE.AdditiveBlending
    }));
    glow.position.set(0, 4.6, 1.4);
    glow.scale.set(2.2, 2.2, 1);
    g.add(glow);

    g.position.set(-14, 0, -26);
    scene.add(g);
  })();

  /* ---------------- снежное поле ---------------- */

  const SEG_X = softGL ? 180 : 240, SEG_Z = softGL ? 120 : 160;
  const FIELD_W = 110, FIELD_D = 72;
  const HM_COLS = 256, HM_ROWS = 160;

  const snowGeo = new THREE.PlaneGeometry(FIELD_W, FIELD_D, SEG_X, SEG_Z);
  snowGeo.rotateX(-Math.PI / 2);

  /* базовый рельеф: наложенные синусоиды, как в ТЗ */
  (function bakeRelief() {
    const pos = snowGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h =
        0.95 * Math.sin(x * 0.42 + z * 0.26) +
        0.55 * Math.sin(x * 0.75 - z * 0.5 + 1.3) +
        0.30 * Math.sin(x * 0.19 + z * 0.78 + 2.1) +
        0.14 * Math.sin(x * 1.4 + z * 1.05 + 0.7);
      /* край поля приподнят, чтобы стыковаться с лесом */
      const far = THREE.MathUtils.smoothstep(z, -FIELD_D / 2, -FIELD_D / 2 + 12);
      pos.setY(i, h * 0.8 + far * 1.9);
    }
    snowGeo.computeVertexNormals();
  })();

  /* карта деформации (следы) */
  const hmData = new Float32Array(HM_COLS * HM_ROWS);      /* рабочее значение */
  const hmBytes = new Uint8Array(HM_COLS * HM_ROWS);       /* упаковано в 0..255 */
  const HM_MIN = -0.7, HM_RANGE = 1.1;
  /* пустая карта должна декодироваться в 0, а не в HM_MIN */
  hmBytes.fill(Math.round((0 - HM_MIN) / HM_RANGE * 255));
  const hmTex = new THREE.DataTexture(hmBytes, HM_COLS, HM_ROWS, THREE.RedFormat, THREE.UnsignedByteType);
  hmTex.minFilter = THREE.LinearFilter;
  hmTex.magFilter = THREE.LinearFilter;
  hmTex.wrapS = hmTex.wrapT = THREE.ClampToEdgeWrapping;
  hmTex.needsUpdate = true;

  const snowMat = new THREE.ShaderMaterial({
    uniforms: {
      uHm: { value: hmTex },
      uTime: { value: 0 },
      uLit: { value: new THREE.Color(0xeef7ff) },
      uMid: { value: new THREE.Color(0x44719f) },
      uShade: { value: new THREE.Color(0x16294c) },
      uFogColor: { value: FOG_COLOR },
      uFogDensity: { value: FOG_DENSITY },
      uLightDir: { value: new THREE.Vector3(0.45, 0.42, -0.78).normalize() },
      uAmp: { value: 1.35 }
    },
    vertexShader: [
      'uniform sampler2D uHm;',
      'uniform float uAmp;',
      'varying vec2 vUv;',
      'varying vec3 vWorld;',
      'varying vec3 vNrm;',
      'varying float vH;',
      'void main(){',
      '  vUv = uv;',
      '  vec3 p = position;',
      '  float d = texture2D(uHm, uv).r * 1.1 - 0.7;',
      '  vH = d;',
      '  p.y += d * uAmp;',
      '  vec2 tx = vec2(1.0 / 256.0, 1.0 / 160.0);',
      '  float hL = texture2D(uHm, uv - vec2(tx.x, 0.0)).r * 1.1 - 0.7;',
      '  float hR = texture2D(uHm, uv + vec2(tx.x, 0.0)).r * 1.1 - 0.7;',
      '  float hD = texture2D(uHm, uv - vec2(0.0, tx.y)).r * 1.1 - 0.7;',
      '  float hU = texture2D(uHm, uv + vec2(0.0, tx.y)).r * 1.1 - 0.7;',
      '  float ddx = (hR - hL) * uAmp / (2.0 * (110.0 / 256.0));',
      '  float ddz = -(hU - hD) * uAmp / (2.0 * (72.0 / 160.0));',
      '  vec3 nGeo = normalize(mat3(modelMatrix) * normal);',
      '  vNrm = normalize(nGeo + vec3(-ddx * 2.2, 0.0, -ddz * 2.2));',
      '  vec4 wp = modelMatrix * vec4(p, 1.0);',
      '  vWorld = wp.xyz;',
      '  gl_Position = projectionMatrix * viewMatrix * wp;',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform float uTime;',
      'uniform vec3 uLit; uniform vec3 uMid; uniform vec3 uShade;',
      'uniform vec3 uFogColor; uniform float uFogDensity;',
      'uniform vec3 uLightDir;',
      'varying vec2 vUv; varying vec3 vWorld; varying vec3 vNrm; varying float vH;',
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }',
      'void main(){',
      /* нормаль пришла из вершинного шейдера */
      '  vec3 nrm = normalize(vNrm);',
      '  vec3 L = normalize(uLightDir);',
      '  float diff = dot(nrm, L);',
      '  float wrap = clamp((diff + 0.42) / 1.42, 0.0, 1.0);',
      '  vec3 col = mix(uShade, uMid, smoothstep(0.02, 0.5, wrap));',
      '  col = mix(col, uLit, smoothstep(0.46, 0.9, wrap));',
      /* лунный блик на склонах, обращённых к луне */
      '  vec3 V = normalize(cameraPosition - vWorld);',
      '  float spec = pow(max(dot(reflect(-L, nrm), V), 0.0), 16.0);',
      '  col += uLit * spec * 0.24;',
      /* контровой блик по гребням, обращённым к камере */
      '  float rim = pow(1.0 - clamp(nrm.y, 0.0, 1.0), 3.0) * clamp(diff + 0.25, 0.0, 1.0);',
      '  col += uLit * rim * 0.18;',
      /* сам след: тёмная вмятина и ледяной валик (читается всегда) */
      '  float dentT = clamp(-vH * 2.6, 0.0, 1.0);',
      '  float ridgeT = clamp(vH * 6.0, 0.0, 1.0);',
      '  col = mix(col, vec3(0.030, 0.055, 0.105), dentT * 0.62);',
      '  col = mix(col, uLit, ridgeT * 0.85);',
      /* искры кристаллов */
      '  float s = hash(floor(vWorld.xz * 26.0));',
      '  float tw = 0.5 + 0.5 * sin(uTime * 2.3 + s * 40.0);',
      '  float far = smoothstep(-60.0, -12.0, vWorld.z);',
      '  col += step(0.9975, s) * tw * 0.55 * far;',
      /* туман */
      '  float dist = length(vWorld - cameraPosition);',
      '  float f = 1.0 - exp(-pow(dist * uFogDensity, 2.0));',
      '  col = mix(col, uFogColor, clamp(f, 0.0, 1.0));',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  });

  const snow = new THREE.Mesh(snowGeo, snowMat);
  snow.position.set(0, 0, -22);
  snow.frustumCulled = false;
  scene.add(snow);

  /* ---------------- снегопад (1500 точек) ---------------- */

  const FLAKES = softGL ? 600 : 1500;
  const flakePos = new Float32Array(FLAKES * 3);
  const flakeVel = new Float32Array(FLAKES);
  const flakeRnd = rand(777);
  const FLAKE_BOX = { x: 46, y: 26, z: 60 };

  for (let i = 0; i < FLAKES; i++) {
    flakePos[i * 3] = (flakeRnd() - 0.5) * FLAKE_BOX.x;
    flakePos[i * 3 + 1] = flakeRnd() * FLAKE_BOX.y;
    flakePos[i * 3 + 2] = -FLAKE_BOX.z / 2 + flakeRnd() * FLAKE_BOX.z;
    flakeVel[i] = 0.9 + flakeRnd() * 1.9;
  }

  const flakeGeoBuf = new THREE.BufferGeometry();
  flakeGeoBuf.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
  const flakeMat = new THREE.PointsMaterial({
    size: 0.18,
    map: softTexture(64, 'rgba(240,248,255,0.95)'),
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    sizeAttenuation: true,
    color: 0xdfeeff
  });
  const snowfall = new THREE.Points(flakeGeoBuf, flakeMat);
  snowfall.frustumCulled = false;
  scene.add(snowfall);

  /* ---------------- снежная пыль ---------------- */

  const DUST = 260;
  const dustPos = new Float32Array(DUST * 3);
  const dustVel = new Float32Array(DUST * 3);
  const dustLife = new Float32Array(DUST);
  let dustCursor = 0;

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 0.13,
    map: softTexture(64, 'rgba(255,255,255,0.9)'),
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    sizeAttenuation: true,
    color: 0xeaf5ff
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  scene.add(dust);

  function spawnDust(point) {
    for (let k = 0; k < 2; k++) {
      const i = dustCursor;
      dustCursor = (dustCursor + 1) % DUST;
      dustPos[i * 3] = point.x + (Math.random() - 0.5) * 0.7;
      dustPos[i * 3 + 1] = point.y + 0.12;
      dustPos[i * 3 + 2] = point.z + (Math.random() - 0.5) * 0.7;
      dustVel[i * 3] = (Math.random() - 0.5) * 1.5;
      dustVel[i * 3 + 1] = 0.9 + Math.random() * 1.6;
      dustVel[i * 3 + 2] = (Math.random() - 0.5) * 1.5;
      dustLife[i] = 0.55 + Math.random() * 0.5;
    }
    dustMat.opacity = 0.65;
  }

  /* ---------------- следы на снегу ---------------- */

  let hmDirty = false;
  let hmMinRow = HM_ROWS, hmMaxRow = -1;

  function stampAt(u, v, strength) {
    const gc = u * (HM_COLS - 1);
    const gr = v * (HM_ROWS - 1);
    /* след в мировых единицах ~1.1 → в текселях */
    const rc = 2.3 / (FIELD_W / HM_COLS);
    const rr = 2.3 / (FIELD_D / HM_ROWS);

    const c0 = Math.max(0, Math.floor(gc - rc * 2.2));
    const c1 = Math.min(HM_COLS - 1, Math.ceil(gc + rc * 2.2));
    const r0 = Math.max(0, Math.floor(gr - rr * 2.2));
    const r1 = Math.min(HM_ROWS - 1, Math.ceil(gr + rr * 2.2));

    for (let r = r0; r <= r1; r++) {
      const base = r * HM_COLS;
      const dy = (r - gr) / rr;
      for (let c = c0; c <= c1; c++) {
        const dx = (c - gc) / rc;
        const d2 = dx * dx + dy * dy;
        if (d2 > 4.6) continue;
        const kk = Math.sqrt(d2);
        const i = base + c;
        let val = hmData[i];

        const dent = -0.55 * strength * Math.exp(-d2 * 1.55);
        if (dent < val) val = dent;
        else if (kk > 1.35 && val > -0.05) {
          const ring = 0.62 * strength * Math.exp(-Math.pow((kk - 1.8) * 1.2, 2));
          if (ring > val) val = ring;
        }
        if (val < -0.7) val = -0.7;
        if (val > 0.4) val = 0.4;
        hmData[i] = val;
      }
    }

    if (r0 < hmMinRow) hmMinRow = r0;
    if (r1 > hmMaxRow) hmMaxRow = r1;
    hmDirty = true;
  }

  function relax(dt) {
    if (hmMaxRow < hmMinRow) return;
    const decay = Math.exp(-dt / 1.55);
    const k = 0.05;
    let alive = false;

    for (let r = hmMinRow; r <= hmMaxRow; r++) {
      const base = r * HM_COLS;
      for (let c = 1; c < HM_COLS - 1; c++) {
        const i = base + c;
        let v = hmData[i];
        if (v === 0) continue;
        v *= decay;
        if (v < 0.002 && v > -0.002) {
          hmData[i] = 0;
        } else {
          hmData[i] = v;
          alive = true;
        }
      }
    }
    /* лёгкая диффузия — края бархатные */
    for (let r = hmMinRow; r <= hmMaxRow; r++) {
      const base = r * HM_COLS;
      for (let c = 1; c < HM_COLS - 1; c++) {
        const i = base + c;
        const s = hmData[i - 1] + hmData[i + 1] + hmData[i - HM_COLS] + hmData[i + HM_COLS];
        hmData[i] += (s * 0.25 - hmData[i]) * k;
      }
    }

    if (!alive) { hmMinRow = HM_ROWS; hmMaxRow = -1; }
    hmDirty = true;
  }

  /* ---------------- рейкаст ---------------- */

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitPoint = new THREE.Vector3();
  let lastStamp = 0;

  function onPointerMove(e) {
    const el = e.target;
    if (el && el.closest && el.closest('a, button, input, select, textarea')) {
      pointer.active = false;
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    pointer.x = (px / rect.width) * 2 - 1;
    pointer.y = -(py / rect.height) * 2 + 1;
    pointer.active = true;
    pointer.last = time;

    ndc.set(pointer.x, pointer.y);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObject(snow, false);
    if (!hits.length) return;

    const hit = hits[0];
    hitPoint.copy(hit.point);
    if (performance.now() - lastStamp > 14) {
      lastStamp = performance.now();
      if (hit.uv) stampAt(hit.uv.x, hit.uv.y, 1);
      if (!reduceMotion) spawnDust(hit.point);
    }
  }

  /* ---------------- resize ---------------- */

  function resize() {
    const rect = hero.getBoundingClientRect();
    W = Math.max(320, Math.round(rect.width));
    H = Math.max(280, Math.round(rect.height));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    /* на узких экранах расширяем угол, чтобы пейзаж не обрезался */
    camera.fov = W < 700 ? 64 : 50;
    camera.updateProjectionMatrix();
  }

  const ro = ('ResizeObserver' in window)
    ? new ResizeObserver(function () { clearTimeout(resize._t); resize._t = setTimeout(resize, 120); })
    : null;
  if (ro) ro.observe(hero);
  else window.addEventListener('resize', resize);

  /* ---------------- цикл ---------------- */

  let raf = 0, lastTs = 0, fps = 0, fpsAcc = 0, fpsFrames = 0;

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    let dt = lastTs ? (ts - lastTs) / 1000 : 0.016;
    lastTs = ts;
    if (dt > 0.06) dt = 0.06;
    if (dt <= 0) dt = 0.016;
    time += dt;

    fpsAcc += dt; fpsFrames++;
    if (fpsAcc >= 0.5) { fps = fpsFrames / fpsAcc; fpsAcc = 0; fpsFrames = 0; }

    /* параллакс камеры: мягкий lerp, ориентация фиксирована */
    const idle = (time - pointer.last) > 1.2;
    const tx = CAM_BASE.x + pointer.x * 1.6;
    const ty = CAM_BASE.y + pointer.y * 0.45;
    camera.position.x += (tx - camera.position.x) * 0.04;
    camera.position.y += (ty - camera.position.y) * 0.04;
    camera.quaternion.copy(CAM_QUAT);

    /* снегопад */
    const windX = pointer.x * 0.35, windZ = -pointer.y * 0.12;
    for (let i = 0; i < FLAKES; i++) {
      const i3 = i * 3;
      flakePos[i3] += (windX + Math.sin(time * 0.6 + i) * 0.12) * dt * 2.2;
      flakePos[i3 + 1] -= flakeVel[i] * dt;
      flakePos[i3 + 2] += windZ * dt * 2.2;
      if (flakePos[i3 + 1] < -0.4) {
        flakePos[i3 + 1] = FLAKE_BOX.y;
        flakePos[i3] = (Math.random() - 0.5) * FLAKE_BOX.x;
        flakePos[i3 + 2] = -FLAKE_BOX.z / 2 + Math.random() * FLAKE_BOX.z;
      }
    }
    flakeGeoBuf.attributes.position.needsUpdate = true;

    /* пыль */
    let dustAlive = 0;
    for (let i = 0; i < DUST; i++) {
      if (dustLife[i] <= 0) continue;
      dustAlive++;
      dustLife[i] -= dt;
      const i3 = i * 3;
      dustVel[i3 + 1] -= 2.6 * dt;
      dustPos[i3] += dustVel[i3] * dt;
      dustPos[i3 + 1] += dustVel[i3 + 1] * dt;
      dustPos[i3 + 2] += dustVel[i3 + 2] * dt;
      if (dustLife[i] <= 0) dustPos[i3 + 1] = -999;
    }
    dustGeo.attributes.position.needsUpdate = true;
    dustMat.opacity = dustAlive ? Math.min(0.65, 0.18 + dustAlive / DUST * 2.0) : 0;

    /* следы */
    relax(dt);
    if (hmDirty) {
      for (let i = 0; i < hmData.length; i++) {
        let e = (hmData[i] - HM_MIN) / HM_RANGE;
        e = e < 0 ? 0 : (e > 1 ? 1 : e);
        hmBytes[i] = (e * 255) | 0;
      }
      hmTex.needsUpdate = true;
      hmDirty = false;
    }

    snowMat.uniforms.uTime.value = time;

    renderer.render(scene, camera);
    void idle;
  }

  /* ---------------- запуск ---------------- */

  hero.addEventListener('pointermove', onPointerMove, { passive: true });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    } else if (!reduceMotion && !raf) {
      lastTs = 0;
      raf = requestAnimationFrame(frame);
    }
  });

  resize();

  if (reduceMotion) {
    renderer.render(scene, camera);
  } else {
    raf = requestAnimationFrame(frame);
  }

  if (DEBUG) {
    window.__snowHero = {
      stats: function () {
        return {
          mode: 'three:' + THREE.REVISION,
          fps: Math.round(fps * 10) / 10,
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          flakes: FLAKES,
          dust: DUST,
          cam: [Math.round(camera.position.x * 100) / 100, Math.round(camera.position.y * 100) / 100],
          pointer: [Math.round(pointer.x * 100) / 100, Math.round(pointer.y * 100) / 100]
        };
      },
      hit: function () {
        return [Math.round(hitPoint.x * 100) / 100, Math.round(hitPoint.y * 100) / 100, Math.round(hitPoint.z * 100) / 100];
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
      },
      stampCenter: function (strength) {
        stampAt(0.5, 0.72, strength || 1);
        hmDirty = true;
        return 'ok';
      }
    };
  }
}
