// there° 3D kit. only the client's own models: the coffee bean, the grinder and the hartanzah roaster (extracted from the solidworks file).
import * as THREE from 'three';
import { OrbitControls } from './vendor/addons/OrbitControls.js';
import { RoomEnvironment } from './vendor/addons/RoomEnvironment.js';
import { toCreasedNormals } from './vendor/addons/BufferGeometryUtils.js';
import { WM_PATH, WM_BOX, LABEL } from './data.js';

const C = { sand: '#F2EDE3', mist: '#9AA1A6', ink: '#4A5258', olive: '#627050', white: '#FAF8F4' };
export const ROAST = { green: '#8C9A63', yellow: '#B9A46A', light: '#A8743F', medium: '#7A4A2A', dark: '#3E2617' };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- loading helpers (own files via fetch, so CSP image rules never bite) ---------- */
const cache = new Map();
function once(key, fn) { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); }
async function texture(url, srgb = true) {
  return once('t:' + url, async () => {
    const blob = await (await fetch(url)).blob();
    const bmp = await createImageBitmap(blob, { imageOrientation: 'flipY' });
    const t = new THREE.Texture(bmp); t.flipY = false; t.needsUpdate = true;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4; return t;
  });
}
async function mesh(base) {
  return once('m:' + base, async () => {
    const head = await fetch(base + '.json').then(r => r.json()); const bin = Uint8Array.from(atob(head.data), ch => ch.charCodeAt(0)).buffer;
    const m = head.meshes[0]; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, m.position, m.count * 3), 3));
    if (m.normal !== undefined) g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(bin, m.normal, m.count * 3), 3));
    if (m.uv !== undefined) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin, m.uv, m.count * 2), 2));
    g.setIndex(new THREE.BufferAttribute(m.index32 ? new Uint32Array(bin, m.index, m.indexCount) : new Uint16Array(bin, m.index, m.indexCount), 1));
    if (m.normal === undefined) g.computeVertexNormals();
    return g;
  });
}

/* ---------- renderer / stage ---------- */
const envs = new WeakMap();
function env(renderer) {
  if (!envs.has(renderer)) { const p = new THREE.PMREMGenerator(renderer); envs.set(renderer, p.fromScene(new RoomEnvironment(), 0.04).texture); p.dispose(); }
  return envs.get(renderer);
}
export function makeStage(canvas, { fov = 30, shadow = true, alpha = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = shadow; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(); scene.environment = env(renderer); scene.environmentIntensity = 0.85;
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.05, 60);
  const key = new THREE.DirectionalLight('#fff6ea', 2.4); key.position.set(-3.5, 6, 4);
  key.castShadow = shadow; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 2.5; key.shadow.bias = -0.0004;
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 20 });
  scene.add(key, new THREE.HemisphereLight('#ffffff', '#d9d2c4', 0.5));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.26 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const stage = { renderer, scene, camera, ground, key, running: true, visible: true, tick: null, disposed: false };
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();
  const io = new IntersectionObserver(([e]) => { stage.visible = e.isIntersecting; }, { rootMargin: '100px' }); io.observe(canvas);
  let last = performance.now(), elapsed = 0;
  renderer.setAnimationLoop(() => {
    const now = performance.now(); const dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (!stage.visible) return;
    elapsed += dt;
    stage.tick && stage.tick(dt, elapsed);
    renderer.render(scene, camera);
  });
  stage.dispose = () => { stage.disposed = true; renderer.setAnimationLoop(null); ro.disconnect(); io.disconnect(); renderer.dispose(); };
  return stage;
}

/* ---------- canvas helpers ---------- */
const wm = new Path2D(WM_PATH);
function drawWordmark(ctx, x, y, width, color) {
  const s = width / WM_BOX[2]; ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.translate(-WM_BOX[0], -WM_BOX[1]);
  ctx.fillStyle = color; ctx.fill(wm); ctx.restore(); return WM_BOX[3] * s;
}
function drawLockup(ctx, x, y, width, color) {
  const h = drawWordmark(ctx, x, y, width, color);
  const size = width * 0.139 * 0.72; ctx.fillStyle = color; ctx.font = `500 ${size}px "Albert Sans", sans-serif`; ctx.textBaseline = 'top';
  const gy = y + h + width * 0.055; ctx.textAlign = 'left'; ctx.fillText('coffee', x, gy); ctx.textAlign = 'right'; ctx.fillText('roasters', x + width, gy); ctx.textAlign = 'left';
  return gy + size - y;
}



