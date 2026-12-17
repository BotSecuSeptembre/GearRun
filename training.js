/* GearRun — module Entraînement (séances, progrès, historique) & Bilan corporel (pesées, photos, mensurations).
 * Chargé après app.js : réutilise DB, save(), drawChart(), drawBars(), openSheet()… */
'use strict';

/* ============================================================
 * T1. Référentiel muscles & exercices
 * ============================================================ */
const MUSCLES = [
  ['Pectoraux', 'Pectoraux', ['Haut des pecs', 'Milieu des pecs', 'Bas des pecs']],
  ['Dos', 'Dos', ['Grand dorsal (Largeur)', 'Épaisseur (milieu du dos)', 'Trapèzes supérieurs', 'Lombaires']],
  ['Épaules', 'Épaules', ['Faisceau antérieur', 'Faisceau latéral', 'Arrière d\'épaule']],
  ['Biceps', 'Bras', ['Longue portion (biceps)', 'Courte portion (biceps)', 'Brachial']],
  ['Triceps', 'Bras', ['Longue portion (triceps)', 'Vastes du triceps']],
  ['Avant-bras', 'Bras', ['Avant-bras']],
  ['Quadriceps', 'Jambes', ['Quadriceps']],
  ['Ischios / Fessiers', 'Jambes', ['Ischios', 'Grand fessier', 'Moyen fessier']],
  ['Adducteurs', 'Jambes', ['Adducteurs']],
  ['Mollets', 'Jambes', ['Mollets']],
  ['Abdominaux', 'Abdos', ['Grand droit', 'Obliques']],
];
const GROUP_NAMES = MUSCLES.map(m => m[0]);
const REGION_OF = Object.fromEntries(MUSCLES.map(m => [m[0], m[1]]));
const REGIONS = ['Épaules', 'Pectoraux', 'Dos', 'Bras', 'Jambes', 'Abdos'];
const REGION_COLORS = REGIONS.map((_, i) => `var(--series-${i + 1})`);
const ALL_SUBS = MUSCLES.flatMap(m => m[2].map(s => ({ s, g: m[0] })));
const subColor = s => `var(--series-${(ALL_SUBS.findIndex(x => x.s === s) % 8) + 1})`; // la couleur suit le sous-muscle

const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const EX_LIB = [
  // Pectoraux
  ['Développé couché haltères', 'Pectoraux', 'Milieu des pecs'],
  ['Développé incliné barre', 'Pectoraux', 'Haut des pecs'], ['Développé incliné haltères', 'Pectoraux', 'Haut des pecs'],
  ['Développé décliné', 'Pectoraux', 'Bas des pecs'], ['Développé couché ba...', 'Pectoraux', 'Milieu des pecs'],
  ['Chest Press machine', 'Pectoraux', 'Milieu des pecs'], ['Chest Press incliné', 'Pectoraux', 'Haut des pecs'],
  ['Écarté (machine)', 'Pectoraux', 'Milieu des pecs'], ['Écarté couché haltères', 'Pectoraux', 'Milieu des pecs'],
  ['Écarté assis machine', 'Pectoraux', 'Milieu des pecs'], ['Écarté poulie vis-à-vis', 'Pectoraux', 'Milieu des pecs'],
  ['Écarté poulie basse vers haut', 'Pectoraux', 'Haut des pecs'], ['Dips (buste penché)', 'Pectoraux', 'Bas des pecs'],
  ['Pompes', 'Pectoraux', 'Milieu des pecs'], ['Pull-over haltère', 'Pectoraux', 'Milieu des pecs'],
  // Dos
  ['Tractions pronation', 'Dos', 'Grand dorsal (Largeur)'], ['Tractions supination', 'Dos', 'Grand dorsal (Largeur)'],
  ['Tirage Poitrine (Poulie)', 'Dos', 'Grand dorsal (Largeur)'], ['Tirage poitrine prise serrée', 'Dos', 'Grand dorsal (Largeur)'],
  ['Tirage Poitrine Un Bras', 'Dos', 'Grand dorsal (Largeur)'], ['Pull-over poulie bras tendus', 'Dos', 'Grand dorsal (Largeur)'],
  ['Rowing barre', 'Dos', 'Épaisseur (milieu du dos)'], ['Rowing haltère un bras', 'Dos', 'Épaisseur (milieu du dos)'],
  ['Rowing poulie assis', 'Dos', 'Épaisseur (milieu du dos)'], ['Rowing machine', 'Dos', 'Épaisseur (milieu du dos)'],
  ['Rowing T-bar', 'Dos', 'Épaisseur (milieu du dos)'], ['Kelso Shrugs Machine', 'Dos', 'Épaisseur (milieu du dos)'],
  ['Shrugs haltères', 'Dos', 'Trapèzes supérieurs'], ['Shrugs barre', 'Dos', 'Trapèzes supérieurs'],
  ['Soulevé de terre', 'Dos', 'Lombaires'], ['Extensions lombaires', 'Dos', 'Lombaires'], ['Good morning', 'Dos', 'Lombaires'],
  // Épaules
  ['Développé militaire barre', 'Épaules', 'Faisceau antérieur'], ['Développé épaules haltères', 'Épaules', 'Faisceau antérieur'],
  ['Shoulder Press Machine', 'Épaules', 'Faisceau antérieur'], ['Shoulder Press Circulaire', 'Épaules', 'Faisceau antérieur'],
  ['Élévations frontales', 'Épaules', 'Faisceau antérieur'], ['Élévations latérales haltères', 'Épaules', 'Faisceau latéral'],
  ['Élévations Latérales Machine', 'Épaules', 'Faisceau latéral'], ['Élévations latérales poulie', 'Épaules', 'Faisceau latéral'],
  ['Rowing menton', 'Épaules', 'Faisceau latéral'], ['Oiseau haltères', 'Épaules', 'Arrière d\'épaule'],
  ['Reverse Pec Deck', 'Épaules', 'Arrière d\'épaule'], ['Face pull', 'Épaules', 'Arrière d\'épaule'],
  // Biceps
  ['Curl barre', 'Biceps', 'Courte portion (biceps)'], ['Curl barre EZ', 'Biceps', 'Courte portion (biceps)'],
  ['Curl haltères', 'Biceps', 'Courte portion (biceps)'], ['Curl incliné haltères', 'Biceps', 'Longue portion (biceps)'],
  ['Curl pupitre machine', 'Biceps', 'Courte portion (biceps)'], ['Curl pupitre barre EZ', 'Biceps', 'Courte portion (biceps)'],
  ['Curl longue portion à la poulie', 'Biceps', 'Longue portion (biceps)'], ['Curl poulie basse', 'Biceps', 'Courte portion (biceps)'],
  ['Curl concentré', 'Biceps', 'Courte portion (biceps)'], ['Curl marteau', 'Biceps', 'Brachial'], ['Curl inversé', 'Biceps', 'Brachial'],
  // Triceps
  ['Extension triceps poulie (barre)', 'Triceps', 'Vastes du triceps'], ['Extension triceps corde', 'Triceps', 'Vastes du triceps'],
  ['Extension triceps unilatérale poulie', 'Triceps', 'Vastes du triceps'], ['Extension triceps au-dessus de la tête', 'Triceps', 'Longue portion (triceps)'],
  ['Barre au front', 'Triceps', 'Longue portion (triceps)'], ['Extension nuque haltère', 'Triceps', 'Longue portion (triceps)'],
  ['Dips (triceps)', 'Triceps', 'Vastes du triceps'], ['Dips machine', 'Triceps', 'Vastes du triceps'],
  ['Développé couché prise serrée', 'Triceps', 'Vastes du triceps'], ['Kickback triceps', 'Triceps', 'Vastes du triceps'],
  // Avant-bras
  ['Curl poignets', 'Avant-bras', 'Avant-bras'], ['Marche du fermier', 'Avant-bras', 'Avant-bras'],
  // Jambes
  ['Squat barre', 'Quadriceps', 'Quadriceps'], ['Front squat', 'Quadriceps', 'Quadriceps'], ['Hack squat', 'Quadriceps', 'Quadriceps'],
  ['Presse à cuisses', 'Quadriceps', 'Quadriceps'], ['Leg extension', 'Quadriceps', 'Quadriceps'], ['Fentes', 'Quadriceps', 'Quadriceps'],
  ['Squat bulgare', 'Quadriceps', 'Quadriceps'], ['Goblet squat', 'Quadriceps', 'Quadriceps'], ['Pendulum squat', 'Quadriceps', 'Quadriceps'],
  ['Leg curl allongé', 'Ischios / Fessiers', 'Ischios'], ['Leg curl assis', 'Ischios / Fessiers', 'Ischios'],
  ['Soulevé de terre jambes tendues', 'Ischios / Fessiers', 'Ischios'], ['Soulevé de terre roumain', 'Ischios / Fessiers', 'Ischios'],
  ['Hip thrust', 'Ischios / Fessiers', 'Grand fessier'], ['Glute bridge', 'Ischios / Fessiers', 'Grand fessier'],
  ['Kickback fessier poulie', 'Ischios / Fessiers', 'Grand fessier'], ['Abduction machine', 'Ischios / Fessiers', 'Moyen fessier'],
  ['Adduction machine', 'Adducteurs', 'Adducteurs'],
  ['Mollets debout machine', 'Mollets', 'Mollets'], ['Mollets assis', 'Mollets', 'Mollets'], ['Mollets à la presse', 'Mollets', 'Mollets'],
  // Abdominaux
  ['Crunch', 'Abdominaux', 'Grand droit'], ['Crunch Machine', 'Abdominaux', 'Grand droit'], ['Crunch poulie', 'Abdominaux', 'Grand droit'],
  ['Relevé de jambes suspendu', 'Abdominaux', 'Grand droit'], ['Gainage (planche)', 'Abdominaux', 'Grand droit'],
  ['Roue abdominale', 'Abdominaux', 'Grand droit'], ['Rotation buste poulie', 'Abdominaux', 'Obliques'], ['Gainage latéral', 'Abdominaux', 'Obliques'],
].map(([name, g, s]) => ({ id: 'x-' + slug(name), name, g, s }));

const allEx = () => [...EX_LIB, ...(DB.customEx || [])];
const exById = id => allEx().find(e => e.id === id) || { id, name: 'Exercice supprimé', g: 'Abdominaux', s: 'Grand droit' };

/* ============================================================
 * T2. Calculs
 * ============================================================ */
