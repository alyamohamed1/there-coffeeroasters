import { COFFEES, MERCH, ALL, byId, BREW, DRINKS, ADDONS, BRUNCH, DESSERTS, HOURS, WM_PATH, WM_BOX } from './data.js';
import { initI18n } from './i18n.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bhd = (n) => 'BHD ' + n.toFixed(3);
const kgPrice = (p) => Math.round(p * 3.4 * 2) / 2;
const app = $('#app');
let kitP = null; const kit = () => (kitP ||= import('./three-kit.js'));
let stages = []; let cleanups = [];
const glOK = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })();
if (!glOK) document.documentElement.classList.add('nogl');

/* ---------- logo svg ---------- */
const wmSVG = (cls = '') => `<svg class="${cls}" viewBox="${WM_BOX.join(' ')}" role="img" aria-label="there°"><path fill="currentColor" d="${WM_PATH}"/></svg>`;
$('#logo').innerHTML = wmSVG();
$('#lockup').innerHTML = `${wmSVG('wm')}<div class="desc"><span>coffee</span><span>roasters</span></div>`;

/* ---------- splash: beans burst then rain, the coordinates scramble until the site is ready ---------- */
(function splash() {
  const el = $('#splash'); if (!el) { window.__splashDone = true; return; }
  $('#sp-logo').innerHTML = wmSVG() + `<span class="sp-shine" aria-hidden="true">${wmSVG()}</span>`;
  const out = $('#sp-coords'), bar = $('#sp-bar');
  const target = '26 23° N  50 57° E', pool = '0123456789ABCDEFGHJKLMNPRSTUVWXYZ°';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let locked = 0, settling = false, t0 = performance.now(), splashSt = null;
  const draw = () => { out.innerHTML = [...target].map((ch, i) => ch === ' ' ? '&nbsp;' : i < locked ? ch : `<span>${pool[Math.random() * pool.length | 0]}</span>`).join(''); };
  const iv = setInterval(() => { if (settling && locked < target.length) locked++; draw(); }, reduce ? 120 : 55);
  const prog = setInterval(() => { const p = Math.min(0.92, (performance.now() - t0) / 3200); bar.style.transform = `scaleX(${settling ? 1 : p})`; }, 60);
  document.documentElement.classList.add('splashing');
  // the clock starts once the beans are actually on screen, so the fall is always seen in full
  const sceneUp = glOK ? Promise.race([kit().then(k => k.splashScene($('#splash-cv'))).then(st => { splashSt = st; }).catch(() => {}), new Promise(r => setTimeout(r, 4000))]) : Promise.resolve();
  const minTime = sceneUp.then(() => { t0 = performance.now(); return new Promise(r => setTimeout(r, reduce ? 1200 : 3200)); });
  const ready = Promise.all([minTime, glOK ? kit().catch(() => {}) : null, document.fonts ? document.fonts.ready : null]);
  ready.then(() => { settling = true; bar.style.transform = 'scaleX(1)';
    const wait = setInterval(() => { if (locked >= target.length) { clearInterval(wait); clearInterval(iv); clearInterval(prog); draw();
      setTimeout(() => { el.classList.add('gone'); document.documentElement.classList.remove('splashing'); window.__splashDone = true; dispatchEvent(new Event('splashdone'));
        setTimeout(() => { splashSt && splashSt.dispose(); el.remove(); }, 1500); }, 500); } }, 50); });
})();

/* ---------- open now (Bahrain, UTC+3) ---------- */
function openNow() {
  const now = new Date(Date.now() + 3 * 3600e3); const day = now.getUTCDay(); const h = now.getUTCHours() + now.getUTCMinutes() / 60;
  const late = day === 4 || day === 5; const close = late ? 24 : 23;
  const open = h >= 7 && h < close;
  return open ? { open, text: `open now · until ${late ? '12 am' : '11 pm'}` } : { open, text: 'closed now · opens at 7 am' };
}
function paintOpen() { const o = openNow(); $$('[data-open]').forEach(el => { el.innerHTML = `<span class="dot ${o.open ? '' : 'off'}"></span>${o.text}`; }); }

/* ---------- cart ---------- */
const store = { get() { try { return JSON.parse(localStorage.getItem('there-cart') || '[]'); } catch { return []; } }, set(v) { try { localStorage.setItem('there-cart', JSON.stringify(v)); } catch {} } };
let cart = store.get(); let fulfil = 'pickup';
const DELIVERY = 1.5;
function lineKey(l) { return [l.id, l.size, l.grind, l.sub || ''].join('|'); }
function addToCart(item, open = true) {
  const k = lineKey(item); const ex = cart.find(l => lineKey(l) === k);
  if (ex) ex.qty += item.qty; else cart.push(item);
  store.set(cart); paintBag(); renderDrawer(); if (open) openDrawer();
}
function setQty(i, q) { if (q <= 0) cart.splice(i, 1); else cart[i].qty = q; store.set(cart); paintBag(); renderDrawer(); if (location.hash === '#cart' || location.hash === '#checkout') route(); }
const subtotal = () => cart.reduce((s, l) => s + l.price * l.qty, 0);
const count = () => cart.reduce((s, l) => s + l.qty, 0);
function paintBag() { $('#bagcount').textContent = count(); }
function lineDesc(l) { const p = byId(l.id); const bits = []; if (p.type === 'coffee') { bits.push(l.size, l.grind); } return bits.join(' · '); }
function lineHTML(l, i) {
  const p = byId(l.id);
  return `<div class="line"><div class="th">${picHTML(p)}</div>
    <div><h4>${esc(p.name)}</h4><small>${esc(lineDesc(l))}</small>
      <div class="qty" style="margin-top:8px"><button aria-label="less" data-q="${i}" data-d="-1">−</button><output>${l.qty}</output><button aria-label="more" data-q="${i}" data-d="1">+</button></div></div>
    <div class="end"><span class="price">${bhd(l.price * l.qty)}</span><button class="x" data-rm="${i}">remove</button></div></div>`;
}
function bindLines(root) {
  $$('[data-q]', root).forEach(b => b.onclick = () => { const i = +b.dataset.q; setQty(i, cart[i].qty + +b.dataset.d); });
  $$('[data-rm]', root).forEach(b => b.onclick = () => setQty(+b.dataset.rm, 0));
  hydrateThumbs(root);
}
function renderDrawer() {
  const box = $('#drawer .items');
  box.innerHTML = cart.length ? cart.map(lineHTML).join('') : `<div class="empty">your bag is empty.<br><a href="#shop">browse the coffee</a></div>`;
  $('#drawer-sub').textContent = bhd(subtotal());
  $('#drawer-go').toggleAttribute('disabled', !cart.length);
  bindLines(box);
}
function openDrawer() { $('#drawer').classList.add('open'); $('#scrim').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); $('#drawer .x-close').focus(); }
function closeDrawer() { $('#drawer').classList.remove('open'); $('#scrim').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); }
$('#bagbtn').onclick = openDrawer; $('#scrim').onclick = closeDrawer; $('#drawer .x-close').onclick = closeDrawer;
addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
$('#drawer-go').onclick = () => { closeDrawer(); location.hash = 'checkout'; };
$('#drawer-bag').onclick = () => { closeDrawer(); location.hash = 'cart'; };

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2600); }

/* ---------- thumbnails ---------- */
const thumbCache = new Map();
function hydrateThumbs(root = document) {
  $$('img[data-thumb]:not([src])', root).forEach(img => {
    const kind = img.dataset.thumb, id = img.dataset.id; const p = byId(id) || { id, name: id };
    const key = kind + ':' + id;
    const sk = img.parentElement.querySelector('.skeleton');
    if (!glOK) { sk && sk.remove(); return; }
    if (!thumbCache.has(key)) thumbCache.set(key, kit().then(k => k.thumb(kind, p)));
    thumbCache.get(key).then(url => { if (url) img.src = url; sk && sk.remove(); });
  });
}


/* ---------- product pictures: coffee = the kraft bag with its label, merch = a printed poster tile ---------- */
const POSTER = { tote: ['sand', 'natural canvas', '380 gsm'], cup: ['paper', 'stoneware', '240 ml'], tumbler: ['ink', 'double wall steel', '350 ml'], drip: ['mist', 'single-cup filters', '10 × 12 g'] };
function posterHTML(p, big = false) {
  const [tone, a, b] = POSTER[p.kind] || ['sand', '', ''];
  const n = String(ALL.indexOf(p) + 1).padStart(2, '0');
  return `<div class="poster ${tone}${big ? ' big' : ''}" aria-hidden="true"><span class="pt"></span><span class="pr">${esc(p.kind)}</span>
    <div class="pw">${wmSVG()}</div><div class="pn">${esc(p.name)}</div><div class="pd"><span>${esc(a)}</span><span>${esc(b)}</span></div></div>`;
}
const picHTML = (p) => p.type === 'coffee' ? `<span class="skeleton"></span><img alt="" data-thumb="bag" data-id="${p.id}">` : posterHTML(p);
const BREW_TILE = { espresso: ['1:2.2', '18 g in · 40 g out', '28 s'], filter: ['1:16', '15 g · 250 g water', '2:45'], 'cold brew': ['1:10', '100 g · 1 l cold', '14 h'], merch: ['°', 'tote · cup · tumbler', 'everyday'] };
function brewTileHTML(k) { const [r, a, b] = BREW_TILE[k]; return `<div class="brewtile"><span class="bt-k">${esc(k)}</span><span class="bt-r">${r}</span><span class="bt-a">${esc(a)}</span><span class="bt-b">${esc(b)}</span></div>`; }

