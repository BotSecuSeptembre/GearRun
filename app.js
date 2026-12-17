/* GearRun — journal de bord personnel du traitement par testostérone.
 * 100 % local : toutes les données restent sur l'appareil (localStorage),
 * chiffrées en AES-GCM si un code PIN est défini. Aucun serveur, aucun traçage. */
'use strict';

/* ============================================================
 * 1. Utilitaires
 * ============================================================ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const DAY = 86400000, HOUR = 3600000, LN2 = Math.LN2;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const toInput = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const toDateInput = d => toInput(d).slice(0, 10);
const startOfDay = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const sameDay = (a, b) => startOfDay(a).getTime() === startOfDay(b).getTime();
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const startOfWeek = d => { const x = startOfDay(d); const wd = (x.getDay() + 6) % 7; return addDays(x, -wd); }; // lundi
const num = (v, dec = 1) => {
  if (v == null || !isFinite(v)) return '–';
  return Number(v).toLocaleString('fr-FR', { maximumFractionDigits: dec, minimumFractionDigits: 0 });
};
const fDate = (d, o = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(d).toLocaleDateString('fr-FR', o);
const fTime = d => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const fDateTime = d => `${fDate(d)} · ${fTime(d)}`;
const fDuration = days => {
  if (days < 1) return `${num(days * 24, 0)} h`;
  if (days < 14) return `${num(days, 1)} j`;
  return `${num(days / 7, 1)} sem.`;
};
const fHalf = hours => hours < 48 ? `${num(hours, 1)} h` : `${num(hours / 24, 1)} j`;
const WD = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const WD_ORDER = [1, 2, 3, 4, 5, 6, 0];

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 2200);
}
function download(name, content, type) {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ============================================================
 * 2. Références (valeurs indicatives, modifiables dans l'app)
 * ============================================================ */
// half = demi-vie de libération de l'ester (jours) ; tfrac = part de testostérone pure dans l'ester.
const PRESET_COMPOUNDS = [
  { id: 'enanthate', name: 'Énanthate de testostérone', conc: 250, comps: [{ label: 'Énanthate', share: 1, half: 4.5, tfrac: 0.72 }] },
  { id: 'cypionate', name: 'Cypionate de testostérone', conc: 200, comps: [{ label: 'Cypionate', share: 1, half: 8, tfrac: 0.70 }] },
  { id: 'propionate', name: 'Propionate de testostérone', conc: 100, comps: [{ label: 'Propionate', share: 1, half: 0.8, tfrac: 0.83 }] },
  { id: 'undecanoate', name: 'Undécanoate de testostérone', conc: 250, comps: [{ label: 'Undécanoate', share: 1, half: 21, tfrac: 0.63 }] },
  {
    id: 'sustanon', name: 'Mélange 4 esters (type Sustanon 250)', conc: 250, comps: [
      { label: 'Propionate', share: 0.12, half: 0.8, tfrac: 0.83 },
      { label: 'Phénylpropionate', share: 0.24, half: 2.5, tfrac: 0.66 },
      { label: 'Isocaproate', share: 0.24, half: 4, tfrac: 0.72 },
      { label: 'Décanoate', share: 0.40, half: 7.5, tfrac: 0.62 },
    ]
  },
];
// half/abs en heures. abs = demi-vie d'absorption approximative (oral ≈ 1 h, injection SC ≈ 6 h).
const PRESET_ANCILLARIES = [
  { name: 'GH (somatropine)', cat: 'Hormone de croissance', unit: 'UI', half: 3, abs: 2, dose: 2, quick: [2, 4], gh: true },
  { name: 'Anastrozole', cat: 'Inhibiteur de l\'aromatase', unit: 'mg', half: 46, abs: 1, dose: 0.5 },
  { name: 'Létrozole', cat: 'Inhibiteur de l\'aromatase', unit: 'mg', half: 48, abs: 1, dose: 2.5 },
  { name: 'Exémestane', cat: 'Inhibiteur de l\'aromatase', unit: 'mg', half: 24, abs: 1, dose: 12.5 },
  { name: 'hCG', cat: 'Gonadotrophine', unit: 'UI', half: 33, abs: 6, dose: 500 },
  { name: 'Clomifène', cat: 'SERM', unit: 'mg', half: 120, abs: 2, dose: 25 },
  { name: 'Enclomifène', cat: 'SERM', unit: 'mg', half: 10, abs: 2, dose: 12.5 },
  { name: 'Tamoxifène', cat: 'SERM', unit: 'mg', half: 144, abs: 3, dose: 10 },
  { name: 'Cabergoline', cat: 'Prolactine', unit: 'mg', half: 65, abs: 2, dose: 0.25 },
  { name: 'Finastéride', cat: 'Inhibiteur 5α-réductase', unit: 'mg', half: 6, abs: 1, dose: 1 },
  { name: 'Dutastéride', cat: 'Inhibiteur 5α-réductase', unit: 'mg', half: 840, abs: 2, dose: 0.5 },
  { name: 'Vitamine D3', cat: 'Complément', unit: 'UI', half: 360, abs: 12, dose: 1000 },
];
const SITES = ['Fessier G', 'Fessier D', 'Ventro-glutéal G', 'Ventro-glutéal D', 'Cuisse G', 'Cuisse D', 'Deltoïde G', 'Deltoïde D', 'Abdomen G (SC)', 'Abdomen D (SC)'];
const LAB_FIELDS = [
  { k: 'tt', label: 'Testostérone totale', unit: 'ng/dL' },
  { k: 'ft', label: 'Testostérone libre', unit: 'pg/mL' },
  { k: 'e2', label: 'Estradiol (E2)', unit: 'pg/mL' },
  { k: 'shbg', label: 'SHBG', unit: 'nmol/L' },
  { k: 'hct', label: 'Hématocrite', unit: '%' },
  { k: 'hb', label: 'Hémoglobine', unit: 'g/dL' },
  { k: 'psa', label: 'PSA', unit: 'ng/mL' },
  { k: 'lh', label: 'LH', unit: 'UI/L' },
  { k: 'fsh', label: 'FSH', unit: 'UI/L' },
  { k: 'prl', label: 'Prolactine', unit: 'ng/mL' },
  { k: 'igf1', label: 'IGF-1', unit: 'ng/mL' },
  { k: 'glu', label: 'Glycémie à jeun', unit: 'g/L' },
];
const FEEL_FIELDS = [['energy', 'Énergie'], ['libido', 'Libido'], ['mood', 'Humeur'], ['sleep', 'Sommeil']];
const SIDE_EFFECTS = ['Acné', 'Rétention d\'eau', 'Sensibilité mamelons', 'Irritabilité', 'Douleur au site', 'Maux de tête', 'Sueurs nocturnes', 'Fatigue', 'Chute de cheveux', 'Tension élevée'];

/* ============================================================
 * 3. Stockage local (+ chiffrement optionnel par code PIN)
 * ============================================================ */
const KEY = 'gearrun';
let DB = null;        // données en clair (mémoire)
let CRYPTO = null;    // { key, salt } si PIN actif

function freshDB() {
  return {
    v: 1,
    settings: { theme: 'dark', absHalfDays: 0.4, autoLockMin: 1, palette: 'violet' },
    goals: { sessions: 3, weight: null },
    protocol: { compoundId: 'enanthate', weeklyDose: null, mode: 'weekdays', days: [1, 4], every: 3.5, start: toDateInput(new Date()), time: '08:00', route: 'IM' },
    compounds: structuredClone(PRESET_COMPOUNDS),
    injections: [], ancillaries: [], auxDoses: [], feelings: [], labs: [],
    customEx: [], programs: [], workouts: [], active: null, weighins: [], checkins: [], measures: [],
  };
}

const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function deriveKey(pin, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encryptJSON(obj, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj)));
  return { iv: b64(iv), ct: b64(ct) };
}
async function decryptJSON(pack, key) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(pack.iv) }, key, unb64(pack.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}
function readRaw() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }

let saveQueue = Promise.resolve();
function save() {
  saveQueue = saveQueue.then(async () => {
    if (CRYPTO) {
      const pack = await encryptJSON(DB, CRYPTO.key);
      localStorage.setItem(KEY, JSON.stringify({ enc: 1, salt: b64(CRYPTO.salt), ...pack }));
    } else {
      localStorage.setItem(KEY, JSON.stringify(DB));
    }
  }).catch(e => { console.error(e); toast('Erreur de sauvegarde'); });
  return saveQueue;
}
function migrate(d) {
  const f = freshDB();
  d.settings = { ...f.settings, ...(d.settings || {}) };
  d.protocol = { ...f.protocol, ...(d.protocol || {}) };
  d.goals = { ...f.goals, ...(d.goals || {}) };
  if (d.active === undefined) d.active = null;
  for (const k of ['compounds', 'injections', 'ancillaries', 'auxDoses', 'feelings', 'labs', 'customEx', 'programs', 'workouts', 'weighins', 'checkins', 'measures']) if (!Array.isArray(d[k])) d[k] = f[k];
  if (!d.compounds.length) d.compounds = f.compounds;
  return d;
}

/* ============================================================
 * 4. Modèle pharmacocinétique (estimation)
 *  Fonction de Bateman (1 compartiment, absorption d'ordre 1) :
 *  A(t) = D · ka/(ka−ke) · (e^(−ke·t) − e^(−ka·t))
 *  ke = ln2 / demi-vie de l'ester (phase terminale, « flip-flop » des dépôts huileux)
 *  ka = ln2 / demi-vie de diffusion (montée initiale, réglable)
 * ============================================================ */
function bateman(t, D, ka, ke) {
  if (t <= 0 || !D) return 0;
  if (Math.abs(ka - ke) < 1e-9) return D * ka * t * Math.exp(-ke * t);
  return D * ka / (ka - ke) * (Math.exp(-ke * t) - Math.exp(-ka * t));
}
const getCompound = id => DB.compounds.find(c => c.id === id) || DB.compounds[0];
// mg de testostérone active estimés (temps en ms)
function testoAt(t, doses) {
  const ka = LN2 / Math.max(0.05, DB.settings.absHalfDays);
  let sum = 0;
  for (const d of doses) {
    const dt = (t - d.t) / DAY;
    if (dt <= 0) continue;
    const c = getCompound(d.compoundId);
    for (const p of c.comps) sum += bateman(dt, d.dose * p.share * p.tfrac, ka, LN2 / p.half);
  }
  return sum;
}
function auxAt(t, aux, doses) {
  const ka = LN2 / Math.max(0.05, aux.abs || 1), ke = LN2 / aux.half;
  let s = 0;
  for (const d of doses) { const dt = (t - d.t) / HOUR; if (dt > 0) s += bateman(dt, d.dose, ka, ke); }
  return s;
}
const maxHalfDays = c => Math.max(...c.comps.map(p => p.half));

/* ============================================================
 * 5. Protocole / planning
 * ============================================================ */