const e1rm = s => s.r > 0 ? (s.r === 1 ? s.w : s.w * (1 + s.r / 30)) : 0; // formule d'Epley
const fClock = sec => { sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`; };
const fMin = min => min >= 60 ? `${Math.floor(min / 60)}h${pad(Math.round(min % 60))}` : `${Math.round(min)} min`;
const fTon = kg => kg >= 1000 ? `${num(kg / 1000, 1)} t` : `${num(kg, 0)} kg`;
const restLabel = s => !s ? 'aucun' : s < 60 ? `${s} s` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60}` : `${s / 60} min`;
function relDay(t) {
  const d = Math.round((startOfDay(new Date()) - startOfDay(t)) / DAY);
  if (d === 0) return 'Aujourd\'hui'; if (d === 1) return 'Hier'; if (d > 1 && d < 7) return `Il y a ${d} jours`;
  return fDate(t, { day: 'numeric', month: 'short', year: 'numeric' });
}
const workoutsSorted = () => [...DB.workouts].sort((a, b) => a.start - b.start);
function wStats(w) {
  let sets = 0, ton = 0;
  for (const e of w.ex) for (const s of e.sets) { sets++; ton += (s.w || 0) * (s.r || 0); }
  return { sets, ton, exos: w.ex.length, min: (w.end - w.start) / 60000 };
}
function lastPerf(exId, before = Date.now()) {
  const ws = workoutsSorted();
  for (let i = ws.length - 1; i >= 0; i--) {
    if (ws[i].start >= before) continue;
    const e = ws[i].ex.find(x => x.ex === exId);
    if (e && e.sets.length) return e.sets;
  }
  return null;
}
function exHistory(exId) {
  return workoutsSorted().flatMap(w => {
    const e = w.ex.find(x => x.ex === exId); if (!e || !e.sets.length) return [];
    const best = e.sets.reduce((b, s) => e1rm(s) > e1rm(b) ? s : b, e.sets[0]);
    return [{ t: w.start, w, maxW: Math.max(...e.sets.map(s => s.w || 0)), e1rm: e1rm(best), vol: e.sets.reduce((s, x) => s + x.w * x.r, 0), best }];
  });
}
// Records battus par une séance (charge max ou 1RM estimé supérieurs à tout l'historique antérieur)
function workoutPRs(w) {
  const prs = [];
  for (const e of w.ex) {
    const prev = exHistory(e.ex).filter(h => h.t < w.start);
    if (!prev.length) continue;
    const maxW = Math.max(...e.sets.map(s => s.w || 0)), best1 = Math.max(...e.sets.map(e1rm));
    const pW = Math.max(...prev.map(h => h.maxW)), p1 = Math.max(...prev.map(h => h.e1rm));
    if (maxW > pW) prs.push({ ex: e.ex, kind: 'Charge', v: maxW });
    else if (best1 > p1 + 0.01) prs.push({ ex: e.ex, kind: '1RM estimé', v: best1 });
  }
  return prs;
}
function setsByGroup(from, to) {
  const out = {};
  for (const w of DB.workouts) if (w.start >= from && w.start < to) for (const e of w.ex) { const g = exById(e.ex).g; out[g] = (out[g] || 0) + e.sets.length; }
  return out;
}
const RANGES = { all: ['Tout', null], '1A': ['1A', 365], '6M': ['6M', 182], '3M': ['3M', 91], '1M': ['1M', 30] };
function makeBuckets(range, unit) {
  const now = new Date();
  const first = workoutsSorted()[0]?.start;
  let from = RANGES[range][1] ? now - RANGES[range][1] * DAY : (first || now - 90 * DAY);
  from = new Date(from);
  const out = [];
  if (unit === 'week') {
    for (let d = startOfWeek(from); d <= now; d = addDays(d, 7)) out.push({ t0: +d, t1: +addDays(d, 7), label: d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }), tip: 'Semaine du ' + fDate(d, { day: 'numeric', month: 'long' }) });
  } else {
    for (let d = new Date(from.getFullYear(), from.getMonth(), 1); d <= now; d = new Date(d.getFullYear(), d.getMonth() + 1, 1))
      out.push({ t0: +d, t1: +new Date(d.getFullYear(), d.getMonth() + 1, 1), label: d.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' }), tip: d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) });
  }
  return out;
}
const daysWithWorkout = () => new Set(DB.workouts.map(w => toDateInput(new Date(w.start))));

/* ============================================================
 * T3. Photos (IndexedDB, chiffrées si code PIN)
 * ============================================================ */
const PHOTO_CACHE = new Map();
function idb() {
  return idb._p ||= new Promise((res, rej) => {
    const r = indexedDB.open('gearrun-photos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('p');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function idbOp(mode, fn) {
  const db = await idb();
  return new Promise((res, rej) => { const tx = db.transaction('p', mode); const rq = fn(tx.objectStore('p')); tx.oncomplete = () => res(rq?.result); tx.onerror = () => rej(tx.error); });
}
async function putPhoto(id, dataUrl) {
  const v = CRYPTO ? { enc: 1, ...(await encryptJSON(dataUrl, CRYPTO.key)) } : dataUrl;
  await idbOp('readwrite', s => s.put(v, id)); PHOTO_CACHE.set(id, dataUrl);
}
async function getPhoto(id) {
  if (!id) return null;
  if (PHOTO_CACHE.has(id)) return PHOTO_CACHE.get(id);
  const v = await idbOp('readonly', s => s.get(id)).catch(() => null);
  if (!v) return null;
  const d = typeof v === 'string' ? v : CRYPTO ? await decryptJSON(v, CRYPTO.key).catch(() => null) : null;
  if (d) PHOTO_CACHE.set(id, d);
  return d;
}
async function delPhoto(id) { if (!id) return; PHOTO_CACHE.delete(id); await idbOp('readwrite', s => s.delete(id)).catch(() => {}); }
// Rechiffre toutes les photos après changement/retrait du code
async function rewrapPhotos(oldKey) {
  const ids = await idbOp('readonly', s => s.getAllKeys()).catch(() => []);
  for (const id of ids) {
    const v = await idbOp('readonly', s => s.get(id));
    const d = typeof v === 'string' ? v : oldKey ? await decryptJSON(v, oldKey).catch(() => null) : null;
    if (d) await putPhoto(id, d);
  }
}
async function cleanOrphanPhotos() {
  const used = new Set(DB.checkins.flatMap(c => Object.values(c.photos || {})));
  const ids = await idbOp('readonly', s => s.getAllKeys()).catch(() => []);
  for (const id of ids) if (!used.has(id)) await delPhoto(id);
}
async function exportPhotos() {
  const out = {};
  for (const id of DB.checkins.flatMap(c => Object.values(c.photos || {}))) { const d = await getPhoto(id); if (d) out[id] = d; }
  return out;
}
function hydratePhotos(root) {
  $$('img[data-photo]', root).forEach(async img => { const d = await getPhoto(img.dataset.photo); if (d) img.src = d; else img.alt = '—'; });
}
function compressImage(file, max = 1000, q = 0.75) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', q));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('image')); };
    img.src = url;
  });
}

/* ============================================================
 * T4. Apparence : palettes d'accent
 * ============================================================ */
const PALETTES = {
  violet: ['Violet', '#8b6cf6', '#6a4ce2', '#fff'],
  bleu: ['Bleu', '#338ced', '#257de0', '#fff'],
  emeraude: ['Émeraude', '#12b886', '#0b8a64', '#fff'],
  ambre: ['Ambre', '#e0a100', '#b77a00', '#1a1300'],
  corail: ['Corail', '#f06a5e', '#d64a3f', '#fff'],
};
function applyPalette() {
  const p = PALETTES[DB?.settings.palette] || PALETTES.violet;
  const dark = document.documentElement.dataset.theme !== 'light';
  document.documentElement.style.setProperty('--accent', dark ? p[1] : p[2]);
  document.documentElement.style.setProperty('--on-accent', p[3]);
}

/* ============================================================
 * T5. Onglet Séance : programmes + séance en cours
 * ============================================================ */
Object.assign(UI, {
  workoutOpen: false, openProg: new Set(), volOpen: true,
  trackSeg: 'progress', trackPage: null, range: '3M', bucket: 'week', exSel: null, exMetric: 'max',
  subGroup: 'all', subSel: null, bilanSeg: 'journal', bilanList: 'poids', evoMetric: 'kg', evoRange: 'all', histOpen: new Set(),
});

function lastDoneLabel(progId) {
  const w = workoutsSorted().filter(x => x.programId === progId).at(-1);
  return w ? relDay(w.start) : 'Jamais faite';
}
VIEWS.train = () => {
  if (DB.active && UI.workoutOpen) return workoutView();
  let h = '';
  if (DB.active) h += activeBanner();
  h += `<div class="sec-title">Mes séances</div>`;
  if (!DB.programs.length) {
    h += `<div class="card empty">Aucune séance enregistrée.<br>Crée ta première séance (ex. « Upper A ») avec ses exercices.
      <button class="btn primary block" data-act="prog-new">+ Nouvelle séance</button>
      <button class="btn block" style="margin-top:8px" data-act="prog-sample">Charger un exemple Upper / Lower</button></div>`;
  } else {
    h += `<div class="card" style="padding:4px 0">`;
    for (const p of DB.programs) {
      const open = UI.openProg.has(p.id);
      h += `<div class="prog"><div class="row prog-head">
        <button class="grow prog-name" data-act="prog-toggle" data-id="${p.id}"><b>${esc(p.name)}</b> <span class="chev ${open ? 'up' : ''}">⌄</span>
          <div class="small muted">${p.items.length} exercices · ${lastDoneLabel(p.id)}</div></button>
        <button class="play" data-act="wo-start" data-id="${p.id}" aria-label="Démarrer ${esc(p.name)}">▶</button>
        <button class="icon-btn" data-act="prog-edit" data-id="${p.id}" aria-label="Modifier">✎</button></div>
        ${open ? `<ol class="prog-items">${p.items.map((it, i) => { const x = exById(it.ex); return `<li><span class="num-badge sm">${i + 1}</span><div class="grow"><div class="title">${esc(x.name)}</div><div class="sub">${esc(x.g)}${it.note ? ` · <span style="color:var(--accent)">Note : ${esc(it.note)}</span>` : ''}</div></div><div class="right">${it.sets} × ${it.rmin}${it.rmax && it.rmax !== it.rmin ? '-' + it.rmax : ''}<br>${restLabel(it.rest)}</div></li>`; }).join('')}</ol>` : ''}
      </div>`;
    }
    h += `<button class="add-row" data-act="prog-new">＋ Nouvelle séance</button></div>`;
  }
  // Volume de la semaine
  const ws = startOfWeek(new Date());
  const vol = Object.entries(setsByGroup(+ws, +addDays(ws, 7))).sort((a, b) => b[1] - a[1]);
  const mx = Math.max(1, ...vol.map(v => v[1]));
  h += `<div class="card"><button class="row between" style="width:100%;background:none;border:0;padding:0;cursor:pointer" data-act="vol-toggle">
      <div class="row"><span class="ico-sq">📊</span><div style="text-align:left"><b>Volume semaine</b><div class="small muted">Séries par groupe · toutes séances</div></div></div><span class="chev ${UI.volOpen ? 'up' : ''}">⌄</span></button>
    ${UI.volOpen ? (vol.length ? `<div class="hbars">${vol.map(([g, n]) => `<div class="hbar"><span>${esc(g)}</span><div class="bar"><i style="width:${n / mx * 100}%;background:var(--accent)"></i></div><b class="num">${n} sér.</b></div>`).join('')}</div>` : '<p class="muted small" style="margin:12px 0 0">Aucune série cette semaine.</p>') : ''}</div>`;
  return h;
};
function activeBanner() {
  const a = DB.active;
  const done = a.ex.reduce((s, e) => s + e.sets.filter(x => x.done).length, 0);
  return `<button class="active-banner" data-act="wo-open"><span class="pulse"></span><div class="grow" style="text-align:left"><b>Séance en cours : ${esc(a.name)}</b><div class="small">${done} séries validées · <span data-elapsed>${fClock((Date.now() - a.start) / 1000)}</span></div></div><span>Reprendre ›</span></button>`;
}

function workoutView() {
  const a = DB.active;
  const tot = a.ex.reduce((s, e) => s + e.sets.length, 0), done = a.ex.reduce((s, e) => s + e.sets.filter(x => x.done).length, 0);
  let h = `<div class="wo-head"><div class="grow" style="min-width:0"><div class="wo-title">${esc(a.name)}</div>
      <div class="small muted">${a.ex.length} exercices · ${done}/${tot} séries</div></div>
      <span class="time-chip">⏱ <span data-elapsed>${fClock((Date.now() - a.start) / 1000)}</span></span>
      <button class="icon-btn" data-act="wo-min" aria-label="Réduire">⌄</button>
      <button class="icon-btn" data-act="wo-cancel" aria-label="Abandonner">✕</button></div>
    <div class="bar" style="margin:0 2px 6px"><i style="width:${tot ? done / tot * 100 : 0}%;background:var(--accent)"></i></div>`;
  a.ex.forEach((e, i) => {
    const x = exById(e.ex), prev = lastPerf(e.ex, a.start), ed = e.sets.filter(s => s.done).length;
    h += `<div class="card wo-ex ${ed === e.sets.length && ed ? 'complete' : ''}">
      <div class="row" style="align-items:flex-start"><span class="num-badge">${i + 1}</span><div class="grow" style="min-width:0">
        <div class="title" style="font-size:16px">${esc(x.name)}</div>
        <div class="row wrap" style="gap:6px;margin-top:5px"><button class="rest-chip" data-act="wo-rest" data-ei="${i}">⏱ Repos ${restLabel(e.rest)}</button>${e.target ? `<span class="badge">${esc(e.target)}</span>` : ''}</div></div>
        <span class="muted num" style="margin-top:2px">${ed}/${e.sets.length}</span>
        <button class="icon-btn sm" data-act="wo-exmenu" data-ei="${i}" aria-label="Options">⋯</button></div>
      ${e.pnote ? `<div class="small" style="color:var(--accent);margin-top:8px">Note : ${esc(e.pnote)}</div>` : ''}
      ${prev ? `<div class="small muted" style="margin-top:4px">Dernière fois : ${prev.map(s => `${num(s.w, 2)} kg × ${s.r}`).join(' · ')}</div>` : ''}
      <table class="sets"><thead><tr><th>#</th><th>Charge (kg)</th><th>Reps</th><th></th></tr></thead><tbody>
      ${e.sets.map((s, j) => `<tr class="${s.done ? 'done' : ''}"><td class="muted">${j + 1}</td>
        <td><input type="text" inputmode="decimal" autocomplete="off" data-wo="${i}.${j}.w" value="${String(s.w ?? '').replace('.', ',')}" placeholder="${prev?.[j]?.w != null ? num(prev[j].w, 2) : '–'}"></td>
        <td><input type="text" inputmode="numeric" autocomplete="off" data-wo="${i}.${j}.r" value="${s.r ?? ''}" placeholder="${prev?.[j]?.r ?? '–'}"></td>
        <td><button class="check ${s.done ? 'on' : ''}" data-act="wo-check" data-ei="${i}" data-si="${j}" aria-label="Valider la série ${j + 1}">✓</button></td></tr>`).join('')}
      </tbody></table>
      <div class="row" style="margin-top:10px;gap:6px"><button class="btn sm" data-act="wo-addset" data-ei="${i}">+ Série</button>${e.sets.length > 1 ? `<button class="btn sm" data-act="wo-delset" data-ei="${i}" aria-label="Retirer une série">−</button>` : ''}
        <input class="note-in grow" data-wo="${i}.note" value="${esc(e.note || '')}" placeholder="Note (réglage, sensations…)"></div></div>`;
  });
  h += `<button class="btn block" data-act="wo-addex">+ Ajouter un exercice</button>
    <div class="rest-bar" id="rest-bar" ${a.restEnd ? '' : 'hidden'}><div class="rest-prog"><i id="rest-prog"></i></div>
      <div class="row between"><div><div class="small muted">Repos</div><b id="rest-left" class="num" style="font-size:24px">${fClock(((a.restEnd || 0) - Date.now()) / 1000)}</b></div>
      <div class="row" style="gap:6px"><button class="btn sm" data-act="rest-add" data-d="-15">−15 s</button><button class="btn sm" data-act="rest-add" data-d="15">+15 s</button><button class="btn sm primary" data-act="rest-skip">Passer</button></div></div></div>
    <div class="wo-finish"><button class="btn primary block big" data-act="wo-finish">✓ Terminer la séance</button></div>`;
  return h;
}
AFTER.train = () => { if (DB.active && UI.workoutOpen) keepAwake(true); };

let saveT; const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(save, 400); };
document.addEventListener('input', e => {
  const k = e.target.dataset?.wo; if (!k || !DB?.active) return;
  const [i, j, f] = k.split('.');
  const ex = DB.active.ex[+i]; if (!ex) return;
  if (j === 'note') ex.note = e.target.value;
  else ex.sets[+j][f] = e.target.value.replace(',', '.');
  saveSoon();
});

