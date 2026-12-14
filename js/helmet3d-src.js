// NeuroGuard 3D helmet: a procedural football helmet with the rear enclosure.
// Built with three.js and bundled to js/helmet3d.js by esbuild.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';

const host = document.getElementById('h3d');
if (host) init(host);

function init(host) {
  const panel = host.closest('.encl');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (e) { host.remove(); panel && panel.classList.add('h3d-off'); return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  host.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(-4.4, 1.55, -4.2);

  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(3, 5, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfe5ff, 0.9); rim.position.set(-4, 2, -5); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 0.5));

  const helmet = new THREE.Group();
  helmet.position.y = 0.08;
  scene.add(helmet);

  // Ellipsoid that the shell follows (x: width, y: height, z: front to back)
  const S = new THREE.Vector3(1.0, 1.02, 1.2);
  const surf = (phi, el) => {             // phi: 0 front, 90deg right; el: elevation
    const c = Math.cos(el);
    const d = new THREE.Vector3(c * Math.sin(phi), Math.sin(el), c * Math.cos(phi));
    const p = new THREE.Vector3(d.x * S.x, d.y * S.y, d.z * S.z);
    const n = new THREE.Vector3(d.x / S.x, d.y / S.y, d.z / S.z).normalize();
    return { p, n };
  };
  const rad = THREE.MathUtils.degToRad;

  // ---------- shell texture: stripes seen from above ----------
  const tex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 2048;
    const g = c.getContext('2d');
    g.fillStyle = '#f7f7f5'; g.fillRect(0, 0, 2048, 2048);
    const band = (x0, x1, col) => { g.fillStyle = col; const a = (x0 + 1) / 2 * 2048, b = (x1 + 1) / 2 * 2048; g.fillRect(a, 0, b - a, 2048); };
    // red | white | light blue | white | red, measured from the front photo
    band(-0.375, -0.235, '#c8202f'); band(0.235, 0.375, '#c8202f');
    band(-0.1, 0.1, '#2f8fd6');
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  })();

  // ---------- shell ----------
  const keep = (x, y, z) => {
    const bottom = -0.46 - 0.12 * Math.max(0, -z) - 0.06 * Math.max(0, Math.abs(x) - 0.6);
    if (y < bottom) return false;
    if (z > 0.28 && y < 0.2 - 0.18 * x * x && Math.abs(x) < 0.68) return false;   // face opening
    return true;
  };
  const sphere = new THREE.SphereGeometry(1, 220, 150).toNonIndexed();
  const P = sphere.attributes.position;
  const pos = [], uv = [];
  for (let i = 0; i < P.count; i += 3) {
    let any = false;
    for (let k = 0; k < 3; k++) if (keep(P.getX(i + k), P.getY(i + k), P.getZ(i + k))) any = true;
    if (!any) continue;
    for (let k = 0; k < 3; k++) {
      const x = P.getX(i + k), y = P.getY(i + k), z = P.getZ(i + k);
      pos.push(x * S.x, y * S.y, z * S.z);
      uv.push(0.5 + x * 0.5, 0.5 - z * 0.5);
    }
  }
  const shellGeo = new THREE.BufferGeometry();
  shellGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  shellGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shellGeo.computeVertexNormals();
  // smooth the normals: use the ellipsoid normal instead of the faceted one
  { const N = shellGeo.attributes.normal, Q = shellGeo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < Q.count; i++) { v.set(Q.getX(i) / (S.x * S.x), Q.getY(i) / (S.y * S.y), Q.getZ(i) / (S.z * S.z)).normalize(); N.setXYZ(i, v.x, v.y, v.z); } }
  const cutGLSL = `
    vec3 u = vObjP / vec3(${S.x.toFixed(3)}, ${S.y.toFixed(3)}, ${S.z.toFixed(3)});
    float bottom = -0.46 - 0.12 * max(0.0, -u.z) - 0.06 * max(0.0, abs(u.x) - 0.6);
    if (u.y < bottom) discard;
    if (u.z > 0.28 && u.y < 0.2 - 0.18 * u.x * u.x && abs(u.x) < 0.68) discard;`;
  const addCut = (m) => { m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vObjP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position;');
    sh.fragmentShader = 'varying vec3 vObjP;\n' + sh.fragmentShader.replace('void main() {', 'void main() {' + cutGLSL);
  }; return m; };
  const shellMat = addCut(new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.1 }));
  const shell = new THREE.Mesh(shellGeo, shellMat);
  helmet.add(shell);
  const inner = new THREE.Mesh(shellGeo, addCut(new THREE.MeshStandardMaterial({ color: 0x2a2c31, roughness: 0.95, side: THREE.BackSide })));
  helmet.add(inner);

  // rubber trim along the bottom edge
  {
    const pts = [];
    for (let a = -150; a <= 150; a += 3) {
      const phi = rad(180 + a);            // around the back
      // walk down from the top until the shell stops
      let lastY = 0, lastP = null;
      for (let el = 0; el > -80; el -= 0.5) {
        const s = surf(phi, rad(el));
        const u = { x: s.p.x / S.x, y: s.p.y / S.y, z: s.p.z / S.z };
        if (!keep(u.x, u.y, u.z)) break;
        lastP = s.p; lastY = el;
      }
      if (lastP && lastY < -12) pts.push(lastP.clone().multiplyScalar(1.004));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const trim = new THREE.Mesh(new THREE.TubeGeometry(curve, 300, 0.022, 8, false), new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.7 }));
    helmet.add(trim);
    // trim around the face opening
    const fp = [], onShell = (x, y) => { const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)); return new THREE.Vector3(x * S.x, y * S.y, z * S.z).multiplyScalar(1.004); };
    const xe = 0.668, yTop = (x) => 0.2 - 0.18 * x * x - 0.006;
    const yBot = (x) => -0.46 - 0.06 * Math.max(0, Math.abs(x) - 0.6) + 0.01;
    for (let y = yBot(-xe); y <= yTop(-xe); y += 0.04) fp.push(onShell(-xe, y));
    for (let x = -xe; x <= xe + 1e-6; x += 0.04) fp.push(onShell(x, yTop(x)));
    for (let y = yTop(xe); y >= yBot(xe); y -= 0.04) fp.push(onShell(xe, y));
    helmet.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fp, false, 'catmullrom', 0.2), 240, 0.022, 8, false), trim.material));
  }

  // ---------- curved slab hugging the shell (bumper, enclosure) ----------
  function slab(phi0, phi1, el0, el1, t, mat, seg = 28) {
    const g = new THREE.BufferGeometry();
    const v = [], idx = [];
    const ring = [];
    const add = (p) => { v.push(p.x, p.y, p.z); return v.length / 3 - 1; };
    const out = [], inn = [];
    for (let j = 0; j <= seg; j++) {
      out[j] = []; inn[j] = [];
      for (let i = 0; i <= seg; i++) {
        const phi = phi0 + (phi1 - phi0) * i / seg, el = el0 + (el1 - el0) * j / seg;
        const s = surf(phi, el);
        // soften the edges so it reads as a moulded part, not a sheet
        const ex = Math.min(i, seg - i) / seg, ey = Math.min(j, seg - j) / seg;
        const k = Math.min(1, Math.min(ex, ey) * 9);
        out[j][i] = add(s.p.clone().addScaledVector(s.n, 0.004 + t * (0.55 + 0.45 * Math.sqrt(k))));
        inn[j][i] = add(s.p.clone().addScaledVector(s.n, 0.002));
      }
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
      const a = out[j][i], b = out[j][i + 1], c = out[j + 1][i], d = out[j + 1][i + 1];
      idx.push(a, b, d, a, d, c);
      const e = inn[j][i], f = inn[j][i + 1], h = inn[j + 1][i], m = inn[j + 1][i + 1];
      idx.push(e, m, f, e, h, m);
    }
    const wall = (A, B) => { for (let k = 0; k < A.length - 1; k++) idx.push(A[k], B[k], B[k + 1], A[k], B[k + 1], A[k + 1]); };
    const col = (arr, i) => arr.map(r => r[i]);
    wall(out[0], inn[0]); wall(inn[seg], out[seg]);
    wall(col(inn, 0), col(out, 0)); wall(col(out, seg), col(inn, seg));
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  }

  const black = new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.55, metalness: 0.05 });
  // front bumper above the face opening
  helmet.add(slab(rad(-21), rad(21), rad(9.5), rad(21), 0.05, black, 20));

  // the NeuroGuard enclosure on the back
  const encl = slab(rad(180 - 47), rad(180 + 47), rad(-11), rad(23), 0.11,
    new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.62, metalness: 0.02 }), 36);
  helmet.add(encl);

  // status LED on the enclosure
  {
    const s = surf(rad(180 + 34), rad(16));
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 12), new THREE.MeshBasicMaterial({ color: 0x6f8bff }));
    led.position.copy(s.p).addScaledVector(s.n, 0.112);
    helmet.add(led);
    const glow = new THREE.PointLight(0x4563ff, 0.25, 0.6); glow.position.copy(led.position); helmet.add(glow);
    helmet.userData.led = led;
  }

  // ---------- decals ----------
  const decal = (mesh, phi, el, w, h, map, lift = 0.0, opacity = 1) => {
    const s = surf(phi, el);
    const p = s.p.clone().addScaledVector(s.n, lift);
    const o = new THREE.Object3D(); o.position.copy(p); o.lookAt(p.clone().add(s.n));
    const geo = new DecalGeometry(mesh, p, o.rotation, new THREE.Vector3(w, h, 0.4));
    const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.35, clearcoat: 0.6 }));
    helmet.add(m);
  };
  // US flag on the back, as on the real helmet
  const flag = (() => {
    const c = document.createElement('canvas'); c.width = 380; c.height = 200; const g = c.getContext('2d');
    for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#b22234'; g.fillRect(0, i * 200 / 13, 380, 200 / 13 + 1); }
    g.fillStyle = '#3c3b6e'; g.fillRect(0, 0, 152, 108);
    g.fillStyle = '#fff';
    for (let r = 0; r < 9; r++) for (let k = 0; k < (r % 2 ? 5 : 6); k++) { g.beginPath(); g.arc(13 + k * 25 + (r % 2 ? 12 : 0), 8 + r * 11.5, 3.2, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  decal(shell, rad(180 + 66), rad(-14), 0.3, 0.16, flag);
  // ear holes
  const ear = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#1b1c1f'; g.beginPath(); g.ellipse(64, 64, 40, 52, 0, 0, 7); g.fill();
    g.fillStyle = '#2c2e33'; g.beginPath(); g.ellipse(64, 64, 30, 42, 0, 0, 7); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  decal(shell, rad(84), rad(-14), 0.2, 0.2, ear);
  decal(shell, rad(-84), rad(-14), 0.2, 0.2, ear);

  // NeuroGuard wordmark on the enclosure and on both sides of the shell
  new THREE.TextureLoader().load(host.dataset.logo || 'logo.png', (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    decal(encl, rad(180), rad(5), 0.78, 0.107, t, 0.11, 0.92);
  });
  new THREE.TextureLoader().load(host.dataset.logoDark || 'logo-light.png', (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    decal(shell, rad(90 + 14), rad(14), 0.62, 0.085, t);
    decal(shell, rad(-90 - 14), rad(14), 0.62, 0.085, t);
  });

  // ---------- facemask ----------
  const maskMat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.35, metalness: 0.35 });
  const bars = [
    { y: 0.16, rx: 0.8, z0: 0.36, rz: 1.0, a: 74 },
    { y: -0.07, rx: 0.82, z0: 0.34, rz: 1.04, a: 74 },
    { y: -0.29, rx: 0.78, z0: 0.32, rz: 1.02, a: 72 },
    { y: -0.48, rx: 0.66, z0: 0.36, rz: 0.94, a: 70 },
    { y: -0.62, rx: 0.42, z0: 0.52, rz: 0.78, a: 66 },
  ];
  const barPt = (b, deg) => { const a = rad(deg); return new THREE.Vector3(b.rx * Math.sin(a), b.y, b.z0 + b.rz * Math.cos(a)); };
  const tube = (pts, r = 0.021) => helmet.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, r, 10, false), maskMat));
  for (const b of bars) { const pts = []; for (let d = -b.a; d <= b.a; d += 6) pts.push(barPt(b, d)); tube(pts); }
  for (const d of [-40, -13, 13, 40]) {
    const pts = bars.filter(b => b.a >= Math.abs(d) + 4).map(b => barPt(b, d * (b.rx > 0.6 ? 1 : 0.95)));
    if (pts.length > 1) tube(pts);
  }
  // side struts from the jaw down to the chin bar
  for (const sgn of [-1, 1]) tube([barPt(bars[1], sgn * 74), barPt(bars[2], sgn * 72), barPt(bars[3], sgn * 66), barPt(bars[4], sgn * 60)]);
  // tinted visor behind the mask
  {
    const g = new THREE.BufferGeometry(); const v = [], idx = []; const nu = 30, nv = 8;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = rad(-58 + 116 * i / nu), y = 0.15 - 0.47 * j / nv;
      v.push(0.7 * Math.sin(a), y, 0.33 + 0.86 * Math.cos(a));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; idx.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals();
    helmet.add(new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: 0x0b0c10, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.82, side: THREE.DoubleSide })));
  }

  // soft contact shadow
  {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    gr.addColorStop(0, 'rgba(0,0,0,.32)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.8), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = -0.78; scene.add(sh);
  }

  // ---------- labels pinned to parts ----------
  const labels = [
    { el: host.querySelector('[data-pin="encl"]'), at: surf(rad(180 + 30), rad(19)), lift: 0.12 },
    { el: host.querySelector('[data-pin="fsr"]'), at: surf(rad(90), rad(30)), lift: 0.0 },
    { el: host.querySelector('[data-pin="mask"]'), at: { p: barPt(bars[2], 0), n: new THREE.Vector3(0, 0, 1) }, lift: 0.0 },
  ].filter(l => l.el);
  labels.forEach(l => { l.world = l.at.p.clone().addScaledVector(l.at.n, l.lift); l.world.y += helmet.position.y; });

  // ---------- controls ----------
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.06, 0);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 4.2; controls.maxDistance = 8.5;
  controls.minPolarAngle = rad(20); controls.maxPolarAngle = rad(115);
  controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  controls.autoRotateSpeed = 1.4;
  let idle;
  controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(idle); host.classList.add('touched'); });
  controls.addEventListener('end', () => { clearTimeout(idle); idle = setTimeout(() => { controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches; }, 6000); });

  // ---------- sizing and loop ----------
  const resize = () => {
    const cap = panel && panel.querySelector('.encl-cap');
    host.style.bottom = (cap ? cap.offsetHeight : 0) + 'px';
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 38 : 30;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(panel || host);
  resize();

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }, { rootMargin: '100px' }).observe(host);

  const v = new THREE.Vector3(), toCam = new THREE.Vector3();
  let running = false, t0 = performance.now();
  function loop() {
    if (running) return; running = true;
    const step = (now) => {
      if (!visible || document.hidden || host.classList.contains('off')) { running = false; return; }
      controls.update();
      const led = helmet.userData.led; if (led) led.material.color.setHSL(0.63, 1, 0.62 + 0.12 * Math.sin((now - t0) / 380));
      renderer.render(scene, camera);
      const w = host.clientWidth, h = host.clientHeight;
      for (const l of labels) {
        v.copy(l.world).project(camera);
        toCam.copy(camera.position).sub(l.world).normalize();
        const facing = toCam.dot(l.at.n) > 0.15;
        let px = (v.x * 0.5 + 0.5) * w; const py = (-v.y * 0.5 + 0.5) * h;
        const lw = l.el.offsetWidth; if (px + lw - 12 > w - 8) px = px - lw + 24;
        l.el.style.transform = `translate(${px}px, ${py}px)`;
        l.el.classList.toggle('hide', !facing);
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loop(); });

  // ---------- 3D / photo switch ----------
  const tog = panel && panel.querySelector('.h3d-tog');
  if (tog) tog.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const photo = b.dataset.v === 'photo';
    host.classList.toggle('off', photo);
    tog.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    if (!photo) loop();
  });
  panel && panel.classList.add('h3d-on');
  loop();
  window.__h3d = { camera, controls };
}