const P = () => DB.protocol;
function injPerWeek(p = P()) { return p.mode === 'weekdays' ? p.days.length : 7 / Math.max(0.25, +p.every || 7); }
function dosePerInj(p = P()) { const n = injPerWeek(p); return p.weeklyDose && n ? p.weeklyDose / n : 0; }
function protocolReady() { const p = P(); return p.weeklyDose > 0 && injPerWeek(p) > 0; }
function plannedBetween(from, to, p = P()) {
  if (!protocolReady()) return [];
  const [hh, mm] = (p.time || '08:00').split(':').map(Number);
  const out = [], dose = dosePerInj(p);
  if (p.mode === 'weekdays') {
    for (let d = startOfDay(from); d <= to; d = addDays(d, 1)) {
      if (!p.days.includes(d.getDay())) continue;
      const t = new Date(d); t.setHours(hh, mm, 0, 0);
      if (t >= from && t <= to && t >= new Date(p.start + 'T00:00')) out.push({ t: t.getTime(), dose, compoundId: p.compoundId });
    }
  } else {
    const s = new Date(p.start + 'T00:00'); s.setHours(hh, mm, 0, 0);
    const step = Math.max(0.25, +p.every) * DAY;
    let k = Math.max(0, Math.ceil((from - s) / step));
    for (let t = s.getTime() + k * step; t <= to; t += step) out.push({ t, dose, compoundId: p.compoundId });
  }
  return out;
}
const loggedInj = () => DB.injections.map(i => ({ t: new Date(i.date).getTime(), dose: +i.dose, compoundId: i.compoundId, raw: i })).sort((a, b) => a.t - b.t);
function nextPlanned() {
  const now = Date.now(), logged = loggedInj();
  return plannedBetween(new Date(now - DAY), new Date(now + 60 * DAY))
    .find(p => p.t > now - 12 * HOUR && !logged.some(l => sameDay(l.t, p.t)));
}
// Simule le protocole jusqu'à l'équilibre : pic, creux, moyenne, fluctuation.
function steadyState(p = P()) {
  if (!protocolReady()) return null;
  const c = getCompound(p.compoundId);
  const span = Math.min(400, Math.max(42, maxHalfDays(c) * 7 + 14));
  const start = new Date(2000, 0, 3); // un lundi fixe
  const fake = { ...p, start: '2000-01-03' };
  const doses = plannedBetween(start, new Date(start.getTime() + span * DAY), fake);
  const from = start.getTime() + (span - 14) * DAY, to = start.getTime() + span * DAY;
  let mn = Infinity, mx = 0, sum = 0, n = 0;
  for (let t = from; t <= to; t += HOUR) { const v = testoAt(t, doses); mn = Math.min(mn, v); mx = Math.max(mx, v); sum += v; n++; }
  const avg = sum / n;
  const half = c.comps.reduce((s, q) => s + q.half * q.share, 0);
  return { min: mn, max: mx, avg, fluct: avg ? (mx - mn) / avg : 0, toSteady: half * 4.3, half };
}

/* ============================================================
 * 6. Graphique SVG (ligne + aire, réticule tactile, sans dépendance)
 * ============================================================ */
function niceStep(v) {
  if (!(v > 0)) return 1;
  const e = Math.pow(10, Math.floor(Math.log10(v))), f = v / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
}
// Axe Y : 0 → max (par défaut) ou bornes ajustées aux données (opts.auto)
function yScale(values, auto) {
  const vals = values.filter(v => isFinite(v));
  const mx = Math.max(...vals, 0);
  if (auto && vals.length) {
    const mn = Math.min(...vals);
    const padv = Math.max((mx - mn) * 0.15, Math.abs(mx) * 0.01, 0.2);
    const step = niceStep((mx - mn + 2 * padv) / 4);
    let lo = Math.floor((mn - padv) / step) * step;
    if (mn >= 0 && lo < 0) lo = 0;
    const hi = Math.max(lo + step, Math.ceil((mx + padv) / step) * step);
    return { lo, hi, step };
  }
  const step = niceStep((mx || 1) * 1.08 / 4);
  return { lo: 0, hi: Math.max(step, Math.ceil(mx * 1.08 / step) * step), step };
}
const tickDec = step => step < 1 ? (step * 10 % 1 ? 2 : 1) : step % 1 ? 1 : 0;
// Graduations temporelles lisibles (jours, semaines ou mois selon l'étendue)
function timeTicks(xMin, xMax, maxTicks) {
  const spanD = (xMax - xMin) / DAY, out = [];
  const dayOpts = [1, 2, 7, 14];
  const stepD = dayOpts.find(s => spanD / s <= maxTicks);
  if (stepD) {
    let tx = stepD >= 7 ? startOfWeek(xMin) : startOfDay(xMin);
    for (; tx.getTime() <= xMax; tx = addDays(tx, stepD)) if (tx.getTime() >= xMin) out.push(tx.getTime());
    return { ticks: out, fmt: t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: stepD >= 7 ? 'short' : undefined }) };
  }
  const stepM = [1, 2, 3, 6, 12, 24].find(m => spanD / (30.4 * m) <= maxTicks) || 24;
  let d = new Date(xMin); d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  while (d.getMonth() % stepM) d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  for (; d.getTime() <= xMax; d = new Date(d.getFullYear(), d.getMonth() + stepM, 1)) out.push(d.getTime());
  return { ticks: out, fmt: t => new Date(t).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' }) };
}
function positionTip(tip, svgEl, xPx, W) {
  const r = svgEl.getBoundingClientRect();
  tip.hidden = false;
  const left = xPx / W * r.width, tw = tip.offsetWidth;
  tip.style.left = Math.min(r.width - tw, Math.max(0, left - tw / 2)) + 'px';
  tip.style.top = '-6px';
}

/** Courbe(s). opts: { series:[{name,color,fill?,pts:[[t,v]],dash?,dots?}], xMin, xMax, unit, height,
 *  markers:[{t,color}], now, auto (axe Y ajusté), fmtTip(t) } */
function drawChart(host, opts) {
  const W = Math.max(280, host.clientWidth || 340), H = opts.height || 220;
  const L = 42, R = 12, T = 20, B = 26;
  const iw = W - L - R, ih = H - T - B;
  if (!(opts.xMax > opts.xMin)) { opts.xMin -= 3 * DAY; opts.xMax += 3 * DAY; }
  const { lo, hi, step } = yScale(opts.series.flatMap(s => s.pts.map(p => p[1])), opts.auto);
  const x = t => L + (t - opts.xMin) / (opts.xMax - opts.xMin) * iw;
  const y = v => T + ih - (v - lo) / (hi - lo) * ih;
  const dec = tickDec(step);
  const tt = timeTicks(opts.xMin, opts.xMax, Math.max(3, Math.floor(iw / 62)));

  const path = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('');
  let svg = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(opts.aria || 'Graphique')}"><g class="axis">`;
  for (let v = lo; v <= hi + step / 1000; v += step) svg += `<line class="gridline" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end">${num(v, dec)}</text>`;
  for (const t of tt.ticks) svg += `<text x="${x(t)}" y="${H - 8}" text-anchor="middle">${tt.fmt(t)}</text>`;
  svg += `<text x="${L - 6}" y="9" text-anchor="end" style="font-size:9.5px">${esc(opts.unit || '')}</text></g>`;
  for (const s of opts.series) {
    if (s.pts.length >= 2) {
      if (s.fill) svg += `<path d="${path(s.pts)}L${x(s.pts.at(-1)[0])},${y(lo)}L${x(s.pts[0][0])},${y(lo)}Z" fill="${s.fill}"/>`;
      svg += `<path d="${path(s.pts)}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" ${s.dash ? 'stroke-dasharray="5 4"' : ''}/>`;
    }
    if (s.dots || s.pts.length === 1) for (const p of s.pts) svg += `<circle cx="${x(p[0])}" cy="${y(p[1])}" r="4" fill="${s.color}" stroke="var(--surface-1)" stroke-width="2"/>`;
  }
  for (const m of opts.markers || []) {
    if (m.t < opts.xMin || m.t > opts.xMax) continue;
    svg += `<path d="M${x(m.t)},${y(lo)} l-4,7 h8z" fill="${m.color || 'var(--series-2)'}" stroke="var(--surface-1)" stroke-width="1"/>`;
  }
  if (opts.now && opts.now > opts.xMin && opts.now < opts.xMax) svg += `<line class="now-line" x1="${x(opts.now)}" x2="${x(opts.now)}" y1="${T}" y2="${T + ih}"/>`;
  svg += `<g class="hover" visibility="hidden"><line class="cross" y1="${T}" y2="${T + ih}"/>${opts.series.map(s => `<circle r="5" fill="${s.color}" stroke="var(--surface-1)" stroke-width="2"/>`).join('')}</g>`;
  svg += `<rect x="${L}" y="0" width="${iw}" height="${H}" fill="transparent" class="hit"/></svg>`;
  host.classList.add('chart');
  host.innerHTML = svg + `<div class="tooltip" hidden></div>`;

  const hover = $('.hover', host), tip = $('.tooltip', host), hit = $('.hit', host), svgEl = $('svg', host);
  const span = opts.xMax - opts.xMin;
  const show = ev => {
    const r = svgEl.getBoundingClientRect();
    const px = (ev.clientX - r.left) * (W / r.width);
    let t = opts.xMin + Math.min(1, Math.max(0, (px - L) / iw)) * span;
    let rows = '', any = false, snap = null;
    opts.series.forEach((s, i) => {
      const c = hover.querySelectorAll('circle')[i];
      const p = nearest(s.pts, t);
      const tol = s.dots ? span / 8 : span / 50;
      if (!p || Math.abs(p[0] - t) > tol) { c.setAttribute('visibility', 'hidden'); return; }
      any = true; c.setAttribute('visibility', 'visible');
      if (s.dots && snap == null) snap = p[0];
      c.setAttribute('cx', x(p[0])); c.setAttribute('cy', y(p[1]));
      rows += `<div><span class="dot" style="background:${s.color};width:8px;height:8px"></span> ${esc(s.name)} : <b>${num(p[1], Math.abs(p[1]) < 10 ? 2 : 1)}</b> ${esc(opts.unit || '')}</div>`;
    });
    if (!any) return hide();
    if (snap != null) t = snap;
    $('line', hover).setAttribute('x1', x(t)); $('line', hover).setAttribute('x2', x(t));
    hover.setAttribute('visibility', 'visible');
    tip.innerHTML = `<div class="muted">${opts.fmtTip ? opts.fmtTip(t) : fDateTime(t)}</div>${rows}`;
    positionTip(tip, svgEl, x(t), W);
  };
  const hide = () => { hover.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  hit.addEventListener('pointermove', show);
  hit.addEventListener('pointerdown', show);
  hit.addEventListener('pointerleave', hide);
}