let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => (wakeLock = null)); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { /* non disponible */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && DB?.active && UI.workoutOpen && TAB === 'train') keepAwake(true); });

let audioCtx = null;
function beep() {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25].forEach(d => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(audioCtx.destination); o.start(audioCtx.currentTime + d); o.stop(audioCtx.currentTime + d + 0.15); });
  } catch { /* son indisponible */ }
}
setInterval(() => {
  const a = DB?.active; if (!a) return;
  $$('[data-elapsed]').forEach(el => (el.textContent = fClock((Date.now() - a.start) / 1000)));
  const bar = $('#rest-bar');
  if (a.restEnd) {
    const left = (a.restEnd - Date.now()) / 1000;
    if (left <= 0) {
      a.restEnd = null; saveSoon(); if (bar) bar.hidden = true;
      navigator.vibrate?.([250, 120, 250]); beep(); toast('Repos terminé 💪');
      return;
    }
    if (bar) { bar.hidden = false; $('#rest-left').textContent = fClock(left); $('#rest-prog').style.width = Math.min(100, 100 * left / (a.restFor || 1)) + '%'; }
  } else if (bar) bar.hidden = true;
}, 500);

function startWorkout(progId) {
  const p = DB.programs.find(x => x.id === progId);
  const go2 = () => {
    DB.active = {
      id: uid(), programId: p?.id || null, name: p?.name || 'Séance libre', start: Date.now(), restEnd: null, restFor: 0,
      ex: (p?.items || []).map(it => ({ ex: it.ex, rest: it.rest, note: '', pnote: it.note || '', target: `${it.sets} × ${it.rmin}${it.rmax && it.rmax !== it.rmin ? '-' + it.rmax : ''}`, sets: Array.from({ length: Math.max(1, it.sets) }, () => ({ w: '', r: '', done: false })) })),
    };
    UI.workoutOpen = true; save(); closeSheet(); go('train');
  };
  if (DB.active) { if (!confirm(`Une séance (${DB.active.name}) est déjà en cours. L'abandonner et démarrer celle-ci ?`)) return; }
  go2();
}
function finishWorkout() {
  const a = DB.active;
  const pending = a.ex.reduce((s, e) => s + e.sets.filter(x => !x.done).length, 0);
  const ex = a.ex.map(e => ({ ex: e.ex, rest: e.rest, note: e.note || '', sets: e.sets.filter(s => s.done).map(s => ({ w: parseFloat(s.w) || 0, r: parseInt(s.r) || 0 })) })).filter(e => e.sets.length);
  if (!ex.length) { if (confirm('Aucune série validée. Abandonner cette séance ?')) { DB.active = null; UI.workoutOpen = false; keepAwake(false); save(); go('train'); } return; }
  if (pending && !confirm(`${pending} série(s) non validée(s) ne seront pas enregistrées. Terminer la séance ?`)) return;
  const w = { id: a.id, programId: a.programId, name: a.name, start: a.start, end: Date.now(), ex };
  const prs = workoutPRs(w), st = wStats(w);
  DB.workouts.push(w); DB.active = null; UI.workoutOpen = false; keepAwake(false); save();
  go('train');
  openSheet(`<div style="text-align:center"><div style="font-size:44px">🏁</div><h2>Séance terminée !</h2><p class="muted" style="margin:0">${esc(w.name)} · ${fDate(w.start, { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
    <div class="stats" style="margin-top:16px"><div class="stat"><div class="label">Durée</div><div class="value">${fMin(st.min)}</div></div><div class="stat"><div class="label">Tonnage</div><div class="value">${fTon(st.ton)}</div></div><div class="stat"><div class="label">Séries</div><div class="value">${st.sets}</div></div></div>
    ${prs.length ? `<div class="card" style="margin-top:14px"><h2>🏆 Records battus</h2><ul class="list">${prs.map(p => `<li class="item" style="cursor:default"><div class="grow"><div class="title">${esc(exById(p.ex).name)}</div><div class="sub">${p.kind}</div></div><div class="right"><b style="color:var(--text-primary)">${num(p.v, 1)} kg</b></div></li>`).join('')}</ul></div>` : ''}
    <button class="btn primary block" style="margin-top:14px" data-act="sheet-close">Super</button>`);
}

function restSheet(ei) {
  const e = DB.active.ex[ei];
  const opts = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];
  openSheet(`<h2>Temps de repos</h2><p class="muted small" style="margin:0">${esc(exById(e.ex).name)}</p>
    <div class="chips" style="margin-top:14px">${opts.map(s => `<button class="chip ${e.rest === s ? 'on' : ''}" data-r="${s}">${restLabel(s)}</button>`).join('')}</div>`, root => {
    $$('.chip', root).forEach(b => b.onclick = () => { e.rest = +b.dataset.r; save(); closeSheet(); render(); });
  });
}
function exMenu(ei) {
  const a = DB.active, e = a.ex[ei];
  openSheet(`<h2>${esc(exById(e.ex).name)}</h2>
    <div class="list-actions">
      <button class="btn block" data-m="replace">🔁 Remplacer l'exercice</button>
      ${ei > 0 ? '<button class="btn block" data-m="up">⬆️ Monter</button>' : ''}
      ${ei < a.ex.length - 1 ? '<button class="btn block" data-m="down">⬇️ Descendre</button>' : ''}
      <button class="btn block" data-m="progress">📈 Voir la progression</button>
      <button class="btn danger block" data-m="remove">Retirer de la séance</button></div>`, root => {
    $$('[data-m]', root).forEach(b => b.onclick = () => {
      const m = b.dataset.m;
      if (m === 'replace') return openExPicker(id => { e.ex = id; save(); closeSheet(); render(); }, () => exMenu(ei));
      if (m === 'up' || m === 'down') { const j = m === 'up' ? ei - 1 : ei + 1; [a.ex[ei], a.ex[j]] = [a.ex[j], a.ex[ei]]; }
      if (m === 'remove') { if (!confirm('Retirer cet exercice de la séance en cours ?')) return; a.ex.splice(ei, 1); }
      if (m === 'progress') { UI.exSel = e.ex; UI.trackSeg = 'progress'; UI.trackPage = 'exprog'; UI.workoutOpen = false; closeSheet(); return go('track'); }
      save(); closeSheet(); render();
    });
  });
}