/* ---------- shared bits ---------- */
const degreeHTML = (n) => `<span class="degree" aria-label="roast degree ${n} of 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
function cardHTML(p) {
  const href = '#p-' + p.id;
  const sub = p.type === 'coffee' ? `<span class="muted" style="font-size:14px">${esc(p.notes.join(' · '))}</span>` : `<span class="muted" style="font-size:14px">${esc(p.desc.split('.')[0])}</span>`;
  return `<article class="card fade">${p.isNew ? '<span class="badge">new on the bar</span>' : ''}
    <a href="${href}" class="pic" aria-label="${esc(p.name)}">${picHTML(p)}</a>
    <div class="body"><div class="row"><h3><a href="${href}" style="text-decoration:none">${p.type === 'coffee' ? `<span class="ocirc" style="background:${p.originColor}"></span>` : ''}${esc(p.name)}</a></h3></div>
      ${sub}<div class="row" style="margin-top:6px"><span class="price">${bhd(p.price)}${p.type === 'coffee' ? ' <span class="muted">/ 250 g</span>' : ''}</span>${p.type === 'coffee' ? degreeHTML(p.degree) : ''}</div>
      <button class="btn ghost small add" data-quick="${p.id}">add to bag</button></div></article>`;
}
function bindQuick(root) {
  $$('[data-quick]', root).forEach(b => b.onclick = () => {
    const p = byId(b.dataset.quick);
    addToCart({ id: p.id, size: p.type === 'coffee' ? '250 g' : '', grind: p.type === 'coffee' ? 'whole bean' : '', sub: null, qty: 1, price: p.price });
  });
}
function fadeIn(root) {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  $$('.fade', root).forEach(el => io.observe(el)); cleanups.push(() => io.disconnect());
}
function sectionProgress(el) { const r = el.getBoundingClientRect(); const total = r.height - innerHeight; return Math.min(1, Math.max(0, -r.top / Math.max(1, total))); }
async function mount(fn) {
  if (!glOK) return null;
  try { const k = await kit(); const st = await fn(k); if (st) { if (!document.body.contains(st.renderer.domElement)) { st.dispose(); return null; } stages.push(st); } return st; }
  catch (e) { console.warn('3D failed', e); return null; }
}
const stain = (size, x, y, rot = 0) => `<svg class="stain" width="${size}" height="${size}" viewBox="0 0 200 200" style="left:${x};top:${y};transform:rotate(${rot}deg)" aria-hidden="true">
  <defs><filter id="rough${size}"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="${size}"/><feDisplacementMap in="SourceGraphic" scale="9"/></filter></defs>
  <g filter="url(#rough${size})" fill="none"><circle cx="100" cy="100" r="82" stroke="#b9936b" stroke-opacity=".35" stroke-width="3.5"/><circle cx="100" cy="100" r="79" stroke="#b9936b" stroke-opacity=".18" stroke-width="7"/><path d="M30 120 Q 60 170 120 178" stroke="#b9936b" stroke-opacity=".25" stroke-width="2"/></g></svg>`;

const heroCallouts = (c) => {
  // spec-sheet callouts: labels in two even columns, elbow leaders to points on the bean
  const pts = [
    { x: 0, y: 14, tx: 44, ty: 34, k: 'origin', v: `${c.region}, ${c.origin}` },
    { x: 100, y: 24, tx: 57, ty: 38, k: 'process', v: c.process, r: 1 },
    { x: 0, y: 48, tx: 41, ty: 52, k: 'variety', v: c.variety },
    { x: 100, y: 60, tx: 59, ty: 58, k: 'altitude', v: c.altitude, r: 1 },
    { x: 0, y: 80, tx: 47, ty: 67, k: 'flavour notes', v: c.notes.join(', ') },
  ];
  const lines = pts.map((p, i) => { const ex = p.r ? p.x - 14 : p.x + 14; const ly = p.y + 5.6; return `<polyline class="${p.r ? 'rr' : ''}" style="--i:${i}" points="${p.x} ${ly} ${ex} ${ly} ${p.tx} ${p.ty}"/><circle style="--i:${i}" cx="${p.tx}" cy="${p.ty}" r=".6"/>`; }).join('');
  return `<div class="callouts" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${pts.map((p, i) => `<div class="co${p.r ? ' r' : ''}" style="left:${p.x}%;top:${p.y}%;--i:${i}"><b>${p.k}</b><span data-v="${esc(p.v)}">${esc(p.v)}</span></div>`).join('')}</div>`;
};
// the callouts draw in one by one and their values settle like the splash coordinates
function revealCallouts(root) {
  const box = $('.callouts', root); if (!box || box.classList.contains('on')) return; box.classList.add('on');
  const pool = '0123456789abcdefghijklmnopqrstuvwxyz°';
  $$('.co span', box).forEach((el, i) => { const v = el.dataset.v; let n = 0; const start = 500 + i * 220;
    setTimeout(() => { const iv = setInterval(() => { n += 1; el.textContent = [...v].map((ch, j) => ch === ' ' || ch === ',' || j < n ? ch : pool[Math.random() * pool.length | 0]).join(''); if (n >= v.length) { clearInterval(iv); el.textContent = v; } }, 28); }, start); });
}

// numbered section kicker: keeps one rhythm through every page
const sn = (n, label) => `<p class="kick"><span class="sn">${String(n).padStart(2, '0')}</span>${label}</p>`;
// spec-sheet callouts around the portafilter
const shotCallouts = () => {
  const pts = [
    { x: 97, y: 2, tx: 66, ty: 9, k: 'dose', v: '18 g, harbour row blend', r: 1 },
    { x: 97, y: 24, tx: 62.5, ty: 26, k: 'water', v: '93°, 9 bar', r: 1 },
    { x: 3, y: 42, tx: 59.5, ty: 46, k: 'time', v: '27 to 30 seconds' },
    { x: 97, y: 64, tx: 61.5, ty: 70, k: 'yield', v: '40 g in the cup', r: 1 },
    { x: 3, y: 80, tx: 60.5, ty: 86, k: 'ratio', v: '1 : 2.2' },
  ];
  const lines = pts.map(p => { const ex = p.r ? p.x - 14 : p.x + 14; const ly = p.y + 5.2; return `<polyline points="${p.x} ${ly} ${ex} ${ly} ${p.tx} ${p.ty}"/><circle cx="${p.tx}" cy="${p.ty}" r=".55"/>`; }).join('');
  return `<div class="callouts" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${pts.map(p => `<div class="co${p.r ? ' r' : ''}" style="left:${p.x}%;top:${p.y}%"><b>${p.k}</b>${esc(p.v)}</div>`).join('')}</div>`;
};
const espressoEdgeHTML = () => `<section class="band pour pour-edge"><div class="wrap pourgrid">
    <div class="fade pourcopy"><h2 class="pour-h">dialled in daily</h2></div>
    <div class="pourstage"><canvas class="cv" id="espresso-cv" aria-label="a portafilter pouring two streams of espresso"></canvas></div>
  </div></section>`;
const v60HTML = () => `<section class="band pour pour-v60"><div class="wrap pourgrid">
    <div class="pourstage"><canvas class="cv" id="v60-cv" aria-label="a v60 pour-over, the kettle pouring in slow circles"></canvas></div>
    <div class="fade pourcopy"><h2 class="pour-h">precise by the gram</h2></div>
  </div></section>`;
const espressoHTML = (n, title = 'the pour') => `<section class="band pour"><div class="wrap pourgrid">
    <div class="fade pourcopy">${sn(n, 'es•pres•so')}<h2>${title}</h2>
      <p class="lead" style="margin-top:16px">every coffee we roast ends here. 18 g in, 40 g out, under thirty seconds. we taste the first shots each morning and move the grind until it is sweet.</p>
      <table class="spec" style="margin-top:22px"><tr><th>basket</th><td>18 g, double spout</td></tr><tr><th>dialled in</th><td>every morning, before we open</td></tr></table>
      <a class="btn ghost" href="#p-harbour-row-blend" style="margin-top:22px">our espresso blend</a></div>
    <div class="pourstage"><canvas class="cv" id="espresso-cv" aria-label="a portafilter pouring two streams of espresso"></canvas>${shotCallouts()}</div>
  </div></section>`;
// one route leads to the next, so the site reads front to back
const FLOW = [['home', 'home', 'meet me there°'], ['about', 'about', 'three years at harbour row'], ['shop', 'shop', 'beans and everyday things'], ['roastery', 'roastery', 'the machine behind the bar'], ['menu', 'menu', 'what is on the bar today'], ['visit', 'visit', 'harbour row, manama']];
function nextHTML(h) {
  const i = FLOW.findIndex(f => f[0] === h); if (i < 0) return '';
  const [k, label, line] = FLOW[(i + 1) % FLOW.length];
  return `<a class="nextband" href="#${k}"><span class="mono">next</span><b>${label}</b><em>${line}</em><i aria-hidden="true">→</i></a>`;
}

/* ---------- pages ---------- */
const P = {};

P.home = () => {
  const latest = COFFEES.find(c => c.isNew);
  const origins = COFFEES.filter(c => !c.house);
  app.innerHTML = `
  <section class="wrap"><div class="hero">
    <div class="copy">
      <h1>meet me there°</h1>
      <p class="lead">specialty coffee, roasted and cupped on site at harbour row, manama. take it home, or come by.</p>
      <div class="actions"><a class="btn" href="#shop">shop coffee</a><a class="btn ghost" href="#visit">visit the café</a></div>
      <p style="margin-top:26px;font-size:14.5px" data-open></p>
    </div>
    <div class="stage"><div class="vign"></div><div class="beam"></div><div class="ring"></div><canvas class="cv" id="hero-cv" aria-label="a single roasted coffee bean, turning slowly"></canvas>${heroCallouts(COFFEES[0])}</div>
  </div></section>


  <section class="band"><div class="wrap split">
    <div class="viewer fade"><span class="tag">${esc(latest.short)}</span><canvas class="cv grab" id="latest-cv" aria-label="a bag of ${esc(latest.name)} with its beans, drag to turn"></canvas></div>
    <div class="fade">
      <p class="kick">featured coffee</p>
      <h2>${esc(latest.name)}</h2>
      <p class="lead" style="margin-top:16px">notes of ${esc(latest.notes.join(', '))}.</p>
      <div class="label" style="margin-top:22px"><table class="spec">
        <tr><th>origin</th><td><span class="ocirc" style="background:${latest.originColor}"></span>${esc(latest.region)}, ${esc(latest.origin)}</td></tr>
        <tr><th>process</th><td>${esc(latest.process)}</td></tr><tr><th>altitude</th><td>${esc(latest.altitude)}</td></tr>
        <tr><th>roasted</th><td>${latest.roasted}</td></tr><tr><th>roast degree</th><td>${degreeHTML(latest.degree)}</td></tr></table></div>
      <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:22px"><span class="price" style="font-size:20px">${bhd(latest.price)}</span><span class="muted">/ 250 g</span>
        <button class="btn" data-quick="${latest.id}" style="margin-left:auto">add to bag</button><a class="btn ghost" href="#p-${latest.id}">view coffee</a></div>
    </div></div></section>

  <section class="scrolly" id="roast-scrolly"><div class="wrap sticky">
    <div><p class="kick">roast•ing</p><h2>every degree matters</h2>
      <div class="readout"><div><span>time</span><b id="ro-t">0:00</b></div><div><span>bean temp</span><b id="ro-c">200°</b></div><div><span>colour</span><b id="ro-k">green</b></div></div>
      <div class="phases">
        <div class="phase on"><h3>charge <em>0:00</em></h3><p>green coffee drops into the hot drum. the cool beans pull the probe down to the turning point, around 95°c, before they start to climb.</p></div>
        <div class="phase"><h3>drying <em>to ~150°c</em></h3><p>the water inside the bean evaporates. it stays green and smells grassy, like hay.</p></div>
        <div class="phase"><h3>yellowing + browning <em>150–196°c</em></h3><p>the bean turns yellow, then tan, then brown, and smells of toast and bread as sugars and amino acids react.</p></div>
        <div class="phase"><h3>first crack <em>~196°c</em></h3><p>steam and gas build up and the bean pops open with an audible crack and swells. a light roast can stop here.</p></div>
        <div class="phase"><h3>development + drop <em>~210°c</em></h3><p>the last 15 to 25% of the roast shapes sweetness and body. then the beans drop into the cooling tray. darker roasts carry on to second crack, around 224°c.</p></div>
      </div></div>
    <div class="stagebox"><canvas class="cv" id="bean-roast-cv" aria-label="a coffee bean changing colour as it roasts"></canvas>${curveSVG()}</div>
  </div></section>

  <section class="inkband band"><div class="wrap split">
    <div class="fade"><p class="kick">three roasts</p><h2>light, medium, medium-dark</h2>
      <p class="lead" style="margin-top:16px">the same bean, three places to stop. lighter roasts keep the fruit of the farm. darker ones bring out body and chocolate.</p>
      <a class="btn" href="#shop">shop coffee</a></div>
    <div class="fade heaps">${['ethiopia-guji', 'colombia-huila', 'harbour-row-blend'].map(id => { const c = byId(id); return `<figure><img alt="" data-thumb="heap" data-id="${id}"><figcaption><b>${esc(c.roast)}</b>${esc(c.short)}</figcaption></figure>`; }).join('')}</div>
  </div></section>