/** Barres (empilées si plusieurs clés). opts: { buckets:[{label,tip}], keys:[{name,color}], data:[[v,…]], unit, height, dec } */
function drawBars(host, opts) {
  const W = Math.max(280, host.clientWidth || 340), H = opts.height || 220;
  const L = 42, R = 12, T = 20, B = 26;
  const iw = W - L - R, ih = H - T - B, n = opts.buckets.length || 1;
  const totals = opts.data.map(r => r.reduce((s, v) => s + (v || 0), 0));
  const { lo, hi, step } = yScale(totals, false);
  const y = v => T + ih - (v - lo) / (hi - lo) * ih;
  const slot = iw / n, bw = Math.max(3, Math.min(34, slot * 0.66));
  const every = Math.ceil(n / Math.max(3, Math.floor(iw / 58)));
  let svg = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(opts.aria || 'Histogramme')}"><g class="axis">`;
  for (let v = lo; v <= hi + step / 1000; v += step) svg += `<line class="gridline" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end">${num(v, tickDec(step))}</text>`;
  opts.buckets.forEach((b, i) => { if ((n - 1 - i) % every === 0) svg += `<text x="${L + slot * (i + .5)}" y="${H - 8}" text-anchor="middle">${esc(b.label)}</text>`; });
  svg += `<text x="${L - 6}" y="9" text-anchor="end" style="font-size:9.5px">${esc(opts.unit || '')}</text></g>`;
  opts.data.forEach((row, i) => {
    let acc = 0;
    const cx = L + slot * (i + .5) - bw / 2;
    const segs = row.map((v, k) => [v, k]).filter(([v]) => v > 0);
    segs.forEach(([v, k], j) => {
      const y1 = y(acc + v), y0 = y(acc); acc += v;
      const h = Math.max(1, y0 - y1 - (j > 0 ? 2 : 0));
      const top = j === segs.length - 1;
      svg += `<rect x="${cx.toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${top ? Math.min(4, bw / 2) : 0}" fill="${opts.keys[k].color}"/>`;
    });
  });
  opts.buckets.forEach((b, i) => { svg += `<rect class="hitbar" data-i="${i}" x="${L + slot * i}" y="0" width="${slot}" height="${H}" fill="transparent"/>`; });
  svg += '</svg>';
  host.classList.add('chart');
  host.innerHTML = svg + `<div class="tooltip" hidden></div>`;
  const tip = $('.tooltip', host), svgEl = $('svg', host);
  const show = i => {
    const row = opts.data[i], b = opts.buckets[i];
    const lines = opts.keys.map((k, j) => row[j] ? `<div><span class="dot" style="background:${k.color};width:8px;height:8px"></span> ${esc(k.name)} : <b>${num(row[j], opts.dec ?? 1)}</b></div>` : '').join('');
    tip.innerHTML = `<div class="muted">${esc(b.tip || b.label)}</div>${opts.keys.length > 1 ? `<div>Total : <b>${num(totals[i], opts.dec ?? 1)}</b> ${esc(opts.unit || '')}</div>` : ''}${lines || '<div>Aucune donnée</div>'}`;
    positionTip(tip, svgEl, L + slot * (i + .5), W);
  };
  $$('.hitbar', host).forEach(r => { r.addEventListener('pointerdown', () => show(+r.dataset.i)); r.addEventListener('pointermove', () => show(+r.dataset.i)); });
  svgEl.addEventListener('pointerleave', () => (tip.hidden = true));
}
function nearest(pts, t) {
  let lo = 0, hi = pts.length - 1;
  if (hi < 0) return null;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m][0] < t) lo = m; else hi = m; }
  return Math.abs(pts[lo][0] - t) < Math.abs(pts[hi][0] - t) ? pts[lo] : pts[hi];
}
function sample(from, to, fn, n = 400) {
  const out = [], step = (to - from) / n;
  for (let i = 0; i <= n; i++) { const t = from + i * step; out.push([t, fn(t)]); }
  return out;
}

/* ============================================================
 * 7. Navigation & vues
 * ============================================================ */
let TAB = 'home';
const UI = { curveRange: 30, curveMode: 'journal', journalFilter: 'all', trtSeg: 'curve' };
const TITLES = { home: 'Accueil', train: 'Séance', trt: 'Traitement', track: 'Suivi', settings: 'Profil' };