/* ---------- Sélecteur d'exercice & bibliothèque ---------- */
function openExPicker(onPick, onBack, manage = false) {
  let q = '', grp = 'all';
  openSheet(`<div class="row between"><h2>${manage ? 'Bibliothèque' : 'Choisir un exercice'}</h2>${onBack ? '<button class="btn sm" data-back>Retour</button>' : ''}</div>
    <label class="field" style="margin-top:6px"><input type="search" id="ex-q" placeholder="Rechercher (ex. curl, squat…)" autocomplete="off"></label>
    <div class="chips scroll" id="ex-g"><button class="chip on" data-g="all">Tous</button>${GROUP_NAMES.map(g => `<button class="chip" data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div>
    <ul class="list" id="ex-list" style="margin-top:8px"></ul>
    <button class="btn block" style="margin-top:10px" data-custom>+ Créer un exercice personnalisé</button>`, root => {
    const draw = () => {
      const n = q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const list = allEx().filter(x => (grp === 'all' || x.g === grp) && (!n || x.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(n)))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      $('#ex-list', root).innerHTML = list.map(x => `<li class="item" data-id="${x.id}"><div class="grow"><div class="title">${esc(x.name)}</div><div class="sub">${esc(x.g)} · ${esc(x.s)}</div></div>${x.id.startsWith('c-') ? '<span class="badge">Perso</span>' : ''}</li>`).join('') || '<li class="empty">Aucun résultat</li>';
      $$('#ex-list .item', root).forEach(li => li.onclick = () => {
        const id = li.dataset.id;
        if (manage) { if (id.startsWith('c-')) customExForm(DB.customEx.find(x => x.id === id), () => openExPicker(onPick, onBack, manage)); return; }
        onPick(id);
      });
    };
    $('#ex-q', root).oninput = e => { q = e.target.value; draw(); };
    $$('#ex-g .chip', root).forEach(b => b.onclick = () => { grp = b.dataset.g; $$('#ex-g .chip', root).forEach(x => x.classList.toggle('on', x === b)); draw(); });
    const back = root.querySelector('[data-back]'); if (back) back.onclick = onBack;
    root.querySelector('[data-custom]').onclick = () => customExForm(null, () => openExPicker(onPick, onBack, manage), manage ? null : onPick);
    draw();
  });
}
function customExForm(existing, onBack, onCreated) {
  const x = existing || { id: 'c-' + uid(), name: '', g: 'Pectoraux', s: 'Milieu des pecs' };
  const subsOf = g => MUSCLES.find(m => m[0] === g)[2];
  openSheet(`<h2>${existing ? 'Modifier l\'exercice' : 'Exercice personnalisé'}</h2>
    <label class="field"><span>Nom</span><input name="name" value="${esc(x.name)}" placeholder="ex. Tirage Poitrine Un Bras"></label>
    <label class="field"><span>Groupe musculaire</span><select name="g">${GROUP_NAMES.map(g => `<option ${g === x.g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></label>
    <label class="field"><span>Sous-muscle principal</span><select name="s"></select></label>
    <div class="btn-row"><button class="btn" data-back>Retour</button>${existing ? '<button class="btn danger" data-del>Supprimer</button>' : ''}<button class="btn primary" data-save>Enregistrer</button></div>`, root => {
    const gs = root.querySelector('[name=g]'), ss = root.querySelector('[name=s]');
    const fill = () => { ss.innerHTML = subsOf(gs.value).map(s => `<option ${s === x.s ? 'selected' : ''}>${esc(s)}</option>`).join(''); };
    gs.onchange = fill; fill();
    root.querySelector('[data-back]').onclick = onBack;
    root.querySelector('[data-save]').onclick = () => {
      const name = val(root, 'name'); if (!name) return toast('Donne un nom à l\'exercice');
      upsert('customEx', { id: x.id, name, g: gs.value, s: ss.value });
      onCreated ? onCreated(x.id) : onBack();
    };
    const del = root.querySelector('[data-del]');
    if (del) del.onclick = () => {
      if (DB.programs.some(p => p.items.some(i => i.ex === x.id)) || DB.workouts.some(w => w.ex.some(e => e.ex === x.id))) return toast('Exercice utilisé : impossible de le supprimer');
      if (!confirm('Supprimer cet exercice ?')) return;
      DB.customEx = DB.customEx.filter(c => c.id !== x.id); save(); onBack();
    };
  });
}

/* ---------- Éditeur de programme ---------- */
let EDIT_PROG = null;
function progEditor(prog) {
  if (prog !== undefined) EDIT_PROG = prog ? structuredClone(prog) : { id: uid(), name: '', items: [], isNew: true };
  const p = EDIT_PROG;
  const rests = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];
  openSheet(`<h2>${p.isNew ? 'Nouvelle séance' : 'Modifier la séance'}</h2>
    <label class="field"><span>Nom de la séance</span><input name="pname" value="${esc(p.name)}" placeholder="ex. Upper A, Push, Jambes…"></label>
    <div class="sec-title" style="margin:6px 0">${p.items.length} exercice(s)</div>
    ${p.items.map((it, i) => `<div class="card pe-item" data-i="${i}" style="margin:8px 0;padding:12px">
      <div class="row"><span class="num-badge sm">${i + 1}</span><div class="grow"><b>${esc(exById(it.ex).name)}</b><div class="small muted">${esc(exById(it.ex).g)}</div></div>
        <button class="icon-btn sm" data-mv="-1" ${i === 0 ? 'disabled' : ''} aria-label="Monter">↑</button><button class="icon-btn sm" data-mv="1" ${i === p.items.length - 1 ? 'disabled' : ''} aria-label="Descendre">↓</button><button class="icon-btn sm" data-rm aria-label="Retirer">✕</button></div>
      <div class="grid3" style="gap:0 8px"><label class="field"><span>Séries</span><input type="number" min="1" inputmode="numeric" data-f="sets" value="${it.sets}"></label>
        <label class="field"><span>Reps min</span><input type="number" min="1" inputmode="numeric" data-f="rmin" value="${it.rmin}"></label>
        <label class="field"><span>Reps max</span><input type="number" min="1" inputmode="numeric" data-f="rmax" value="${it.rmax ?? ''}"></label></div>
      <div class="grid2"><label class="field" style="margin-top:0"><span>Repos</span><select data-f="rest">${rests.map(s => `<option value="${s}" ${+it.rest === s ? 'selected' : ''}>${restLabel(s)}</option>`).join('')}</select></label>
        <label class="field" style="margin-top:0"><span>Note</span><input data-f="note" value="${esc(it.note || '')}" placeholder="ex. position 5"></label></div></div>`).join('')}
    <button class="btn block" data-addex>+ Ajouter un exercice</button>
    <div class="btn-row">${p.isNew ? '' : '<button class="btn danger" data-del>Supprimer</button>'}<button class="btn primary" data-save>Enregistrer</button></div>`, root => {
    root.querySelector('[name=pname]').oninput = e => (p.name = e.target.value);
    $$('.pe-item', root).forEach(card => {
      const it = p.items[+card.dataset.i];
      $$('[data-f]', card).forEach(inp => inp.oninput = inp.onchange = () => { const f = inp.dataset.f; it[f] = f === 'note' ? inp.value : (parseInt(inp.value) || (f === 'rmax' ? null : f === 'rest' ? 0 : 1)); });
      $$('[data-mv]', card).forEach(b => b.onclick = () => { const i = +card.dataset.i, j = i + +b.dataset.mv; [p.items[i], p.items[j]] = [p.items[j], p.items[i]]; progEditor(); });
      card.querySelector('[data-rm]').onclick = () => { p.items.splice(+card.dataset.i, 1); progEditor(); };
    });
    root.querySelector('[data-addex]').onclick = () => openExPicker(id => { p.items.push({ ex: id, sets: 3, rmin: 8, rmax: 12, rest: 120, note: '' }); progEditor(); }, () => progEditor());
    root.querySelector('[data-save]').onclick = () => {
      if (!p.name.trim()) return toast('Donne un nom à la séance');
      if (!p.items.length) return toast('Ajoute au moins un exercice');
      const { isNew, ...rec } = p; rec.name = rec.name.trim(); void isNew;
      upsert('programs', rec); EDIT_PROG = null; closeSheet(); toast('Séance enregistrée'); render();
    };
    const del = root.querySelector('[data-del]');
    if (del) del.onclick = () => { if (!confirm('Supprimer cette séance ? (l\'historique est conservé)')) return; DB.programs = DB.programs.filter(x => x.id !== p.id); save(); closeSheet(); render(); };
  });
}
function loadSamplePrograms() {
  const it = (name, sets, rmin, rmax, rest, note = '') => ({ ex: 'x-' + slug(name), sets, rmin, rmax, rest, note });
  DB.programs.push(
    { id: uid(), name: 'Upper A', items: [it('Élévations Latérales Machine', 3, 6, 12, 120), it('Tirage Poitrine (Poulie)', 2, 6, 10, 150), it('Tirage Poitrine Un Bras', 2, 6, 10, 120), it('Curl pupitre machine', 2, 4, 12, 120), it('Chest Press incliné', 2, 6, 10, 150), it('Écarté (machine)', 1, 6, 10, 120), it('Shoulder Press Circulaire', 2, 8, 12, 150), it('Extension triceps unilatérale poulie', 2, 6, 10, 120), it('Kelso Shrugs Machine', 2, 6, 10, 120)] },
    { id: uid(), name: 'Lower A', items: [it('Leg curl assis', 3, 6, 10, 120), it('Hack squat', 3, 6, 10, 180), it('Leg extension', 2, 8, 12, 120), it('Soulevé de terre roumain', 2, 6, 10, 180), it('Adduction machine', 2, 8, 12, 90), it('Mollets debout machine', 3, 8, 12, 90), it('Crunch Machine', 3, 10, 15, 60)] },
    { id: uid(), name: 'Upper B', items: [it('Développé incliné haltères', 3, 6, 10, 150), it('Rowing poulie assis', 3, 6, 10, 150), it('Élévations latérales poulie', 3, 8, 15, 90), it('Reverse Pec Deck', 2, 10, 15, 90), it('Curl incliné haltères', 2, 8, 12, 90), it('Extension triceps corde', 2, 8, 12, 90)] },
    { id: uid(), name: 'Lower B', items: [it('Presse à cuisses', 3, 8, 12, 180), it('Leg curl allongé', 3, 8, 12, 120), it('Squat bulgare', 2, 8, 12, 120), it('Hip thrust', 3, 8, 12, 120), it('Mollets assis', 3, 10, 15, 90), it('Relevé de jambes suspendu', 3, 10, 15, 60)] },
  );
  save(); render(); toast('4 séances d\'exemple ajoutées — modifie-les à ton goût');
}

/* ============================================================
 * T6. Onglet Suivi : Progrès · Bilan · Historique
 * ============================================================ */
VIEWS.track = () => {
  const segs = [['progress', 'Progrès'], ['bilan', 'Bilan'], ['history', 'Historique']];
  let h = `<div class="seg" id="track-seg" style="margin-bottom:6px">${segs.map(([k, l]) => `<button data-s="${k}" class="${UI.trackSeg === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  if (UI.trackSeg === 'progress') h += UI.trackPage ? PAGES[UI.trackPage].html() : progressHome();
  if (UI.trackSeg === 'bilan') h += bilanView();
  if (UI.trackSeg === 'history') h += historyView();
  return h;
};
AFTER.track = v => {
  $$('#track-seg button', v).forEach(b => b.onclick = () => { UI.trackSeg = b.dataset.s; UI.trackPage = null; render(); window.scrollTo(0, 0); });
  if (UI.trackSeg === 'progress' && UI.trackPage) PAGES[UI.trackPage].after(v);
  if (UI.trackSeg === 'bilan') bilanAfter(v);
  $$('[data-range]', v).forEach(b => b.onclick = () => { UI[b.dataset.rk || 'range'] = b.dataset.range; render(); });
  $$('[data-bucket]', v).forEach(b => b.onclick = () => { UI.bucket = b.dataset.bucket; render(); });
  hydratePhotos(v);
};
const rangeChips = (key = 'range') => `<div class="seg small-seg">${Object.entries(RANGES).map(([k, [l]]) => `<button data-range="${k}" data-rk="${key}" class="${UI[key] === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const bucketSeg = () => `<div class="seg small-seg" style="width:130px;margin-left:auto"><button data-bucket="week" class="${UI.bucket === 'week' ? 'on' : ''}">Sem</button><button data-bucket="month" class="${UI.bucket === 'month' ? 'on' : ''}">Mois</button></div>`;
const pageHead = (title, sub) => `<div class="row" style="margin:12px 0 4px"><button class="icon-btn" data-act="page-back" aria-label="Retour">←</button><div><div class="page-title">${title}</div><div class="small muted">${sub}</div></div></div>`;

function sevenDays() {
  const days = daysWithWorkout(), out = [];
  for (let i = 6; i >= 0; i--) { const d = addDays(startOfDay(new Date()), -i); out.push({ d, on: days.has(toDateInput(d)) }); }
  return out;
}
function sevenDaysCard() {
  const s = sevenDays(), from = +addDays(startOfDay(new Date()), -6);
  const n = DB.workouts.filter(w => w.start >= from).length;
  return `<div class="card"><b>7 derniers jours</b><div class="small muted">${n} séance(s) · ${s.filter(x => x.on).length} jour(s) actif(s)</div>
    <div class="days7">${s.map(x => `<div class="d7 ${x.on ? 'on' : ''} ${sameDay(x.d, new Date()) ? 'today' : ''}"><span>${WD[x.d.getDay()][0]}</span><i>${x.d.getDate()}</i></div>`).join('')}</div></div>`;
}
function progressHome() {
  const g = DB.goals, ws = +startOfWeek(new Date()), wk = DB.workouts.filter(w => w.start >= ws).length;
  const items = [
    ['exprog', '📈', 'Progrès par exercice', 'Charge max, 1RM estimé et volume par séance.'],
    ['regularity', '🔥', 'Régularité', 'Calendrier d\'activité sur les 12 derniers mois.'],
    ['submuscle', '🧩', 'Séries par sous-muscle', 'Répartition détaillée par faisceau et région.'],
    ['groups', '📊', 'Séries par groupe musculaire', 'Volume hebdomadaire ou mensuel par région.'],
    ['hours', '⏱️', 'Heures d\'entraînement', 'Durée d\'entraînement dans le temps.'],
  ];
  return `<div class="page-title" style="margin:12px 4px 0">Progrès</div><div class="small muted" style="margin:0 4px">${DB.workouts.length} séance(s) enregistrée(s)</div>
    ${sevenDaysCard()}
    <div class="card"><div class="row between"><b>Objectif de la semaine</b><span class="num"><b>${wk}</b> / ${g.sessions} séances</span></div><div class="bar" style="margin-top:10px"><i style="width:${Math.min(100, wk / g.sessions * 100)}%;background:var(--accent)"></i></div></div>
    <div class="sec-title">Statistiques avancées</div>
    <div class="card" style="padding:4px 14px"><ul class="list">${items.map(([k, ic, t, s]) => `<li class="item" data-act="page" data-p="${k}"><span class="ico">${ic}</span><div class="grow"><div class="title">${t}</div><div class="sub">${s}</div></div><span class="right">›</span></li>`).join('')}</ul></div>`;
}

const PAGES = {};
PAGES.exprog = {
  html() {
    const used = [...new Set(workoutsSorted().flatMap(w => w.ex.map(e => e.ex)))];
    if (!used.length) return pageHead('Progrès par exercice', '0 exercice suivi') + '<div class="card empty">Termine une séance pour voir ta progression.</div>';
    if (!used.includes(UI.exSel)) UI.exSel = workoutsSorted().at(-1).ex[0].ex;
    const x = exById(UI.exSel), hist = exHistory(UI.exSel);
    const metric = { max: ['Charge max', 'maxW', 'kg'], e1rm: ['1RM estimé', 'e1rm', 'kg'], vol: ['Volume', 'vol', 'kg'] }[UI.exMetric];
    const last = hist.at(-1);
    const recW = Math.max(...hist.map(h => h.maxW)), rec1 = Math.max(...hist.map(h => h.e1rm)), recV = Math.max(...hist.map(h => h.vol));
    return pageHead('Progrès par exercice', `${used.length} exercice(s) suivi(s)`) + `
      <div class="card row"><span class="ico-sq">🏋️</span><div class="grow" style="min-width:0"><div class="small muted">${esc(x.g)} · ${esc(x.s)}</div>
        <select id="ex-sel" class="inline-select">${used.map(id => `<option value="${id}" ${id === UI.exSel ? 'selected' : ''}>${esc(exById(id).name)}</option>`).join('')}</select></div></div>
      <div class="seg" id="metric-seg">${[['max', 'Charge max'], ['e1rm', '1RM estimé'], ['vol', 'Volume']].map(([k, l]) => `<button data-m="${k}" class="${UI.exMetric === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="card"><div class="row between"><div><b>${esc(x.name)}</b><div class="small muted">${hist.length} séance(s)</div></div>
        <div style="text-align:right"><div class="small muted">DERNIÈRE VALEUR</div><b style="color:var(--accent);font-size:20px">${num(last[metric[1]], 1)} ${metric[2]}</b></div></div>
        <div id="ex-chart" style="margin-top:10px"></div></div>
      <div class="stats two">
        <div class="stat"><div class="label">Record charge</div><div class="value">${num(recW, 2)} <small>kg</small></div></div>
        <div class="stat"><div class="label">1RM estimé max</div><div class="value">${num(rec1, 1)} <small>kg</small></div></div>
        <div class="stat"><div class="label">Meilleur volume</div><div class="value">${fTon(recV)}</div></div>
        <div class="stat"><div class="label">Progression charge</div><div class="value">${hist.length > 1 ? (last.maxW - hist[0].maxW >= 0 ? '+' : '') + num(last.maxW - hist[0].maxW, 2) : '–'} <small>kg</small></div></div></div>
      <div class="card"><h2>Historique</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Séries</th><th>Meilleure</th><th>Volume</th></tr></thead><tbody>
        ${[...hist].reverse().map(h => `<tr><td>${fDate(h.t, { day: 'numeric', month: 'short' })}</td><td class="muted">${h.w.ex.find(e => e.ex === UI.exSel).sets.map(s => `${num(s.w, 2)}×${s.r}`).join(', ')}</td><td class="n">${num(h.best.w, 2)}×${h.best.r}</td><td class="n">${num(h.vol, 0)}</td></tr>`).join('')}</tbody></table></div></div>
      <p class="small muted" style="margin:0 4px">1RM estimé = formule d'Epley : charge × (1 + reps / 30).</p>`;
  },
  after(v) {
    const sel = $('#ex-sel', v); if (!sel) return;
    sel.onchange = () => { UI.exSel = sel.value; render(); };
    $$('#metric-seg button', v).forEach(b => b.onclick = () => { UI.exMetric = b.dataset.m; render(); });
    const hist = exHistory(UI.exSel), k = { max: 'maxW', e1rm: 'e1rm', vol: 'vol' }[UI.exMetric];
    const pts = hist.map(h => [h.t, h[k]]);
    drawChart($('#ex-chart', v), { series: [{ name: exById(UI.exSel).name, color: 'var(--accent)', pts, dots: true }], xMin: pts[0][0], xMax: pts.at(-1)[0], unit: 'kg', height: 210, auto: true, fmtTip: t => fDate(t, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) });
  },
};
PAGES.regularity = {
  html() {
    const now = Date.now(), yearAgo = now - 365 * DAY;
    const perDay = {};
    for (const w of DB.workouts) if (w.start >= yearAgo) { const k = toDateInput(new Date(w.start)); perDay[k] = (perDay[k] || 0) + wStats(w).sets; }
    const days12 = Object.keys(perDay).length;
    // série de semaines consécutives avec au moins une séance
    let streak = 0, wk = startOfWeek(new Date());
    const hasWeek = d => DB.workouts.some(w => w.start >= +d && w.start < +addDays(d, 7));
    if (!hasWeek(wk)) wk = addDays(wk, -7);
    while (hasWeek(wk)) { streak++; wk = addDays(wk, -7); }
    const first = workoutsSorted()[0]?.start;
    const weeks = first ? Math.max(1, (now - Math.max(first, yearAgo)) / (7 * DAY)) : 1;
    const avg = DB.workouts.filter(w => w.start >= yearAgo).length / weeks;
    // grille : colonnes = semaines (lundi→dimanche)
    const start = addDays(startOfWeek(new Date(yearAgo)), 0);
    let cols = '', months = '', lastM = -1;
    for (let c = 0, d = start; d <= new Date(); c++) {
      let cells = '';
      const m = d.getMonth();
      months += `<span>${m !== lastM ? d.toLocaleDateString('fr-FR', { month: 'short' }) : ''}</span>`; lastM = m;
      for (let r = 0; r < 7; r++, d = addDays(d, 1)) {
        const k = toDateInput(d), n = perDay[k] || 0, fut = d > new Date();
        const lvl = n === 0 ? 0 : n < 10 ? 1 : n < 18 ? 2 : n < 26 ? 3 : 4;
        cells += `<i class="hm l${lvl} ${fut ? 'fut' : ''}" data-d="${k}" data-n="${n}"></i>`;
      }
      cols += `<div class="hm-col">${cells}</div>`;
    }
    return pageHead('Régularité', `${days12} jour(s) d'entraînement sur les 12 derniers mois`) + `
      <div class="stats"><div class="stat"><div class="label">12 mois</div><div class="value" style="color:var(--accent)">${days12} j</div></div>
      <div class="stat"><div class="label">Série</div><div class="value" style="color:var(--good)">${streak} sem.</div></div>
      <div class="stat"><div class="label">Moy.</div><div class="value">${num(avg, 1)} <small>/sem</small></div></div></div>
      <div class="card"><b>🔥 Régularité</b><div class="small muted">Séries effectuées par jour</div>
        <div class="hm-wrap" id="hm-wrap"><div class="hm-months">${months}</div><div class="hm-grid">${cols}</div></div>
        <div class="row between small muted" style="margin-top:8px"><span id="hm-info">Appuie sur un jour</span><span class="row" style="gap:3px">Moins <i class="hm l0"></i><i class="hm l1"></i><i class="hm l2"></i><i class="hm l3"></i><i class="hm l4"></i> Plus</span></div></div>`;
  },
  after(v) {
    const wrap = $('#hm-wrap', v); if (wrap) wrap.scrollLeft = wrap.scrollWidth;
    $$('.hm[data-d]', v).forEach(c => c.onclick = () => {
      const d = new Date(c.dataset.d + 'T12:00'), ws = DB.workouts.filter(w => sameDay(w.start, d));
      $('#hm-info', v).textContent = `${fDate(d, { weekday: 'short', day: 'numeric', month: 'short' })} : ${ws.length ? ws.map(w => w.name).join(', ') + ' · ' + c.dataset.n + ' séries' : 'repos'}`;
    });
  },
};
PAGES.submuscle = {
  html() {
    const buckets = makeBuckets(UI.range, UI.bucket), from = buckets[0]?.t0 ?? Date.now(), to = Date.now() + DAY;
    const counts = {};
    for (const w of DB.workouts) if (w.start >= from && w.start < to) for (const e of w.ex) { const s = exById(e.ex).s; counts[s] = (counts[s] || 0) + e.sets.length; }
    const subs = ALL_SUBS.filter(x => UI.subGroup === 'all' || x.g === UI.subGroup).map(x => ({ ...x, n: counts[x.s] || 0 })).sort((a, b) => b.n - a.n);
    if (!UI.subSel) UI.subSel = subs.filter(x => x.n).slice(0, 2).map(x => x.s);
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    return pageHead('Par sous-muscle', 'Séries effectives par faisceau musculaire') + `
      <div class="card"><b>🧩 Séries par sous-muscle</b><div class="small muted">${total} séries effectives</div>
        <div style="margin-top:10px">${rangeChips()}</div><div style="margin-top:8px">${bucketSeg()}</div>
        <div class="chips scroll" id="sub-g" style="margin-top:10px"><button class="chip ${UI.subGroup === 'all' ? 'on' : ''}" data-g="all">Tout</button>${GROUP_NAMES.map(g => `<button class="chip ${UI.subGroup === g ? 'on' : ''}" data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div>
        <div id="sub-chart" style="margin-top:12px"></div>
        ${UI.subSel.length ? `<div class="chart-legend">${UI.subSel.map(s => `<span><i style="border-color:${subColor(s)};border-top-width:3px"></i>${esc(s)}</span>`).join('')}</div>` : '<p class="muted small" style="text-align:center">Coche au moins un sous-muscle ci-dessous</p>'}</div>
      <div class="card" style="padding:4px 14px"><div class="row between small muted" style="padding:10px 0 4px"><b>SOUS-MUSCLE</b><span>Séries : ${fDate(from, { day: 'numeric', month: 'short' })} – ${fDate(Date.now(), { day: 'numeric', month: 'short' })}</span></div>
        <ul class="list">${subs.map(x => `<li class="item" data-sub="${esc(x.s)}"><span class="cb ${UI.subSel.includes(x.s) ? 'on' : ''}" style="${UI.subSel.includes(x.s) ? `background:${subColor(x.s)};border-color:${subColor(x.s)}` : ''}">✓</span><div class="grow"><div class="title">${esc(x.s)}</div><div class="sub">${esc(x.g)}</div></div><b class="num" style="font-size:16px">${x.n}</b></li>`).join('')}</ul></div>`;
  },
  after(v) {
    $$('#sub-g .chip', v).forEach(b => b.onclick = () => { UI.subGroup = b.dataset.g; UI.subSel = null; render(); });
    $$('[data-sub]', v).forEach(li => li.onclick = () => { const s = li.dataset.sub; UI.subSel = UI.subSel.includes(s) ? UI.subSel.filter(x => x !== s) : [...UI.subSel, s]; render(); });
    const host = $('#sub-chart', v); if (!UI.subSel.length) { host.innerHTML = ''; return; }
    const buckets = makeBuckets(UI.range, UI.bucket);
    const series = UI.subSel.map(s => ({
      name: s, color: subColor(s), dots: true,
      pts: buckets.map(b => [b.t0, DB.workouts.filter(w => w.start >= b.t0 && w.start < b.t1).reduce((n, w) => n + w.ex.filter(e => exById(e.ex).s === s).reduce((m, e) => m + e.sets.length, 0), 0)]),
    }));
    drawChart(host, { series, xMin: buckets[0].t0, xMax: buckets.at(-1).t0, unit: 'séries', height: 220, fmtTip: t => buckets.find(b => b.t0 === t)?.tip || fDate(t) });
  },
};
PAGES.groups = {
  html() {
    const total = DB.workouts.reduce((s, w) => s + wStats(w).sets, 0);
    return pageHead('Groupe musculaire', 'Séries effectives par région') + `
      <div class="card"><b>📊 Séries par groupe musculaire</b><div class="small muted">${total} séries effectives</div>
        <div style="margin-top:10px">${rangeChips()}</div><div style="margin-top:8px">${bucketSeg()}</div>
        <div id="grp-chart" style="margin-top:12px"></div>
        <div class="chart-legend">${REGIONS.map((r, i) => `<span><span class="dot" style="background:${REGION_COLORS[i]};border-radius:3px"></span>${r}</span>`).join('')}</div></div>
      <div class="card" id="grp-table"></div>`;
  },
  after(v) {
    const buckets = makeBuckets(UI.range, UI.bucket);
    const data = buckets.map(b => {
      const row = REGIONS.map(() => 0);
      for (const w of DB.workouts) if (w.start >= b.t0 && w.start < b.t1) for (const e of w.ex) row[REGIONS.indexOf(REGION_OF[exById(e.ex).g])] += e.sets.length;
      return row;
    });
    drawBars($('#grp-chart', v), { buckets, keys: REGIONS.map((r, i) => ({ name: r, color: REGION_COLORS[i] })), data, unit: 'séries', height: 230, dec: 0 });
    const sum = REGIONS.map((r, i) => [r, data.reduce((s, row) => s + row[i], 0)]).sort((a, b) => b[1] - a[1]);
    const nb = Math.max(1, buckets.length);
    $('#grp-table', v).innerHTML = `<h2>Sur la période</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Région</th><th>Séries</th><th>Moy. / ${UI.bucket === 'week' ? 'sem.' : 'mois'}</th></tr></thead><tbody>${sum.map(([r, n]) => `<tr><td><span class="dot" style="background:${REGION_COLORS[REGIONS.indexOf(r)]};border-radius:3px"></span> ${r}</td><td class="n">${n}</td><td class="n">${num(n / nb, 1)}</td></tr>`).join('')}</tbody></table></div>`;
  },
};
PAGES.hours = {
  html() {
    const ws = DB.workouts, totMin = ws.reduce((s, w) => s + wStats(w).min, 0);
    const first = workoutsSorted()[0]?.start;
    const months = first ? Math.max(1, (Date.now() - first) / (30.4 * DAY)) : 1;
    return pageHead('Heures d\'entraînement', 'Durée d\'entraînement dans le temps') + `
      <div class="stats"><div class="stat"><div class="label">Total</div><div class="value" style="color:var(--accent)">${num(totMin / 60, 1)} h</div></div>
        <div class="stat"><div class="label">Moy. / mois</div><div class="value">${num(totMin / 60 / months, 1)} h</div></div>
        <div class="stat"><div class="label">Moy. / séance</div><div class="value">${ws.length ? Math.round(totMin / ws.length) : 0} min</div></div></div>
      <div class="card"><b>⏱️ Heures d'entraînement</b><div class="small muted">Durée cumulée sur la période</div>
        <div style="margin-top:10px">${rangeChips()}</div><div style="margin-top:8px">${bucketSeg()}</div>
        <div id="hours-chart" style="margin-top:12px"></div></div>`;
  },
  after(v) {
    const buckets = makeBuckets(UI.range, UI.bucket);
    const data = buckets.map(b => [DB.workouts.filter(w => w.start >= b.t0 && w.start < b.t1).reduce((s, w) => s + wStats(w).min / 60, 0)]);
    drawBars($('#hours-chart', v), { buckets, keys: [{ name: 'Heures', color: 'var(--accent)' }], data, unit: 'h', height: 220, dec: 1 });
  },
};

/* ---------- Historique ---------- */
function historyView() {
  const ws = workoutsSorted().reverse();
  if (!ws.length) return `<div class="card empty">Aucune séance terminée pour l'instant.<br><button class="btn primary" data-act="tab-train">Aller aux séances</button></div>`;
  return `<div class="page-title" style="margin:12px 4px 0">Historique</div><div class="small muted" style="margin:0 4px 6px">${ws.length} séance(s) terminée(s)</div>` + ws.map(w => {
    const st = wStats(w), prs = workoutPRs(w), open = UI.histOpen.has(w.id);
    return `<div class="card hist"><div class="row" style="align-items:flex-start"><span class="ico-sq">🏋️</span>
      <div class="grow" style="min-width:0"><b>${esc(w.name)}</b><div class="small muted">${fDate(w.start, { weekday: 'long', day: 'numeric', month: 'long' })} · ${fMin(st.min)}</div>
        <div class="small" style="color:var(--accent);font-weight:600">${fTon(st.ton)} · ${st.sets} séries · ${st.exos} exos</div></div>
      ${prs.length ? `<span title="${prs.length} record(s)" style="font-size:18px">🏆</span>` : ''}
      <button class="icon-btn sm" data-act="hist-del" data-id="${w.id}" aria-label="Supprimer">🗑</button>
      <button class="icon-btn sm" data-act="hist-toggle" data-id="${w.id}" aria-label="Détails"><span class="chev ${open ? 'up' : ''}">⌄</span></button></div>
      ${open ? `<div class="hist-detail">${w.ex.map(e => `<div class="row between" style="padding:7px 0;border-top:1px solid var(--border);align-items:flex-start"><div class="grow"><div class="title" style="font-size:14px">${esc(exById(e.ex).name)} ${prs.some(p => p.ex === e.ex) ? '🏆' : ''}</div>${e.note ? `<div class="small muted">${esc(e.note)}</div>` : ''}</div><div class="small num" style="text-align:right">${e.sets.map(s => `${num(s.w, 2)} × ${s.r}`).join('<br>')}</div></div>`).join('')}
        ${w.programId && DB.programs.some(p => p.id === w.programId) ? `<button class="btn block sm" style="margin-top:8px" data-act="wo-start" data-id="${w.programId}">▶ Refaire cette séance</button>` : ''}</div>` : ''}</div>`;
  }).join('');
}

/* ---------- Bilan personnel ---------- */
const MEASURES = [['cou', 'Cou'], ['epaules', 'Tour d\'épaules'], ['poitrine', 'Poitrine'], ['brasG', 'Bras G'], ['brasD', 'Bras D'], ['avbras', 'Avant-bras'], ['taille', 'Taille'], ['hanches', 'Hanches'], ['cuisseG', 'Cuisse G'], ['cuisseD', 'Cuisse D'], ['mollet', 'Mollet']];
const MOODS = [['top', 'Au top 🔥'], ['bien', 'Bien 🙂'], ['moyen', 'Moyen 😐'], ['bof', 'Bof 😕']];
const CHECK_SCALES = [['energy', 'Énergie'], ['sleep', 'Qualité du sommeil'], ['recovery', 'Récupération / Forme'], ['stress', 'Niveau de stress']];
const PHOTO_SLOTS = [['face', 'Face'], ['profil', 'Profil'], ['dos', 'Dos']];
const weighSorted = () => [...DB.weighins].sort((a, b) => a.date < b.date ? -1 : 1);
const dateOnly = s => new Date(s.slice(0, 10) + 'T12:00');

function bilanView() {
  const ws = startOfWeek(new Date()), wsKey = toDateInput(ws);
  const w = weighSorted(), last = w.at(-1);
  const week = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const weekW = w.filter(x => x.date >= wsKey);
  const today = toDateInput(new Date());
  const ckWeek = DB.checkins.filter(c => c.date.slice(0, 10) >= wsKey).sort((a, b) => a.date < b.date ? 1 : -1)[0];
  let h = `<div class="page-title" style="margin:12px 4px 0">Bilan personnel</div><div class="small muted" style="margin:0 4px 8px">${DB.weighins.length} pesée(s) · ${DB.checkins.length} bilan(s) · ${DB.measures.length} mesure(s)</div>
    <div class="seg" id="bilan-seg"><button data-b="journal" class="${UI.bilanSeg === 'journal' ? 'on' : ''}">Journal</button><button data-b="evo" class="${UI.bilanSeg === 'evo' ? 'on' : ''}">Évolution</button></div>`;
  if (UI.bilanSeg === 'evo') return h + evolutionView();
  h += `<div class="grid2 bilan-cards">
    <button class="card bcard" data-act="weigh"><div class="row between"><span class="ico-sq">⚖️</span>${w.some(x => x.date === today) ? '<span class="okmark">✓</span>' : ''}</div>
      <b class="bc-title">Pesée</b><div class="small muted">Chaque matin, à jeun</div>
      <div class="bc-val">${last ? num(last.kg, 1) : '–'} <small>kg</small></div>
      <div class="wdots">${week.map(d => `<span class="${w.some(x => x.date === toDateInput(d)) ? 'on' : ''} ${sameDay(d, new Date()) ? 'today' : ''}"><i></i>${WD[d.getDay()][0]}</span>`).join('')}</div>
      <div class="small muted">${weekW.length}/7 cette semaine${weekW.length ? ` · moy. ${num(weekW.reduce((s, x) => s + x.kg, 0) / weekW.length, 1)} kg` : ''}</div></button>
    <div class="card bcard"><div class="row between"><span class="ico-sq">📋</span><span class="small" style="color:var(--accent);font-weight:700">CETTE SEMAINE</span></div>
      <b class="bc-title">Bilan complet</b><div class="small muted">Photos + ressentis</div>
      <div class="small" style="margin:8px 0">${ckWeek ? `✓ Fait ${relDay(dateOnly(ckWeek.date)).toLowerCase()}` : '<span class="muted">Pas encore fait</span>'}</div>
      <button class="btn primary block" data-act="checkin">${ckWeek ? 'Nouveau' : '＋'}</button></div></div>
    <div class="card row"><span class="ico-sq">📏</span><div class="grow"><b>Mensurations</b><div class="small muted">Cou, poitrine, taille, bras, cuisses…</div></div><button class="btn primary sq" data-act="measure" aria-label="Ajouter des mensurations">＋</button></div>
    <div class="seg" id="bl-seg"><button data-l="poids" class="${UI.bilanList === 'poids' ? 'on' : ''}">Poids</button><button data-l="bilans" class="${UI.bilanList === 'bilans' ? 'on' : ''}">Bilans</button><button data-l="mesures" class="${UI.bilanList === 'mesures' ? 'on' : ''}">Mensurations</button></div>`;
  if (UI.bilanList === 'poids') {
    const rev = [...w].reverse();
    h += `<div class="row between" style="margin:12px 4px 6px"><span class="small muted">${w.length} pesée(s)</span></div>` + (rev.length ? rev.map((x, i) => {
      const prev = rev[i + 1], d = prev ? x.kg - prev.kg : null;
      return `<div class="card lrow" data-act="weigh" data-id="${x.id}"><span class="ico-sq">⚖️</span><div class="grow"><b>${relDay(dateOnly(x.date))}</b><div class="small"><span class="muted">${num(x.kg, 1)} kg</span> ${d != null ? `<b class="delta">${d > 0 ? '+' : ''}${num(d, 1)}</b>` : ''}</div></div><span class="muted">✎</span></div>`;
    }).join('') : '<div class="card empty">Aucune pesée.</div>');
  }
  if (UI.bilanList === 'bilans') {
    const cks = [...DB.checkins].sort((a, b) => a.date < b.date ? 1 : -1);
    h += `<div class="row between" style="margin:12px 4px 6px"><span class="small muted">${cks.length} bilan(s)</span>${cks.length > 1 ? '<button class="btn sm primary" data-act="compare">Comparer</button>' : ''}</div>` + (cks.length ? cks.map(c => `<div class="card lrow" data-act="ck-view" data-id="${c.id}">
      <div class="thumbs">${PHOTO_SLOTS.map(([k]) => c.photos?.[k] ? `<img data-photo="${c.photos[k]}" alt="">` : '<span></span>').join('')}</div>
      <div class="grow"><b>${relDay(dateOnly(c.date))}</b><div class="small muted">${c.kg ? num(c.kg, 1) + ' kg · ' : ''}${MOODS.find(m => m[0] === c.mood)?.[1] || ''}</div></div><span class="muted">›</span></div>`).join('') : '<div class="card empty">Aucun bilan. Fais-en un par semaine (même jour, même lumière) pour comparer tes photos.</div>');
  }
  if (UI.bilanList === 'mesures') {
    const ms = [...DB.measures].sort((a, b) => a.date < b.date ? 1 : -1);
    h += `<div class="row between" style="margin:12px 4px 6px"><span class="small muted">${ms.length} relevé(s)</span></div>` + (ms.length ? ms.map((m, i) => {
      const prev = ms[i + 1];
      const parts = MEASURES.filter(([k]) => m[k] != null).map(([k, l]) => { const d = prev?.[k] != null ? m[k] - prev[k] : null; return `${l} <b>${num(m[k], 1)}</b>${d ? ` <span class="delta">${d > 0 ? '+' : ''}${num(d, 1)}</span>` : ''}`; });
      return `<div class="card lrow" data-act="measure" data-id="${m.id}"><span class="ico-sq">📏</span><div class="grow"><b>${relDay(dateOnly(m.date))}</b><div class="small muted">${parts.join(' · ')} <span class="muted">cm</span></div></div><span class="muted">✎</span></div>`;
    }).join('') : '<div class="card empty">Aucune mensuration.</div>');
  }
  return h;
}
function bilanAfter(v) {
  $$('#bilan-seg button', v).forEach(b => b.onclick = () => { UI.bilanSeg = b.dataset.b; render(); });
  $$('#bl-seg button', v).forEach(b => b.onclick = () => { UI.bilanList = b.dataset.l; render(); });
  $$('#evo-chips .chip', v).forEach(b => b.onclick = () => { UI.evoMetric = b.dataset.m; render(); });
  const host = $('#evo-chart', v);
  if (host) {
    const pts = evoPoints();
    if (pts.length) {
      const m = EVO_METRICS.find(x => x[0] === UI.evoMetric);
      const goal = UI.evoMetric === 'kg' && DB.goals.weight ? [{ name: 'Objectif', color: 'var(--text-secondary)', dash: true, pts: [[pts[0][0], DB.goals.weight], [pts.at(-1)[0], DB.goals.weight]] }] : [];
      drawChart(host, { series: [{ name: m[1], color: 'var(--accent)', pts, dots: pts.length < 40 }, ...goal], xMin: pts[0][0], xMax: pts.at(-1)[0], unit: m[2], height: 220, auto: true, fmtTip: t => fDate(t, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) });
    }
  }
}
const EVO_METRICS = [['kg', 'Poids', 'kg'], ...MEASURES.map(([k, l]) => [k, l, 'cm']), ['energy', 'Énergie', '/5'], ['sleep', 'Sommeil', '/5'], ['recovery', 'Récupération', '/5'], ['stress', 'Stress', '/5']];
function evoPoints() {
  const k = UI.evoMetric, from = RANGES[UI.evoRange][1] ? Date.now() - RANGES[UI.evoRange][1] * DAY : 0;
  let pts;
  if (k === 'kg') pts = weighSorted().map(x => [+dateOnly(x.date), x.kg]);
  else if (MEASURES.some(m => m[0] === k)) pts = DB.measures.filter(m => m[k] != null).map(m => [+dateOnly(m.date), m[k]]);
  else pts = DB.checkins.filter(c => c[k]).map(c => [+dateOnly(c.date), c[k]]);
  return pts.filter(p => p[0] >= from).sort((a, b) => a[0] - b[0]);
}
function evolutionView() {
  const m = EVO_METRICS.find(x => x[0] === UI.evoMetric), pts = evoPoints();
  const last = pts.at(-1), first = pts[0];
  return `<div class="chips scroll" id="evo-chips" style="margin-top:12px">${EVO_METRICS.map(([k, l]) => `<button class="chip ${UI.evoMetric === k ? 'on' : ''}" data-m="${k}">${l}</button>`).join('')}</div>
    <div class="card"><div class="row between"><div class="row"><span class="ico-sq">📈</span><div><b>${m[1]}</b><div class="small muted">${pts.length} mesure(s)</div></div></div>
      <div style="text-align:right"><div class="small muted">DERNIÈRE VALEUR</div><b style="color:var(--accent);font-size:20px">${last ? num(last[1], 1) + ' ' + m[2] : '–'}</b>
      ${last && first && pts.length > 1 ? `<div class="small muted">${last[1] - first[1] >= 0 ? '+' : ''}${num(last[1] - first[1], 1)} sur la période</div>` : ''}</div></div>
      <div style="margin-top:10px">${rangeChips('evoRange')}</div>
      <div id="evo-chart" style="margin-top:12px">${pts.length ? '' : '<p class="muted small" style="text-align:center;padding:30px 0">Pas encore de données.</p>'}</div></div>
    ${UI.evoMetric === 'kg' && DB.goals.weight ? `<p class="small muted" style="margin:0 4px">Objectif : ${num(DB.goals.weight, 1)} kg (pointillés). Modifiable dans Profil.</p>` : ''}`;
}

function weighForm(id) {
  const ex = id ? DB.weighins.find(x => x.id === id) : null;
  const last = weighSorted().at(-1);
  openSheet(`<h2>${ex ? 'Modifier la pesée' : 'Pesée du jour'}</h2><p class="small muted" style="margin:0">Idéalement le matin, à jeun, après être allé aux toilettes.</p>
    <label class="field"><span>Date</span><input type="date" name="date" value="${ex ? ex.date : toDateInput(new Date())}"></label>
    <label class="field"><span>Poids (kg)</span><input type="text" inputmode="decimal" name="kg" class="big-input" value="${ex ? ex.kg : ''}" placeholder="${last ? num(last.kg, 1) : '75,0'}"></label>
    <div class="btn-row">${ex ? '<button class="btn danger" data-del>Supprimer</button>' : ''}<button class="btn primary" data-save>Enregistrer</button></div>`, root => {
    setTimeout(() => root.querySelector('[name=kg]').focus(), 250);
    root.querySelector('[data-save]').onclick = () => {
      const kg = numVal(root, 'kg'), date = val(root, 'date');
      if (!(kg > 20 && kg < 400) || !date) return toast('Poids invalide');
      DB.weighins = DB.weighins.filter(x => x.date !== date || x.id === ex?.id);
      upsert('weighins', { id: ex?.id || uid(), date, kg });
      closeSheet(); toast('Pesée enregistrée'); render();
    };
    const del = root.querySelector('[data-del]'); if (del) del.onclick = () => remove('weighins', ex.id);
  });
}
function measureForm(id) {
  const ex = id ? DB.measures.find(x => x.id === id) : null;
  const prev = [...DB.measures].sort((a, b) => a.date < b.date ? 1 : -1)[0];
  openSheet(`<h2>${ex ? 'Modifier les mensurations' : 'Mensurations'}</h2><p class="small muted" style="margin:0">En centimètres, ruban bien à plat. Remplis seulement ce que tu mesures.</p>
    <label class="field"><span>Date</span><input type="date" name="date" value="${ex ? ex.date : toDateInput(new Date())}"></label>
    <div class="grid2">${MEASURES.map(([k, l]) => `<label class="field"><span>${l}</span><input type="text" inputmode="decimal" name="${k}" value="${ex?.[k] ?? ''}" placeholder="${prev?.[k] != null ? num(prev[k], 1) : 'cm'}"></label>`).join('')}</div>
    <div class="btn-row">${ex ? '<button class="btn danger" data-del>Supprimer</button>' : ''}<button class="btn primary" data-save>Enregistrer</button></div>`, root => {
    root.querySelector('[data-save]').onclick = () => {
      const rec = { id: ex?.id || uid(), date: val(root, 'date') || toDateInput(new Date()) };
      let any = false;
      for (const [k] of MEASURES) { const v = numVal(root, k); if (v > 0) { rec[k] = v; any = true; } }
      if (!any) return toast('Saisis au moins une mesure');
      upsert('measures', rec); closeSheet(); toast('Mensurations enregistrées'); render();
    };
    const del = root.querySelector('[data-del]'); if (del) del.onclick = () => remove('measures', ex.id);
  });
}
function checkinForm(id) {
  const ex = id ? DB.checkins.find(x => x.id === id) : null;
  const c = ex ? structuredClone(ex) : { id: uid(), date: toInput(new Date()), photos: {}, mood: null, energy: null, sleep: null, recovery: null, stress: null, notes: '', kg: null };
  const newPhotos = new Set();
  openSheet(`<h2>${ex ? 'Modifier le bilan' : 'Nouveau bilan'}</h2><p class="small muted" style="margin:0">${fDate(new Date(c.date), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
    <div class="sec-title">Photos de progression</div>
    <div class="grid3 photo-slots">${PHOTO_SLOTS.map(([k, l]) => `<label class="pslot" data-k="${k}">${c.photos[k] ? `<img data-photo="${c.photos[k]}" alt="${l}">` : '<span class="pcam">📷</span>'}<span class="plabel">${l}</span><input type="file" accept="image/*" hidden></label>`).join('')}</div>
    <p class="small muted" style="margin:6px 0 0">🔒 Les photos restent sur ton téléphone${CRYPTO ? ' et sont chiffrées' : ''}.</p>
    <label class="field"><span>Poids (kg)</span><input type="text" inputmode="decimal" name="kg" value="${c.kg ?? ''}" placeholder="${weighSorted().at(-1)?.kg ?? 'Poids (kg)'}"></label>
    <div class="sec-title">Ressentis & forme</div>
    <div class="field"><span>Humeur globale</span><div class="chips" id="mood">${MOODS.map(([k, l]) => `<button type="button" class="chip ${c.mood === k ? 'on' : ''}" data-m="${k}">${l}</button>`).join('')}</div></div>
    ${CHECK_SCALES.map(([k, l]) => scaleField(k, l, c[k])).join('')}
    <label class="field"><span>Notes</span><textarea name="notes" placeholder="Mes ressentis, points positifs, axes d'amélioration…">${esc(c.notes || '')}</textarea></label>
    <label class="field"><span>Date et heure</span><input type="datetime-local" name="date" value="${c.date}"></label>
    <div class="btn-row">${ex ? '<button class="btn danger" data-del>Supprimer</button>' : ''}<button class="btn primary" data-save>✓ Enregistrer mon bilan</button></div>`, root => {
    hydratePhotos(root);
    $$('.pslot', root).forEach(slot => {
      slot.querySelector('input').onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        try {
          const data = await compressImage(f);
          const pid = 'ph-' + uid();
          await putPhoto(pid, data); newPhotos.add(pid);
          if (c.photos[slot.dataset.k] && newPhotos.has(c.photos[slot.dataset.k])) delPhoto(c.photos[slot.dataset.k]);
          c.photos[slot.dataset.k] = pid;
          slot.innerHTML = `<img src="${data}" alt=""><span class="plabel">${PHOTO_SLOTS.find(p => p[0] === slot.dataset.k)[1]}</span>`;
          slot.appendChild(e.target);
        } catch { toast('Photo illisible'); }
      };
    });
    $$('#mood .chip', root).forEach(b => b.onclick = () => { c.mood = c.mood === b.dataset.m ? null : b.dataset.m; $$('#mood .chip', root).forEach(x => x.classList.toggle('on', x.dataset.m === c.mood)); });
    $$('[data-scale]', root).forEach(g => $$('button', g).forEach(b => b.onclick = () => {
      const k = g.dataset.scale; c[k] = c[k] === +b.dataset.v ? null : +b.dataset.v;
      $$('button', g).forEach(x => x.classList.toggle('on', +x.dataset.v === c[k]));
    }));
    root.querySelector('[data-save]').onclick = async () => {
      c.kg = numVal(root, 'kg'); c.notes = val(root, 'notes'); c.date = val(root, 'date') || c.date;
      // anciennes photos remplacées
      if (ex) for (const k in ex.photos || {}) if (ex.photos[k] !== c.photos[k]) delPhoto(ex.photos[k]);
      upsert('checkins', c);
      if (c.kg > 20 && !DB.weighins.some(w => w.date === c.date.slice(0, 10))) upsert('weighins', { id: uid(), date: c.date.slice(0, 10), kg: c.kg });
      closeSheet(); toast('Bilan enregistré'); UI.bilanList = 'bilans'; render();
    };
    const del = root.querySelector('[data-del]');
    if (del) del.onclick = () => {
      if (!confirm('Supprimer ce bilan et ses photos ?')) return;
      Object.values(ex.photos || {}).forEach(delPhoto);
      DB.checkins = DB.checkins.filter(x => x.id !== ex.id); save(); closeSheet(); render();
    };
  });
}
function checkinView(id) {
  const c = DB.checkins.find(x => x.id === id);
  openSheet(`<h2>Bilan du ${fDate(new Date(c.date), { day: 'numeric', month: 'long', year: 'numeric' })}</h2>
    <div class="grid3 photo-view">${PHOTO_SLOTS.map(([k, l]) => `<figure>${c.photos?.[k] ? `<img data-photo="${c.photos[k]}" alt="${l}" data-zoom>` : '<div class="nophoto">—</div>'}<figcaption>${l}</figcaption></figure>`).join('')}</div>
    <div class="stats two" style="margin-top:12px"><div class="stat"><div class="label">Poids</div><div class="value">${c.kg ? num(c.kg, 1) + ' <small>kg</small>' : '–'}</div></div><div class="stat"><div class="label">Humeur</div><div class="value" style="font-size:15px">${MOODS.find(m => m[0] === c.mood)?.[1] || '–'}</div></div></div>
    <div class="stats" style="margin-top:8px;grid-template-columns:repeat(4,1fr)">${CHECK_SCALES.map(([k, l]) => `<div class="stat"><div class="label">${l.split(' ')[0]}</div><div class="value">${c[k] || '–'}<small>/5</small></div></div>`).join('')}</div>
    ${c.notes ? `<p style="white-space:pre-wrap">${esc(c.notes)}</p>` : ''}
    <div class="btn-row"><button class="btn" data-edit-ck>Modifier</button><button class="btn primary" data-act="sheet-close">Fermer</button></div>`, root => {
    hydratePhotos(root);
    root.querySelector('[data-edit-ck]').onclick = () => checkinForm(id);
    $$('[data-zoom]', root).forEach(img => img.onclick = () => zoomPhoto(img.src));
  });
}
function zoomPhoto(src) {
  const z = document.createElement('div'); z.className = 'zoom';
  z.innerHTML = `<img src="${src}" alt="">`; z.onclick = () => z.remove(); document.body.appendChild(z);
}
function compareSheet() {
  const cks = [...DB.checkins].sort((a, b) => a.date < b.date ? -1 : 1);
  let A = cks[0].id, B = cks.at(-1).id;
  const opt = sel => cks.map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${fDate(new Date(c.date), { day: 'numeric', month: 'short', year: 'numeric' })}${c.kg ? ' · ' + num(c.kg, 1) + ' kg' : ''}</option>`).join('');
  const draw = () => {
    const a = DB.checkins.find(x => x.id === A), b = DB.checkins.find(x => x.id === B);
    const days = Math.round((new Date(b.date) - new Date(a.date)) / DAY);
    openSheet(`<h2>Comparer</h2><div class="grid2"><label class="field"><span>Avant</span><select name="a">${opt(A)}</select></label><label class="field"><span>Après</span><select name="b">${opt(B)}</select></label></div>
      <p class="small muted" style="margin:0">${Math.abs(days)} jour(s) d'écart${a.kg && b.kg ? ` · poids ${b.kg - a.kg >= 0 ? '+' : ''}${num(b.kg - a.kg, 1)} kg` : ''}</p>
      ${PHOTO_SLOTS.map(([k, l]) => `<div class="sec-title">${l}</div><div class="grid2 cmp">${[a, b].map(c => c.photos?.[k] ? `<img data-photo="${c.photos[k]}" alt="${l}" data-zoom>` : '<div class="nophoto">Pas de photo</div>').join('')}</div>`).join('')}
      <button class="btn primary block" style="margin-top:14px" data-act="sheet-close">Fermer</button>`, root => {
      hydratePhotos(root);
      root.querySelector('[name=a]').onchange = e => { A = e.target.value; draw(); };
      root.querySelector('[name=b]').onchange = e => { B = e.target.value; draw(); };
      $$('[data-zoom]', root).forEach(img => img.onclick = () => zoomPhoto(img.src));
    });
  };
  draw();
}

/* ============================================================
 * T7. Accueil (carte entraînement) & Profil
 * ============================================================ */
function trainHomeCard() {
  const ws = +startOfWeek(new Date()), wk = DB.workouts.filter(w => w.start >= ws).length;
  const lastW = weighSorted().at(-1);
  let h = DB.active ? activeBanner() : '';
  h += `<div class="card"><div class="row between"><h2 style="margin:0">Entraînement</h2><a href="#" data-go="track" style="color:var(--accent);font-size:13px">Suivi →</a></div>
    <div class="days7" style="margin-top:10px">${sevenDays().map(x => `<div class="d7 ${x.on ? 'on' : ''} ${sameDay(x.d, new Date()) ? 'today' : ''}"><span>${WD[x.d.getDay()][0]}</span><i>${x.d.getDate()}</i></div>`).join('')}</div>
    <div class="stats" style="margin-top:12px"><div class="stat"><div class="label">Cette semaine</div><div class="value">${wk}<small> / ${DB.goals.sessions}</small></div></div>
      <div class="stat"><div class="label">Séances</div><div class="value">${DB.workouts.length}</div></div>
      <div class="stat"><div class="label">Poids</div><div class="value">${lastW ? num(lastW.kg, 1) : '–'}<small> kg</small></div></div></div>
    ${DB.programs.length && !DB.active ? `<div class="chips scroll" style="margin-top:12px">${DB.programs.map(p => `<button class="chip" data-act="wo-start" data-id="${p.id}">▶ ${esc(p.name)}</button>`).join('')}</div>` : ''}
    ${!DB.programs.length ? '<button class="btn block" style="margin-top:12px" data-act="tab-train">Créer mes séances</button>' : ''}</div>`;
  return h;
}
function profileTop() {
  const ws = +startOfWeek(new Date());
  const s = DB.settings;
  return `<div class="stats two"><div class="stat"><div class="label">Séances</div><div class="value">${DB.workouts.length}</div></div><div class="stat"><div class="label">Semaine</div><div class="value">${DB.workouts.filter(w => w.start >= ws).length}</div></div></div>
  <div class="card"><h2>Apparence</h2>
    <div class="seg" id="theme-seg"><button data-t="light" class="${s.theme === 'light' ? 'on' : ''}">☀️ Clair</button><button data-t="dark" class="${s.theme === 'dark' ? 'on' : ''}">🌙 Sombre</button><button data-t="auto" class="${s.theme === 'auto' ? 'on' : ''}">Auto</button></div>
    <div class="row between" style="margin:14px 0 8px"><b>🎨 Palette</b><span class="muted">${PALETTES[s.palette]?.[0] || 'Violet'}</span></div>
    <div class="chips" id="pal">${Object.entries(PALETTES).map(([k, p]) => `<button class="chip pal ${s.palette === k ? 'sel' : ''}" data-p="${k}"><span class="dot" style="background:${p[1]}"></span> ${p[0]}${s.palette === k ? ' ✓' : ''}</button>`).join('')}</div></div>
  <div class="card"><h2>Objectifs</h2><div class="grid2">
    <label class="field" style="margin-top:0"><span>Séances / semaine</span><input type="number" min="1" max="14" inputmode="numeric" id="goal-s" value="${DB.goals.sessions}"></label>
    <label class="field" style="margin-top:0"><span>Poids cible (kg)</span><input type="text" inputmode="decimal" id="goal-w" value="${DB.goals.weight ?? ''}" placeholder="optionnel"></label></div></div>
  <div class="card"><h2>Bibliothèques</h2><ul class="list"><li class="item" data-act="library"><span class="ico">🏋️</span><div class="grow"><div class="title">Exercices</div><div class="sub">Bibliothèque d'exercices (${allEx().length})</div></div><span class="right">›</span></li></ul></div>`;
}

/* ---------- Enrobage des vues existantes ---------- */
const _baseSettings = VIEWS.settings, _baseSettingsAfter = AFTER.settings;
VIEWS.settings = () => profileTop() + _baseSettings().replace(/<div class="card"><h2>Apparence<\/h2>[\s\S]*?<\/div><\/div>/, '');
AFTER.settings = v => {
  _baseSettingsAfter(v);
  $$('#pal .chip', v).forEach(b => b.onclick = () => { DB.settings.palette = b.dataset.p; applyPalette(); save(); render(); });
  $('#goal-s', v).onchange = e => { DB.goals.sessions = Math.max(1, parseInt(e.target.value) || 3); save(); toast('Objectif enregistré'); };
  $('#goal-w', v).onchange = e => { const x = parseFloat(e.target.value.replace(',', '.')); DB.goals.weight = x > 20 ? x : null; save(); toast('Objectif enregistré'); };
};

/* ---------- Actions ---------- */
Object.assign(ACTIONS, {
  'tab-train': () => { closeSheet(); go('train'); },
  'sheet-close': closeSheet,
  'prog-new': () => progEditor(null), 'prog-edit': el => progEditor(DB.programs.find(p => p.id === el.dataset.id)),
  'prog-toggle': el => { const id = el.dataset.id; UI.openProg.has(id) ? UI.openProg.delete(id) : UI.openProg.add(id); render(); },
  'prog-sample': loadSamplePrograms,
  'vol-toggle': () => { UI.volOpen = !UI.volOpen; render(); },
  'wo-start': el => startWorkout(el.dataset.id), 'wo-free': () => startWorkout(null),
  'wo-open': () => { UI.workoutOpen = true; go('train'); },
  'wo-min': () => { UI.workoutOpen = false; keepAwake(false); render(); window.scrollTo(0, 0); },
  'wo-cancel': () => { if (!confirm('Abandonner la séance en cours ? Rien ne sera enregistré.')) return; DB.active = null; UI.workoutOpen = false; keepAwake(false); save(); render(); },
  'wo-finish': finishWorkout,
  'wo-check': el => {
    const a = DB.active, e = a.ex[+el.dataset.ei], s = e.sets[+el.dataset.si];
    if (!s.done) {
      const prev = lastPerf(e.ex, a.start)?.[+el.dataset.si];
      if (s.w === '' || s.w == null) s.w = prev?.w ?? '';
      if (s.r === '' || s.r == null) s.r = prev?.r ?? '';
      if (!(parseInt(s.r) > 0)) { toast('Indique le nombre de reps'); return; }
      if (s.w === '') s.w = '0';
      s.done = true;
      if (e.rest > 0) { a.restEnd = Date.now() + e.rest * 1000; a.restFor = e.rest; }
      navigator.vibrate?.(30);
    } else s.done = false;
    save(); render();
  },
  'wo-addset': el => { const e = DB.active.ex[+el.dataset.ei], l = e.sets.at(-1); e.sets.push({ w: l?.w ?? '', r: l?.r ?? '', done: false }); save(); render(); },
  'wo-delset': el => { const e = DB.active.ex[+el.dataset.ei]; if (e.sets.length > 1) e.sets.pop(); save(); render(); },
  'wo-rest': el => restSheet(+el.dataset.ei), 'wo-exmenu': el => exMenu(+el.dataset.ei),
  'wo-addex': () => openExPicker(id => { DB.active.ex.push({ ex: id, rest: 120, note: '', pnote: '', target: '', sets: [0, 1, 2].map(() => ({ w: '', r: '', done: false })) }); save(); closeSheet(); render(); window.scrollTo(0, document.body.scrollHeight); }),
  'rest-add': el => { const a = DB.active; if (!a.restEnd) return; a.restEnd += +el.dataset.d * 1000; a.restFor = Math.max(a.restFor, (a.restEnd - Date.now()) / 1000); save(); },
  'rest-skip': () => { DB.active.restEnd = null; save(); $('#rest-bar').hidden = true; },
  page: el => { UI.trackPage = el.dataset.p; render(); window.scrollTo(0, 0); },
  'page-back': () => { UI.trackPage = null; render(); window.scrollTo(0, 0); },
  'hist-toggle': el => { const id = el.dataset.id; UI.histOpen.has(id) ? UI.histOpen.delete(id) : UI.histOpen.add(id); render(); },
  'hist-del': el => { if (!confirm('Supprimer définitivement cette séance de l\'historique ?')) return; DB.workouts = DB.workouts.filter(w => w.id !== el.dataset.id); save(); render(); },
  weigh: el => weighForm(el.dataset?.id), measure: el => measureForm(el.dataset?.id),
  checkin: () => checkinForm(), 'ck-view': el => checkinView(el.dataset.id), compare: compareSheet,
  library: () => openExPicker(null, null, true),
  'menu-train': () => { closeSheet(); go('train'); },
});
