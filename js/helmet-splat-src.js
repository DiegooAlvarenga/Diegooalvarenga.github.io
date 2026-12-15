// NeuroGuard hero: Gaussian-splat scan of the real helmet, drag to spin.
// Bundled with three.js and Spark (sparkjs.dev) to js/helmet-splat.js by esbuild.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SplatMesh, SparkRenderer } from '@sparkjsdev/spark';

// Maps the scan's own coordinates to a helmet-centred frame (up = +Y, facemask toward +Z).
// Rows: right, up, forward. Measured from the table plane the helmet was scanned on.
const FRAME = [[-0.9998602, 0.0167172, 0.0001365], [-0.0167177, -0.9998269, -0.0081609], [0.0, -0.0081621, 0.9999667], [-0.63962, 2.3564694, 0.1434169]];

const fig = document.querySelector('.showcase[data-splat]');
if (fig) start(fig);

function canWebGL2() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; }
}

function start(fig) {
  if (!canWebGL2()) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const host = document.createElement('div');
  host.className = 'splat';
  fig.appendChild(host);

  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
  const spark = new SparkRenderer({ renderer });
  scene.add(spark);

  const [e1, up, fw, off] = FRAME;
  const m = new THREE.Matrix4().set(
    e1[0], e1[1], e1[2], off[0],
    up[0], up[1], up[2], off[1],
    fw[0], fw[1], fw[2], off[2],
    0, 0, 0, 1);
  const mesh = new SplatMesh({ url: fig.dataset.splat });
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(m);
  scene.add(mesh);

  // Camera: the scan is sharp from the front and sides, so keep the view in that range.
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 0);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 7.5; controls.maxDistance = 16;
  controls.minAzimuthAngle = -1.95; controls.maxAzimuthAngle = 1.95;
  controls.minPolarAngle = 0.62; controls.maxPolarAngle = 1.68;
  controls.rotateSpeed = 0.7;
  const R0 = 10.5;
  const setView = (az, pol, r) => {
    camera.position.set(r * Math.sin(pol) * Math.sin(az), controls.target.y + r * Math.cos(pol), r * Math.sin(pol) * Math.cos(az));
    camera.lookAt(controls.target);
  };
  setView(0.75, 1.3, R0);

  let user = false, idleT = 0, t = 0, last = performance.now();
  controls.addEventListener('start', () => { user = true; fig.classList.add('touched'); });
  controls.addEventListener('end', () => { user = false; idleT = 0; });

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.95 ? 34 : 30;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host); resize();

  let visible = true, running = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }, { rootMargin: '80px' }).observe(host);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loop(); });

  function loop() {
    if (running) return; running = true; last = performance.now();
    const step = (now) => {
      if (!visible || document.hidden) { running = false; return; }
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!user) idleT += dt;
      // when nobody is dragging, sway gently between the two front three-quarter views
      if (!user && idleT > 3 && !reduce) {
        t += dt;
        const az = controls.getAzimuthalAngle(), pol = controls.getPolarAngle();
        const goal = 0.95 * Math.sin(t * 0.32);
        const r = camera.position.distanceTo(controls.target);
        setView(az + (goal - az) * Math.min(1, dt * 1.4), pol + (1.3 - pol) * Math.min(1, dt), r + (R0 - r) * Math.min(1, dt));
      } else if (user) { t = Math.asin(Math.max(-1, Math.min(1, controls.getAzimuthalAngle() / 0.95))) / 0.32; }
      controls.update();
      renderer.render(scene, camera);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  mesh.initialized.then(() => {
    // give the first frames time to sort, then swap the photo for the live scan
    let n = 0;
    const reveal = () => { if (++n < 8) return requestAnimationFrame(reveal); fig.classList.add('splat-on'); };
    requestAnimationFrame(reveal);
    loop();
  }).catch(() => host.remove());
}