/* ---------- surfaces ---------- */
function canvasTex(key, w, h, draw, rep = 1) {
  return once('tex:' + key, () => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; return t;
  });
}
function grain(x, w, h, base, amp) { const id = x.createImageData(w, h), d = id.data; for (let i = 0; i < w * h; i++) { const v = base + (Math.random() - 0.5) * amp; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } x.putImageData(id, 0, 0); }
const SURF = {
  brushed: () => canvasTex('brushed', 512, 512, (x, w, h) => { grain(x, w, h, 150, 26); for (let i = 0; i < 2400; i++) { const v = Math.random() < 0.5 ? 255 : 0; x.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.13})`; x.fillRect(0, Math.random() * h, w, 0.4 + Math.random() * 1.3); } }, 3),
  powder: () => canvasTex('powder', 512, 512, (x, w, h) => { grain(x, w, h, 128, 80); x.filter = 'blur(1.1px)'; x.drawImage(x.canvas, 0, 0); x.filter = 'none'; }, 6),
};

/* ---------- beans (client model) ---------- */
const ROAST_STOPS = [['green', 0], ['yellow', 0.38], ['light', 0.62], ['medium', 0.82], ['dark', 1]];
export function roastColor(p) {
  // continuous colour from green (0) to medium-dark (1)
  for (let i = 1; i < ROAST_STOPS.length; i++) {
    const [k0, a] = ROAST_STOPS[i - 1], [k1, b] = ROAST_STOPS[i];
    if (p <= b) return new THREE.Color(ROAST[k0]).lerp(new THREE.Color(ROAST[k1]), (p - a) / (b - a));
  }
  return new THREE.Color(ROAST.dark);
}
export const ROAST_P = { green: 0, light: 0.62, medium: 0.82, dark: 1 };
export async function beanMaterial(color, roastKey) {
  const [map, nrm, rough] = await Promise.all([texture('models/bean_albedo.jpg'), texture('models/bean_normal.jpg', false), texture('models/bean_rough.jpg', false)]);
  // oil comes up on darker roasts: lighter roasts stay matte
  const oil = { green: 0, yellow: 0, light: 0.06, medium: 0.16, dark: 0.38 }[roastKey] ?? 0.16;
  return new THREE.MeshPhysicalMaterial({ map, normalMap: nrm, roughnessMap: rough, normalScale: new THREE.Vector2(1.6, 1.6), color: new THREE.Color(color).multiplyScalar(1.95).offsetHSL(0, -0.1, 0), roughness: 1, clearcoat: oil, clearcoatRoughness: 0.35, sheen: 0.35, sheenColor: new THREE.Color('#b08a62'), sheenRoughness: 0.7 });
}
// close-up bean: the client's mesh, smoothed twice (phong tessellation) so the crease can be carved for real
function subdivide(g) {
  const P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv, I = g.index.array;
  const pos = Array.from(P.array), nor = Array.from(Nn.array), uv = Array.from(U.array), idx = [], cache = new Map();
  const v = (a, k) => new THREE.Vector3(a[k * 3], a[k * 3 + 1], a[k * 3 + 2]);
  const mid = (a, b) => { const key = a < b ? a + '_' + b : b + '_' + a; if (cache.has(key)) return cache.get(key);
    const pa = v(pos, a), pb = v(pos, b), na = v(nor, a), nb = v(nor, b); const q = pa.clone().add(pb).multiplyScalar(0.5);
    const qa = q.clone().sub(na.clone().multiplyScalar(q.clone().sub(pa).dot(na))), qb = q.clone().sub(nb.clone().multiplyScalar(q.clone().sub(pb).dot(nb)));
    const m = q.multiplyScalar(0.25).add(qa.add(qb).multiplyScalar(0.375)); const n = na.add(nb).normalize();
    const k = pos.length / 3; pos.push(m.x, m.y, m.z); nor.push(n.x, n.y, n.z); uv.push((uv[a * 2] + uv[b * 2]) / 2, (uv[a * 2 + 1] + uv[b * 2 + 1]) / 2); cache.set(key, k); return k; };
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); idx.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); o.setIndex(idx); return o;
}
async function beanHi() { return once('beanHi', async () => subdivide(subdivide(subdivide(await mesh('models/bean'))))); }
async function beanMaterialHi(color, roastKey) {
  const m = await beanMaterial(color, roastKey); const h = await texture('models/bean_height.jpg', false);
  m.displacementMap = h; m.displacementScale = 0.12; m.displacementBias = -0.12; return m;
}
// a loose heap of the client's bean, instanced
export async function makeHeap(roastKey = 'medium', n = 900, R = 0.78, H = 0.46) {
  const g = await mesh('models/bean'); const mat = await beanMaterial(ROAST[roastKey] || ROAST.medium, roastKey);
  const inst = new THREE.InstancedMesh(g, mat, n); inst.castShadow = true; inst.receiveShadow = true; const col = new THREE.Color();
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3();
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const top = (r) => 0.04 + H * Math.pow(Math.max(0, 1 - r / R), 1.3);
  for (let i = 0; i < n; i++) {
    // most beans sit on the surface of a soft mound, a few scatter around its foot
    const scatter = i > n * 0.93; const r = scatter ? R * (0.95 + rnd() * 0.45) : Math.sqrt(rnd()) * R, a = rnd() * Math.PI * 2;
    const y = scatter ? 0.035 : top(r) - rnd() * 0.07;
    P.set(Math.cos(a) * r, Math.max(0.035, y), Math.sin(a) * r);
    E.set(rnd() * 6, rnd() * 6, rnd() * 6); Q.setFromEuler(E); const k = 0.09 + rnd() * 0.025; S.set(k * (0.88 + rnd() * 0.24), k * (0.88 + rnd() * 0.24), k * (0.9 + rnd() * 0.2)); M.compose(P, Q, S); inst.setMatrixAt(i, M);
    // no two beans roast exactly alike
    const v = 0.82 + rnd() * 0.32; col.setRGB(v * (0.97 + rnd() * 0.06), v, v * (0.94 + rnd() * 0.08)); inst.setColorAt(i, col);
  }
  // a dark core under the beans so gaps read as more coffee, not floor
  const prof = []; for (let i = 0; i <= 24; i++) { const r = R * 0.97 * (1 - i / 24); prof.push(new THREE.Vector2(r, Math.max(0.0, top(r) - 0.075))); }
  const core = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), new THREE.MeshStandardMaterial({ color: new THREE.Color(ROAST[roastKey] || ROAST.medium).multiplyScalar(0.2), roughness: 0.95 }));
  core.receiveShadow = true;
  const grp = new THREE.Group(); grp.add(core, inst); grp.userData.mat = mat; return grp;
}

/* ---------- grinder (client model) ---------- */
export async function makeGrinder() {
  const g = new THREE.Group();
  const [geo, map, nrm, rough, metal, alpha] = await Promise.all([mesh('models/grinder'), texture('models/grinder_color.jpg'), texture('models/grinder_normal.jpg', false), texture('models/grinder_rough.jpg', false), texture('models/grinder_metal.jpg', false), texture('models/grinder_alpha.jpg', false)]);
  const mat = new THREE.MeshStandardMaterial({ map, normalMap: nrm, roughnessMap: rough, metalnessMap: metal, alphaMap: alpha, transparent: true, side: THREE.DoubleSide, envMapIntensity: 1.25 });
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m);
  return g;
}


/* ---------- portafilter (client model) + espresso ---------- */
export async function makePortafilter() {
  const [geo, map, nrm, rough, metal] = await Promise.all([mesh('models/portafilter'), texture('models/pf_color.jpg'), texture('models/pf_normal.jpg', false), texture('models/pf_rough.jpg', false), texture('models/pf_metal.jpg', false)]);
  const mat = new THREE.MeshStandardMaterial({ map, normalMap: nrm, roughnessMap: rough, metalnessMap: metal, metalness: 1, roughness: 1.6, envMapIntensity: 1.3 });
  const m = new THREE.Mesh(geo, mat); m.castShadow = true;
  const g = new THREE.Group(); g.add(m);
  g.userData.spouts = [new THREE.Vector3(0.304, -0.13, 0.0917), new THREE.Vector3(0.304, -0.13, -0.0917)];
  return g;
}
function espressoStream(len, r0 = 0.03, r1 = 0.013, bell = 0) {
  // a thin, glossy rope of espresso: deep reddish brown at the spout, warming to amber and gold as it thins.
  // with bell, the top swells to fill the spout opening so the shot visibly comes out of the metal
  let geo;
  if (bell) {
    const pts = [], N = 120;
    for (let i = 0; i <= N; i++) { const y = -i / N * len; let r;
      if (y > 0) r = bell; else if (y > -0.11) { const k = -y / 0.11; r = bell + (r0 - bell) * (1 - Math.pow(1 - k, 2)); } else r = r0 + (r1 - r0) * Math.pow((-y - 0.11) / (len - 0.11), 0.8);
      pts.push(new THREE.Vector2(r, y)); }
    pts.unshift(new THREE.Vector2(0.0001, 0.035), new THREE.Vector2(bell * 0.9, 0.03));
    geo = new THREE.LatheGeometry(pts, 24);
  } else { geo = new THREE.CylinderGeometry(r0, r1, len, 20, 90, true); geo.translate(0, -len / 2, 0); }
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
  const top = new THREE.Color('#3e1806'), mid = new THREE.Color('#7a3410'), gold = new THREE.Color('#a8581c'), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { const t = -pos.getY(i) / len; if (t < 0.22) c.copy(top).lerp(mid, t / 0.22); else c.copy(mid).lerp(gold, Math.min(1, (t - 0.22) / 0.55)); cols.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.userData.base = Float32Array.from(pos.array);
  // tiger striping: soft caramel and dark streaks that run down the stream
  const map = canvasTex('tiger', 128, 512, (x, w, h) => {
    x.fillStyle = '#d9cfc4'; x.fillRect(0, 0, w, h); x.filter = 'blur(2.5px)';
    for (let i = 0; i < 34; i++) { const l = Math.random() < 0.55; x.fillStyle = l ? `rgba(255,214,160,${0.3 + Math.random() * 0.4})` : `rgba(70,28,6,${0.25 + Math.random() * 0.35})`; const xx = Math.random() * w, ww = 2 + Math.random() * 7; x.beginPath(); x.moveTo(xx, 0); x.bezierCurveTo(xx + 6, h * 0.3, xx - 6, h * 0.7, xx + 2, h); x.lineTo(xx + ww + 2, h); x.bezierCurveTo(xx + ww - 6, h * 0.7, xx + ww + 6, h * 0.3, xx + ww, 0); x.fill(); }
    x.filter = 'none';
  });
  map.colorSpace = THREE.SRGBColorSpace; map.repeat.set(1, 2);
  const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, map, roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6, specularIntensity: 1, sheen: 0.25, sheenColor: new THREE.Color('#e0904a'), sheenRoughness: 0.35 });
  return new THREE.Mesh(geo, mat);
}
const dropMat = () => new THREE.MeshPhysicalMaterial({ color: '#7a3a12', roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.7, sheen: 0.5, sheenColor: new THREE.Color('#ffc07a') });
function teardrop() {
  // a drop still hanging from the stream: thin neck on top, round belly below
  const pts = [], N = 30, c = 0.078, R = 0.032;
  for (let i = 0; i <= N; i++) { const y = i / N * (c + R); let r;
    if (y < c - R * 0.55) r = 0.012 + (Math.sqrt(R * R - (R * 0.55) ** 2) - 0.012) * Math.pow(y / (c - R * 0.55), 2.2);
    else r = Math.sqrt(Math.max(0, R * R - (y - c) ** 2));
    pts.push(new THREE.Vector2(Math.max(0.0001, r), -y)); }
  return new THREE.LatheGeometry(pts, 24);
}
// edge: the portafilter slides in from the right edge of the screen as the section scrolls in
export async function espressoScene(canvas, { edge = false } = {}) {
  const st = makeStage(canvas, { fov: 24, shadow: false }); st.ground.visible = false; st.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
  st.key.position.set(-3, 5, 4); st.scene.environmentIntensity = 1.0;
  const back = new THREE.PointLight('#ffd2a0', 6, 8); back.position.set(0.6, 0.6, -2.2); st.scene.add(back);
  const pf = await makePortafilter(); pf.scale.setScalar(edge ? 2.1 : 1.75);
  const home = edge ? new THREE.Vector3(0.85, 1.95, 0) : new THREE.Vector3(-0.2, 2.25, 0);
  const baseRY = edge ? Math.PI + 0.42 : 0.5;
  pf.position.copy(home); pf.rotation.set(0.04, baseRY, edge ? -0.06 : 0); st.scene.add(pf);
  pf.updateMatrixWorld(true);
  const LEN = edge ? 0.62 : 0.7;
  const streams = pf.userData.spouts.map(() => { const m = espressoStream(LEN, 0.024, 0.012, 0.036); st.scene.add(m); return m; });
  const tips = streams.map(() => { const m = new THREE.Mesh(teardrop(), dropMat()); st.scene.add(m); return m; });
  // drops that let go from the ends of the streams
  const dropG = new THREE.SphereGeometry(1, 16, 12);
  const ND = 6, drops = new THREE.InstancedMesh(dropG, dropMat(), ND); st.scene.add(drops); drops.frustumCulled = false;
  const dd = Array.from({ length: ND }, (_, i) => ({ s: i % 2, t: (i >> 1) / (ND / 2) + (i % 2) * 0.37, r: 0.017 + Math.random() * 0.006 }));
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), gap = new THREE.Vector3();
  // on wide screens the stage gets wider than it was designed for; slide the camera so the portafilter stays pinned to the right edge
  let lastA = -1; const frameE = () => { const A = st.camera.aspect; if (Math.abs(A - lastA) < 1e-3) return; lastA = A;
    if (A < 1) { st.camera.position.set(0.55, 2.0, 5.6); st.camera.lookAt(0.6, 1.62, 0); return; }
    const dx = -Math.max(0, A - 1.15) * 4.7 * Math.tan(THREE.MathUtils.degToRad(st.camera.fov / 2));
    st.camera.position.set(0.3 + dx, 1.95, 4.7); st.camera.lookAt(0.45 + dx, 1.55, 0); };
  if (edge) { frameE(); } else { st.camera.position.set(0.1, 1.7, 6.4); st.camera.lookAt(0.0, 1.25, 0); }
  let px = 0; canvas.addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); px = (e.clientX - r.left) / r.width - 0.5; });
  const enter = () => { if (!edge) return 1; const r = canvas.getBoundingClientRect(); return Math.min(1, Math.max(0, (innerHeight - r.top) / (innerHeight * 0.75))); };
  let flow = edge ? 0 : 1, sm = edge ? 0 : 1;
  st.tick = (dt, t) => {
    const m = reduceMotion ? 0 : 1;
    if (edge) frameE();
    const e = reduceMotion ? 1 : enter(); sm += (e - sm) * Math.min(1, dt * 4); const k = 1 - Math.pow(1 - sm, 3);
    pf.position.set(home.x + (1 - k) * 4.2, home.y + (1 - k) * 1.2, home.z);
    pf.rotation.y = baseRY + px * 0.2 + Math.sin(t * 0.3) * 0.04 * m + (1 - k) * 0.5;
    pf.updateMatrixWorld(true);
    // the shot starts once the portafilter has landed
    flow = Math.min(1, Math.max(0, flow + dt * (sm > 0.96 ? 0.7 : -2)));
    const L = flow * flow * (3 - 2 * flow);
    streams.forEach((s, j) => { s.position.copy(pf.userData.spouts[j]).applyMatrix4(pf.matrixWorld); s.visible = L > 0.01; s.scale.set(1, Math.max(0.001, L), 1); });
    streams.forEach((s, j) => {
      s.material.map.offset.y -= dt * 0.6 * m;
      const pos = s.geometry.attributes.position, bb = s.geometry.userData.base;
      for (let i = 0; i < pos.count; i++) { const d = Math.max(0, -bb[i * 3 + 1]), f = Math.min(1, d * 0.7);
        pos.array[i * 3] = bb[i * 3] + Math.sin(d * 5 + t * 7 + j) * 0.004 * f * m; pos.array[i * 3 + 2] = bb[i * 3 + 2] + Math.cos(d * 4 + t * 5 + j * 2) * 0.003 * f * m; }
      pos.needsUpdate = true;
      // the hanging drop sits exactly on the end of the stream, swells, and lets go
      const dEnd = LEN * L, fE = Math.min(1, dEnd * 0.7);
      const ex = Math.sin(dEnd * 5 + t * 7 + j) * 0.004 * fE * m, ez = Math.cos(dEnd * 4 + t * 5 + j * 2) * 0.003 * fE * m;
      const tip = tips[j], ph = (t * 0.38 + j * 0.5) % 1, sw = 0.85 + ph * 0.35;
      tip.visible = L > 0.98; tip.position.set(s.position.x + ex, s.position.y - dEnd + 0.004, s.position.z + ez); tip.scale.set(sw, sw * (1 + ph * 0.5), sw);
      tip.userData.ph = ph; tip.userData.bottom = tip.position.y - 0.11 * sw * (1 + ph * 0.5);
    });
    for (let i = 0; i < ND; i++) {
      // each drop leaves from the bottom of its hanging drop and falls straight down, speeding up
      const d = dd[i]; d.t = (d.t + dt * 0.2 * (m || 0.0001)) % 1; const tp = tips[d.s];
      const on = L > 0.98 ? 1 : 0;
      P.set(tp.position.x, tp.position.y - 0.15 - d.t * d.t * 1.5, tp.position.z); const r = d.r * on * (d.t < 0.06 ? d.t / 0.06 : d.t > 0.55 ? Math.max(0, 1 - (d.t - 0.55) / 0.2) : 1); S.set(r, r * 1.2, r); M.compose(P, Q, S); drops.setMatrixAt(i, M);
    }
    drops.instanceMatrix.needsUpdate = true;
  };
  return st;
}

/* ---------- v60 pour-over (built here from simple turned shapes) ---------- */
function lathe(pts, seg = 64) { return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); }
export async function v60Scene(canvas) {
  // proportions follow the hario v60 02 in porcelain (about 10 cm tall, 11.6 cm across the top, 60° cone) on a round glass server. 1 unit = 10 cm
  const st = makeStage(canvas, { fov: 24 }); st.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
  st.renderer.toneMappingExposure = 0.95;
  st.key.position.set(4, 7.5, 4.5); st.key.intensity = 2.2; st.key.shadow.radius = 5; st.key.shadow.mapSize.set(1024, 1024);
  Object.assign(st.key.shadow.camera, { left: -3, right: 2, top: 4, bottom: -1.5 }); st.key.shadow.camera.updateProjectionMatrix();
  st.scene.environmentIntensity = 1.1; st.ground.material.opacity = 0.09;
  const rim = new THREE.DirectionalLight('#ffffff', 0.9); rim.position.set(-3, 4, -4); st.scene.add(rim);
  const g = new THREE.Group(); st.scene.add(g);
  // soft contact shadow right under the server
  const contact = canvasTex('contact', 256, 256, (x, w, h) => { const gr = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(40,30,22,.55)'); gr.addColorStop(0.55, 'rgba(40,30,22,.18)'); gr.addColorStop(1, 'rgba(40,30,22,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, h); });
  const cs = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: contact, transparent: true, depthWrite: false })); cs.rotation.x = -Math.PI / 2; cs.position.y = 0.002; g.add(cs);

  /* glass server */
  const glass = new THREE.MeshPhysicalMaterial({ color: '#e6edf0', metalness: 0, roughness: 0.02, transparent: true, opacity: 0.1, envMapIntensity: 3, clearcoat: 1, clearcoatRoughness: 0.02, side: THREE.DoubleSide, depthWrite: false, specularIntensity: 1 });
  const glassEdge = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.03, transparent: true, opacity: 0.6, clearcoat: 1, envMapIntensity: 3, depthWrite: false });
  const sProf = [[0.001, 0.0], [0.4, 0.0], [0.5, 0.025], [0.58, 0.12], [0.61, 0.3], [0.585, 0.5], [0.49, 0.68], [0.405, 0.79], [0.39, 0.95], [0.41, 1.05], [0.43, 1.1]];
  const server = new THREE.Mesh(lathe(sProf, 96), glass); server.renderOrder = 3; g.add(server);
  [[0.405, 0.79, 0.006], [0.4, 0.005, 0.01], [0.61, 0.3, 0.004]].forEach(([r, y, w]) => { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, w, 8, 96), glassEdge); ring.rotation.x = Math.PI / 2; ring.position.y = y; ring.renderOrder = 4; g.add(ring); });
  const lipT = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.011, 10, 96), glassEdge); lipT.rotation.x = Math.PI / 2; lipT.position.y = 1.1; g.add(lipT);
  const hC = new THREE.CatmullRomCurve3([new THREE.Vector3(0.41, 0.98, 0), new THREE.Vector3(0.72, 1.0, 0), new THREE.Vector3(0.86, 0.75, 0), new THREE.Vector3(0.78, 0.42, 0), new THREE.Vector3(0.6, 0.3, 0)]);
  const hnd = new THREE.Mesh(new THREE.TubeGeometry(hC, 48, 0.042, 14), glassEdge); hnd.rotation.y = -0.55; g.add(hnd);
  // white printed graduations on the glass, facing the camera
  const markM = new THREE.MeshBasicMaterial({ color: '#f4f1ea', transparent: true, opacity: 0.85 });
  [0.22, 0.33, 0.44].forEach((y, i) => { const r = 0.61 - Math.abs(y - 0.3) * 0.12 + 0.004; const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.008, 32, 1, true, -0.25, i === 1 ? 0.3 : 0.18), markM); m.position.y = y; m.rotation.y = 0.2; g.add(m); });
  // brewed coffee: very dark, glossy, warm red-brown where it is thin at the edges
  const coffeeM = new THREE.MeshPhysicalMaterial({ color: '#1a0903', roughness: 0.2, clearcoat: 0.5, clearcoatRoughness: 0.1, envMapIntensity: 0.5 });
  const inner = (y) => { for (let i = 1; i < sProf.length; i++) if (sProf[i][1] >= y) { const [r0, y0] = sProf[i - 1], [r1, y1] = sProf[i]; return r0 + (r1 - r0) * (y - y0) / (y1 - y0 || 1) - 0.014; } return 0.38; };
  let coffee = null; const makeCoffee = (lvl) => { const pts = [[0.001, 0.012]]; for (let i = 0; i <= 16; i++) { const y = 0.012 + (lvl - 0.012) * i / 16; pts.push([inner(Math.max(0.02, y)), y]); } pts.push([inner(lvl) - 0.012, lvl + 0.006], [0.001, lvl + 0.006]); return lathe(pts, 96); };
  coffee = new THREE.Mesh(makeCoffee(0.3), coffeeM); g.add(coffee);

  /* porcelain dripper */
  const DY = 1.11;
  const ceramic = new THREE.MeshPhysicalMaterial({ color: '#f1eee8', roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.0 });
  const dr = new THREE.Group(); dr.position.y = DY; g.add(dr);
  const H = 0.88, W = 0.045;
  const outR = (y) => 0.15 + (0.58 - 0.15) * y / H, inR = (y) => outR(y) - W;
  const cone = new THREE.Mesh(lathe([[0.1, 0.0], [0.15, 0.0], [outR(H * 0.5), H * 0.5], [outR(H), H], [0.592, H + 0.012], [0.585, H + 0.028], [0.565, H + 0.03], [0.545, H + 0.016], [inR(H), H], [inR(0.06), 0.06], [0.1, 0.04]], 96), ceramic);
  cone.position.y = 0.065; cone.castShadow = true; cone.receiveShadow = true; dr.add(cone);
  const plate = new THREE.Mesh(lathe([[0.1, 0.0], [0.47, 0.0], [0.505, 0.008], [0.52, 0.03], [0.515, 0.055], [0.495, 0.065], [0.15, 0.065], [0.1, 0.065]], 96), ceramic); plate.castShadow = true; plate.receiveShadow = true; dr.add(plate);
  // the single large hole, a short tube through the plate
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.11, 48, 1, true), new THREE.MeshStandardMaterial({ color: '#d9d4cc', roughness: 0.5, side: THREE.BackSide })); hole.position.y = 0.055; dr.add(hole);
  // spiral ribs on the inside wall
  for (let i = 0; i < 12; i++) {
    const a0 = i / 12 * Math.PI * 2;
    const c = new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, k) => { const s = k / 15, y = 0.1 + s * (H - 0.14); const r = inR(y) - 0.006; const a = a0 + s * 0.85; return new THREE.Vector3(Math.cos(a) * r, 0.065 + y, Math.sin(a) * r); }));
    const geo = new THREE.TubeGeometry(c, 30, 0.017, 6);
    const p = geo.attributes.position; for (let v = 0; v < p.count; v++) { const ring = Math.floor(v / 7) / 30; const taper = Math.min(1, ring * 5, (1 - ring) * 8); const cp = c.getPointAt(ring); p.setXYZ(v, cp.x + (p.getX(v) - cp.x) * taper, cp.y + (p.getY(v) - cp.y) * taper, cp.z + (p.getZ(v) - cp.z) * taper); }
    geo.computeVertexNormals(); const rb = new THREE.Mesh(geo, ceramic); dr.add(rb);
  }
  // flat D-shaped handle on the side
  { const sh = new THREE.Shape(); sh.moveTo(0, 0.62); sh.lineTo(0.2, 0.62); sh.absarc(0.2, 0.38, 0.24, Math.PI / 2, -Math.PI / 2, true); sh.lineTo(0, 0.14); sh.lineTo(0, 0.62);
    const ho = new THREE.Path(); ho.moveTo(0, 0.53); ho.lineTo(0.2, 0.53); ho.absarc(0.2, 0.38, 0.15, Math.PI / 2, -Math.PI / 2, true); ho.lineTo(0, 0.23); ho.lineTo(0, 0.53); sh.holes.push(ho);
    const hg = new THREE.ExtrudeGeometry(sh, { depth: 0.055, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 4, curveSegments: 32 }); hg.translate(0, 0, -0.0275);
    const hm = new THREE.Mesh(hg, ceramic); hm.rotation.y = Math.PI; hm.position.set(-outR(0.42) + 0.06, 0.065, 0); hm.castShadow = true; dr.add(hm); }
  // paper filter: sits a little under the rim so the ribs show, soft wrinkles, fold seam on one side
  const PT = H * 0.86;
  const paperG = lathe(Array.from({ length: 12 }, (_, i) => { const y = 0.07 + (PT - 0.07) * i / 11; return [inR(y) - 0.024, y]; }), 96);
  { const p = paperG.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i); const a = Math.atan2(z, x); const k = y / PT; const w = 1 + (Math.sin(a * 26) * 0.006 + Math.sin(a * 7 + y * 30) * 0.004) * k; p.setX(i, x * w); p.setZ(i, z * w); } paperG.computeVertexNormals(); }
  const paperM = new THREE.MeshStandardMaterial({ color: '#e8dfcf', roughness: 0.95, side: THREE.DoubleSide });
  const paper = new THREE.Mesh(paperG, paperM); paper.position.y = 0.065; paper.receiveShadow = true; dr.add(paper);
  // coffee bed: blooming grounds, darker and wetter at the edge
  const foam = canvasTex('bloom3', 512, 512, (x, w, h) => { const gr = x.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); gr.addColorStop(0, '#b98250'); gr.addColorStop(0.3, '#8d5832'); gr.addColorStop(0.7, '#4b2915'); gr.addColorStop(1, '#2a160a'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const d = Math.pow(Math.random(), 0.7) * w * 0.42, a = Math.random() * 7, r = 0.6 + Math.random() * 2.6 * (1 - d / (w * 0.5)); const cx = w / 2 + Math.cos(a) * d, cy = h / 2 + Math.sin(a) * d; x.fillStyle = `rgba(${220 + Math.random() * 30},${175 + Math.random() * 40},${120 + Math.random() * 40},${0.18 + Math.random() * 0.35})`; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.fillStyle = 'rgba(255,240,220,.35)'; x.beginPath(); x.arc(cx - r * 0.3, cy - r * 0.3, r * 0.35, 0, 7); x.fill(); }
    for (let i = 0; i < 900; i++) { const a = Math.random() * 7, d = w * (0.3 + Math.random() * 0.2); x.fillStyle = `rgba(20,10,4,${0.2 + Math.random() * 0.3})`; x.fillRect(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, 1.5, 1.5); } });
  foam.colorSpace = THREE.SRGBColorSpace;
  const BEDY = PT - 0.05, bedR = inR(BEDY) - 0.03;
  const bedG = new THREE.CircleGeometry(bedR, 96, 0, Math.PI * 2); { const p = bedG.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const d = Math.hypot(x, y) / bedR; p.setZ(i, (1 - d * d) * 0.045 - d * d * d * d * 0.01); } bedG.computeVertexNormals(); }
  const bed = new THREE.Mesh(bedG, new THREE.MeshPhysicalMaterial({ map: foam, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.12 })); bed.rotation.x = -Math.PI / 2; bed.position.y = 0.065 + BEDY; dr.add(bed);
  const wisp = canvasTex('wisp', 64, 128, (x, w, h) => { const gr = x.createRadialGradient(w / 2, h * 0.6, 2, w / 2, h * 0.6, w / 2); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, h); });
  const steam = Array.from({ length: 6 }, (_, i) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: wisp, transparent: true, depthWrite: false, opacity: 0 })); sp.userData.o = i / 6; g.add(sp); return sp; });
  const drip = espressoStream(0.72, 0.012, 0.008); drip.position.set(0, DY - 0.01, 0); g.add(drip);

  /* gooseneck kettle, matte black, body partly out of frame at the top left */
  const kM = new THREE.MeshStandardMaterial({ color: '#1a1b1d', roughness: 0.42, metalness: 0.35, envMapIntensity: 1.0, side: THREE.DoubleSide });
  const kettle = new THREE.Group(); st.scene.add(kettle);
  const body = new THREE.Group(); body.position.set(-1.95, 2.3, -0.35); body.rotation.z = -0.5; kettle.add(body);
  // a tall, slightly tapered body with a flat base, a lid, and a walnut knob and handle
  const walnut = new THREE.MeshStandardMaterial({ color: '#4f3120', roughness: 0.48, envMapIntensity: 0.8 });
  body.add(new THREE.Mesh(lathe([[0.001, -0.66], [0.45, -0.66], [0.485, -0.645], [0.495, -0.6], [0.47, 0.48], [0.44, 0.56], [0.4, 0.585], [0.4, 0.6], [0.37, 0.62], [0.3, 0.66], [0.15, 0.685], [0.001, 0.69]], 80), kM));
  const seam = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.008, 8, 72), kM); seam.rotation.x = Math.PI / 2; seam.position.y = 0.6; body.add(seam);
  const knob = new THREE.Mesh(lathe([[0.001, 0], [0.05, 0], [0.05, 0.03], [0.085, 0.07], [0.08, 0.12], [0.04, 0.14], [0.001, 0.145]], 40), walnut); knob.position.y = 0.685; body.add(knob);
  const hc = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.44, 0.42, 0), new THREE.Vector3(-0.7, 0.44, 0), new THREE.Vector3(-0.86, 0.3, 0), new THREE.Vector3(-0.88, -0.05, 0), new THREE.Vector3(-0.8, -0.34, 0), new THREE.Vector3(-0.5, -0.4, 0)]);
  body.add(new THREE.Mesh(new THREE.TubeGeometry(hc, 60, 0.062, 16), walnut));
  [0.42, -0.4].forEach(y => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 16), kM); c.rotation.z = Math.PI / 2; c.position.set(-0.5, y, 0); body.add(c); });
  body.updateMatrixWorld(true);
  const start = new THREE.Vector3(0.44, -0.42, 0.08).applyMatrix4(body.matrixWorld);
  const neckCurve = new THREE.CatmullRomCurve3([start, new THREE.Vector3(start.x + 0.35, start.y + 0.12, 0.05), new THREE.Vector3(-1.2, 2.66, 0), new THREE.Vector3(-0.68, 2.8, 0), new THREE.Vector3(-0.32, 2.7, 0), new THREE.Vector3(-0.14, 2.54, 0)]);
  const TS = 90, RS = 14, neckG = new THREE.TubeGeometry(neckCurve, TS, 1, RS);
  { const p = neckG.attributes.position; for (let v = 0; v < p.count; v++) { const i = Math.floor(v / (RS + 1)), u = i / TS; const c = neckCurve.getPointAt(u); const r = 0.085 - 0.058 * Math.pow(u, 0.7); p.setXYZ(v, c.x + (p.getX(v) - c.x) * r, c.y + (p.getY(v) - c.y) * r, c.z + (p.getZ(v) - c.z) * r); } neckG.computeVertexNormals(); }
  const neck = new THREE.Mesh(neckG, kM); kettle.add(neck);
  const tipP = neckCurve.getPointAt(1), tipT = neckCurve.getTangentAt(1);
  const waterM = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.02, transparent: true, opacity: 0.6, clearcoat: 1, envMapIntensity: 3, depthWrite: false });
  const WS = 24, WR = 6, waterG = new THREE.CylinderGeometry(0.0105, 0.0105, 1, WR, WS, true); const wBase = Float32Array.from(waterG.attributes.position.array);
  const water = new THREE.Mesh(waterG, waterM); water.frustumCulled = false; water.visible = false; st.scene.add(water);
  const wc = new THREE.CubicBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()), wp = new THREE.Vector3();
  const SPOUT = new THREE.Vector3(), T = new THREE.Vector3();
  // wide screens: slide the camera so the kettle stays pinned to the left edge
  let lastA = -1; const frame = () => { const A = st.camera.aspect; if (Math.abs(A - lastA) < 1e-3) return; lastA = A;
    if (A < 1) { st.camera.position.set(0.3, 4.9, 8.6); st.camera.lookAt(-0.35, 1.6, 0); return; }
    const dx = Math.max(0, A - 1.12) * 9.6 * Math.tan(THREE.MathUtils.degToRad(st.camera.fov / 2));
    st.camera.position.set(-0.2 + dx, 4.8, 7.8); st.camera.lookAt(-1.05 + dx, 1.6, 0); }; frame();
  const enter = () => { const r = canvas.getBoundingClientRect(); return Math.min(1, Math.max(0, (innerHeight - r.top) / (innerHeight * 0.4))); };
  st.renderer.shadowMap.autoUpdate = false; st.renderer.shadowMap.needsUpdate = true;
  let sm = 0, flow = 0, level = 0.28, lastLvl = 0.28;
  const bedTop = () => DY + 0.065 + BEDY + 0.03;
  st.tick = (dt, t) => {
    const m = reduceMotion ? 0 : 1; frame();
    const e = reduceMotion ? 1 : enter(); sm += (e - sm) * Math.min(1, dt * 6); const k = 1 - Math.pow(1 - sm, 3);
    flow = Math.min(1, Math.max(0, flow + dt * (sm > 0.7 ? 4 : -2)));
    // the whole kettle circles over the bed while it pours
    const a = t * 1.2 * m, R = 0.12 * flow;
    kettle.position.set(-(1 - k) * 3.4 + Math.cos(a) * R + 0.12 * flow, (1 - k) * 1.0 + Math.sin(a * 2) * 0.01, Math.sin(a) * R);
    kettle.updateMatrixWorld(true);
    SPOUT.copy(tipP).addScaledVector(tipT, 0.012).applyMatrix4(kettle.matrixWorld); T.copy(tipT);
    water.visible = flow > 0.02;
    if (water.visible) {
      const fall = SPOUT.y - bedTop();
      wc.v0.copy(SPOUT); wc.v1.copy(SPOUT).addScaledVector(T, 0.1); wc.v3.set(SPOUT.x + T.x * 0.09, SPOUT.y - fall * flow, SPOUT.z + T.z * 0.09); wc.v2.set(wc.v3.x, SPOUT.y - fall * 0.35 * flow, wc.v3.z);
      const pa = waterG.attributes.position.array;
      for (let v = 0; v < pa.length / 3; v++) { const u = 0.5 - wBase[v * 3 + 1]; wc.getPoint(u, wp); pa[v * 3] = wp.x + wBase[v * 3]; pa[v * 3 + 1] = wp.y; pa[v * 3 + 2] = wp.z + wBase[v * 3 + 2]; }
      waterG.attributes.position.needsUpdate = true;
    }
    drip.visible = flow > 0.5; drip.material.map.offset.y -= dt * 1.2 * m;
    level = Math.min(0.5, level + dt * 0.004 * flow * m);
    if (level - lastLvl > 0.01) { coffee.geometry.dispose(); coffee.geometry = makeCoffee(level); lastLvl = level; }
    bed.position.y = 0.065 + BEDY + Math.sin(t * 1.3) * 0.003 * m;
    steam.forEach((sp, i) => { const u = (t * 0.1 + sp.userData.o) % 1; sp.position.set(Math.sin(i * 2.1 + t * 0.4) * 0.14, bedTop() + 0.08 + u * 0.8, Math.cos(i * 1.7) * 0.12); sp.scale.set(0.25 + u * 0.35, 0.5 + u * 0.45, 1); sp.material.opacity = Math.sin(u * Math.PI) * 0.2 * flow * (m || 0.5); });
  };
  return st;
}

/* ---------- roaster (client's hartanzah 10 kg solidworks part, tessellation extracted + simplified) ---------- */
async function roasterGeometry() {
  // the client's own SolidWorks tessellation, every triangle, with the normals SolidWorks wrote. nothing simplified, nothing recoloured
  return once('roaster', async () => {
    const h = await fetch('models/roaster.json').then(r => r.json());
    const s = atob(h.gz); const bin = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) bin[i] = s.charCodeAt(i);
    const buf = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const n = h.count; const q = new Uint16Array(buf, 0, n * 3); const nq = new Int8Array(buf, n * 6, n * 3);
    const io = Math.ceil(n * 9 / 4) * 4; const idx = new Uint32Array(buf.slice(io, io + h.indexCount * 4));
    const cx = (h.min[0] + h.max[0]) / 2, cz = (h.min[2] + h.max[2]) / 2, fy = h.min[1];
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      const x = h.min[0] + q[k] / 65535 * (h.max[0] - h.min[0]) - cx, y = h.min[1] + q[k + 1] / 65535 * (h.max[1] - h.min[1]) - fy, z = h.min[2] + q[k + 2] / 65535 * (h.max[2] - h.min[2]) - cz;
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
      let a = nq[k] / 127, b = nq[k + 1] / 127, c = nq[k + 2] / 127; const l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l;
      nor[k] = a; nor[k + 1] = b; nor[k + 2] = c;
      const ax = Math.abs(a), ay = Math.abs(b), az = Math.abs(c);
      if (ax >= ay && ax >= az) { uv[i * 2] = z * 2; uv[i * 2 + 1] = y * 2; } else if (ay >= az) { uv[i * 2] = x * 2; uv[i * 2 + 1] = z * 2; } else { uv[i * 2] = x * 2; uv[i * 2 + 1] = y * 2; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    (h.groups || []).forEach(([name, start, count], i) => g.addGroup(start, count, i));
    g.userData.appearances = (h.groups || []).map(x => x[0]);
    g.computeBoundingSphere(); g.computeBoundingBox();
    g.userData.offset = [cx, fy, cz];
    return g;
  });
}
// the only addition to the client's roaster: a dark brushed plate on the side, the logo cut right through it
function wordmarkShapes() {
  return once('wmShapes', () => {
    const sp = new THREE.ShapePath(); const t = WM_PATH.match(/[MLCZ]|-?[\d.]+/g); let i = 0, cmd = '';
    const n = () => +t[i++]; const X = (v) => v - WM_BOX[0], Y = (v) => -(v - WM_BOX[1]);
    while (i < t.length) { if (/[MLCZ]/.test(t[i])) cmd = t[i++];
      if (cmd === 'M') sp.moveTo(X(n()), Y(n()));
      else if (cmd === 'L') sp.lineTo(X(n()), Y(n()));
      else if (cmd === 'C') { const a = X(n()), b = Y(n()), c = X(n()), d = Y(n()), e = X(n()), f = Y(n()); sp.bezierCurveTo(a, b, c, d, e, f); }
      else if (cmd === 'Z') { sp.currentPath && sp.currentPath.closePath && sp.currentPath.closePath(); } }
    return sp.toShapes(true);
  });
}
function logoPlate(mesh, at) {
  const W = 0.6, H = 0.19, cx = 1.3, cy = 1.24;
  // find the side wall exactly, so the plate sits flush on the client's geometry
  mesh.updateMatrixWorld(true); const rc = new THREE.Raycaster(); const [px, py] = at(cx, cy, 0);
  rc.set(new THREE.Vector3(px, py, 10), new THREE.Vector3(0, 0, -1)); const hit = rc.intersectObject(mesh)[0]; const zs = hit ? hit.point.z : at(0, 0, 2.08)[2];
  const k = (W * 0.72) / WM_BOX[2]; const letters = wordmarkShapes();
  const plate = new THREE.Shape(); const r = 0.012;
  plate.moveTo(-W / 2 + r, -H / 2); plate.lineTo(W / 2 - r, -H / 2); plate.quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + r); plate.lineTo(W / 2, H / 2 - r); plate.quadraticCurveTo(W / 2, H / 2, W / 2 - r, H / 2);
  plate.lineTo(-W / 2 + r, H / 2); plate.quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - r); plate.lineTo(-W / 2, -H / 2 + r); plate.quadraticCurveTo(-W / 2, -H / 2, -W / 2 + r, -H / 2);
  const ox = -WM_BOX[2] * k / 2, oy = WM_BOX[3] * k / 2; const tr = (v) => new THREE.Vector2(ox + v.x * k, oy + v.y * k);
  const islands = [];
  letters.forEach(sh => { const outer = new THREE.Path(sh.getPoints(24).map(tr)); plate.holes.push(outer);
    sh.holes.forEach(h => islands.push(new THREE.Shape(h.getPoints(24).map(tr)))); });
  const geo = new THREE.ExtrudeGeometry([plate, ...islands], { depth: 0.01, bevelEnabled: false, curveSegments: 24 });
  // gunmetal: dark blued steel, polished enough to catch the light around the cut-out letters
  const mat = new THREE.MeshPhysicalMaterial({ color: '#a3aab3', metalness: 1, roughness: 0.3, roughnessMap: SURF.brushed(), clearcoat: 0.7, clearcoatRoughness: 0.15, envMapIntensity: 1.8 });
  const p = new THREE.Mesh(geo, mat); p.position.set(px, py, zs + 0.001); p.castShadow = true; p.receiveShadow = true;
  return p;
}
// the appearances saved in the client's SolidWorks file, one three.js material each
function swMaterial(name) {
  const P = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: 0.5, side: THREE.DoubleSide, ...o });
  const M = (color, roughness, o = {}) => P(color, { metalness: 1, roughness, envMapIntensity: 1.1, ...o });
  const brushed = { roughnessMap: SURF.brushed(), bumpMap: SURF.brushed(), bumpScale: 0.15 };
  // faces left in SolidWorks' default blue are see-through guards over the drum front; the official renders don't show them
  if (name === 'color#cad1ee' || name === 'color#cbd2ef') return P('#e6eef0', { visible: false });
  if (name.startsWith('color#')) return P('#' + name.slice(6), { roughness: 0.45, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 }); // plain-colour faces give way where they touch a finished surface
  const t = {
    'satin finish stainless steel': () => M('#c3c6c8', 0.34, brushed),
    'brushed chromium': () => M('#d4d6d8', 0.26, brushed),
    'brushed aluminum': () => M('#c8cbcd', 0.36, brushed),
    'brushed zinc': () => M('#b4b8bb', 0.4, brushed),
    'brushed brass': () => M('#c2a66a', 0.35, brushed),
    'chromium plate': () => M('#e2e4e6', 0.1),
    'polished steel': () => M('#d2d4d6', 0.14),
    'wrought steel': () => M('#78797b', 0.5),
    'carbon steel': () => M('#8c8e90', 0.4),
    'satin finish zinc': () => M('#b0b3b6', 0.38),
    'shiny galvanized': () => M('#bcc0c3', 0.28),
    'satin finish magnesium': () => M('#b4b6b8', 0.4),
    'satin finish brass': () => M('#b89c5c', 0.34),
    'matte brass': () => M('#a88c52', 0.55),
    'polished brass': () => M('#c9ab62', 0.15),
    'polished copper': () => M('#c47c52', 0.18),
    'dark powdercoat': () => P('#1f2124', { metalness: 0.25, roughness: 0.62, bumpMap: SURF.powder(), bumpScale: 0.35 }),
    'aluminum powdercoat': () => P('#1f2124', { metalness: 0.25, roughness: 0.62, bumpMap: SURF.powder(), bumpScale: 0.35 }), // the fan motor: matte black in the official renders
    'white': () => P('#ecebe7', { roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    'red spray paint': () => P('#b21d1d', { roughness: 0.4 }),
    'polished teak 2d': () => P('#8a5a35', { roughness: 0.35 }),
    'matte rubber': () => P('#18191a', { roughness: 0.9 }),
    'glossy rubber': () => P('#18191a', { roughness: 0.4 }),
    'clear thick glass': () => P('#dfe9ec', { roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false }),
    'clear glass': () => P('#dfe9ec', { roughness: 0.05, transparent: true, opacity: 0.2, depthWrite: false }),
    'red led': () => P('#ff2a2a', { emissive: '#ff1a1a', emissiveIntensity: 0.6 }),
    'green led': () => P('#2aff5a', { emissive: '#1aff4a', emissiveIntensity: 0.6 }),
    'pw-mt11000': () => P('#2b2c2e', { roughness: 0.75, bumpMap: SURF.powder(), bumpScale: 0.4 }),
    'pw-mt11080': () => P('#3a3b3d', { roughness: 0.75, bumpMap: SURF.powder(), bumpScale: 0.4 }),
    'white-pw-mt11050': () => P('#e8e7e2', { roughness: 0.75, bumpMap: SURF.powder(), bumpScale: 0.4 }),
  }[name];
  if (t) return t();
  // "<colour> <low|medium|high> gloss plastic" and "<colour> soft touch plastic"
  const col = { black: '#1b1c1d', white: '#efeeea', 'light grey': '#c6c7c8', 'dark grey': '#3b3d3f', beige: '#d9cfb8', cream: '#ece4cf', red: '#b8191c', yellow: '#e6bd1a', green: '#2e8a3c', blue: '#1f4fa6' };
  const m = name.match(/^(.*?) (low gloss|medium gloss|high gloss|soft touch) plastic$/);
  if (m && col[m[1]]) return P(col[m[1]], { roughness: { 'low gloss': 0.6, 'medium gloss': 0.4, 'high gloss': 0.18, 'soft touch': 0.8 }[m[2]] });
  return M('#c3c6c8', 0.35);
}
export async function makeRoaster() {
  const geo = await roasterGeometry();
  // every face keeps the appearance it has in the SolidWorks file
  const mats = geo.userData.appearances.length ? geo.userData.appearances.map(swMaterial) : swMaterial('satin finish stainless steel');
  const m = new THREE.Mesh(geo, mats); m.castShadow = true; m.receiveShadow = true;
  const g = new THREE.Group(); g.add(m);
  const [ox, oy, oz] = geo.userData.offset; const at = (x, y, z) => [x - ox, y - oy, z - oz];
  g.add(logoPlate(m, at));
  g.userData.hotspots = [
    { name: 'hopper', pos: at(1.78, 2.1, 1.77), text: 'green beans are weighed by the batch and loaded here.' },
    { name: 'drum', pos: at(1.76, 1.6, 1.85), text: 'the drum turns 10 kg of beans through hot air for 9 to 13 minutes.' },
    { name: 'cooling tray', pos: at(2.15, 1.2, 1.75), text: 'at the exact degree the door opens. the arms stir the beans until they are cool.' },
    { name: 'control panel', pos: at(1.5, 1.12, 2.42), text: 'we log temperature every second, so each roast can be repeated.' },
    { name: 'cyclone', pos: at(0.25, 1.9, 2.3), text: 'chaff and smoke are pulled out here, away from the coffee.' },
  ];
  return g;
}


/* ---------- coffee bag: matte kraft flat-bottom pouch, top heat seal, printed label ---------- */
const BAG = { W: 1.0, H: 1.12, D: 0.38, SEAL: 0.87 };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function bagGeometry() {
  return once('bagGeo', () => {
    const { W, H, D, SEAL } = BAG, NF = 56, NG = 14, NY = 110;
    const ph = Array.from({ length: 8 }, () => [Math.random() * 6, 2 + Math.random() * 5, 2 + Math.random() * 5]);
    const dent = (x, y) => ph.reduce((a, [p, fx, fy]) => a + Math.sin(x * fx + p) * Math.cos(y * fy + p * 1.7), 0) / ph.length;
    const ring = [];// [x, z, u] around the perimeter at one height
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= NY; j++) {
      const v = j / NY, y = v * H, yr = y / H;
      // depth: fully open box at the bottom, pinched flat into the seal at the top
      const d = yr > SEAL ? 0.014 : D - (D - 0.03) * smooth(0.5, SEAL, yr);
      const pinch = yr > SEAL ? 0 : Math.min(0.16, (D - d) * 0.5);
      const bul = yr > SEAL ? 0 : 0.03 * Math.sin(Math.PI * Math.min(1, yr / SEAL));
      const edge = yr > SEAL ? 0 : 0.012 * smooth(0, 0.5, yr);
      const row = [];
      const front = (s) => { for (let i = 0; i <= NF; i++) { const u = -1 + 2 * i / NF; const x = u * W / 2; const z = s * (d / 2 + bul * (1 - u * u) + 0.006 * dent(x * 3 + (s > 0 ? 0 : 9), y * 3) * smooth(0, 0.2, yr)); row.push([s > 0 ? x : -x, s > 0 ? z : z, s > 0 ? 0.5 * (u + 1) / 2 : 0.5 + 0.5 * (u + 1) / 2]); } };
      const gus = (side) => { for (let i = 1; i < NG; i++) { const t = i / NG; const x = side * (W / 2 - edge * 0 - pinch * (1 - Math.abs(2 * t - 1))); const z = side * (d / 2) * (1 - 2 * t); row.push([x, z, side > 0 ? 0.5 : 1.0]); } };
      // front left->right, right gusset front->back, back right->left, left gusset back->front
      front(1); gus(1); front(-1); gus(-1);
      row.forEach(([x, z, u]) => { pos.push(x, y, z); uv.push(u, v); });
      ring.n = row.length;
    }
    const n = ring.n;
    for (let j = 0; j < NY; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n, c = a + n, e = b + n; idx.push(a, b, c, b, e, c); }
    // flat bottom
    const base = pos.length / 3; pos.push(0, 0.002, 0); uv.push(0.25, 0.02);
    for (let i = 0; i < n; i++) idx.push(base, (i + 1) % n, i);
    // top edge cap (the seal is a thin strip)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals(); return g;
  });
}
function wrapText(x, text, maxW) { const words = text.split(' '); const lines = []; let l = ''; for (const w of words) { const t = l ? l + ' ' + w : w; if (x.measureText(t).width > maxW && l) { lines.push(l); l = w; } else l = t; } lines.push(l); return lines; }
function drawIcon(x, kind, cx, cy, s) {
  x.save(); x.translate(cx, cy); x.lineWidth = 2.2; x.strokeStyle = '#f4efe6'; x.lineJoin = 'round'; x.lineCap = 'round';
  x.strokeRect(-s / 2, -s / 2, s, s); x.beginPath();
  if (kind === 'espresso') { // portafilter + cup
    x.moveTo(-s * .3, -s * .22); x.lineTo(s * .22, -s * .22); x.moveTo(-s * .3, -s * .22); x.lineTo(-s * .3, -s * .12); x.lineTo(s * .22, -s * .12); x.lineTo(s * .22, -s * .22);
    x.moveTo(-s * .3, -s * .17); x.lineTo(-s * .44, -s * .17); x.moveTo(-s * .08, -s * .1); x.lineTo(-s * .08, s * .04); x.moveTo(s * .0, -s * .1); x.lineTo(s * .0, s * .04);
    x.moveTo(-s * .24, s * .08); x.lineTo(s * .16, s * .08); x.lineTo(s * .12, s * .32); x.lineTo(-s * .2, s * .32); x.closePath(); x.moveTo(s * .15, s * .14); x.quadraticCurveTo(s * .3, s * .18, s * .135, s * .25);
  } else { // pour-over dripper over a server
    x.moveTo(-s * .26, -s * .3); x.lineTo(s * .26, -s * .3); x.lineTo(s * .08, -s * .06); x.lineTo(-s * .08, -s * .06); x.closePath(); x.moveTo(-s * .14, -s * .06); x.lineTo(s * .14, -s * .06);
    x.moveTo(0, -s * .02); x.lineTo(0, s * .06); x.moveTo(-s * .2, s * .04); x.lineTo(s * .2, s * .04); x.lineTo(s * .17, s * .34); x.lineTo(-s * .17, s * .34); x.closePath();
    x.moveTo(-s * .18, s * .2); x.lineTo(s * .18, s * .2);
  }
  x.stroke(); x.restore();
}
async function bagTextures(p) {
  return once('bagTex:' + p.id, async () => {
    try { await Promise.all(['500 40px "Albert Sans"', '400 40px "Albert Sans"', '400 20px "IBM Plex Mono"'].map(f => document.fonts.load(f))); } catch {}
    const { W, H, SEAL } = BAG; const CW = 2048, CH = Math.round(1024 * H / W); const half = 1024, py = (yr) => CH * (1 - yr);
    // albedo
    const c = document.createElement('canvas'); c.width = CW; c.height = CH; const x = c.getContext('2d');
    x.fillStyle = '#a39a88'; x.fillRect(0, 0, CW, CH);
    // kraft fibres and mottling
    for (let i = 0; i < 9000; i++) { const l = Math.random() < 0.5; x.strokeStyle = l ? `rgba(240,230,210,${Math.random() * 0.12})` : `rgba(110,90,60,${Math.random() * 0.1})`; x.lineWidth = 0.6 + Math.random(); x.beginPath(); const a = Math.random() * CW, b = Math.random() * CH, an = Math.random() * 6.3, L = 4 + Math.random() * 14; x.moveTo(a, b); x.lineTo(a + Math.cos(an) * L, b + Math.sin(an) * L); x.stroke(); }
    x.filter = 'blur(40px)'; for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,248,235' : '120,100,70'},0.05)`; x.beginPath(); x.arc(Math.random() * CW, Math.random() * CH, 60 + Math.random() * 160, 0, 7); x.fill(); } x.filter = 'none';
    // heat seal band: slightly darker, fine vertical knurl
    x.fillStyle = 'rgba(90,72,48,.06)'; x.fillRect(0, 0, CW, py(SEAL + 0.02)); for (let i = 0; i < CW; i += 5) { x.fillStyle = 'rgba(80,64,40,.07)'; x.fillRect(i, py(0.985), 2, py(0.93) - py(0.985)); }
    // label
    const col = LABEL[p.origin] || '#4A5258'; const lx = half * 0.2, lw = half * 0.6, ly = py(0.62), lh = py(0.24) - py(0.62);
    x.fillStyle = col; x.fillRect(lx, ly, lw, lh);
    x.fillStyle = 'rgba(255,255,255,.03)'; for (let i = 0; i < 1500; i++) x.fillRect(lx + Math.random() * lw, ly + Math.random() * lh, 1.5, 1.5);
    const ink = '#f4efe6', pad = lw * 0.06, X0 = lx + pad, X1 = lx + lw - pad; x.fillStyle = ink; x.strokeStyle = 'rgba(244,239,230,.85)'; x.lineWidth = 2;
    const rule = (yy, a = X0, b = X1) => { x.beginPath(); x.moveTo(a, yy); x.lineTo(b, yy); x.stroke(); };
    const vrule = (xx, a, b) => { x.beginPath(); x.moveTo(xx, a); x.lineTo(xx, b); x.stroke(); };
    // wordmark
    const wm = new Path2D(WM_PATH); const ws = 86 / WM_BOX[2]; x.save(); x.translate(X0, ly + lh * 0.06); x.scale(ws, ws); x.translate(-WM_BOX[0], -WM_BOX[1]); x.fill(wm); x.restore();
    const r1 = ly + lh * 0.25; x.font = '400 30px "Albert Sans"'; x.textAlign = 'right'; x.textBaseline = 'alphabetic';
    x.fillText(p.origin === 'blend' ? 'harbour row blend' : `${p.origin} - ${p.region.split(',')[0]}`, X1, r1 - 10); rule(r1);
    // notes row
    const r2 = ly + lh * 0.47; const c1 = X0 + lw * 0.13, c2 = X1 - lw * 0.15; vrule(c1, r1, r2); vrule(c2, r1, r2);
    x.textAlign = 'left'; x.font = '400 19px "IBM Plex Mono"'; x.fillText('notes', X0, r1 + 34);
    x.font = '400 23px "Albert Sans"'; wrapText(x, p.notes.join(', '), c2 - c1 - 28).slice(0, 2).forEach((t, i) => x.fillText(t, c1 + 14, r1 + 35 + i * 28));
    x.font = '400 21px "IBM Plex Mono"'; x.textAlign = 'right'; x.fillText(p.weight || '250 g', X1, r1 + 35); rule(r2);
    // process + the region, large
    const r3 = ly + lh * 0.72; x.textAlign = 'left'; x.font = '400 18px "IBM Plex Mono"'; x.fillText('process', X0, r2 + 32); x.font = '400 23px "Albert Sans"'; x.fillText(p.process, X0, r2 + 60);
    x.textAlign = 'right'; x.font = '500 42px "Albert Sans"'; x.fillText(p.origin === 'blend' ? 'brazil + colombia' : p.region.split(',')[0], X1, r2 + 58); rule(r3);
    // altitude, roast, icon
    x.textAlign = 'left'; x.font = '400 18px "IBM Plex Mono"'; x.fillText('altitude', X0, r3 + 32); x.font = '400 23px "Albert Sans"'; x.fillText(p.altitude.replace(' masl', ' m'), X0, r3 + 60);
    x.font = '400 18px "IBM Plex Mono"'; x.fillText('roast', X0 + lw * 0.4, r3 + 32); x.font = '400 23px "Albert Sans"'; x.fillText(p.roast, X0 + lw * 0.4, r3 + 60);
    drawIcon(x, p.brew[0] === 'espresso' ? 'espresso' : 'filter', X1 - 34, r3 + (ly + lh - r3) / 2, 58);
    // back: small mono print
    x.fillStyle = 'rgba(74,82,88,.55)'; x.font = '400 18px "IBM Plex Mono"'; x.textAlign = 'center'; x.fillText('roasted there° · harbour row, manama · 26 23° N 50 57° E', half * 1.5, py(0.12));
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    // height -> normal: crinkles, the zip ridge, the seal edge and the label edge
    const hw = 1024, hh = Math.round(CH / 2); const hc = document.createElement('canvas'); hc.width = hw; hc.height = hh; const h = hc.getContext('2d');
    h.fillStyle = '#808080'; h.fillRect(0, 0, hw, hh); const hy = (yr) => hh * (1 - yr);
    h.filter = 'blur(6px)'; for (let i = 0; i < 160; i++) { h.strokeStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${0.05 + Math.random() * 0.12})`; h.lineWidth = 2 + Math.random() * 6; h.beginPath(); const a = Math.random() * hw, b = hy(Math.random() * 0.85); h.moveTo(a, b); h.quadraticCurveTo(a + (Math.random() - .5) * 120, b + (Math.random() - .5) * 120, a + (Math.random() - .5) * 220, b + (Math.random() - .5) * 220); h.stroke(); }
    h.filter = 'blur(2px)'; h.fillStyle = 'rgba(255,255,255,.55)'; h.fillRect(0, hy(0.835), hw, 5); h.fillStyle = 'rgba(0,0,0,.4)'; h.fillRect(0, hy(0.835) + 6, hw, 3);
    h.fillStyle = 'rgba(255,255,255,.35)'; h.fillRect(0, hy(SEAL + 0.015), hw, 4);
    h.filter = 'none'; for (let i = 0; i < hw; i += 3) { h.fillStyle = 'rgba(255,255,255,.18)'; h.fillRect(i, hy(0.985), 1, hy(0.93) - hy(0.985)); }
    h.strokeStyle = 'rgba(255,255,255,.35)'; h.lineWidth = 2; h.strokeRect(lx / 2, ly / 2, lw / 2, lh / 2); h.strokeRect(lx / 2 + 512, ly / 2, 0, 0);
    const src = h.getImageData(0, 0, hw, hh).data; const out = h.createImageData(hw, hh); const o = out.data; const g = (X, Y) => src[((Math.min(hh - 1, Math.max(0, Y))) * hw + ((X + hw) % hw)) * 4] / 255;
    for (let Y = 0; Y < hh; Y++) for (let X = 0; X < hw; X++) { const dx = (g(X + 1, Y) - g(X - 1, Y)) * 3.5, dy = (g(X, Y + 1) - g(X, Y - 1)) * 3.5; const l = Math.hypot(dx, dy, 1); const k = (Y * hw + X) * 4; o[k] = (-dx / l * 0.5 + 0.5) * 255; o[k + 1] = (dy / l * 0.5 + 0.5) * 255; o[k + 2] = (1 / l * 0.5 + 0.5) * 255; o[k + 3] = 255; }
    h.putImageData(out, 0, 0); const nrm = new THREE.CanvasTexture(hc); nrm.anisotropy = 8;
    // roughness: matte kraft, a touch smoother on the printed label
    const rc = document.createElement('canvas'); rc.width = 512; rc.height = Math.round(CH / 4); const r = rc.getContext('2d'); r.fillStyle = 'rgb(245,245,245)'; r.fillRect(0, 0, 512, rc.height); r.fillStyle = 'rgb(215,215,215)'; r.fillRect(lx / 4, ly / 4, lw / 4, lh / 4);
    const rough = new THREE.CanvasTexture(rc);
    return { map, nrm, rough };
  });
}
export async function makeBag(p) {
  const { map, nrm, rough } = await bagTextures(p);
  const mat = new THREE.MeshPhysicalMaterial({ map, normalMap: nrm, normalScale: new THREE.Vector2(0.7, 0.7), roughnessMap: rough, roughness: 1, sheen: 0.12, sheenColor: new THREE.Color('#e6dac4'), sheenRoughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.55 });
  const m = new THREE.Mesh(bagGeometry(), mat); m.castShadow = true; m.receiveShadow = true;
  const g = new THREE.Group(); g.add(m); return g;
}
// a bag with a little spill of its beans beside it
async function bagSet(p, heap = true) {
  const g = new THREE.Group(); const bag = await makeBag(p); g.add(bag);
  if (heap) { const h = await makeHeap(p.roastKey || 'medium', 360, 0.62, 0.3); h.scale.setScalar(0.62); h.position.set(0.72, 0, 0.42); g.add(h); }
  return g;
}
export async function bagViewer(canvas, product, { zoom = false } = {}) {
  const st = makeStage(canvas, { fov: 24 }); st.key.shadow.radius = 3; st.ground.material.opacity = 0.28; st.key.position.set(-3, 6, 5);
  const set = await bagSet(product); set.position.x = -0.2; set.rotation.y = -0.3; st.scene.add(set);
  st.camera.position.set(0.7, 1.35, 5.0);
  const ctl = new OrbitControls(st.camera, canvas); ctl.target.set(0.05, 0.52, 0); ctl.enableDamping = true; ctl.enablePan = false; ctl.enableZoom = zoom;
  ctl.minDistance = 2.2; ctl.maxDistance = 7; ctl.minPolarAngle = 0.9; ctl.maxPolarAngle = 1.5; ctl.minAzimuthAngle = -1.1; ctl.maxAzimuthAngle = 1.1;
  canvas.addEventListener('pointerdown', () => { auto = false; }); let auto = !reduceMotion;
  st.tick = (dt, t) => { if (auto) set.rotation.y = -0.3 + Math.sin(t * 0.35) * 0.3; ctl.update(); };
  return st;
}

/* ---------- thumbnails: one hidden renderer, still images of bean heaps ---------- */
let thumbStage = null; const thumbQueue = []; let thumbBusy = false;
export function thumb(kind, product, { w = 640, h = 640 } = {}) { return new Promise(res => { thumbQueue.push({ kind, product, w, h, res }); pump(); }); }
async function pump() {
  if (thumbBusy || !thumbQueue.length) return; thumbBusy = true;
  if (!thumbStage) {
    const cv = document.createElement('canvas'); cv.width = 640; cv.height = 640;
    const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.95; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    const scene = new THREE.Scene(); scene.environment = env(renderer); scene.environmentIntensity = 0.8;
    const key = new THREE.DirectionalLight('#fff6ea', 2.6); key.position.set(-3, 6, 3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 2; key.shadow.bias = -0.0005;
    Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.3 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    scene.add(key, ground, new THREE.HemisphereLight('#fff', '#d9d2c4', 0.4));
    thumbStage = { renderer, scene, camera: new THREE.PerspectiveCamera(26, 1, 0.05, 50), cv };
  }
  while (thumbQueue.length) {
    const job = thumbQueue.shift();
    try {
      const { renderer, scene, camera, cv } = thumbStage;
      renderer.setSize(job.w, job.h, false); camera.aspect = job.w / job.h; camera.updateProjectionMatrix();
      let heap;
      if (job.kind === 'bag' && job.product?.origin) { heap = await bagSet(job.product); heap.position.x = -0.3; heap.rotation.y = -0.22; camera.position.set(0.45, 1.1, 4.1); camera.lookAt(0.02, 0.47, 0); }
      else { heap = await makeHeap(job.product?.roastKey || 'medium'); camera.position.set(0.75, 1.3, 3.0); camera.lookAt(0, 0.18, 0); }
      scene.add(heap);
      renderer.render(scene, camera);
      job.res(cv.toDataURL('image/png')); scene.remove(heap);
    } catch (e) { console.warn('thumb failed', e); job.res(''); }
  }
  thumbBusy = false;
}

/* ---------- splash: a few of the client's beans suspended in slow motion, lit like a product film ---------- */
export async function splashScene(canvas) {
  const st = makeStage(canvas, { fov: 30, shadow: false }); st.ground.visible = false; st.renderer.toneMappingExposure = 1.0;
  st.scene.environmentIntensity = 0; st.scene.fog = new THREE.Fog('#F2EDE3', 17, 42);
  st.scene.children.filter(o => o.isHemisphereLight).forEach(h => h.intensity = 0);
  st.key.color.set('#ffe6c4'); st.key.intensity = 0; st.key.position.set(-5, 6, 6);
  const rim = new THREE.DirectionalLight('#e6edff', 0); rim.position.set(4, 3, -6); st.scene.add(rim);
  const fill = new THREE.HemisphereLight('#fff7ea', '#cdbfa8', 0); st.scene.add(fill);
  const g = await beanHi(); const mat = await beanMaterialHi(ROAST.medium, 'medium'); mat.clearcoat = 0.2; mat.clearcoatRoughness = 0.3; mat.sheen = 0.45; mat.sheenColor.set('#f3dcc0');
  // one calm ring of beans orbiting the logo on a tilted ellipse: same size, even spacing, slow tumble
  const N = 10, beans = [];
  for (let i = 0; i < N; i++) { const m = new THREE.Mesh(g, mat); m.scale.setScalar(0.7); m.rotation.set(0.4 + i * 0.7, i * 1.9, i * 0.5);
    m.userData = { a: (i / N) * Math.PI * 2, w: new THREE.Vector3(0.05 + (i % 3) * 0.03, 0.09 + (i % 4) * 0.02, 0.03) }; st.scene.add(m); beans.push(m); }
  st.camera.position.set(0, 0, 13.5); st.camera.lookAt(0, 0, 0);
  st.tick = (dt, t) => {
    const m = reduceMotion ? 0.3 : 1; const e = 1 - Math.pow(1 - Math.min(1, t / 2.4), 3);
    st.key.intensity = 2.6 * e; rim.intensity = 3.4 * e; fill.intensity = 0.45 * e; st.scene.environmentIntensity = 0.35 * e;
    st.key.position.x = -5 + Math.sin(t * 0.18) * 3.5;
    const halfW = Math.tan(THREE.MathUtils.degToRad(st.camera.fov / 2)) * 13.5 * st.camera.aspect;
    const rx = Math.min(5.2, halfW * 0.78), ry = Math.min(2.9, rx * 0.56), rz = 3.2;
    const spin = t * 0.09 * m;
    beans.forEach(b => { const u = b.userData, a = u.a + spin;
      b.position.set(Math.cos(a) * rx, Math.sin(a) * ry, Math.sin(a) * -rz * 0.5 + Math.cos(a) * 0.4);
      b.rotation.x += u.w.x * dt * m; b.rotation.y += u.w.y * dt * m; b.rotation.z += u.w.z * dt * m; });
  };
  return st;
}

/* ---------- scenes ---------- */
// home hero: one giant bean, a hard shadow, slow turn; scroll turns it further and darkens the roast
export async function heroBeanScene(canvas, getScroll) {
  // cinematic: low fill, one warm hard key from above, a cool rim behind, a light pool on the floor, dust drifting in the beam
  const st = makeStage(canvas, { fov: 22 }); st.renderer.toneMappingExposure = 1.05; st.scene.environmentIntensity = 0.32;
  st.key.color.set('#ffe9cc'); st.key.intensity = 2.5; st.key.position.set(-1.6, 6.5, 1.6); st.key.shadow.radius = 4; st.ground.material.opacity = 0.42;
  st.scene.children.filter(o => o.isHemisphereLight).forEach(h => h.intensity = 0.16);
  const rim = new THREE.DirectionalLight('#e4ecff', 3.2); rim.position.set(2.6, 2.2, -3.5); st.scene.add(rim);
  const rim2 = new THREE.DirectionalLight('#ffd7a8', 1.4); rim2.position.set(-3, 1.2, -2.5); st.scene.add(rim2);
  const spot = new THREE.SpotLight('#ffe0b5', 9, 12, 0.4, 0.9, 1.6); spot.position.set(-0.8, 6, 1.2); spot.target.position.set(0, 0, 0); st.scene.add(spot, spot.target);
  const g = await beanHi(); const mat = await beanMaterialHi(ROAST.medium, 'medium'); mat.sheen = 0.45; mat.sheenColor.set('#f3dcc0');
  const b = new THREE.Mesh(g, mat); b.castShadow = true; b.scale.setScalar(1.22); st.scene.add(b);
  // dust motes
  const N = 160, dp = new Float32Array(N * 3), seeds = Array.from({ length: N }, () => [Math.random(), Math.random(), Math.random()]);
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dot = canvasTex('mote', 32, 32, (x) => { const r = x.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,240,215,1)'); r.addColorStop(1, 'rgba(255,240,215,0)'); x.fillStyle = r; x.fillRect(0, 0, 32, 32); });
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.035, map: dot, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffe6c4' })); st.scene.add(dust);
  st.camera.position.set(0, 1.45, 6.2); st.camera.lookAt(0, 0.95, 0);
  let px = 0, py = 0; canvas.addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); px = (e.clientX - r.left) / r.width - 0.5; py = (e.clientY - r.top) / r.height - 0.5; });
  const base = new THREE.Color(ROAST.medium);
  st.tick = (dt, t) => {
    const s = getScroll(); const m = reduceMotion ? 0 : 1;
    b.position.y = 1.0 + Math.sin(t * 0.8) * 0.04 * m;
    b.rotation.set(-0.12 + py * 0.25 + s * 0.35, Math.PI + Math.sin(t * 0.35) * 0.5 * m + px * 0.7 + s * 1.4, 0.2 + Math.sin(t * 0.4) * 0.05 * m);
    mat.color.copy(base).lerp(new THREE.Color(ROAST.dark), s).multiplyScalar(1.95).offsetHSL(0, -0.1, 0); mat.clearcoat = 0.16 + s * 0.22;
    rim.position.x = 2.6 + px * 1.5;
    for (let i = 0; i < N; i++) { const [a, c, e] = seeds[i]; const y = ((c * 3 + t * 0.06 * (0.5 + e) * m) % 3); dp[i * 3] = -1.6 + a * 3.2 + Math.sin(t * 0.3 + i) * 0.08 + (2.4 - y) * -0.25; dp[i * 3 + 1] = 2.6 - y; dp[i * 3 + 2] = -0.8 + e * 1.6; }
    dg.attributes.position.needsUpdate = true;
  };
  return st;
}
// a heap you can turn (product page, latest coffee)
export async function heapViewer(canvas, product, { zoom = false } = {}) {
  const st = makeStage(canvas, { fov: 24 }); st.key.shadow.radius = 2; st.ground.material.opacity = 0.3;
  const heap = await makeHeap(product.roastKey || 'medium'); st.scene.add(heap);
  st.camera.position.set(1.0, 1.55, 3.7);
  const ctl = new OrbitControls(st.camera, canvas); ctl.target.set(0, 0.18, 0); ctl.enableDamping = true; ctl.enablePan = false; ctl.enableZoom = zoom;
  ctl.minDistance = 1.6; ctl.maxDistance = 6; ctl.minPolarAngle = 0.75; ctl.maxPolarAngle = 1.42; ctl.autoRotate = !reduceMotion; ctl.autoRotateSpeed = 0.8;
  canvas.addEventListener('pointerdown', () => { ctl.autoRotate = false; });
  st.tick = () => ctl.update();
  return st;
}
// one bean through the roast: setProgress(0..1) moves green -> medium-dark, it swells and cracks a little at first crack
export async function beanScene(canvas) {
  const st = makeStage(canvas, { fov: 22 }); st.key.shadow.radius = 1.5; st.ground.material.opacity = 0.3;
  const g = await beanHi(); const mat = await beanMaterialHi(ROAST.green, 'green');
  const b = new THREE.Mesh(g, mat); b.castShadow = true; b.position.y = 0.8; st.scene.add(b);
  st.camera.position.set(0, 1.3, 4.6); st.camera.lookAt(0, 0.75, 0);
  let target = 0, cur = 0;
  st.setProgress = (p) => { target = p; };
  st.setRoast = (k) => { target = ROAST_P[k] ?? 0.72; };
  st.tick = (dt, t) => {
    cur += (target - cur) * Math.min(1, dt * 5);
    const crack = Math.exp(-Math.pow((cur - 0.55) / 0.03, 2));
    b.scale.setScalar(1.15 * (1 + cur * 0.14)); b.position.x = Math.sin(t * 60) * 0.008 * crack;
    b.rotation.y = Math.PI + (reduceMotion ? 0 : Math.sin(t * 0.4) * 0.6); b.rotation.x = -0.15 + Math.sin(t * 0.5) * 0.1;
    mat.color.copy(roastColor(cur)).multiplyScalar(1.95).offsetHSL(0, -0.1, 0); mat.clearcoat = Math.max(0, cur - 0.62) * 1.0;
  };
  return st;
}
// the roaster: orbit by hand or turn slowly; hotspots projected to screen
export async function roasterScene(canvas, { onProject = null, orbit = false, getScroll = null } = {}) {
  const st = makeStage(canvas, { fov: 24 });
  st.key.position.set(-4, 7, 5); Object.assign(st.key.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -1 }); st.key.shadow.camera.updateProjectionMatrix(); st.key.shadow.mapSize.set(2048, 2048); st.key.shadow.radius = 2; st.ground.material.opacity = 0.28;
  const r = await makeRoaster(); st.scene.add(r);
  const tgt = new THREE.Vector3(0.1, 1.05, 0);
  const place = (a, d = orbit ? 6.6 : 5.6, h = 2.1) => { st.camera.position.set(Math.sin(a) * d, h, Math.cos(a) * d); st.camera.lookAt(tgt); };
  place(1.1);
  let ctl = null;
  if (orbit) { ctl = new OrbitControls(st.camera, canvas); ctl.target.copy(tgt); ctl.enableDamping = true; ctl.enablePan = false; ctl.enableZoom = false; ctl.minPolarAngle = 0.9; ctl.maxPolarAngle = 1.5; ctl.autoRotate = true; ctl.autoRotateSpeed = 0.9; let rt = 0; ctl.addEventListener('start', () => { ctl.autoRotate = false; clearTimeout(rt); }); ctl.addEventListener('end', () => { rt = setTimeout(() => { ctl.autoRotate = true; }, 1800); }); }
  const v = new THREE.Vector3();
  st.tick = (dt, t) => {
    if (ctl) ctl.update(); else if (!reduceMotion) place(1.1 + (getScroll ? getScroll() * 1.6 : t * 0.08));
    if (onProject) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      onProject(r.userData.hotspots.map(hs => { v.set(...hs.pos).project(st.camera); return { ...hs, x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h }; }));
    }
  };
  return st;
}
// a single model that turns slowly (grinder)
export async function propScene(canvas, kind) {
  const st = makeStage(canvas, { fov: 26 });
  const obj = kind === 'roaster' ? await makeRoaster() : await makeGrinder(); st.scene.add(obj);
  const box = new THREE.Box3().setFromObject(obj); const size = box.getSize(new THREE.Vector3()); const ctr = box.getCenter(new THREE.Vector3());
  const rr = Math.max(size.x, size.y, size.z) * 0.62; const dist = rr / Math.tan(THREE.MathUtils.degToRad(13)) * 1.1;
  st.camera.position.set(ctr.x + dist * 0.3, ctr.y + dist * 0.3, ctr.z + dist); st.camera.lookAt(ctr);
  const ctl = new OrbitControls(st.camera, canvas); ctl.target.copy(ctr); ctl.enableDamping = true; ctl.enablePan = false; ctl.enableZoom = false; ctl.autoRotate = !reduceMotion; ctl.autoRotateSpeed = 1.2; canvas.addEventListener('pointerdown', () => { ctl.autoRotate = false; });
  st.tick = () => ctl.update();
  return st;
}