function go(tab) {
  TAB = tab;
  $$('#tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  $('#page-title').textContent = TITLES[tab];
  render();
  window.scrollTo(0, 0);
}
function render() {
  document.body.classList.toggle('in-workout', TAB === 'train' && !!(DB?.active && UI.workoutOpen));
  const v = $('#view');
  v.innerHTML = VIEWS[TAB]();
  (AFTER[TAB] || (() => {}))(v);
}

const VIEWS = {};
const AFTER = {};

/* ---------- Traitement : Courbe · Auxiliaires · Journal ---------- */
VIEWS.trt = () => {
  const segs = [['curve', 'Courbe'], ['aux', 'Auxiliaires'], ['journal', 'Journal']];
  return `<div class="seg" id="trt-seg" style="margin-bottom:4px">${segs.map(([k, l]) => `<button data-s="${k}" class="${UI.trtSeg === k ? 'on' : ''}">${l}</button>`).join('')}</div>` + VIEWS[UI.trtSeg]();
};
AFTER.trt = v => {
  $$('#trt-seg button', v).forEach(b => b.onclick = () => { UI.trtSeg = b.dataset.s; render(); window.scrollTo(0, 0); });
  (AFTER[UI.trtSeg] || (() => {}))(v);
};

/* ---------- Accueil ---------- */
VIEWS.home = () => {
  const p = P(), c = getCompound(p.compoundId), now = Date.now();
  const doses = loggedInj();
  const level = testoAt(now, doses);
  const ss = steadyState();
  const nxt = nextPlanned();
  const last = doses.filter(d => d.t <= now).at(-1);
  let h = '';
  if (!protocolReady()) {
    h += `<div class="card"><h2>Bienvenue</h2><p>Commence par saisir le protocole prescrit par ton médecin : produit, dose hebdomadaire et jours d'injection. Tout reste <b>uniquement sur ce téléphone</b>.</p>
      <button class="btn primary block" data-act="protocol">Configurer mon protocole</button></div>`;
  }
  h += `<div class="card"><h2>Niveau estimé maintenant</h2>
    <div class="hero"><span class="big num">${num(level, 0)}</span><span class="unit">mg actifs estimés</span></div>
    ${ss ? `<div class="bar" style="margin:10px 0 4px"><i style="width:${Math.min(100, level / ss.max * 100).toFixed(0)}%"></i></div>
    <div class="small muted">${num(level / ss.avg * 100, 0)} % de la moyenne d'équilibre (${num(ss.avg, 0)} mg)</div>` : ''}
    <div id="mini-chart" style="margin-top:14px"></div>
    <div class="row between small muted" style="margin-top:6px">
      <span>${last ? 'Dernière injection : ' + fDateTime(last.t) : 'Aucune injection notée'}</span>
      <a href="#" data-go="trt:curve" style="color:var(--accent)">Détails →</a>
    </div></div>`;

  if (protocolReady()) {
    h += `<div class="card"><div class="row between"><h2 style="margin:0">Cette semaine</h2><span class="badge">${esc(c.name.split(' (')[0])}</span></div>
      <div style="margin-top:12px">${weekStrip()}</div>
      <div class="legend-inline"><span><i class="pill done">✓</i>Faite</span><span><i class="pill planned"></i>Prévue</span><span><i class="pill missed">!</i>Manquée</span><span><i class="pill extra">+</i>Hors plan</span></div></div>`;

    h += `<div class="card"><h2>Protocole</h2><div class="stats">
      <div class="stat"><div class="label">Par semaine</div><div class="value">${num(p.weeklyDose)} <small>mg</small></div></div>
      <div class="stat"><div class="label">Par jour</div><div class="value">${num(p.weeklyDose / 7, 1)} <small>mg</small></div></div>
      <div class="stat"><div class="label">Par injection</div><div class="value">${num(dosePerInj(), 1)} <small>mg</small></div></div>
      <div class="stat"><div class="label">Volume / inj.</div><div class="value">${num(dosePerInj() / c.conc, 2)} <small>mL</small></div></div>
      <div class="stat"><div class="label">Inj. / semaine</div><div class="value">${num(injPerWeek(), 1)}</div></div>
      <div class="stat"><div class="label">Demi-vie ester</div><div class="value">${num(ss.half, 1)} <small>j</small></div></div>
    </div>
    <div class="stats" style="margin-top:8px">
      <div class="stat"><div class="label">Pic (équil.)</div><div class="value">${num(ss.max, 0)} <small>mg</small></div></div>
      <div class="stat"><div class="label">Creux (équil.)</div><div class="value">${num(ss.min, 0)} <small>mg</small></div></div>
      <div class="stat"><div class="label">Fluctuation</div><div class="value">${num(ss.fluct * 100, 0)} <small>%</small></div></div>
    </div>
    <p class="small muted" style="margin:10px 0 0">Équilibre atteint en ≈ ${fDuration(ss.toSteady)} (≈ 4 à 5 demi-vies). Valeurs estimées par modèle, pas des taux sanguins.</p>
    <button class="btn block" style="margin-top:12px" data-act="protocol">Modifier le protocole</button></div>`;

    if (nxt) {
      const site = suggestSite();
      h += `<div class="card"><h2>Prochaine injection</h2><div class="row between">
        <div><div style="font-size:19px;font-weight:650">${fDate(nxt.t, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        <div class="muted small">${fTime(nxt.t)} · ${num(nxt.dose, 1)} mg (${num(nxt.dose / c.conc, 2)} mL) · site suggéré : ${esc(site)}</div></div></div>
        <button class="btn primary block" style="margin-top:12px" data-act="inj-now" data-t="${nxt.t}">Noter cette injection</button></div>`;
    }
  }

  const auxActive = DB.ancillaries.filter(a => DB.auxDoses.some(d => d.auxId === a.id && now - new Date(d.date) < a.half * 5 * HOUR));
  if (auxActive.length) {
    h += `<div class="card"><h2>Auxiliaires actifs</h2><ul class="list">${auxActive.map(a => {
      const ds = auxDosesOf(a.id); const v = auxAt(now, a, ds);
      return `<li class="item" data-go="trt:aux"><span class="dot" style="background:${auxColor(a)};margin-top:6px"></span><div class="grow"><div class="title">${esc(a.name)}</div><div class="sub">t½ ${fHalf(a.half)}</div></div><div class="right"><b class="num" style="color:var(--text-primary)">${num(v, v < 10 ? 2 : 0)}</b> ${esc(a.unit)}<br>estimé</div></li>`;
    }).join('')}</ul></div>`;
  }

  const lastFeel = [...DB.feelings].sort((a, b) => new Date(b.date) - new Date(a.date))[0];
  const lastLab = [...DB.labs].sort((a, b) => new Date(b.date) - new Date(a.date))[0];
  h += trainHomeCard();
  h += `<div class="card"><h2>Suivi médical</h2><div class="stats two">
    <div class="stat"><div class="label">Dernier ressenti</div><div class="value" style="font-size:15px">${lastFeel ? fDate(lastFeel.date) : '–'}</div></div>
    <div class="stat"><div class="label">Dernier bilan sanguin</div><div class="value" style="font-size:15px">${lastLab ? fDate(lastLab.date, { day: 'numeric', month: 'short', year: 'numeric' }) : '–'}</div></div>
  </div>
  <div class="btn-row"><button class="btn sm" data-act="feel">+ Ressenti</button><button class="btn sm" data-act="lab">+ Bilan</button><button class="btn sm" data-act="report">Rapport médecin</button></div></div>`;
  h += `<p class="small muted" style="text-align:center;padding:0 12px">Journal personnel. Les courbes sont des estimations mathématiques et ne remplacent ni les prises de sang ni l'avis de ton médecin.</p>`;
  return h;
};
AFTER.home = v => {
  const host = $('#mini-chart', v); if (!host) return;
  const now = Date.now(), from = now - 14 * DAY, to = now + 7 * DAY;
  curveChart(host, from, to, 150);
};
function weekStrip() {
  const ws = startOfWeek(new Date()), we = addDays(ws, 7);
  const planned = plannedBetween(ws, new Date(we - 1));
  const logged = loggedInj().filter(l => l.t >= ws && l.t < we);
  let h = '<div class="week">';
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i), isToday = sameDay(d, new Date()), past = addDays(d, 1) <= new Date();
    const pl = planned.filter(p => sameDay(p.t, d)), lg = logged.filter(l => sameDay(l.t, d));
    let pill = '', dose = '';
    if (lg.length) { pill = pl.length ? '<i class="pill done">✓</i>' : '<i class="pill extra">+</i>'; dose = num(lg.reduce((s, l) => s + l.dose, 0), 1) + ' mg'; }
    else if (pl.length) { pill = past ? '<i class="pill missed">!</i>' : '<i class="pill planned"></i>'; dose = num(pl.reduce((s, p) => s + p.dose, 0), 1) + ' mg'; }
    h += `<button class="day ${isToday ? 'today' : ''}" data-act="day" data-d="${d.getTime()}" aria-label="${fDate(d, { weekday: 'long', day: 'numeric' })}">
      <span class="dname">${WD[d.getDay()]}</span><span class="dnum">${d.getDate()}</span>${pill}<span class="dose ${pl.length && !lg.length ? 'muted' : ''}">${dose}</span></button>`;
  }
  return h + '</div>';
}

/* ---------- Courbe ---------- */
function curveChart(host, from, to, height, mode = 'journal') {
  const now = Date.now();
  let series, markers = [];
  if (mode === 'sim') {
    const doses = plannedBetween(new Date(from), new Date(to), { ...P(), start: toDateInput(new Date(from)) });
    series = [{ name: 'Simulation', color: 'var(--series-1)', fill: 'var(--series-1-fill)', pts: sample(from, to, t => testoAt(t, doses)) }];
    markers = doses.map(d => ({ t: d.t }));
  } else {
    const logged = loggedInj();
    const logT = logged.map(l => l.t);
    const futurePlan = plannedBetween(new Date(now), new Date(to)).filter(p => !logT.some(t => sameDay(t, p.t)));
    const all = [...logged, ...futurePlan];
    const pastEnd = Math.min(now, to);
    series = [];
    if (pastEnd > from) series.push({ name: 'Estimé', color: 'var(--series-1)', fill: 'var(--series-1-fill)', pts: sample(from, pastEnd, t => testoAt(t, logged), 300) });
    if (to > now) series.push({ name: 'Projection', color: 'var(--series-1)', dash: true, pts: sample(Math.max(from, now), to, t => testoAt(t, all), 150) });
    markers = logged.map(l => ({ t: l.t })).concat(futurePlan.map(p => ({ t: p.t, color: 'var(--text-secondary)' })));
  }
  drawChart(host, { series, xMin: from, xMax: to, now: mode === 'sim' ? null : now, unit: 'mg', height, markers, aria: 'Courbe estimée de testostérone active' });
}
VIEWS.curve = () => {
  const ss = steadyState();
  const ranges = [[14, '2 sem.'], [30, '1 mois'], [60, '2 mois'], [90, '3 mois']];
  return `<div class="card">
    <div class="seg" id="mode-seg"><button data-m="journal" class="${UI.curveMode === 'journal' ? 'on' : ''}">Mon journal</button><button data-m="sim" class="${UI.curveMode === 'sim' ? 'on' : ''}">Simulation protocole</button></div>
    <div class="chips" id="range-chips" style="margin:12px 0 6px">${ranges.map(([d, l]) => `<button class="chip ${UI.curveRange === d ? 'on' : ''}" data-r="${d}">${l}</button>`).join('')}</div>
    <div id="big-chart" style="margin-top:14px"></div>
    <div class="chart-legend">${UI.curveMode === 'journal'
      ? `<span><i style="border-color:var(--series-1)"></i>Estimé (injections notées)</span><span><i class="dash" style="border-color:var(--series-1)"></i>Projection (plan)</span><span><b style="color:var(--series-2)">▲</b>Injection faite</span><span><b style="color:var(--text-secondary)">▲</b>Prévue</span>`
      : `<span><i style="border-color:var(--series-1)"></i>Protocole simulé dès le jour 1</span><span><b style="color:var(--series-2)">▲</b>Injection</span>`}</div>
    <p class="small muted" style="margin:10px 0 0">Touchez/glissez sur la courbe pour lire une valeur.</p>
  </div>
  ${ss ? `<div class="card"><h2>À l'équilibre (protocole actuel)</h2><div class="stats">
    <div class="stat"><div class="label">Pic</div><div class="value">${num(ss.max, 0)} <small>mg</small></div></div>
    <div class="stat"><div class="label">Creux</div><div class="value">${num(ss.min, 0)} <small>mg</small></div></div>
    <div class="stat"><div class="label">Moyenne</div><div class="value">${num(ss.avg, 0)} <small>mg</small></div></div></div>
    <p class="small muted" style="margin:10px 0 0">Fluctuation pic/creux : <b>${num(ss.fluct * 100, 0)} %</b>. Plus les injections sont rapprochées, plus la courbe est stable.</p></div>` : ''}
  <div class="card"><h2>Comparer les fréquences</h2>${compareTable()}</div>
  <div class="notice warn">Modèle de Bateman (absorption puis élimination d'ordre 1) basé sur la demi-vie de l'ester et la part de testostérone pure. C'est un outil visuel de compréhension : seule la prise de sang mesure ton taux réel. Les demi-vies sont réglables dans Réglages → Produits.</div>`;
};
AFTER.curve = v => {
  const now = Date.now(), R = UI.curveRange;
  let from, to;
  if (UI.curveMode === 'sim') { from = startOfDay(new Date()).getTime(); to = from + R * DAY; }
  else { from = now - R * 0.7 * DAY; to = now + R * 0.3 * DAY; }
  curveChart($('#big-chart', v), from, to, 260, UI.curveMode);
  $$('#range-chips .chip', v).forEach(b => b.onclick = () => { UI.curveRange = +b.dataset.r; render(); });
  $$('#mode-seg button', v).forEach(b => b.onclick = () => { UI.curveMode = b.dataset.m; render(); });
};
function compareTable() {
  if (!protocolReady()) return '<p class="muted small">Configure ton protocole pour comparer.</p>';
  const p = P();
  const opts = [[7, '1×/sem.'], [3.5, '2×/sem.'], [7 / 3, '3×/sem.'], [2, '1 jour/2'], [1, 'Quotidien']];
  const rows = opts.map(([e, l]) => {
    const ss = steadyState({ ...p, mode: 'interval', every: e });
    return `<tr><td>${l}</td><td class="n">${num(p.weeklyDose * e / 7, 1)}</td><td class="n">${num(ss.max, 0)}</td><td class="n">${num(ss.min, 0)}</td><td class="n">${num(ss.fluct * 100, 0)} %</td></tr>`;
  }).join('');
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Fréquence</th><th>mg/inj.</th><th>Pic</th><th>Creux</th><th>Fluct.</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="small muted" style="margin:8px 0 0">Même dose hebdo (${num(p.weeklyDose)} mg), même produit. À discuter avec ton médecin avant tout changement.</p>`;
}

/* ---------- Journal ---------- */
function journalEntries() {
  const e = [];
  for (const i of DB.injections) { const c = getCompound(i.compoundId); e.push({ type: 'inj', date: i.date, id: i.id, ico: '💉', title: `${num(i.dose, 1)} mg · ${c.name.split(' (')[0]}`, sub: [i.site, i.volume ? num(i.volume, 2) + ' mL' : '', i.notes].filter(Boolean).join(' · ') }); }
  for (const d of DB.auxDoses) { const a = DB.ancillaries.find(x => x.id === d.auxId); if (!a) continue; e.push({ type: 'aux', date: d.date, id: d.id, ico: '💊', title: `${a.name} · ${num(d.dose, 2)} ${a.unit}`, sub: d.notes || a.cat }); }
  for (const f of DB.feelings) {
    const s = FEEL_FIELDS.filter(([k]) => f[k]).map(([k, l]) => `${l} ${f[k]}/5`);
    if (f.weight) s.push(num(f.weight, 1) + ' kg'); if (f.sys) s.push(`TA ${f.sys}/${f.dia || '?'}`);
    e.push({ type: 'feel', date: f.date, id: f.id, ico: '📝', title: 'Ressenti & mesures', sub: [s.join(' · '), (f.effects || []).join(', '), f.notes].filter(Boolean).join(' — ') });
  }
  for (const l of DB.labs) e.push({ type: 'lab', date: l.date, id: l.id, ico: '🩸', title: 'Bilan sanguin', sub: LAB_FIELDS.filter(f => l[f.k] != null && l[f.k] !== '').map(f => `${f.label.replace('Testostérone', 'T')} ${l[f.k]}`).join(' · ') || l.notes });
  return e.sort((a, b) => new Date(b.date) - new Date(a.date));
}
VIEWS.journal = () => {
  const filters = [['all', 'Tout'], ['inj', 'Injections'], ['aux', 'Auxiliaires'], ['feel', 'Ressentis'], ['lab', 'Bilans']];
  const list = journalEntries().filter(e => UI.journalFilter === 'all' || e.type === UI.journalFilter);
  let h = `<div class="chips scroll" id="jf">${filters.map(([k, l]) => `<button class="chip ${UI.journalFilter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>`;
  if (!list.length) return h + `<div class="card empty">Aucune entrée pour l'instant.<br><button class="btn primary" data-act="menu">Ajouter une entrée</button></div>`;
  let lastDay = '';
  h += '<div>';
  for (const e of list) {
    const dk = toDateInput(new Date(e.date));
    if (dk !== lastDay) { if (lastDay) h += '</ul></div>'; h += `<div class="day-head">${fDate(e.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div><div class="card" style="padding:4px 14px;margin-top:4px"><ul class="list">`; lastDay = dk; }
    h += `<li class="item" data-edit="${e.type}" data-id="${e.id}"><span class="ico">${e.ico}</span><div class="grow"><div class="title">${esc(e.title)}</div>${e.sub ? `<div class="sub">${esc(e.sub)}</div>` : ''}</div><div class="right">${fTime(e.date)}</div></li>`;
  }
  return h + '</ul></div></div>';
};
AFTER.journal = v => {
  $$('#jf .chip', v).forEach(b => b.onclick = () => { UI.journalFilter = b.dataset.f; render(); });
};

/* ---------- Auxiliaires ---------- */
const auxDosesOf = id => DB.auxDoses.filter(d => d.auxId === id).map(d => ({ t: new Date(d.date).getTime(), dose: +d.dose })).sort((a, b) => a.t - b.t);
const AUX_COLORS = ['var(--series-3)', 'var(--series-7)', 'var(--series-4)', 'var(--series-5)', 'var(--series-6)', 'var(--series-8)', 'var(--series-2)', 'var(--series-1)'];
const auxColor = a => AUX_COLORS[Math.max(0, DB.ancillaries.indexOf(a)) % AUX_COLORS.length];
VIEWS.aux = () => {
  let h = `<p class="muted small" style="margin:4px 4px 0">Médicaments associés prescrits (GH, inhibiteur d'aromatase, hCG…). Chaque fiche montre la demi-vie et la quantité estimée encore présente.</p>`;
  if (!DB.ancillaries.length) {
    h += `<div class="card empty">Aucun auxiliaire.<br><button class="btn primary" data-act="aux-new">Ajouter un auxiliaire</button></div>`;
  }
  const now = Date.now();
  for (const a of DB.ancillaries) {
    const ds = auxDosesOf(a.id), cur = auxAt(now, a, ds), last = ds.filter(d => d.t <= now).at(-1);
    h += `<div class="card"><div class="row between"><div class="row"><span class="dot" style="background:${auxColor(a)}"></span><div><h3>${esc(a.name)}</h3><div class="small muted">${esc(a.cat || '')}</div></div></div>
      <button class="btn sm" data-act="aux-edit" data-id="${a.id}">Modifier</button></div>
      <div class="stats" style="margin-top:12px">
        <div class="stat"><div class="label">Demi-vie</div><div class="value">${fHalf(a.half)}</div></div>
        <div class="stat"><div class="label">Présent (est.)</div><div class="value">${num(cur, cur < 10 ? 2 : 0)} <small>${esc(a.unit)}</small></div></div>
        <div class="stat"><div class="label">Élimination</div><div class="value">${fDuration(a.half * 5 / 24)}</div></div>
      </div>
      ${a.schedule ? `<p class="small muted" style="margin:10px 0 0">Posologie : ${esc(a.schedule)}</p>` : ''}
      <div class="aux-chart" data-id="${a.id}" style="margin-top:12px"></div>
      <div class="row between small muted" style="margin-top:8px"><span>${last ? 'Dernière prise : ' + fDateTime(last.t) : 'Aucune prise notée'}</span><span>7 j : <b style="color:var(--text-primary)">${num(ds.filter(d => d.t > now - 7 * DAY && d.t <= now).reduce((s, d) => s + d.dose, 0), 2)}</b> ${esc(a.unit)}</span></div>
      <button class="btn primary block" style="margin-top:10px" data-act="aux-dose" data-id="${a.id}">Noter une prise${a.dose ? ` (${num(a.dose, 2)} ${esc(a.unit)})` : ''}</button></div>`;
  }
  if (DB.ancillaries.length) h += `<button class="btn block" data-act="aux-new">+ Ajouter un auxiliaire</button>`;
  h += `<div class="card"><h2>Repères de demi-vie</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Molécule</th><th>Classe</th><th>t½</th></tr></thead><tbody>
    ${PRESET_ANCILLARIES.map(a => `<tr><td>${a.name}</td><td class="muted">${a.cat}</td><td class="n">${fHalf(a.half)}</td></tr>`).join('')}</tbody></table></div>
    <p class="small muted" style="margin:8px 0 0">Valeurs moyennes de la littérature ; elles varient selon les personnes.</p></div>`;
  return h;
};
AFTER.aux = v => {
  const now = Date.now();
  $$('.aux-chart', v).forEach(host => {
    const a = DB.ancillaries.find(x => x.id === host.dataset.id), ds = auxDosesOf(a.id);
    if (!ds.length) { host.innerHTML = ''; return; }
    const span = Math.min(60, Math.max(4, a.half * 6 / 24));
    const from = now - span * 0.75 * DAY, to = now + span * 0.25 * DAY;
    drawChart(host, { series: [{ name: a.name, color: auxColor(a), pts: sample(from, to, t => auxAt(t, a, ds), 300) }], xMin: from, xMax: to, now, unit: a.unit, height: 130, markers: ds.map(d => ({ t: d.t, color: auxColor(a) })), aria: `Quantité estimée de ${a.name}` });
  });
};

/* ---------- Réglages ---------- */
VIEWS.settings = () => {
  const s = DB.settings, enc = !!CRYPTO;
  return `
  <div class="card"><h2>Protocole</h2><button class="btn block" data-act="protocol">Modifier le protocole</button></div>
  <div class="card"><h2>Produits & demi-vies</h2><ul class="list">${DB.compounds.map(c => `<li class="item" data-act="compound" data-id="${c.id}"><span class="ico">🧪</span><div class="grow"><div class="title">${esc(c.name)}</div><div class="sub">${c.comps.map(p => `${esc(p.label)} t½ ${num(p.half, 1)} j`).join(' · ')} · ${num(c.conc)} mg/mL</div></div><span class="right">›</span></li>`).join('')}</ul>
    <button class="btn block" style="margin-top:8px" data-act="compound-new">+ Produit personnalisé</button>
    <label class="field"><span>Délai de diffusion après injection (t½ absorption, jours)</span><input type="number" step="0.05" min="0.05" id="abs-half" value="${s.absHalfDays}" inputmode="decimal"><span class="hint">Règle la vitesse de montée de la courbe (0,3–0,6 j est typique d'une injection huileuse).</span></label></div>
  <div class="card"><h2>Sécurité</h2>
    <p class="small muted" style="margin-top:0">${enc ? '🔒 Code PIN actif — les données sont chiffrées (AES-256) sur l\'appareil.' : 'Aucun code. Ajoute un code PIN pour chiffrer tes données et verrouiller l\'app.'}</p>
    ${enc ? `<label class="field"><span>Verrouillage auto après (minutes en arrière-plan)</span><input type="number" min="0" id="autolock" value="${s.autoLockMin}" inputmode="numeric"></label>
      <div class="btn-row"><button class="btn" data-act="pin-set">Changer le code</button><button class="btn danger" data-act="pin-off">Retirer le code</button></div>`
      : `<button class="btn primary block" data-act="pin-set">Définir un code PIN</button>`}</div>
  <div class="card"><h2>Apparence</h2><div class="seg" id="theme-seg"><button data-t="dark" class="${s.theme === 'dark' ? 'on' : ''}">Sombre</button><button data-t="light" class="${s.theme === 'light' ? 'on' : ''}">Clair</button><button data-t="auto" class="${s.theme === 'auto' ? 'on' : ''}">Auto</button></div></div>
  <div class="card"><h2>Médecin & sauvegardes</h2>
    <button class="btn block" data-act="report">🖨️ Rapport pour le médecin (PDF)</button>
    <button class="btn block" style="margin-top:8px" data-act="csv">📊 Exporter le journal (CSV / Excel)</button>
    <button class="btn block" style="margin-top:8px" data-act="ics">📅 Ajouter les injections au calendrier (.ics)</button>
    <button class="btn block" style="margin-top:8px" data-act="backup">💾 Sauvegarde complète (.json)</button>
    <button class="btn block" style="margin-top:8px" data-act="restore">📥 Restaurer une sauvegarde</button>
    <input type="file" id="restore-file" accept="application/json,.json" hidden>
    <p class="small muted" style="margin:10px 0 0">Les données ne quittent jamais ton téléphone. Fais une sauvegarde régulièrement (ex. dans tes fichiers ou iCloud/Drive), surtout avant de changer de téléphone ou de vider le navigateur.</p></div>
  <div class="card"><h2>Zone sensible</h2><button class="btn danger block" data-act="wipe">Effacer toutes les données</button></div>
  <p class="small muted" style="text-align:center">GearRun · données locales · ${DB.injections.length} injections, ${DB.auxDoses.length} prises, ${DB.feelings.length} ressentis, ${DB.labs.length} bilans</p>`;
};
AFTER.settings = v => {
  $('#abs-half', v).onchange = e => { const x = parseFloat(e.target.value); if (x > 0) { DB.settings.absHalfDays = x; save(); toast('Enregistré'); } };
  const al = $('#autolock', v); if (al) al.onchange = e => { DB.settings.autoLockMin = Math.max(0, +e.target.value || 0); save(); };
  $$('#theme-seg button', v).forEach(b => b.onclick = () => { DB.settings.theme = b.dataset.t; applyTheme(); save(); render(); });
  $('#restore-file', v).onchange = restoreBackup;
};
function applyTheme() {
  const t = DB?.settings.theme || 'dark';
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name="theme-color"]').content = dark ? '#0f1216' : '#f3f5f8';
  applyPalette();
}

/* ============================================================
 * 8. Feuilles / formulaires
 * ============================================================ */
function openSheet(html, after) {
  $('#sheet-body').innerHTML = html;
  $('#sheet').hidden = false; $('#sheet-backdrop').hidden = false;
  $('#sheet').scrollTop = 0;
  document.body.style.overflow = 'hidden';
  after && after($('#sheet-body'));
}
function closeSheet() { $('#sheet').hidden = true; $('#sheet-backdrop').hidden = true; document.body.style.overflow = ''; }
const val = (root, name) => { const el = root.querySelector(`[name="${name}"]`); return el ? el.value.trim() : ''; };
const numVal = (root, name) => { const v = val(root, name).replace(',', '.'); return v === '' ? null : parseFloat(v); };

function openMenu() {
  openSheet(`<h2>Ajouter</h2><div class="menu-grid">
    <button data-act="inj"><span class="e">💉</span><b>Injection</b><small>Dose, site, volume</small></button>
    <button data-act="aux-dose-pick"><span class="e">💊</span><b>Auxiliaire</b><small>Prise d'un médicament</small></button>
    <button data-act="gh"><span class="e">🧬</span><b>GH</b><small>Somatropine, en UI</small></button>
    <button data-act="feel"><span class="e">📝</span><b>Ressenti</b><small>Énergie, libido, poids, TA…</small></button>
    <button data-act="lab"><span class="e">🩸</span><b>Bilan sanguin</b><small>Résultats d'analyse</small></button>
    <button data-act="weigh"><span class="e">⚖️</span><b>Pesée</b><small>Poids du matin</small></button>
    <button data-act="checkin"><span class="e">📸</span><b>Bilan complet</b><small>Photos + ressentis</small></button>
    <button data-act="measure"><span class="e">📏</span><b>Mensurations</b><small>Tours en cm</small></button>
    <button data-act="menu-train"><span class="e">🏋️</span><b>Séance</b><small>Démarrer l'entraînement</small></button></div>`);
}

function suggestSite() {
  const last = {};
  for (const i of DB.injections) if (i.site) last[i.site] = Math.max(last[i.site] || 0, new Date(i.date).getTime());
  const route = P().route;
  const pool = SITES.filter(s => route === 'SC' ? s.includes('SC') : !s.includes('SC'));
  return pool.sort((a, b) => (last[a] || 0) - (last[b] || 0))[0];
}

function injForm(existing, presetT) {
  const p = P(), i = existing || {};
  const t = i.date ? new Date(i.date) : new Date(presetT || Date.now());
  const cid = i.compoundId || p.compoundId;
  const dose = i.dose ?? (dosePerInj() || '');
  const site = i.site || suggestSite();
  openSheet(`<h2>${existing ? 'Modifier l\'injection' : 'Nouvelle injection'}</h2>
    <label class="field"><span>Date et heure</span><input type="datetime-local" name="date" value="${toInput(t)}" required></label>
    <label class="field"><span>Produit</span><select name="compoundId">${DB.compounds.map(c => `<option value="${c.id}" ${c.id === cid ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <div class="grid2"><label class="field"><span>Dose (mg)</span><input type="number" step="0.1" min="0" name="dose" value="${dose === '' ? '' : +(+dose).toFixed(2)}" inputmode="decimal" required></label>
    <label class="field"><span>Volume (mL)</span><input type="number" step="0.01" min="0" name="volume" value="${i.volume ?? ''}" inputmode="decimal" placeholder="auto"></label></div>
    <div class="field"><span>Site d'injection</span><div class="chips" id="site-chips">${SITES.map(s => `<button type="button" class="chip ${s === site ? 'on' : ''}" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>
    <label class="field"><span>Notes (douleur, lot, aiguille…)</span><textarea name="notes">${esc(i.notes || '')}</textarea></label>
    <div class="btn-row">${existing ? '<button class="btn danger" data-del>Supprimer</button>' : ''}<button class="btn primary" data-save>Enregistrer</button></div>`, root => {
    let chosen = site;
    const updVol = () => { const c = getCompound(val(root, 'compoundId')); const d = numVal(root, 'dose'); root.querySelector('[name=volume]').placeholder = d ? num(d / c.conc, 2) + ' (auto)' : 'auto'; };
    root.querySelector('[name=dose]').oninput = updVol; root.querySelector('[name=compoundId]').onchange = updVol; updVol();
    $$('#site-chips .chip', root).forEach(b => b.onclick = () => { chosen = chosen === b.dataset.s ? '' : b.dataset.s; $$('#site-chips .chip', root).forEach(x => x.classList.toggle('on', x.dataset.s === chosen)); });
    root.querySelector('[data-save]').onclick = () => {
      const dose = numVal(root, 'dose'), date = val(root, 'date');
      if (!(dose > 0) || !date) return toast('Indique la date et la dose');
      const c = getCompound(val(root, 'compoundId'));
      const rec = { id: i.id || uid(), date, compoundId: c.id, dose, volume: numVal(root, 'volume') ?? +(dose / c.conc).toFixed(2), site: chosen, notes: val(root, 'notes') };
      upsert('injections', rec); closeSheet(); toast('Injection enregistrée'); render();
    };
    const del = root.querySelector('[data-del]'); if (del) del.onclick = () => remove('injections', i.id);
  });
}

function upsert(coll, rec) { const k = DB[coll].findIndex(x => x.id === rec.id); if (k >= 0) DB[coll][k] = rec; else DB[coll].push(rec); save(); }
function remove(coll, id) {
  if (!confirm('Supprimer cette entrée ?')) return;
  DB[coll] = DB[coll].filter(x => x.id !== id); save(); closeSheet(); toast('Supprimé'); render();
}

function scaleField(name, label, v) {
  return `<div class="field"><span>${label}</span><div class="scale" data-scale="${name}">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="${+v === n ? 'on' : ''}" data-v="${n}">${n}</button>`).join('')}</div></div>`;
}
function feelForm(existing) {
  const f = existing || {};
  const effects = new Set(f.effects || []);
  openSheet(`<h2>${existing ? 'Modifier' : 'Ressenti & mesures'}</h2>
    <label class="field"><span>Date et heure</span><input type="datetime-local" name="date" value="${toInput(f.date ? new Date(f.date) : new Date())}"></label>
    <p class="small muted" style="margin:0">1 = très bas · 5 = excellent</p>
    ${FEEL_FIELDS.map(([k, l]) => scaleField(k, l, f[k])).join('')}
    <div class="grid3"><label class="field"><span>Poids (kg)</span><input type="number" step="0.1" name="weight" value="${f.weight ?? ''}" inputmode="decimal"></label>
    <label class="field"><span>TA sys.</span><input type="number" name="sys" value="${f.sys ?? ''}" inputmode="numeric"></label>
    <label class="field"><span>TA dia.</span><input type="number" name="dia" value="${f.dia ?? ''}" inputmode="numeric"></label></div>
    <label class="field"><span>Pouls (bpm)</span><input type="number" name="hr" value="${f.hr ?? ''}" inputmode="numeric"></label>
    <div class="field"><span>Effets ressentis</span><div class="chips" id="fx">${SIDE_EFFECTS.map(s => `<button type="button" class="chip ${effects.has(s) ? 'on' : ''}" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>
    <label class="field"><span>Notes</span><textarea name="notes">${esc(f.notes || '')}</textarea></label>
    <div class="btn-row">${existing ? '<button class="btn danger" data-del>Supprimer</button>' : ''}<button class="btn primary" data-save>Enregistrer</button></div>`, root => {
    const scores = Object.fromEntries(FEEL_FIELDS.map(([k]) => [k, f[k] || null]));
    $$('[data-scale]', root).forEach(g => $$('button', g).forEach(b => b.onclick = () => {
      const k = g.dataset.scale; scores[k] = scores[k] === +b.dataset.v ? null : +b.dataset.v;
      $$('button', g).forEach(x => x.classList.toggle('on', +x.dataset.v === scores[k]));
    }));
    $$('#fx .chip', root).forEach(b => b.onclick = () => { effects.has(b.dataset.s) ? effects.delete(b.dataset.s) : effects.add(b.dataset.s); b.classList.toggle('on'); });
    root.querySelector('[data-save]').onclick = () => {
      upsert('feelings', { id: f.id || uid(), date: val(root, 'date') || toInput(new Date()), ...scores, weight: numVal(root, 'weight'), sys: numVal(root, 'sys'), dia: numVal(root, 'dia'), hr: numVal(root, 'hr'), effects: [...effects], notes: val(root, 'notes') });
      closeSheet(); toast('Enregistré'); render();
    };
    const del = root.querySelector('[data-del]'); if (del) del.onclick = () => remove('feelings', f.id);
  });
}

function labForm(existing) {
  const l = existing || {};
  openSheet(`<h2>${existing ? 'Modifier le bilan' : 'Bilan sanguin'}</h2>
    <label class="field"><span>Date du prélèvement</span><input type="datetime-local" name="date" value="${toInput(l.date ? new Date(l.date) : new Date())}"></label>
    <p class="small muted" style="margin:0">Remplis seulement ce que tu as. Unités modifiables si ton labo en utilise d'autres.</p>
    <div class="grid2">${LAB_FIELDS.map(f => `<label class="field"><span>${f.label}</span><input type="text" inputmode="decimal" name="${f.k}" value="${esc(l[f.k] ?? '')}" placeholder="${esc((l.units || {})[f.k] || f.unit)}"></label>`).join('')}</div>
    <label class="field"><span>Moment par rapport à l'injection</span><select name="timing">${['', 'Au creux (juste avant injection)', 'Au milieu du cycle', 'Au pic (1–2 j après)'].map(o => `<option ${l.timing === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>
    <label class="field"><span>Notes / commentaires du médecin</span><textarea name="notes">${esc(l.notes || '')}</textarea></label>
    <div class="btn-row">${existing ? '<button class="btn danger" data-del>Supprimer</button>' : ''}<button class="btn primary" data-save>Enregistrer</button></div>`, root => {
    root.querySelector('[data-save]').onclick = () => {
      const rec = { id: l.id || uid(), date: val(root, 'date') || toInput(new Date()), timing: val(root, 'timing'), notes: val(root, 'notes') };
      for (const f of LAB_FIELDS) { const v = val(root, f.k); if (v) rec[f.k] = v; }
      upsert('labs', rec); closeSheet(); toast('Bilan enregistré'); render();
    };
    const del = root.querySelector('[data-del]'); if (del) del.onclick = () => remove('labs', l.id);
  });
}

function auxDefForm(existing) {
  const a = existing || {};
  openSheet(`<h2>${existing ? 'Modifier l\'auxiliaire' : 'Nouvel auxiliaire'}</h2>
    ${existing ? '' : `<div class="field"><span>Partir d'un modèle</span><div class="chips" id="presets">${PRESET_ANCILLARIES.map((p, k) => `<button type="button" class="chip" data-k="${k}">${p.name}</button>`).join('')}</div></div>`}
    <label class="field"><span>Nom</span><input name="name" value="${esc(a.name || '')}" required></label>
    <label class="field"><span>Catégorie</span><input name="cat" value="${esc(a.cat || '')}" list="cats"><datalist id="cats">${[...new Set(PRESET_ANCILLARIES.map(p => p.cat))].map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
    <div class="grid2"><label class="field"><span>Demi-vie (heures)</span><input type="number" step="0.1" min="0.1" name="half" value="${a.half ?? ''}" inputmode="decimal" required></label>
    <label class="field"><span>Unité</span><select name="unit">${['mg', 'µg', 'UI', 'mL'].map(u => `<option value="${u}" ${a.unit === u ? 'selected' : ''}>${u === 'UI' ? 'UI (unités / IU)' : u}</option>`).join('')}</select></label></div>
    <div class="grid2"><label class="field"><span>Dose habituelle</span><input type="number" step="any" min="0" name="dose" value="${a.dose ?? ''}" inputmode="decimal"></label>
    <label class="field"><span>t½ absorption (h)</span><input type="number" step="0.1" min="0.1" name="abs" value="${a.abs ?? 1}" inputmode="decimal"></label></div>
    <label class="field"><span>Posologie prescrite</span><input name="schedule" value="${esc(a.schedule || '')}" placeholder="ex. 0,25 mg lundi et jeudi"></label>
    <div class="btn-row">${existing ? '<button class="btn danger" data-del>Supprimer</button>' : ''}<button class="btn primary" data-save>Enregistrer</button></div>`, root => {
    let quick = a.quick || null, isGH = !!a.gh;
    $$('#presets .chip', root).forEach(b => b.onclick = () => {
      const p = PRESET_ANCILLARIES[+b.dataset.k]; quick = p.quick || null; isGH = !!p.gh;
      for (const k of ['name', 'cat', 'half', 'dose', 'abs']) root.querySelector(`[name=${k}]`).value = p[k];
      root.querySelector('[name=unit]').value = p.unit;
      $$('#presets .chip', root).forEach(x => x.classList.toggle('on', x === b));
    });
    root.querySelector('[data-save]').onclick = () => {
      const name = val(root, 'name'), half = numVal(root, 'half');
      if (!name || !(half > 0)) return toast('Nom et demi-vie requis');
      upsert('ancillaries', { id: a.id || uid(), quick, gh: isGH, name, cat: val(root, 'cat'), half, unit: val(root, 'unit'), dose: numVal(root, 'dose'), abs: numVal(root, 'abs') || 1, schedule: val(root, 'schedule') });
      closeSheet(); toast('Enregistré'); render();
    };
    const del = root.querySelector('[data-del]');
    if (del) del.onclick = () => {
      if (!confirm('Supprimer cet auxiliaire et toutes ses prises notées ?')) return;
      DB.ancillaries = DB.ancillaries.filter(x => x.id !== a.id); DB.auxDoses = DB.auxDoses.filter(d => d.auxId !== a.id);
      save(); closeSheet(); render();
    };
  });
}
function auxDoseForm(auxId, existing) {
  const d = existing || {};
  if (!DB.ancillaries.length) return auxDefForm();
  const aid = d.auxId || auxId || DB.ancillaries[0].id;
  const a0 = DB.ancillaries.find(x => x.id === aid);
  openSheet(`<h2>${existing ? 'Modifier la prise' : a0.gh ? 'Prise de GH' : 'Prise d\'auxiliaire'}</h2>
    <label class="field"><span>Médicament</span><select name="auxId">${DB.ancillaries.map(a => `<option value="${a.id}" ${a.id === aid ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
    <label class="field"><span>Date et heure</span><input type="datetime-local" name="date" value="${toInput(d.date ? new Date(d.date) : new Date())}"></label>
    <label class="field"><span>Dose (<span id="u">${esc(a0.unit)}</span>)</span><input type="number" step="any" min="0" name="dose" value="${d.dose ?? a0.dose ?? ''}" inputmode="decimal"></label>
    <div class="chips" id="quick" style="margin-top:-4px"></div>
    <label class="field"><span>Notes</span><input name="notes" value="${esc(d.notes || '')}"></label>
    <div class="btn-row">${existing ? '<button class="btn danger" data-del>Supprimer</button>' : ''}<button class="btn primary" data-save>Enregistrer</button></div>`, root => {
    const doseIn = root.querySelector('[name=dose]');
    const drawQuick = a => {
      const q = $('#quick', root);
      q.innerHTML = (a.quick || []).map(v => `<button type="button" class="chip ${+doseIn.value === v ? 'on' : ''}" data-q="${v}">${num(v, 2)} ${esc(a.unit)}</button>`).join('');
      $$('.chip', q).forEach(b => b.onclick = () => { doseIn.value = b.dataset.q; $$('.chip', q).forEach(x => x.classList.toggle('on', x === b)); });
    };
    doseIn.addEventListener('input', () => $$('#quick .chip', root).forEach(x => x.classList.toggle('on', +x.dataset.q === +doseIn.value)));
    drawQuick(a0);
    root.querySelector('[name=auxId]').onchange = e => { const a = DB.ancillaries.find(x => x.id === e.target.value); $('#u', root).textContent = a.unit; if (a.dose != null) doseIn.value = a.dose; drawQuick(a); };
    root.querySelector('[data-save]').onclick = () => {
      const dose = numVal(root, 'dose'); if (!(dose > 0)) return toast('Indique la dose');
      upsert('auxDoses', { id: d.id || uid(), auxId: val(root, 'auxId'), date: val(root, 'date') || toInput(new Date()), dose, notes: val(root, 'notes') });
      closeSheet(); toast('Prise enregistrée'); render();
    };
    const del = root.querySelector('[data-del]'); if (del) del.onclick = () => remove('auxDoses', d.id);
  });
}

function protocolForm() {
  const p = { ...P(), days: [...P().days] };
  openSheet(`<h2>Mon protocole</h2>
    <p class="small muted" style="margin:0">Saisis exactement ce que ton médecin a prescrit.</p>
    <label class="field"><span>Produit</span><select name="compoundId">${DB.compounds.map(c => `<option value="${c.id}" ${c.id === p.compoundId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <div class="grid2"><label class="field"><span>Dose par semaine (mg)</span><input type="number" step="0.5" min="0" name="weeklyDose" value="${p.weeklyDose ?? ''}" inputmode="decimal"></label>
    <label class="field"><span>Concentration (mg/mL)</span><input type="number" step="1" min="1" name="conc" value="${getCompound(p.compoundId).conc}" inputmode="decimal"></label></div>
    <div class="field"><span>Rythme</span><div class="seg" id="mode"><button type="button" data-m="weekdays" class="${p.mode === 'weekdays' ? 'on' : ''}">Jours fixes</button><button type="button" data-m="interval" class="${p.mode === 'interval' ? 'on' : ''}">Tous les X jours</button></div></div>
    <div id="m-weekdays" ${p.mode !== 'weekdays' ? 'hidden' : ''}><div class="chips" id="days">${WD_ORDER.map(d => `<button type="button" class="chip ${p.days.includes(d) ? 'on' : ''}" data-d="${d}">${WD[d]}</button>`).join('')}</div></div>
    <div id="m-interval" ${p.mode !== 'interval' ? 'hidden' : ''}><label class="field"><span>Intervalle (jours)</span><input type="number" step="0.5" min="0.5" name="every" value="${p.every}" inputmode="decimal"><span class="hint">ex. 3,5 = 2×/sem. · 7 = hebdo · 14 = toutes les 2 sem. · 70–84 pour l'undécanoate</span></label></div>
    <div class="grid2"><label class="field"><span>Début</span><input type="date" name="start" value="${p.start}"></label>
    <label class="field"><span>Heure habituelle</span><input type="time" name="time" value="${p.time}"></label></div>
    <div class="field"><span>Voie</span><div class="seg" id="route"><button type="button" data-r="IM" class="${p.route === 'IM' ? 'on' : ''}">Intramusculaire</button><button type="button" data-r="SC" class="${p.route === 'SC' ? 'on' : ''}">Sous-cutanée</button></div></div>
    <div class="stats" id="calc" style="margin-top:6px"></div>
    <div class="btn-row"><button class="btn primary" data-save>Enregistrer</button></div>`, root => {
    const calc = () => {
      p.weeklyDose = numVal(root, 'weeklyDose'); p.every = numVal(root, 'every') || 7;
      const conc = numVal(root, 'conc') || getCompound(val(root, 'compoundId')).conc;
      const n = injPerWeek(p), d = dosePerInj(p);
      $('#calc', root).innerHTML = `<div class="stat"><div class="label">Par jour</div><div class="value">${num((p.weeklyDose || 0) / 7, 1)} <small>mg</small></div></div>
        <div class="stat"><div class="label">Par injection</div><div class="value">${num(d, 1)} <small>mg</small></div></div>
        <div class="stat"><div class="label">Volume</div><div class="value">${num(d / conc, 2)} <small>mL</small></div></div>`;
      return n;
    };
    root.oninput = calc; calc();
    root.querySelector('[name=compoundId]').onchange = e => { root.querySelector('[name=conc]').value = getCompound(e.target.value).conc; calc(); };
    $$('#mode button', root).forEach(b => b.onclick = () => { p.mode = b.dataset.m; $$('#mode button', root).forEach(x => x.classList.toggle('on', x === b)); $('#m-weekdays', root).hidden = p.mode !== 'weekdays'; $('#m-interval', root).hidden = p.mode !== 'interval'; calc(); });
    $$('#route button', root).forEach(b => b.onclick = () => { p.route = b.dataset.r; $$('#route button', root).forEach(x => x.classList.toggle('on', x === b)); });
    $$('#days .chip', root).forEach(b => b.onclick = () => { const d = +b.dataset.d; p.days = p.days.includes(d) ? p.days.filter(x => x !== d) : [...p.days, d]; b.classList.toggle('on'); calc(); });
    root.querySelector('[data-save]').onclick = () => {
      if (!(p.weeklyDose > 0)) return toast('Indique la dose hebdomadaire');
      if (p.mode === 'weekdays' && !p.days.length) return toast('Choisis au moins un jour');
      const c = getCompound(val(root, 'compoundId'));
      const conc = numVal(root, 'conc'); if (conc > 0) c.conc = conc;
      DB.protocol = { ...p, compoundId: c.id, start: val(root, 'start') || toDateInput(new Date()), time: val(root, 'time') || '08:00' };
      save(); closeSheet(); toast('Protocole enregistré'); render();
    };
  });
}

function compoundForm(existing) {
  const c = existing ? structuredClone(existing) : { id: 'c-' + uid(), name: '', conc: 250, comps: [{ label: 'Ester', share: 1, half: 4.5, tfrac: 0.72 }] };
  const isPreset = PRESET_COMPOUNDS.some(p => p.id === c.id);
  const compRow = (p, k) => `<div class="card" style="margin:8px 0;padding:10px 12px" data-k="${k}"><div class="small" style="font-weight:600">${esc(p.label)}</div>
    <div class="grid3"><label class="field"><span>t½ (jours)</span><input type="number" step="0.1" min="0.05" data-f="half" value="${p.half}" inputmode="decimal"></label>
    <label class="field"><span>Part du mélange</span><input type="number" step="0.01" min="0" max="1" data-f="share" value="${p.share}" inputmode="decimal"></label>
    <label class="field"><span>% testo pure</span><input type="number" step="0.01" min="0" max="1" data-f="tfrac" value="${p.tfrac}" inputmode="decimal"></label></div></div>`;
  openSheet(`<h2>${existing ? 'Produit' : 'Produit personnalisé'}</h2>
    <label class="field"><span>Nom</span><input name="name" value="${esc(c.name)}"></label>
    <label class="field"><span>Concentration (mg/mL)</span><input type="number" name="conc" value="${c.conc}" inputmode="decimal"></label>
    <div>${c.comps.map(compRow).join('')}</div>
    <p class="small muted">« % testo pure » : part de testostérone dans l'ester (ex. 0,72 pour l'énanthate). Mets 1 pour de la testostérone sans ester.</p>
    <div class="btn-row">${existing && !isPreset ? '<button class="btn danger" data-del>Supprimer</button>' : ''}${isPreset ? '<button class="btn" data-reset>Valeurs par défaut</button>' : ''}<button class="btn primary" data-save>Enregistrer</button></div>`, root => {
    root.querySelector('[data-save]').onclick = () => {
      c.name = val(root, 'name') || 'Produit'; c.conc = numVal(root, 'conc') || c.conc;
      $$('[data-k]', root).forEach(row => { const p = c.comps[+row.dataset.k]; $$('[data-f]', row).forEach(inp => { const v = parseFloat(inp.value.replace(',', '.')); if (v >= 0) p[inp.dataset.f] = inp.dataset.f === 'half' ? Math.max(0.05, v) : v; }); });
      upsert('compounds', c); closeSheet(); toast('Enregistré'); render();
    };
    const reset = root.querySelector('[data-reset]');
    if (reset) reset.onclick = () => { upsert('compounds', structuredClone(PRESET_COMPOUNDS.find(p => p.id === c.id))); closeSheet(); render(); };
    const del = root.querySelector('[data-del]');
    if (del) del.onclick = () => {
      if (DB.injections.some(i => i.compoundId === c.id) || P().compoundId === c.id) return toast('Produit utilisé : impossible de le supprimer');
      remove('compounds', c.id);
    };
  });
}

function dayDetail(ts) {
  const d = new Date(+ts);
  const inj = loggedInj().filter(l => sameDay(l.t, d));
  const pl = plannedBetween(startOfDay(d), new Date(addDays(startOfDay(d), 1) - 1));
  if (!inj.length) {
    const t = pl[0]?.t ?? (() => { const x = new Date(d); const [h, m] = P().time.split(':'); x.setHours(+h, +m); return x.getTime(); })();
    return injForm(null, t);
  }
  if (inj.length === 1) return injForm(inj[0].raw);
  openSheet(`<h2>${fDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}</h2><ul class="list">${inj.map(l => `<li class="item" data-edit="inj" data-id="${l.raw.id}"><span class="ico">💉</span><div class="grow"><div class="title">${num(l.dose, 1)} mg</div><div class="sub">${fTime(l.t)} ${esc(l.raw.site || '')}</div></div></li>`).join('')}</ul>
    <button class="btn primary block" style="margin-top:12px" data-act="inj">+ Autre injection</button>`);
}

/* ============================================================
 * 9. Export, sauvegarde, rapport
 * ============================================================ */
function csvExport() {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Date', 'Type', 'Élément', 'Dose', 'Unité', 'Détails', 'Notes']];
  for (const i of DB.injections) rows.push([i.date.replace('T', ' '), 'Injection', getCompound(i.compoundId).name, i.dose, 'mg', [i.site, i.volume && i.volume + ' mL'].filter(Boolean).join(' / '), i.notes]);
  for (const d of DB.auxDoses) { const a = DB.ancillaries.find(x => x.id === d.auxId); rows.push([d.date.replace('T', ' '), 'Auxiliaire', a?.name, d.dose, a?.unit, a?.cat, d.notes]); }
  for (const f of DB.feelings) rows.push([f.date.replace('T', ' '), 'Ressenti', '', '', '', [...FEEL_FIELDS.filter(([k]) => f[k]).map(([k, l]) => `${l} ${f[k]}/5`), f.weight && `Poids ${f.weight} kg`, f.sys && `TA ${f.sys}/${f.dia}`, f.hr && `Pouls ${f.hr}`, ...(f.effects || [])].filter(Boolean).join(' / '), f.notes]);
  for (const l of DB.labs) rows.push([l.date.replace('T', ' '), 'Bilan', l.timing, '', '', LAB_FIELDS.filter(f => l[f.k]).map(f => `${f.label}: ${l[f.k]} ${f.unit}`).join(' / '), l.notes]);
  rows.splice(1, rows.length, ...rows.slice(1).sort((a, b) => a[0] < b[0] ? 1 : -1));
  download(`gearrun-journal-${toDateInput(new Date())}.csv`, '\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
}
function icsExport() {
  if (!protocolReady()) return toast('Configure d\'abord ton protocole');
  const c = getCompound(P().compoundId);
  const stamp = d => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const evs = plannedBetween(new Date(), new Date(Date.now() + 12 * 7 * DAY)).map(p => [
    'BEGIN:VEVENT', `UID:${p.t}-inj@gearrun`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(p.t)}`, `DTEND:${stamp(p.t + 15 * 60000)}`,
    `SUMMARY:💉 Injection ${num(p.dose, 1)} mg`, `DESCRIPTION:${c.name} – ${num(p.dose / c.conc, 2)} mL`,
    'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Injection', 'END:VALARM', 'END:VEVENT'].join('\r\n'));
  download('gearrun-injections.ics', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GearRun//FR', 'CALSCALE:GREGORIAN', ...evs, 'END:VCALENDAR'].join('\r\n'), 'text/calendar');
  toast(`${evs.length} injections exportées (12 semaines)`);
}
async function backup() {
  toast('Préparation de la sauvegarde…');
  const photos = await exportPhotos();
  download(`gearrun-sauvegarde-${toDateInput(new Date())}.json`, JSON.stringify({ app: 'gearrun', exported: new Date().toISOString(), data: DB, photos }), 'application/json');
}
async function restoreBackup(e) {
  const file = e.target.files[0]; if (!file) return;
  try {
    const j = JSON.parse(await file.text());
    const d = j.data || j;
    if (!d.protocol || !Array.isArray(d.injections)) throw new Error('format');
    if (!confirm('Remplacer toutes les données actuelles par cette sauvegarde ?')) return;
    DB = migrate(d); await save();
    for (const [id, dataUrl] of Object.entries(j.photos || {})) await putPhoto(id, dataUrl);
    applyTheme(); toast('Sauvegarde restaurée'); render();
  } catch { toast('Fichier de sauvegarde invalide'); }
  e.target.value = '';
}
function printReport(days = 90) {
  const from = Date.now() - days * DAY, inRange = x => new Date(x.date).getTime() >= from;
  const p = P(), c = getCompound(p.compoundId), ss = steadyState();
  const sorted = arr => [...arr].filter(inRange).sort((a, b) => new Date(a.date) - new Date(b.date));
  const tr = cells => `<tr>${cells.map(x => `<td>${esc(x ?? '')}</td>`).join('')}</tr>`;
  const host = $('#print-report');
  host.innerHTML = `<h1>Journal de traitement – testostérone</h1>
    <div>Période : ${fDate(from, { day: 'numeric', month: 'long', year: 'numeric' })} → ${fDate(Date.now(), { day: 'numeric', month: 'long', year: 'numeric' })}</div>
    <h2>Protocole</h2><div>${protocolReady() ? `${esc(c.name)} — ${num(p.weeklyDose)} mg/semaine (${num(p.weeklyDose / 7, 1)} mg/jour), ${num(dosePerInj(), 1)} mg par injection, ${p.mode === 'weekdays' ? 'jours : ' + p.days.map(d => WD[d]).join(', ') : 'tous les ' + num(p.every) + ' jours'}, voie ${p.route}. Estimation à l'équilibre : pic ${num(ss.max, 0)} mg / creux ${num(ss.min, 0)} mg (fluctuation ${num(ss.fluct * 100, 0)} %).` : 'Non renseigné'}</div>
    <h2>Courbe estimée</h2><div class="p-chart" id="p-chart" style="width:680px"></div>
    <h2>Injections</h2><table><tr><th>Date</th><th>Produit</th><th>Dose (mg)</th><th>Volume</th><th>Site</th><th>Notes</th></tr>${sorted(DB.injections).map(i => tr([fDateTime(i.date), getCompound(i.compoundId).name, num(i.dose, 1), i.volume ? num(i.volume, 2) + ' mL' : '', i.site, i.notes])).join('') || tr(['—'])}</table>
    <h2>Auxiliaires</h2><table><tr><th>Date</th><th>Médicament</th><th>Dose</th><th>Notes</th></tr>${sorted(DB.auxDoses).map(d => { const a = DB.ancillaries.find(x => x.id === d.auxId); return tr([fDateTime(d.date), a?.name, `${num(d.dose, 2)} ${a?.unit || ''}`, d.notes]); }).join('') || tr(['—'])}</table>
    <h2>Bilans sanguins</h2><table><tr><th>Date</th>${LAB_FIELDS.map(f => `<th>${f.label}<br><small>${f.unit}</small></th>`).join('')}<th>Notes</th></tr>${sorted(DB.labs).map(l => tr([fDate(l.date, { day: 'numeric', month: 'short', year: '2-digit' }), ...LAB_FIELDS.map(f => l[f.k]), [l.timing, l.notes].filter(Boolean).join(' – ')])).join('') || tr(['—'])}</table>
    <h2>Ressentis & mesures</h2><table><tr><th>Date</th>${FEEL_FIELDS.map(([, l]) => `<th>${l}</th>`).join('')}<th>Poids</th><th>TA</th><th>Effets / notes</th></tr>${sorted(DB.feelings).map(f => tr([fDate(f.date), ...FEEL_FIELDS.map(([k]) => f[k] ? f[k] + '/5' : ''), f.weight ? num(f.weight, 1) : '', f.sys ? `${f.sys}/${f.dia || ''}` : '', [(f.effects || []).join(', '), f.notes].filter(Boolean).join(' — ')])).join('') || tr(['—'])}</table>
    <p style="font-size:9pt;color:#555;margin-top:16px">Courbes = estimations mathématiques (modèle de Bateman) à partir des demi-vies d'ester ; elles ne remplacent pas les dosages sanguins.</p>`;
  const ch = $('#p-chart');
  host.style.display = 'block'; // le temps de mesurer
  curveChart(ch, from, Date.now() + 7 * DAY, 220);
  host.style.display = '';
  setTimeout(() => window.print(), 50);
}

/* ============================================================
 * 10. Verrouillage par code PIN
 * ============================================================ */
const lock = { buf: '', mode: 'unlock', first: '', resolve: null };
function buildPad() {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'cancel', '0', 'del'];
  $('#pin-pad').innerHTML = keys.map(k => k === 'del' ? '<button class="ghost" data-k="del" aria-label="Effacer">⌫</button>'
    : k === 'cancel' ? `<button class="ghost" data-k="cancel">${lock.mode === 'unlock' ? '' : 'Annuler'}</button>` : `<button data-k="${k}">${k}</button>`).join('');
  $$('#pin-pad button').forEach(b => b.onclick = () => pinKey(b.dataset.k));
}
function drawDots() {
  $('#pin-dots').innerHTML = Array.from({ length: 6 }, (_, i) => `<i class="${i < lock.buf.length ? 'on' : ''}"></i>`).join('');
}
function showLock(mode, msg) {
  lock.mode = mode; lock.buf = ''; lock.first = '';
  $('#lock-msg').textContent = msg; $('#lock').hidden = false; buildPad(); drawDots();
  return new Promise(r => (lock.resolve = r));
}
let tryTimer;
async function pinKey(k) {
  if (k === 'cancel') { if (lock.mode !== 'unlock') { $('#lock').hidden = true; lock.resolve(null); } return; }
  if (k === 'del') { lock.buf = lock.buf.slice(0, -1); drawDots(); return; }
  if (lock.buf.length >= 6) return;
  lock.buf += k; drawDots();
  if (lock.buf.length < 6) return;
  if (lock.mode === 'unlock') { clearTimeout(tryTimer); tryTimer = setTimeout(tryUnlock, 120); }
  else pinSetStep();
}
async function tryUnlock() {
  const raw = readRaw();
  try {
    const salt = unb64(raw.salt), key = await deriveKey(lock.buf, salt);
    DB = migrate(await decryptJSON(raw, key)); CRYPTO = { key, salt };
    $('#lock').hidden = true; lock.resolve(true);
  } catch {
    $('#lock-msg').textContent = 'Code incorrect';
    $('#pin-dots').classList.add('shake'); setTimeout(() => { $('#pin-dots').classList.remove('shake'); lock.buf = ''; drawDots(); }, 400);
  }
}
function pinSetStep() {
  if (lock.mode === 'new') { lock.first = lock.buf; lock.buf = ''; lock.mode = 'confirm'; $('#lock-msg').textContent = 'Confirme le code'; drawDots(); return; }
  if (lock.buf !== lock.first) { $('#pin-dots').classList.add('shake'); setTimeout(() => $('#pin-dots').classList.remove('shake'), 400); lock.mode = 'new'; lock.buf = ''; lock.first = ''; $('#lock-msg').textContent = 'Les codes diffèrent. Recommence'; drawDots(); return; }
  $('#lock').hidden = true; lock.resolve(lock.buf);
}
async function setPin() {
  const pin = await showLock('new', 'Choisis un code à 6 chiffres');
  if (!pin) return;
  const salt = crypto.getRandomValues(new Uint8Array(16)), oldKey = CRYPTO?.key;
  CRYPTO = { key: await deriveKey(pin, salt), salt };
  await save(); await rewrapPhotos(oldKey); $('#btn-lock').hidden = false; toast('Code activé, données chiffrées'); render();
}
async function removePin() {
  if (!confirm('Retirer le code ? Les données seront stockées sans chiffrement.')) return;
  const oldKey = CRYPTO.key; CRYPTO = null; await save(); await rewrapPhotos(oldKey); $('#btn-lock').hidden = true; toast('Code retiré'); render();
}
function lockNow() {
  if (!CRYPTO) return;
  DB = null; CRYPTO = null; PHOTO_CACHE.clear(); closeSheet(); document.body.classList.remove('in-workout'); $('#app').hidden = true; $('#view').innerHTML = '';
  boot();
}
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (CRYPTO && DB && Date.now() - hiddenAt >= DB.settings.autoLockMin * 60000) lockNow();
});

/* ============================================================
 * 11. Actions & démarrage
 * ============================================================ */
const ACTIONS = {
  menu: openMenu, protocol: protocolForm,
  inj: () => injForm(), 'inj-now': el => injForm(null, +el.dataset.t),
  feel: () => feelForm(), lab: () => labForm(),
  'aux-new': () => auxDefForm(), 'aux-edit': el => auxDefForm(DB.ancillaries.find(a => a.id === el.dataset.id)),
  'aux-dose': el => auxDoseForm(el.dataset.id), 'aux-dose-pick': () => auxDoseForm(),
  gh: () => {
    let a = DB.ancillaries.find(x => x.gh);
    if (!a) { const p = PRESET_ANCILLARIES.find(x => x.gh); a = { id: uid(), ...structuredClone(p), schedule: '' }; DB.ancillaries.unshift(a); save(); }
    auxDoseForm(a.id);
  },
  compound: el => compoundForm(DB.compounds.find(c => c.id === el.dataset.id)), 'compound-new': () => compoundForm(),
  day: el => dayDetail(el.dataset.d),
  'pin-set': setPin, 'pin-off': removePin,
  report: () => { closeSheet(); printReport(90); }, csv: csvExport, ics: icsExport, backup,
  restore: () => $('#restore-file').click(),
  wipe: async () => {
    if (!confirm('Effacer définitivement TOUTES les données de ce téléphone ?')) return;
    if (prompt('Tape EFFACER pour confirmer') !== 'EFFACER') return;
    localStorage.removeItem(KEY); await idbOp('readwrite', s => s.clear()).catch(() => {}); PHOTO_CACHE.clear(); DB = freshDB(); CRYPTO = null; $('#btn-lock').hidden = true; await save(); go('home');
  },
};
const EDITS = {
  inj: id => injForm(DB.injections.find(x => x.id === id)),
  aux: id => { const d = DB.auxDoses.find(x => x.id === id); auxDoseForm(d.auxId, d); },
  feel: id => feelForm(DB.feelings.find(x => x.id === id)),
  lab: id => labForm(DB.labs.find(x => x.id === id)),
};
document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]');
  if (a && ACTIONS[a.dataset.act]) { e.preventDefault(); ACTIONS[a.dataset.act](a); return; }
  const ed = e.target.closest('[data-edit]');
  if (ed) { EDITS[ed.dataset.edit](ed.dataset.id); return; }
  const g = e.target.closest('[data-go]');
  if (g) { e.preventDefault(); const [t, s] = g.dataset.go.split(':'); if (s) { if (t === 'trt') UI.trtSeg = s; else UI.trackSeg = s; } go(t); }
});
$$('#tabbar button').forEach(b => b.onclick = () => go(b.dataset.tab));
$('#fab').onclick = openMenu;
$('#sheet-backdrop').onclick = closeSheet;
$('#btn-lock').onclick = lockNow;
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
let rT; addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => DB && !$('#app').hidden && render(), 150); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

// Glisser vers le bas pour fermer la feuille
(() => {
  const sh = $('#sheet'); let y0 = null, dy = 0;
  sh.addEventListener('touchstart', e => { if (sh.scrollTop <= 0) { y0 = e.touches[0].clientY; dy = 0; } }, { passive: true });
  sh.addEventListener('touchmove', e => { if (y0 == null) return; dy = e.touches[0].clientY - y0; if (dy > 0) sh.style.transform = `translateY(${dy}px)`; else { y0 = null; sh.style.transform = ''; } }, { passive: true });
  sh.addEventListener('touchend', () => { if (y0 != null && dy > 110) closeSheet(); sh.style.transform = ''; y0 = null; });
})();

async function boot() {
  const raw = readRaw();
  if (raw && raw.enc) {
    document.documentElement.dataset.theme = 'dark';
    await showLock('unlock', 'Entre ton code');
    $('#btn-lock').hidden = false;
  } else {
    DB = raw ? migrate(raw) : freshDB();
    if (!raw) save();
  }
  applyTheme();
  $('#app').hidden = false;
  go(TAB);
  cleanOrphanPhotos();
}
// Démarrage une fois tous les scripts chargés (training.js complète app.js)
document.addEventListener('DOMContentLoaded', boot);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
