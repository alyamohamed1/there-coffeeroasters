// english / arabic. the pages are written in english; in arabic every text node and label is swapped
// as it appears (a MutationObserver keeps up with re-renders), and the layout turns right to left.
import { AR } from './ar.js';

const KEY = 'there-lang';
let lang = (() => { try { return localStorage.getItem(KEY) === 'ar' ? 'ar' : 'en'; } catch { return 'en'; } })();
export const getLang = () => lang;

const BHD = (n) => `${n} د.ب`;
const RULES = [
  [/^BHD ([\d.,]+)$/, (m) => BHD(m[1])],
  [/^place order · BHD ([\d.,]+)$/, (m) => `أكمل الطلب · ${BHD(m[1])}`],
  [/^next · (\d+) \/ (\d+)$/, (m) => `التالي · ${m[1]} / ${m[2]}`],
  [/^of (\d+)$/, (m) => `من ${m[1]}`],
  [/^fig\. (\d+)$/, (m) => `صورة ${m[1]}`],
  [/^item (\d+)$/, (m) => `قطعة ${m[1]}`],
  [/^roasted (\d\d\.\d\d\.\d{4})$/, (m) => `حُمِّص ${m[1]}`],
  [/^roast degree (\d) of 5$/, (m) => `درجة التحميص ${m[1]} من 5`],
  [/^order summary \((\d+)\)$/, (m) => `ملخص الطلب (${m[1]})`],
  [/^your bag \((\d+)\)$/, (m) => `سلتك (${m[1]})`],
  [/^(.+) × (\d+)$/, (m) => { const t = tr0(m[1]); return t ? `${t} × ${m[2]}` : null; }],
  [/^a bag of (.+) with its beans, drag to turn$/, (m) => `كيس ${tr0(m[1]) || m[1]} مع حبوبه، اسحب لتدويره`],
  [/^([\d,–]+) masl$/, (m) => `${m[1]} م`],
  [/^(\d+(?:\.\d+)?) (g|kg|ml|l|L)$/, (m) => `${m[1]} ${{ g: 'غ', kg: 'كغ', ml: 'مل', l: 'لتر', L: 'لتر' }[m[2]]}`],
  [/^(\d+) h$/, (m) => `${m[1]} ساعة`], [/^(\d+) s$/, (m) => `${m[1]} ث`], [/^([\d–]+) s$/, (m) => `${m[1]} ث`],
  [/^roast degree · (.+)$/, (m) => `درجة التحميص · ${tr0(m[1]) || m[1]}`],
  [/^○ pickup at harbour row · free · ready in 2 hours$/, () => '○ الاستلام من هاربر رو · مجاني · جاهز خلال ساعتين'],
  [/^○ local delivery in manama · BHD ([\d.]+) · next day$/, (m) => `○ توصيل محلي في المنامة · ${BHD(m[1])} · اليوم التالي`],
];

// numbers, times and coordinates stay left to right inside arabic text
const LRI = '\u2066', PDI = '\u2069';
const COORD = /\d+ \d+° N[\s\u00a0]+\d+ \d+° E/g;
const iso = (t) => t.replace(COORD, m => LRI + m + PDI).replace(/(?<![\u2066\d])(\d[\d:.,–]*\d)(?![\d\u2069])/g, (m) => /[–:]/.test(m) || /,\d{3}/.test(m) ? LRI + m + PDI : m);
export function tr(s) { const r = tr0(s); if (r != null) return iso(r); if (s && /\d+ \d+° N/.test(s)) return iso(s); return null; }
function tr0(s) {
  if (!s) return null;
  if (Object.prototype.hasOwnProperty.call(AR, s)) return AR[s];
  for (const [re, f] of RULES) { const m = s.match(re); if (m) { const r = f(m); if (r) return r; } }
  // phrases joined with " · ", " / " or ", ": translate the pieces
  for (const sep of [' · ', ' / ', ', ']) {
    if (s.includes(sep)) { const parts = s.split(sep).map(p => p.trim()); const t = parts.map(p => tr0(p) ?? (/^[\d\s.,:°×+\-–%/]*$/.test(p) || /°\s?[NE]$/.test(p) ? p : null)); if (t.every(x => x !== null)) return t.join(sep === ', ' ? '، ' : sep); }
  }
  // a leading or trailing "/ " breadcrumb
  const bc = s.match(/^\/ (.+)$/); if (bc) { const t = tr0(bc[1]); if (t) return '/ ' + t; }
  return null;
}

const ATTRS = ['aria-label', 'placeholder', 'alt', 'title'];
const origText = new WeakMap(), setText = new WeakMap();
const skip = (el) => !el || el.closest('script,style,#splash .sp-coords,[data-noi18n]');

function doText(n) {
  const p = n.parentElement; if (skip(p)) return;
  const cur = n.nodeValue;
  if (setText.get(n) === cur) return; // our own write
  origText.set(n, cur);
  const t = cur.trim(); if (!t) return;
  const a = tr(t); if (a == null) return;
  const v = cur.replace(t, a); setText.set(n, v); n.nodeValue = v;
}
function doAttrs(el) {
  if (skip(el)) return;
  el.__en ||= {};
  for (const a of ATTRS) {
    const v = el.getAttribute(a); if (!v) continue;
    if (el.__ar && el.__ar[a] === v) continue;
    el.__en[a] = v; const t = tr(v.trim());
    if (t != null) { (el.__ar ||= {})[a] = t; el.setAttribute(a, t); }
  }
}
function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1) return;
  doAttrs(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n; while ((n = w.nextNode())) n.nodeType === 3 ? doText(n) : doAttrs(n);
}
function restore(root = document.body) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n; while ((n = w.nextNode())) {
    if (n.nodeType === 3) { const o = origText.get(n); if (o != null && setText.get(n) === n.nodeValue) n.nodeValue = o; setText.delete(n); }
    else if (n.__en) { for (const a in n.__en) if (n.__ar && n.getAttribute(a) === n.__ar[a]) n.setAttribute(a, n.__en[a]); n.__ar = null; }
  }
}

const mo = new MutationObserver(ms => {
  if (lang !== 'ar') return;
  for (const m of ms) {
    if (m.type === 'characterData') doText(m.target);
    else if (m.type === 'attributes') doAttrs(m.target);
    else m.addedNodes.forEach(walk);
  }
});

function applyDoc() {
  const h = document.documentElement;
  h.lang = lang; h.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = lang === 'ar' ? 'there° محمصة قهوة' : 'there° coffee roasters';
  const b = document.getElementById('langbtn');
  if (b) { b.textContent = lang === 'ar' ? 'english' : 'عربي'; b.setAttribute('lang', lang === 'ar' ? 'en' : 'ar'); b.setAttribute('aria-label', lang === 'ar' ? 'view the site in english' : 'اعرض الموقع بالعربية'); }
}

export function setLang(l) {
  lang = l; try { localStorage.setItem(KEY, l); } catch {}
  if (l === 'ar') walk(document.body); else restore();
  applyDoc();
  dispatchEvent(new Event('langchange'));
}

export function initI18n() {
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  const b = document.getElementById('langbtn');
  if (b) b.onclick = () => setLang(lang === 'ar' ? 'en' : 'ar');
  if (lang === 'ar') walk(document.body);
  applyDoc();
}