`;
  bindQuick(app); hydrateThumbs(app); fadeIn(app); paintOpen(); bindSignup(app);
  const heroEl = $('.hero');
  if (window.__splashDone) setTimeout(() => revealCallouts(app), 300); else addEventListener('splashdone', () => revealCallouts(app), { once: true });
  mount(k => k.heroBeanScene($('#hero-cv'), () => Math.min(1, Math.max(0, -heroEl.getBoundingClientRect().top / (heroEl.offsetHeight * 0.9)))));
  mount(k => k.bagViewer($('#latest-cv'), latest));
  // roast curve scrolly
  const sc = $('#roast-scrolly'); const phases = $$('.phase', sc); const line = $('#curve-line', sc); const dot = $('#curve-dot', sc); const L = line.getTotalLength();
  line.style.strokeDasharray = L; let beanSt = null;
  const colourName = (p) => { const c = curveTemp(p), tm = p * 10.75; return tm < 1.33 || c < 150 ? 'green' : c < 165 ? 'yellow' : c < 185 ? 'tan' : c < 198 ? 'brown' : 'medium'; };
  const onScroll = () => {
    const p = sectionProgress(sc); const tm = p * 10.75; const i = tm < 1.33 ? 0 : tm < 4.7 ? 1 : tm < 8.5 ? 2 : tm < 9.1 ? 3 : 4;
    phases.forEach((ph, j) => ph.classList.toggle('on', j === i));
    line.style.strokeDashoffset = L * (1 - p); const pt = line.getPointAtLength(L * p); dot.setAttribute('cx', pt.x); dot.setAttribute('cy', pt.y);
    const secs = Math.round(p * 645); $('#ro-t').textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    $('#ro-c').textContent = Math.round(curveTemp(p)) + '°'; $('#ro-k').textContent = colourName(p);
    beanSt && beanSt.setProgress(p);
  };
  addEventListener('scroll', onScroll, { passive: true }); cleanups.push(() => removeEventListener('scroll', onScroll)); onScroll();
  mount(k => k.beanScene($('#bean-roast-cv'))).then(st => { beanSt = st; onScroll(); });
};

// bean probe through a 10 min 45 s medium roast: charge ~200°, turning point ~95° at 1:20, yellow ~155° at 5:00 (drying ends ~150° near 4:40),
// first crack ~196° at 8:30, drop ~210° at 10:45 (development 2:15, about 21% of the roast). rate of rise falls all the way.
const CURVE_K = [[0, 200], [1.33, 95], [4, 140], [5, 155], [8.5, 196], [10.75, 210]];
function curveTemp(p) {
  const t = Math.min(10.75, Math.max(0, p * 10.75)); const K = CURVE_K; let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const [x0, y0] = K[i], [x1, y1] = K[i + 1]; const h = x1 - x0, u = (t - x0) / h;
  const sl = (j) => { if (j === 0 || j === K.length - 1) return (K[Math.min(j + 1, K.length - 1)][1] - K[Math.max(j - 1, 0)][1]) / (K[Math.min(j + 1, K.length - 1)][0] - K[Math.max(j - 1, 0)][0]);
    const a = (K[j][1] - K[j - 1][1]) / (K[j][0] - K[j - 1][0]), b = (K[j + 1][1] - K[j][1]) / (K[j + 1][0] - K[j][0]); return a * b <= 0 ? 0 : 2 / (1 / a + 1 / b); };
  const m0 = sl(i) * h, m1 = sl(i + 1) * h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * y0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * y1 + (u3 - u2) * m1;
}
function curveSVG() {
  const W = 600, H = 260, x = (p) => 40 + p * (W - 60), y = (c) => H - 30 - (c - 80) / 155 * (H - 60);
  const pts = Array.from({ length: 81 }, (_, i) => { const p = i / 80; return `${x(p).toFixed(1)},${y(curveTemp(p)).toFixed(1)}`; }).join(' ');
  const mark = (p, label, end) => `<line x1="${x(p)}" x2="${x(p)}" y1="18" y2="${H - 30}" class="cg"/><text x="${x(p) + (end ? -5 : 5)}" y="26"${end ? ' text-anchor="end"' : ''}>${label}</text>`;
  return `<svg class="curve" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    ${[100, 150, 200].map(c => `<line x1="40" x2="${W - 20}" y1="${y(c)}" y2="${y(c)}" class="cg"/><text x="4" y="${y(c) + 4}">${c}°</text>`).join('')}
    ${mark(1.33 / 10.75, 'turning point')}${mark(5 / 10.75, 'yellow')}${mark(8.5 / 10.75, 'first crack', 1)}${mark(0.995, 'drop', 1)}<line x1="40" x2="${W - 20}" y1="${y(224)}" y2="${y(224)}" class="cg" stroke-dasharray="3 4"/><text x="${W - 24}" y="${y(224) + 13}" text-anchor="end">second crack ~224°</text>
    <polyline points="${pts}" class="cbase"/><polyline id="curve-line" points="${pts}" class="cline"/><circle id="curve-dot" r="5" class="cdot"/>
    <text x="40" y="${H - 8}">0:00</text><text x="${W - 50}" y="${H - 8}">10:45</text></svg>`;
}

function mapHTML() {
  return `<div class="map fade" role="img" aria-label="illustrated map of harbour row at bahrain financial harbour">
  <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">
    <defs><pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="7" stroke="#9AA1A6" stroke-width=".7"/></pattern></defs>
    <path d="M0 0 H400 V96 C 330 110 300 70 240 84 C 190 96 170 130 120 128 C 70 126 40 100 0 112 Z" fill="url(#hatch)" opacity=".7"/>
    <g fill="none" stroke="#4A5258" stroke-width="1"><path d="M0 112 C 40 100 70 126 120 128 C 170 130 190 96 240 84 C 300 70 330 110 400 96"/>
      <path d="M-10 222 C 120 192 260 232 410 188"/><path d="M-10 238 C 120 208 260 248 410 204"/>
      <path d="M144 300 C 154 240 164 190 184 140"/><path d="M156 300 C 166 240 176 190 196 140"/>
      <path d="M296 300 C 286 250 276 200 296 150" stroke-dasharray="3 4"/></g>
    <g fill="none" stroke="#4A5258" stroke-width=".8"><rect x="206" y="126" width="22" height="46"/><rect x="236" y="120" width="22" height="52"/><rect x="200" y="172" width="70" height="26"/></g>
    <g stroke="#627050" stroke-width="1" fill="none"><line x1="262" y1="150" x2="262" y2="222"/><line x1="226" y1="186" x2="298" y2="186"/><circle cx="262" cy="186" r="16"/></g>
    <rect x="257" y="181" width="10" height="10" fill="#627050"/>
    <text x="22" y="54" font-family="IBM Plex Mono" font-size="10" fill="#6e767c">arabian gulf</text>
    <text x="198" y="112" font-family="IBM Plex Mono" font-size="9" fill="#6e767c">bahrain financial harbour</text>
    <text x="284" y="212" font-family="Albert Sans" font-size="12.5" fill="#4A5258" font-weight="500">there° · harbour row</text>
    <text x="20" y="282" font-family="IBM Plex Mono" font-size="9" fill="#8b9297">not to scale</text>
  </svg></div>`;
}
function bindSignup(root) { $$('[data-signup]', root).forEach(f => f.onsubmit = e => { e.preventDefault(); f.innerHTML = '<p style="margin:0">thank you. we will write when the next coffee lands. (demo: not sent anywhere yet)</p>'; }); }

/* shop */
const shopState = { type: 'all', brew: 'all', roast: 'all', sort: 'featured' };
P.shop = () => {
  const msel = (grp, label, opts) => `<label class="msel"><span>${label}</span><select data-m="${grp}" aria-label="${label}">${opts.map(([v, l]) => `<option value="${v}"${shopState[grp] === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  const chip = (grp, val, label) => `<label class="opt"><input type="radio" name="${grp}" value="${val}" ${shopState[grp] === val ? 'checked' : ''}><span>${label}</span></label>`;
  app.innerHTML = `<section class="wrap page-head"><p class="kick">sh•op</p><h1>shop</h1><p class="lead">beans roasted at harbour row, and a few things we use every day.</p></section>
  <section class="wrap"><div class="filters">
    <div class="grp" role="radiogroup" aria-label="type"><span>show</span>${chip('type', 'all', 'all')}${chip('type', 'coffee', 'coffee')}${chip('type', 'merch', 'merch')}</div>
    <div class="grp" role="radiogroup" aria-label="brew method"><span>brew</span>${chip('brew', 'all', 'any')}${chip('brew', 'espresso', 'espresso')}${chip('brew', 'filter', 'filter')}${chip('brew', 'cold brew', 'cold brew')}</div>
    <div class="grp" role="radiogroup" aria-label="roast"><span>roast</span>${chip('roast', 'all', 'any')}${chip('roast', 'light', 'light')}${chip('roast', 'medium', 'medium')}${chip('roast', 'dark', 'medium-dark')}</div>
    <div class="grp" style="margin-left:auto"><span>sort</span><select class="input" id="sort" style="min-height:44px;width:auto"><option value="featured">featured</option><option value="low">price, low to high</option><option value="high">price, high to low</option></select></div>
  </div>
  <div class="mfilters">
    ${msel('type', 'show', [['all', 'all'], ['coffee', 'coffee'], ['merch', 'merch']])}
    ${msel('brew', 'brew', [['all', 'any'], ['espresso', 'espresso'], ['filter', 'filter'], ['cold brew', 'cold brew']])}
    ${msel('roast', 'roast', [['all', 'any'], ['light', 'light'], ['medium', 'medium'], ['dark', 'medium-dark']])}
    ${msel('sort', 'sort', [['featured', 'featured'], ['low', 'price, low to high'], ['high', 'price, high to low']])}
  </div><div class="grid" id="shopgrid"></div></section>`;
  $('#sort').value = shopState.sort;
  const draw = () => {
    let items = ALL.filter(p => {
      if (shopState.type === 'coffee' && p.type !== 'coffee') return false;
      if (shopState.type === 'merch' && p.type === 'coffee') return false;
      if (p.type === 'coffee') { if (shopState.brew !== 'all' && !p.brew.includes(shopState.brew)) return false; if (shopState.roast !== 'all' && p.roastKey !== shopState.roast) return false; }
      else if (shopState.brew !== 'all' || shopState.roast !== 'all') return false;
      return true;
    });
    if (shopState.sort === 'low') items.sort((a, b) => a.price - b.price); if (shopState.sort === 'high') items.sort((a, b) => b.price - a.price);
    const g = $('#shopgrid');
    g.innerHTML = items.length ? items.map(cardHTML).join('') : `<div class="empty" style="grid-column:1/-1">nothing matches these filters. <button class="link" id="reset">clear filters</button></div>`;
    $('#reset') && ($('#reset').onclick = () => { Object.assign(shopState, { type: 'all', brew: 'all', roast: 'all' }); P.shop(); });
    bindQuick(g); hydrateThumbs(g); fadeIn(g);
  };
  $$('.filters input').forEach(i => i.onchange = () => { shopState[i.name] = i.value; draw(); });
  $('#sort').onchange = e => { shopState.sort = e.target.value; draw(); };
  // phone dropdowns drive the same state; keep both sets of controls in step
  const sync = () => { $$('.filters input').forEach(i => i.checked = shopState[i.name] === i.value); $('#sort').value = shopState.sort; $$('[data-m]').forEach(m => m.value = shopState[m.dataset.m]); };
  $$('[data-m]').forEach(m => m.onchange = () => { shopState[m.dataset.m] = m.value; sync(); draw(); });
  $$('.filters input').forEach(i => i.addEventListener('change', sync)); $('#sort').addEventListener('change', sync);
  draw();
};

/* product */
function productPage(p) {
  const coffee = p.type === 'coffee';
  const related = (coffee ? COFFEES : ALL).filter(x => x.id !== p.id).slice(0, 4);
  app.innerHTML = `<div class="wrap"><p class="crumbs"><a href="#shop">shop</a> / ${coffee ? 'coffee' : 'merch'} / ${esc(p.name)}</p>
  <section class="pdp">
    <div class="viewer${coffee ? '' : ' flat'}">
      ${coffee ? `<canvas class="cv grab" id="pdp-cv" aria-label="a bag of ${esc(p.name)} with its beans, drag to turn"></canvas>` : posterHTML(p, true)}</div>
    <div class="buy">
      ${coffee ? `<p class="kick">o•ri•gin</p>` : `<p class="kick">merch</p>`}
      <h1>${esc(p.name)}</h1>
      ${coffee ? `<p class="muted" style="margin:0"><span class="ocirc" style="background:${p.originColor}"></span>${esc(p.process)} · ${esc(p.altitude)} · ${esc(p.variety)}</p>
      <ul class="notes">${p.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : `<p class="lead">${esc(p.desc)}</p>`}
      <p style="margin-top:20px;display:flex;align-items:baseline;gap:12px;flex-wrap:wrap"><span class="price" id="pprice" style="font-size:24px">${bhd(p.price)}</span>${coffee ? `<span class="muted mono">roasted ${p.roasted}</span>` : ''}</p>
      ${coffee ? `<div class="buygroup"><span class="lbl">roast degree · ${esc(p.roast)}</span>${degreeHTML(p.degree)}</div>
      <div class="buygroup"><span class="lbl">size</span><div class="opts" role="radiogroup" aria-label="size">
        <label class="opt"><input type="radio" name="size" value="250 g" checked><span>250 g</span></label><label class="opt"><input type="radio" name="size" value="1 kg"><span>1 kg</span></label></div></div>
      <div class="buygroup"><label class="lbl" for="grind">grind</label><select class="input" id="grind"><option>whole bean</option><option>espresso</option><option>filter / pour over</option><option>french press / cold brew</option></select></div>
` : ''}
      <div class="buygroup buyrow" style="display:flex;gap:12px;align-items:center"><div class="qty"><button aria-label="less" id="qm">−</button><output id="qv">1</output><button aria-label="more" id="qp">+</button></div><button class="btn" id="addbtn" style="flex:1">add to bag</button></div>
      <div class="fulfil"><span>○ pickup at harbour row · free · ready in 2 hours</span><span>○ local delivery in manama · ${bhd(DELIVERY)} · next day</span></div>
    </div>
  </section></div>
  ${coffee ? `<section class="band" style="padding-top:30px"><div class="wrap split">
    <div><p class="kick">de•tails</p><h2>the details</h2>
      <table class="spec" style="margin-top:22px"><tr><th>farm</th><td>${esc(p.farm)}</td></tr><tr><th>region</th><td>${esc(p.region)}</td></tr><tr><th>process</th><td>${esc(p.process)}</td></tr><tr><th>variety</th><td>${esc(p.variety)}</td></tr><tr><th>altitude</th><td>${esc(p.altitude)}</td></tr><tr><th>roasted on</th><td>${p.roasted}</td></tr><tr><th>best from</th><td>${p.bestFrom}</td></tr><tr><th>roast degree</th><td>${esc(p.roast)}</td></tr></table></div>
    <div><div class="viewer" style="aspect-ratio:1"><span class="tag">what each roast looks like</span><canvas class="cv" id="bean-cv" aria-label="a coffee bean changing colour by roast"></canvas></div>
      <div class="roastpick" role="group" aria-label="roast colour">${[['green', 'green'], ['light', 'light'], ['medium', 'medium'], ['dark', 'medium-dark']].map(([k, l]) => `<button data-roast="${k}" aria-pressed="${k === p.roastKey}"><i style="background:${{ green: '#8C9A63', light: '#A8743F', medium: '#7A4A2A', dark: '#3E2617' }[k]}"></i>${l}${k === p.roastKey ? ' · this coffee' : ''}</button>`).join('')}</div></div>
  </div></section>
  <section class="band" style="padding-top:0"><div class="wrap"><p class="kick">bre•w</p><h2>how to brew it</h2>
    <div class="tabs" role="tablist">${Object.keys(BREW).map((k, i) => `<button role="tab" aria-selected="${(p.brew[0] || 'filter') === k}" data-tab="${k}">${k}</button>`).join('')}</div>
    <div id="brewpanel"></div></div></section>
  <section class="band" style="padding-top:0"><div class="wrap split"><div class="label fade" style="padding:clamp(28px,4vw,48px)"><p class="kick">from origin to there°</p><h2 style="font-size:clamp(28px,3.4vw,40px)">${esc(p.farm)}</h2><p class="lead" style="margin-top:16px">${esc(p.story)}</p></div>
    <div class="fade" style="position:relative;aspect-ratio:1"><img alt="" data-thumb="heap" data-id="${p.id}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain"></div></div></section>` : ''}
  <section class="band" style="padding-top:${coffee ? 0 : 40}px"><div class="wrap"><h2 style="margin-bottom:26px">you might also like</h2><div class="grid">${related.map(cardHTML).join('')}</div></div></section>`;
  let qty = 1;
  const price = () => coffee && $('input[name=size]:checked').value === '1 kg' ? kgPrice(p.price) : p.price;
  const paint = () => { $('#qv').textContent = qty; $('#pprice').textContent = bhd(price());  };
  $('#qm').onclick = () => { qty = Math.max(1, qty - 1); paint(); }; $('#qp').onclick = () => { qty++; paint(); };
  $$('input[name=size]').forEach(i => i.onchange = paint);
  $('#addbtn').onclick = () => {
    addToCart({ id: p.id, size: coffee ? $('input[name=size]:checked').value : '', grind: coffee ? $('#grind').value : '', qty, price: price() });
  };
  if (coffee) mount(k => k.bagViewer($('#pdp-cv'), p, { zoom: true }));
  if (coffee) {
    mount(k => k.beanScene($('#bean-cv'))).then(st => { if (st) st.setRoast(p.roastKey); $$('[data-roast]').forEach(b => b.onclick = () => { $$('[data-roast]').forEach(x => x.setAttribute('aria-pressed', x === b)); st && st.setRoast(b.dataset.roast); }); });
    const showBrew = (k) => { const b = BREW[k]; $$('[data-tab]').forEach(t => t.setAttribute('aria-selected', t.dataset.tab === k));
      $('#brewpanel').innerHTML = `<div class="split"><div class="label"><h3 style="margin-bottom:14px">${b.title}</h3><table class="spec">${b.recipe.map(([a, v]) => `<tr><th>${a}</th><td>${v}</td></tr>`).join('')}</table><p style="margin-top:18px">${b.text}</p></div>
        ${brewTileHTML(k)}</div>`; hydrateThumbs($('#brewpanel')); };
    $$('[data-tab]').forEach(t => t.onclick = () => showBrew(t.dataset.tab)); showBrew(p.brew[0] || 'filter');
  }
  bindQuick(app); hydrateThumbs(app); fadeIn(app);
}

/* menu: a phone plays the "seen there°" story as you scroll, and messages pop up around it.
   below it, the printed menu: drinks, brunch, desserts */
const TAG = {
  d: ['dairy', '<path d="M6.2 4.6h3.6M6.6 4.6v1.6L5.6 7.8v4h4.8v-4L9.4 6.2V4.6"/>'],
  n: ['nuts', '<path d="M8 4.2c2.2 0 3.3 2 3.3 3.9S9.9 11.8 8 11.8 4.7 10 4.7 8.1 5.8 4.2 8 4.2zM8 5.4v5.2"/>'],
  v: ['vegetarian', '<path d="M4.8 11.2c0-3.8 2.6-6.2 6.4-6.4-.2 3.8-2.6 6.4-6.4 6.4zm0 0 3.6-3.6"/>'],
};
const tagsHTML = (t) => [...(t || '')].map(k => `<svg class="mx-tag" viewBox="0 0 16 16" role="img" aria-label="${TAG[k][0]}"><circle cx="8" cy="8" r="7.2"/>${TAG[k][1]}</svg>`).join('');
const dishHTML = ([n, name, pr, tags, desc, extras]) => `<li class="mx-dish">
  <div class="mx-row"><span class="mono mx-n">${n}</span><span class="mx-name"><span>${name}</span>${tagsHTML(tags)}</span><span class="mx-dots"></span><span class="mono mx-p">${pr}</span></div>
  ${desc ? `<p class="mx-desc">${desc}</p>` : ''}
  ${extras.map(([e, p, t]) => `<div class="mx-row mx-extra"><span class="mx-n"></span><span class="mx-name"><span>${e}</span>${tagsHTML(t)}</span>${p ? `<span class="mx-dots"></span><span class="mono mx-p">${p}</span>` : ''}</div>`).join('')}
</li>`;
// the story: the photos you sent, in the order of a morning at harbour row
const STORY = [['pour-over', 'v60, poured at the bar'], ['latte', 'latte, harbour row blend'], ['avocado-toast', 'avo toast'], ['eggs-benedict', 'eggs benedict'], ['french-toast', 'crème brûlée french toast'], ['cookies', 'crumbs × cream']];
// messages: [shown from slide, side, height %, me?, text]
const CHAT = [[0, 'l', 16, 0, 'meet me there°'], [0, 'r', 30, 1, 'coffee first'], [1, 'l', 48, 0, 'v60 or flat white?'], [1, 'r', 60, 1, 'both. it’s that kind of day'],
  [2, 'l', 20, 0, 'brunch only until 3'], [3, 'r', 38, 1, 'on my way'], [4, 'l', 56, 0, 'the french toast. trust me'], [5, 'r', 72, 1, 'see you there°']];
const icon = {
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="4.5" width="3.6" height="15" rx="1"/><rect x="14.4" y="4.5" width="3.6" height="15" rx="1"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  heart: '<svg viewBox="0 0 24 24" class="st-line"><path d="M12 20s-7.5-4.6-7.5-10.1A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.3C19.5 15.4 12 20 12 20z"/></svg>',
  send: '<svg viewBox="0 0 24 24" class="st-line"><path d="M21 3 3 10.5l7.2 2.6L21 3zm0 0-7.6 18-3.2-7.9"/></svg>',
};
P.menu = () => {
  const ice = '<i class="mk-ice" aria-label="available iced">❄</i>', fav = '<i class="mk-fav" aria-label="house favourite">°</i>';
  app.innerHTML = `<section class="ph-sec" style="--n:${STORY.length}">
    <div class="ph-pin">
      <div class="wrap ph-grid">
        <div class="ph-title">
          <p class="kick">me•nu</p>
          <h1>the menu</h1>
          <p class="lead">coffee from our roastery, brunch from our kitchen. scroll the story, then pick.</p>
          <nav class="mx-index mono" aria-label="menu sections"><a href="#menu" data-jump="mx-drinks"><b>01</b><span>drinks</span></a><a href="#menu" data-jump="mx-brunch"><b>02</b><span>brunch</span></a><a href="#menu" data-jump="mx-desserts"><b>03</b><span>desserts</span></a></nav>
        </div>
        <div class="ph-stage">
          <div class="ph-shadow"></div>
          <div class="phone" aria-label="the seen there° story from there.coffeeroasters on instagram" role="img">
            <div class="ph-side"></div><i class="ph-btn b1"></i><i class="ph-btn b2"></i><i class="ph-btn b3"></i>
            <div class="ph-screen" dir="ltr" data-noi18n>
              ${STORY.map(([img], i) => `<div class="st-slide${i ? '' : ' on'}"><img src="img/menu/${img}.jpg" alt=""></div>`).join('')}
              <div class="st-top">
                <div class="st-bars">${STORY.map(() => '<i><b></b></i>').join('')}</div>
                <div class="st-head"><span class="st-av"><span>°</span></span><span class="st-name">seen there°</span><span class="st-age">30w</span><span class="st-ic">${icon.pause}${icon.more}</span></div>
              </div>
              <div class="st-cap"></div>
              <div class="st-foot"><span class="st-reply">Reply to there.coffeeroasters...</span>${icon.heart}${icon.send}</div>
              <i class="ph-island"></i><i class="ph-gloss"></i>
            </div>
          </div>
          <div class="ph-chat" aria-live="polite">${CHAT.map(([, side, top, me, text]) => `<div class="bub ${side} ${me ? 'me' : 'them'}" style="top:${top}%"><span class="bub-dots"><i></i><i></i><i></i></span><span class="bub-t">${text}</span></div>`).join('')}</div>
        </div>
      </div>
    </div>
  </section>

  <section class="wrap mx-sec" id="mx-drinks">
    <header class="mx-head"><span class="mono">01</span><h2>drinks</h2><p class="mono"><span>sat–wed 07:00–23:00</span> · <span>thu–fri 07:00–00:00</span></p></header>
    <div class="mx-cols">
      ${DRINKS.map(g => `<div class="mx-group fade"><h3>${g.group}</h3><ul>${g.items.map(([n, name, pr, iced, house]) => `<li class="mx-dish"><div class="mx-row"><span class="mono mx-n">${n}</span><span class="mx-name"><span>${name}</span>${house ? fav : ''}${iced ? ice : ''}</span><span class="mx-dots"></span><span class="mono mx-p">${pr}</span></div></li>`).join('')}</ul></div>`).join('')}
      <div class="mx-group fade"><h3>milk</h3><ul>${ADDONS.map(([name, note, pr]) => `<li class="mx-dish"><div class="mx-row"><span class="mono mx-n">+</span><span class="mx-name"><span>${name}</span>${note ? ` <small>${note}</small>` : ''}</span><span class="mx-dots"></span><span class="mono mx-p">${pr}</span></div></li>`).join('')}</ul></div>
    </div>
    <p class="mx-legend mono"><span>${ice} <span>available iced</span></span><span>${fav} <span>house favourite</span></span></p>
  </section>

  <section class="wrap mx-sec" id="mx-brunch">
    <header class="mx-head"><span class="mono">02</span><h2>brunch</h2><p class="mono"><span>served daily · 07:30–15:00</span></p></header>
    <ul class="mx-list">${BRUNCH.map(dishHTML).join('')}</ul>
  </section>

  <section class="wrap mx-sec" id="mx-desserts">
    <header class="mx-head"><span class="mono">03</span><h2>desserts</h2><p class="mono"><span>served all day</span></p></header>
    <ul class="mx-list">${DESSERTS.map(dishHTML).join('')}</ul>
    <p class="mx-legend mono">${Object.keys(TAG).map(k => `<span>${tagsHTML(k)} <span>${TAG[k][0]}</span></span>`).join('')}</p>
    <div class="mx-foot mono"><span><span>harbour row · manama</span><br><span>you’re there°, that’s enough.</span></span><span><span>currency BHD</span><br><span>VAT included</span></span></div>
  </section>`;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  $$('[data-jump]', app).forEach(a => a.onclick = (e) => { e.preventDefault(); $('#' + a.dataset.jump).scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); });

  const sec = $('.ph-sec', app), phone = $('.phone', app), slides = $$('.st-slide', app), bars = $$('.st-bars b', app), bubs = $$('.bub', app), hint = $('.ph-hint span', app);
  const N = STORY.length; let cur = -1, mxv = 0, myv = 0, raf = 0, timers = [];
  const show = (i) => {
    if (i === cur) return; cur = i;
    slides.forEach((s, k) => s.classList.toggle('on', k === i));
    if (hint) hint.textContent = String(i + 1).padStart(2, '0');
    // messages up to this slide; the newest types first, then lands
    CHAT.forEach(([from], k) => {
      const b = bubs[k], want = from <= i && from >= i - 1;
      if (want && !b.classList.contains('on')) { b.classList.add('on', 'typing'); timers.push(setTimeout(() => b.classList.remove('typing'), reduce ? 0 : 650 + (k % 2) * 380)); }
      if (!want) b.classList.remove('on', 'typing');
    });
  };
  const frame = () => {
    raf = 0;
    const r = sec.getBoundingClientRect(); const span = r.height - innerHeight;
    const p = Math.min(0.9999, Math.max(0, -r.top / span));
    const f = p * N, i = Math.floor(f);
    bars.forEach((b, k) => { b.style.transform = `scaleX(${k < i ? 1 : k === i ? f - i : 0})`; });
    show(i);
    const ry = reduce ? -8 : -16 + p * 22 + mxv * 6, rx = reduce ? 4 : 6 - p * 4 - myv * 4;
    phone.style.transform = `rotateY(${ry}deg) rotateX(${rx}deg) rotateZ(${reduce ? 0 : 1.5 - p * 3}deg)`;
    $('.ph-gloss', app).style.transform = `translateX(${(ry + 16) * -4}%)`;
  };
  const onS = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const onM = (e) => { mxv = e.clientX / innerWidth - 0.5; myv = e.clientY / innerHeight - 0.5; onS(); };
  addEventListener('scroll', onS, { passive: true }); addEventListener('resize', onS); addEventListener('mousemove', onM, { passive: true });
  frame();
  cleanups.push(() => { removeEventListener('scroll', onS); removeEventListener('resize', onS); removeEventListener('mousemove', onM); cancelAnimationFrame(raf); timers.forEach(clearTimeout); });
  fadeIn(app);
};

/* roastery */
P.roastery = () => {
  app.innerHTML = `<section class="wrap page-head"><p class="kick">roast•er•y</p><h1>roasted there°</h1><p class="lead">origin is the reason we roast. every coffee starts on a farm, at an altitude, with a process, and we roast to let that place come through, not cover it. quality isn’t a step at the end. it’s every choice along the way, from our roastery to the palm of your hand.</p></section>
  <section class="wrap"><div class="viewer" style="position:relative;aspect-ratio:16/10;overflow:hidden">
    <canvas class="cv grab" id="roastery-cv" aria-label="the there° roaster, drag to rotate"></canvas><div id="hots"></div></div></section>
  <section class="band"><div class="wrap cols3">
    <div class="panel fade"><h3>crafted there°</h3><p>we know every coffee by its farm, its process and the degree we roast it to.</p></div>
    <div class="panel fade"><h3>honest detail</h3><p>real data on every bag: origin, altitude, process, roast date. no hype words.</p></div>
    <div class="panel fade"><h3>cupped before it leaves</h3><p>each batch is cupped and logged before it goes to the bar or into a bag.</p></div>
  </div></section>
  ${espressoEdgeHTML()}
  ${v60HTML()}`;
  fadeIn(app);
  const hots = $('#hots'); let built = false; let openI = -1;
  mount(k => k.roasterScene($('#roastery-cv'), { orbit: true, onProject: (pts) => {
    if (!built) { hots.innerHTML = pts.map((h, i) => `<div class="hot" data-i="${i}"><button aria-label="${h.name}">${i + 1}</button><div class="tip"><b>${h.name}</b>${h.text}</div></div>`).join('');
      $$('.hot button', hots).forEach((b, i) => b.onclick = () => { openI = openI === i ? -1 : i; $$('.hot', hots).forEach((h, j) => h.classList.toggle('open', j === openI)); }); built = true; }
    $$('.hot', hots).forEach((el, i) => { el.style.left = pts[i].x + 'px'; el.style.top = pts[i].y + 'px'; });
  } }));
  mount(k => k.espressoScene($('#espresso-cv'), { edge: true }));
  mount(k => k.v60Scene($('#v60-cv')));
};

/* about */
P.about = () => {
  app.innerHTML = `<section class="wrap page-head"><p class="kick">a•bout</p><h1>three years by the water</h1>
    <p class="lead">there° opened at harbour row in manama three years ago, a roastery and a coffee shop in one calm, white room on the waterfront of the financial harbour. we roast behind the bar, and we serve what we roast.</p></section>
  <section class="band" style="padding-top:20px"><div class="wrap split" style="align-items:center">
    <figure class="ab-photo fade"><div class="ab-frame"><img src="img/storefront.jpg" alt="the there° storefront at harbour row, a barista passing the door"></div><figcaption class="mono"><span>there° · harbour row</span><span>manama</span></figcaption></figure>
    <div class="fade abouts">
      <div><span class="mono">01</span><h3>origin first</h3><p>we buy coffee we can trace: the country, the region, the farm or washing station, and how it was processed. all of it is printed on the bag.</p></div>
      <div><span class="mono">02</span><h3>quality, cup by cup</h3><p>every batch is roasted here and cupped before it reaches the bar or a bag. if it is not right, it does not leave.</p></div>
      <div><span class="mono">03</span><h3>a place to arrive at</h3><p>come for an espresso, stay for a pour over. sit by the water, or take a bag home.</p></div>
      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:8px"><a class="btn" href="#shop">shop coffee</a><a class="btn ghost" href="#visit">visit us</a></div>
    </div></div></section>`;
  // the storefront drifts a little slower than the page
  const ab = $('.ab-frame img', app);
  const onA = () => { const r = ab.parentElement.getBoundingClientRect(); ab.style.transform = `translateY(${(r.top + r.height / 2 - innerHeight / 2) * -0.08}px) scale(1.14)`; };
  addEventListener('scroll', onA, { passive: true }); onA(); cleanups.push(() => removeEventListener('scroll', onA));
  fadeIn(app);
};

/* visit */
P.visit = () => {
  app.innerHTML = `<section class="wrap page-head"><p class="kick">vis•it</p><h1>come by</h1><p class="lead">harbour row, bahrain financial harbour, manama. a calm stop in a busy day.</p></section>
  <section class="wrap split" style="align-items:start">${mapHTML()}
    <div><table class="hours">${HOURS.map(([d, t]) => `<tr><td>${d}</td><td>${t}</td></tr>`).join('')}</table>
      <p style="margin-top:14px" data-open></p>
      <table class="spec" style="margin-top:24px"><tr><th>address</th><td>harbour row, bahrain financial harbour, manama</td></tr>
        <tr><th>parking</th><td>harbour row and bahrain financial harbour car parks, a short walk away</td></tr><tr><th>payment</th><td>cashless: card and apple pay</td></tr></table>
      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:24px"><a class="btn" href="https://www.google.com/maps/search/?api=1&query=there%C2%B0%20coffee%20roasters%20harbour%20row%20manama" target="_blank" rel="noopener">open in google maps</a><a class="btn ghost" href="#menu">see the menu</a></div></div></section>`;
  paintOpen(); fadeIn(app);
};

/* cart */
P.cart = () => {
  const sub = subtotal(); const del = fulfil === 'delivery' ? DELIVERY : 0;
  app.innerHTML = `<section class="wrap page-head" style="padding-bottom:10px"><p class="kick">almost there°</p><h1>your bag${cart.length ? ` (${count()})` : ''}</h1></section>
  <section class="wrap cartpage">
    <div>${cart.length ? `<div id="lines">${cart.map(lineHTML).join('')}</div>` : `<div class="empty">your bag is empty.<br><br><a class="btn" href="#shop">browse the coffee</a></div>`}</div>
    ${cart.length ? `<aside class="summary"><h3>order summary</h3><p class="muted" style="margin:14px 0 8px;font-size:14px">how do you want it?</p>
      <div class="choice"><label><input type="radio" name="ff" value="pickup" ${fulfil === 'pickup' ? 'checked' : ''}><span>pickup<small>harbour row · ready in 2 hours</small></span><span>free</span></label>
        <label><input type="radio" name="ff" value="delivery" ${fulfil === 'delivery' ? 'checked' : ''}><span>local delivery<small>manama area · next day</small></span><span class="price">${bhd(DELIVERY)}</span></label></div>
      <div style="margin-top:14px"><div class="tot"><span>subtotal</span><span class="price">${bhd(sub)}</span></div><div class="tot"><span>${fulfil}</span><span class="price">${del ? bhd(del) : 'free'}</span></div><div class="tot big"><span>total</span><span class="price">${bhd(sub + del)}</span></div></div>
      <a class="btn block" href="#checkout" style="margin-top:14px">check out</a><p class="note" style="margin-top:10px">prices include VAT. cashless.</p></aside>` : ''}
  </section>`;
  if (cart.length) { bindLines($('#lines')); bindQuick(app); hydrateThumbs(app);
    $$('input[name=ff]').forEach(i => i.onchange = () => { fulfil = i.value; P.cart(); }); }
};

/* checkout */
P.checkout = () => {
  if (!cart.length) { location.hash = 'cart'; return; }
  const sub = subtotal(); const del = fulfil === 'delivery' ? DELIVERY : 0;
  app.innerHTML = `<section class="wrap page-head" style="padding-bottom:0"><p class="kick">almost there°</p><h1 style="font-size:clamp(40px,5vw,64px)">checkout</h1>
    <div class="progress"><b>details</b><i></i><span>delivery</span><i></i><span>payment</span></div></section>
  <section class="wrap cartpage"><form id="co" novalidate>
    <p class="muted" style="font-size:14px">express checkout</p><div class="express"><button type="button" class="btn" data-express>apple pay</button><button type="button" class="btn ghost" data-express>google pay</button></div>
    <div class="or">or</div>
    <h3 class="section-t">contact</h3><div class="two"><div class="field"><label for="ce">email</label><input class="input" id="ce" type="email" required autocomplete="email"></div><div class="field"><label for="cp">mobile</label><input class="input" id="cp" type="tel" required autocomplete="tel" placeholder="for pickup and delivery updates"></div></div>
    <h3 class="section-t">how do you want it?</h3><div class="choice">
      <label><input type="radio" name="cf" value="pickup" ${fulfil === 'pickup' ? 'checked' : ''}><span>pickup at harbour row<small>ready in 2 hours · we text you</small></span><span>free</span></label>
      <label><input type="radio" name="cf" value="delivery" ${fulfil === 'delivery' ? 'checked' : ''}><span>local delivery<small>manama area · next day</small></span><span class="price">${bhd(DELIVERY)}</span></label></div>
    <div id="addr" ${fulfil === 'delivery' ? '' : 'hidden'} style="margin-top:16px"><div class="two"><div class="field"><label for="ab">building / flat</label><input class="input" id="ab"></div><div class="field"><label for="ar">road</label><input class="input" id="ar"></div></div>
      <div class="two"><div class="field"><label for="ak">block</label><input class="input" id="ak"></div><div class="field"><label for="aa">area</label><input class="input" id="aa"></div></div></div>
    <h3 class="section-t">payment</h3><div class="label" style="padding:20px">
      <div class="field"><label for="cn">card number</label><input class="input" id="cn" inputmode="numeric" placeholder="4242 4242 4242 4242" required></div>
      <div class="two"><div class="field"><label for="cx">expiry</label><input class="input" id="cx" placeholder="mm / yy" required></div><div class="field"><label for="cc">security code</label><input class="input" id="cc" inputmode="numeric" placeholder="cvc" required></div></div>
      <p class="note" style="margin:0">demo checkout: no card is charged and nothing is stored.</p></div>
    <label style="display:flex;gap:10px;align-items:center;margin:20px 0"><input type="checkbox" style="accent-color:var(--ink);width:18px;height:18px"> email me when a new coffee lands</label>
    <p class="err" id="cerr"></p>
    <button class="btn block" style="min-height:56px;font-size:16.5px">place order · ${bhd(sub + del)}</button>
    <p class="note" style="margin-top:10px">by placing your order you agree to our terms.</p></form>
    <aside class="summary"><h3>order summary (${count()})</h3><div>${cart.map(l => { const p = byId(l.id); return `<div class="line" style="grid-template-columns:64px 1fr auto"><div class="th" style="width:64px;height:64px">${picHTML(p)}</div><div><h4 style="font-size:15px">${esc(p.name)} × ${l.qty}</h4><small>${esc(lineDesc(l))}</small></div><span class="price">${bhd(l.price * l.qty)}</span></div>`; }).join('')}</div>
      <div style="margin-top:12px"><div class="tot"><span>subtotal</span><span class="price">${bhd(sub)}</span></div><div class="tot"><span>${fulfil}</span><span class="price">${del ? bhd(del) : 'free'}</span></div><div class="tot big"><span>total</span><span class="price">${bhd(sub + del)}</span></div></div>
      <p class="note" style="margin-top:10px">every bag shows its roast date.</p></aside></section>`;
  hydrateThumbs(app);
  $$('input[name=cf]').forEach(i => i.onchange = () => { fulfil = i.value; P.checkout(); });
  $$('[data-express]').forEach(b => b.onclick = () => toast('demo: express payment is not connected in this preview'));
  $('#co').onsubmit = e => { e.preventDefault();
    const req = ['#ce', '#cp', '#cn', '#cx', '#cc', ...(fulfil === 'delivery' ? ['#ab', '#ar', '#ak', '#aa'] : [])]; let ok = true;
    req.forEach(s => { const el = $(s); let bad = !el.value.trim(); if (s === '#ce') bad = !/^\S+@\S+\.\S+$/.test(el.value); el.classList.toggle('bad', bad); if (bad) ok = false; });
    if (!ok) { $('#cerr').textContent = 'please check the highlighted fields.'; $('.bad').focus(); return; }
    const order = { n: 'T' + String(Math.floor(Date.now() / 1000) % 100000).padStart(5, '0'), total: sub + del, sub, del, fulfil, email: $('#ce').value, items: cart.map(l => ({ name: byId(l.id).name, qty: l.qty, desc: lineDesc(l), amt: l.price * l.qty })) };
    cart = []; store.set(cart); paintBag(); renderDrawer(); showThanks(order); };
};
function showThanks(o) {
  history.replaceState(null, '', '#thanks');
  const d = new Date(), pad = (n) => String(n).padStart(2, '0');
  const when = `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  app.innerHTML = `<section class="wrap rcpt-wrap">
    <div class="rcpt-copy fade"><p class="kick">order ${esc(o.n)}</p><h1>see you there°</h1>
      <p class="lead" style="margin-top:18px">${o.fulfil === 'pickup' ? 'we will text you when your order is ready at harbour row, usually within two hours.' : 'your order goes out tomorrow. we will text you when it is on the way.'}</p>
      <p class="note">demo order: nothing was charged or sent.</p><a class="btn" href="#home" style="margin-top:20px">back to home</a></div>
    <div class="printer" aria-label="your receipt">
      <div class="pr-body"><span class="pr-slot"></span></div>
      <div class="pr-feed"><div class="receipt" id="receipt">
        <div class="rc-logo"></div>
        <p class="rc-c">harbour row, manama</p>
        <div class="rc-rule"></div>
        <div class="rc-row"><span>order</span><span>${esc(o.n)}</span></div>
        <div class="rc-row"><span>date</span><span data-noi18n>${when}</span></div>
        <div class="rc-row"><span>${o.fulfil === 'pickup' ? 'pickup' : 'delivery'}</span><span>${o.fulfil === 'pickup' ? 'harbour row' : 'manama area'}</span></div>
        <div class="rc-rule"></div>
        ${o.items.map(it => `<div class="rc-item"><div class="rc-row"><span>${it.qty} × ${esc(it.name)}</span><span>${bhd(it.amt)}</span></div><small>${esc(it.desc)}</small></div>`).join('')}
        <div class="rc-rule"></div>
        <div class="rc-row"><span>subtotal</span><span>${bhd(o.sub)}</span></div>
        <div class="rc-row"><span>${o.fulfil}</span><span>${o.del ? bhd(o.del) : 'free'}</span></div>
        <div class="rc-row rc-tot"><span>total</span><span>${bhd(o.total)}</span></div>
        <div class="rc-rule"></div>
        <p class="rc-c rc-thanks">see you there°</p>
        <div class="rc-bars" aria-hidden="true">${Array.from({ length: 46 }, (_, i) => `<i style="width:${1 + ((i * 7 + o.n.charCodeAt(i % o.n.length)) % 3)}px"></i>`).join('')}</div>
        <p class="rc-c rc-small">prices include vat · cashless</p>
      </div></div>
    </div></section>`;
  scrollTo(0, 0); fadeIn(app);
  // the logo is drawn like the rest of the site, then the paper feeds out of the slot in short, even pulls, like a thermal printer
  $('.rc-logo', app).innerHTML = wmSVG();
  const feed = $('.pr-feed', app), rc = $('#receipt', app);
  const H = rc.offsetHeight; const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { feed.style.height = H + 'px'; feed.classList.add('done'); return; }
  let y = 0; const step = () => { if (!document.body.contains(feed)) return; y = Math.min(H, y + 26 + Math.random() * 6); feed.style.height = y + 'px'; if (y < H) setTimeout(step, 70 + Math.random() * 40); else setTimeout(() => feed.classList.add('done'), 350); };
  setTimeout(step, 700);
}

/* ---------- router ---------- */
const NAV = ['shop', 'menu', 'roastery', 'visit'];
function route() {
  // soft cross-fade between pages where the browser supports it
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches && app.childElementCount) { const t = document.startViewTransition(render); [t.ready, t.finished, t.updateCallbackDone].forEach(q => q && q.catch(() => {})); return; }
  render();
}
function render() {
  stages.forEach(s => s.dispose()); stages = []; cleanups.forEach(f => f()); cleanups = [];
  let h = (location.hash || '#home').slice(1);
  if (h === 'subscribe') { history.replaceState(null, '', '#shop'); h = 'shop'; }
  if (h === 'wholesale') { history.replaceState(null, '', '#home'); h = 'home'; }
  $$('nav.main a').forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + h || (h.startsWith('p-') && a.getAttribute('href') === '#shop')));
  if (h.startsWith('p-') && byId(h.slice(2))) { productPage(byId(h.slice(2))); document.title = byId(h.slice(2)).name + ' · there° coffee roasters'; }
  else if (P[h]) { P[h](); document.title = (h === 'home' ? 'there° coffee roasters' : h + ' · there° coffee roasters'); }
  else { P.home(); document.title = 'there° coffee roasters'; h = 'home'; }
  const nx = nextHTML(h); if (nx) app.insertAdjacentHTML('beforeend', nx);
  scrollTo({ top: 0, behavior: 'instant' });
}
addEventListener('hashchange', route);
// phone menu: one tap opens a full-screen list, any link or escape closes it
(() => {
  const btn = $('#menubtn'), lang = $('#mnavlang'), lb = $('#langbtn');
  const set = (o) => { document.body.classList.toggle('menu-open', o); btn.setAttribute('aria-expanded', o); btn.setAttribute('aria-label', o ? 'close menu' : 'open menu'); };
  btn.onclick = () => set(!document.body.classList.contains('menu-open'));
  $$('nav.main a').forEach(a => a.addEventListener('click', () => set(false)));
  addEventListener('hashchange', () => set(false));
  addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
  matchMedia('(min-width:861px)').addEventListener('change', e => e.matches && set(false));
  const syncLang = () => { lang.textContent = lb.textContent; lang.lang = lb.lang || ''; };
  lang.onclick = () => { lb.click(); setTimeout(syncLang, 50); };
  syncLang(); new MutationObserver(syncLang).observe(lb, { childList: true, characterData: true, subtree: true });
})();
addEventListener('scroll', () => $('header.site').classList.toggle('scrolled', scrollY > 8), { passive: true });
initI18n(); paintBag(); renderDrawer(); paintOpen(); setInterval(paintOpen, 60000); bindSignup(document.querySelector('footer'));
route();
