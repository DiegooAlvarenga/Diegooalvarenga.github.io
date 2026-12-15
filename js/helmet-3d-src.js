// NeuroGuard hero: textured 3D scan of the real helmet (KIRI mesh, cleaned and decimated), drag to spin.
// The back shell and the black PLA enclosure were rebuilt from the rear photo.
// Bundled with three.js to js/helmet-3d.js by esbuild. The model is already helmet-centred
// (up = +Y, facemask toward +Z), so no extra transform is needed.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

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

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
  // the scan's texture already holds the real lighting, so it is drawn unlit;
  // only the printed enclosure (no texture) is lit
  scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-2, 5, -4); scene.add(key);
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const ready = loader.loadAsync(fig.dataset.splat).then((gltf) => {
    const meshes = []; gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    meshes.forEach((o) => {
      const m = o.material;
      if (!m.map) {
        o.material = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.55, metalness: 0 });
      } else if (m.name === 'patch') {
        o.material = new THREE.MeshBasicMaterial({ map: m.map, side: THREE.FrontSide });
        o.add(new THREE.Mesh(o.geometry, new THREE.MeshBasicMaterial({ color: 0x141414, side: THREE.BackSide })));
      } else {
        o.material = new THREE.MeshBasicMaterial({ map: m.map, side: THREE.DoubleSide });
      }
      m.dispose();
    });
    scene.add(gltf.scene);
  });

  // Camera: free spin all the way round, limited above and below.
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 0);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 7.5; controls.maxDistance = 16;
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

  ready.then(() => {
    // render a couple of frames first, then swap the photo for the live model
    let n = 0;
    const reveal = () => { if (++n < 3) return requestAnimationFrame(reveal); fig.classList.add('splat-on'); };
    requestAnimationFrame(reveal);
    loop();
  }).catch(() => host.remove());
}
