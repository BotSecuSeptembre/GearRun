/* GearRun — couche « cyber » : personnages en pixel art qui expliquent l'app, alertes utiles et niveaux (XP).
 * Chargé après app.js et training.js. Les personnages sont des créations originales pour GearRun. */
'use strict';

/* ============================================================
 * C1. Sprites (grilles 16×16, une lettre = une couleur)
 * ============================================================ */
const CREW = {
  nova: {
    name: 'NOVA', role: 'Guide',
    pal: { K: '#05040a', H: '#d9e1ff', V: '#0b1a2e', E: '#00f0ff', M: '#ff2bd6', A: '#4b2f8f', C: '#00f0ff' },
    px: [
      '........M.......',
      '.....KKKKKK.....',
      '....KHHHHHHK....',
      '...KHHHHHHHHK...',
      '...KHVVVVVVHK...',
      '...KVEEVVEEVK...',
      '...KVVVVVVVVK...',
      '...KHHHHHHHHK...',
      '....KHHMMHHK....',
      '.....KKKKKK.....',
      '....KAAAAAAK....',
      '...KAACCCCAAK...',
      '..KHKACCCCAKHK..',
      '..KHKAAAAAAKHK..',
      '....KAA..AAK....',
      '....KKK..KKK....',
    ],
    blink: { E: 'V' },
  },
  kora: {
    name: 'DR KORA', role: 'Médical',
    pal: { P: '#ff2bd6', K: '#05040a', S: '#f1c27d', E: '#1a1a2e', R: '#ff3b5c', M: '#b4584f', W: '#e8ecff', X: '#ff3b5c' },
    px: [
      '................',
      '.....PPPPPP.....',
      '....PPPPPPPP....',
      '...PPKKKKKKPP...',
      '...PKSSSSSSKP...',
      '...PKSESSRSKP...',
      '...PKSSSSSSKP...',
      '...PPKSMMSKPP...',
      '....P.KSSK.P....',
      '...KKWWKKWWKK...',
      '..KWWWWXXWWWWK..',
      '..KWWWXXXXWWWK..',
      '..KWWWWXXWWWWK..',
      '..KWWWWWWWWWWK..',
      '...KWWK..KWWK...',
      '...KKK....KKK...',
    ],
    blink: { E: 'S' },
  },
  iron: {
    name: 'IRON', role: 'Coach',
    pal: { K: '#05040a', Y: '#ffd400', S: '#c68642', G: '#39ff14', g: '#127a05', M: '#6e3324', T: '#23214a', N: '#ff2bd6', D: '#2f3480' },
    px: [
      '................',
      '....KKKKKKKK....',
      '...KYYYYYYYYK...',
      '..KYYYYYYYYYYK..',
      '...KSSSSSSSSK...',
      '...KGGGGGGGGK...',
      '...KSSSSSSSSK...',
      '...KSSSMMSSSK...',
      '....KSSSSSSK....',
      '.KKKKTTTTTTKKKK.',
      'KSSKTTTTTTTTKSSK',
      'KSSKTTTNNTTTKSSK',
      '.KKKTTTTTTTTKKK.',
      '...KTTTTTTTTK...',
      '...KDDDKKDDDK...',
      '...KKKK..KKKK...',
    ],
    blink: { G: 'g' },
  },
  bit: {
    name: 'BIT', role: 'Bilan',
    pal: { K: '#05040a', O: '#a3b0d6', B: '#ff2bd6', M: '#00f0ff', L: '#4a4f6a', F: '#ff8a00' },
    px: [
      '................',
      '................',
      '...K........K...',
      '..KOK......KOK..',
      '..KOOKKKKKKOOK..',
      '..KOOOOOOOOOOK..',
      '.KOOOOOOOOOOOOK.',
      '.KOOBBOOOOBBOOK.',
      '.KOOBBOOOOBBOOK.',
      '.KOOOOOMMOOOOOK.',
      '..KOOOOOOOOOOK..',
      '...KKOOOOOOKK...',
      '....KLLLLLLK....',
      '....KL.LL.LK....',
      '.....F....F.....',
      '................',
    ],
    blink: { B: 'O' },
  },
};
function pixelRects(rows, pal, swap) {
  let out = '';
  rows.forEach((row, y) => {
    row = row.padEnd(16, '.').slice(0, 16);
    const at = x => { const c = row[x]; if (swap) return c in swap ? swap[c] : null; return c === '.' ? null : c; };
    for (let x = 0; x < 16;) {
      const c = at(x); if (!c) { x++; continue; }
      let w = 1; while (x + w < 16 && at(x + w) === c) w++;
      out += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${pal[c]}"/>`;
      x += w;
    }
  });
  return out;
}
const SPRITE_CACHE = {};
function sprite(id, size = 64, cls = '') {
  const s = CREW[id];
  SPRITE_CACHE[id] ||= `<g class="f1">${pixelRects(s.px, s.pal)}</g><g class="f2">${pixelRects(s.px, s.pal, s.blink)}</g>`;
  return `<svg class="spr ${cls}" viewBox="0 0 16 16" width="${size}" height="${size}" shape-rendering="crispEdges" aria-hidden="true">${SPRITE_CACHE[id]}</svg>`;
}

/* ============================================================
 * C2. Bulle de dialogue (file d'attente, effet machine à écrire)
 * ============================================================ */
const coachQueue = [];
let coachCur = null, typeTimer = null;
const tipsSeen = () => (DB.settings.tips ||= {});
const coachOn = () => DB?.settings.coach !== false;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** say(personnage, texte, { key, once=true, action:{label, act}, force }) */
function say(who, text, o = {}) {
  if (!DB || (!coachOn() && !o.force)) return;
  const once = o.once !== false;
  if (o.key && once && tipsSeen()[o.key] && !o.force) return;
  if (o.key && (coachCur?.o.key === o.key || coachQueue.some(q => q.o.key === o.key))) return;
  coachQueue.push({ who, text, o });
  if (!coachCur) setTimeout(nextCoach, o.delay ?? 450);
}
function nextCoach() {
  const el = $('#coach');
  coachCur = coachQueue.shift();
  if (!coachCur) { el.hidden = true; return; }
  const { who, text, o } = coachCur, c = CREW[who];
  el.className = `coach who-${who}`;
  el.innerHTML = `<div class="coach-spr">${sprite(who, 64)}</div>
    <div class="coach-box" role="status" aria-live="polite">
      <div class="coach-name">${c.name} <span>// ${c.role}</span>${coachQueue.length ? `<em>+${coachQueue.length}</em>` : ''}</div>
      <div class="coach-text"></div>
      <div class="coach-actions">${o.action ? `<button class="btn sm primary" data-coach-act="${o.action.act}">${esc(o.action.label)}</button>` : ''}<button class="btn sm" data-coach-ok>${coachQueue.length ? 'Suivant ›' : 'OK'}</button></div>
    </div>`;
  el.hidden = false;
  const t = $('.coach-text', el);
  let i = 0;
  clearInterval(typeTimer);
  if (reduceMotion) t.textContent = text;
  else typeTimer = setInterval(() => { i += 2; t.textContent = text.slice(0, i); if (i >= text.length) clearInterval(typeTimer); }, 16);
  $('.coach-box', el).onclick = e => { if (e.target.closest('button')) return; clearInterval(typeTimer); t.textContent = text; };
  $('[data-coach-ok]', el).onclick = closeCoach;
  const act = $('[data-coach-act]', el);
  if (act) act.onclick = () => { const a = act.dataset.coachAct; closeCoach(); const fn = ACTIONS[a]; if (fn) fn(act); else if (a.startsWith('go:')) go(a.slice(3)); };
}
function closeCoach() {
  clearInterval(typeTimer);
  if (coachCur?.o.key) { tipsSeen()[coachCur.o.key] = 1; save(); }
  const el = $('#coach');
  el.classList.add('out');
  setTimeout(() => { el.classList.remove('out'); coachCur = null; nextCoach(); }, 180);
}

/* ============================================================
 * C3. Astuces par écran (une fois chacune, rejouables avec « ? »)
 * ============================================================ */
const SCREEN_TIPS = {
  home: ['nova', 'Bienvenue sur GearRun. Je suis NOVA, ton assistante. L\'accueil résume ta journée : niveau estimé, injections de la semaine et entraînement. Le bouton + en bas ajoute n\'importe quelle entrée.'],
  settings: ['nova', 'Ton profil. Active un code PIN : tes données et tes photos seront chiffrées sur ce téléphone. Pense aussi à faire une sauvegarde de temps en temps, surtout avant de changer de téléphone.'],
  'trt:curve': ['kora', 'Cette courbe est une estimation calculée à partir de la demi-vie de l\'ester. Elle aide à visualiser les pics et les creux, mais seule la prise de sang mesure ton taux réel.'],
  'trt:aux': ['kora', 'Chaque fiche montre la demi-vie du médicament et la quantité estimée encore présente. N\'ajoute que ce que ton médecin a prescrit, aux doses prescrites.'],
  'trt:journal': ['kora', 'Tout ce que tu notes s\'affiche ici, du plus récent au plus ancien. Touche une entrée pour la modifier. Le rapport PDF pour ton médecin se trouve dans Profil.'],
  train: ['iron', 'Ici, tes séances. Crée-les une fois, puis lance-les avec ▶. Pendant l\'effort, les charges de la dernière fois s\'affichent en gris : touche ✓ pour les reprendre telles quelles.'],
  'train:workout': ['iron', 'Valide chaque série avec ✓ : le minuteur de repos démarre tout seul et vibre à la fin. Garde la même technique d\'une séance à l\'autre pour que la progression soit comparable.'],
  'track:progress': ['iron', 'Tes statistiques. Le 1RM estimé (formule d\'Epley) permet de comparer des séries faites avec un nombre de reps différent. Vise une progression lente mais régulière.'],
  'track:regularity': ['iron', 'Chaque case est un jour. Plus elle est claire, plus tu as fait de séries. La régularité sur des mois compte davantage qu\'une séance parfaite.'],
  'track:submuscle': ['iron', 'Coche des sous-muscles pour comparer leur volume dans le temps. Utile pour repérer un faisceau qui reçoit beaucoup moins de séries que les autres.'],
  'track:groups': ['iron', 'Les barres empilent tes séries par région. Un volume stable d\'une semaine à l\'autre est plus facile à récupérer que de gros écarts.'],
  'track:bilan': ['bit', 'Bip ! Je m\'occupe de ton bilan corporel. Pèse-toi le matin, à jeun, dans les mêmes conditions, et regarde la moyenne de la semaine plutôt qu\'un chiffre isolé.'],
  'track:history': ['iron', 'Toutes tes séances terminées. Le 🏆 signale une séance où tu as battu un record de charge ou de 1RM estimé.'],
};
function screenKey() {
  if (TAB === 'trt') return 'trt:' + UI.trtSeg;
  if (TAB === 'track') return UI.trackSeg === 'progress' ? 'track:' + (UI.trackPage || 'progress') : 'track:' + UI.trackSeg;
  if (TAB === 'train') return DB.active && UI.workoutOpen ? 'train:workout' : 'train';
  return TAB;
}
function showScreenTip(force) {
  const k = screenKey(), t = SCREEN_TIPS[k];
  if (!t) return force && say('nova', 'Rien de spécial à expliquer sur cet écran. Touche « ? » sur un autre écran pour obtenir de l\'aide.', { force: true, once: false });
  say(t[0], t[1], { key: 'tip:' + k, force });
}

/* ============================================================
 * C4. Niveaux (XP calculée à partir de ce que tu as noté)
 * ============================================================ */
const XP_RULES = [['Séance terminée', 50], ['Record battu', 25], ['Bilan complet', 30], ['Bilan sanguin', 20], ['Injection notée', 15], ['Mensurations', 10], ['Pesée', 5], ['Ressenti', 5], ['Prise d\'auxiliaire', 3]];
const RANKS = [[1, 'Recrue'], [3, 'Initié'], [5, 'Runner'], [8, 'Chromé'], [12, 'Netrunner'], [17, 'Cyborg'], [25, 'Légende']];
let prCache = { k: '', n: 0 };
function prCount() {
  const k = DB.workouts.length + ':' + (DB.workouts.at(-1)?.id || '');
  if (prCache.k !== k) prCache = { k, n: DB.workouts.reduce((s, w) => s + workoutPRs(w).length, 0) };
  return prCache.n;
}
function xpState() {
  const xp = DB.workouts.length * 50 + prCount() * 25 + DB.checkins.length * 30 + DB.labs.length * 20 + DB.injections.length * 15
    + DB.measures.length * 10 + DB.weighins.length * 5 + DB.feelings.length * 5 + DB.auxDoses.length * 3;
  const lvl = Math.floor((1 + Math.sqrt(1 + 0.08 * xp)) / 2);
  const cur = 50 * lvl * (lvl - 1), next = 50 * (lvl + 1) * lvl;
  const rank = [...RANKS].reverse().find(r => lvl >= r[0])[1];
  return { xp, lvl, cur, next, rank, pct: (xp - cur) / (next - cur) };
}

/* ============================================================
 * C5. Alertes & réactions (événements)
 * ============================================================ */
function homeAlerts() {
  // injection prévue ces 3 derniers jours, non notée
  const now = Date.now(), logged = loggedInj();
  const missed = plannedBetween(new Date(now - 3 * DAY), new Date(now - 12 * HOUR)).filter(p => !logged.some(l => sameDay(l.t, p.t)));
  const m = missed.at(-1);
  if (m) say('kora', `L'injection prévue ${fDate(m.t, { weekday: 'long', day: 'numeric', month: 'long' })} n'est pas notée. Si tu l'as faite, ajoute-la pour garder la courbe juste. Sinon, suis les consignes de ton médecin pour la suite.`, { key: 'missed:' + m.t, action: { label: 'Noter', act: 'inj' } });
  // objectif de séances atteint cette semaine
  const ws = +startOfWeek(new Date()), wk = DB.workouts.filter(w => w.start >= ws).length;
  if (wk >= DB.goals.sessions && wk > 0) say('iron', `Objectif de la semaine atteint : ${wk} séance(s) sur ${DB.goals.sessions}. Pense aussi à la récupération : sommeil et repas comptent autant que l'entraînement.`, { key: 'goal:' + ws });
}
function onRecord(coll, rec, isNew) {
  if (coll === 'injections' && isNew && DB.injections.length === 1)
    say('kora', 'Première injection notée. Note-les toutes, même en retard : la courbe et le rapport pour ton médecin seront plus fiables. Pense à alterner les sites d\'injection.', { key: 'first-inj' });
  if (coll === 'labs') {
    const h = parseFloat(String(rec.hct || '').replace(',', '.'));
    if (h >= 54) say('kora', `Hématocrite à ${num(h, 1)} %. Au-delà de 54 %, les recommandations demandent un avis médical rapide, car le sang devient trop épais. Contacte ton médecin avant ta prochaine injection.`, { key: 'hct:' + rec.id });
    else if (h >= 50) say('kora', `Hématocrite à ${num(h, 1)} % : c'est dans la zone à surveiller. Montre ce résultat à ton médecin lors de ton prochain rendez-vous.`, { key: 'hct:' + rec.id });
    else if (isNew && DB.labs.length === 1) say('kora', 'Premier bilan sanguin enregistré. Note à quel moment du cycle la prise de sang a été faite (creux ou pic) : ça change beaucoup l\'interprétation.', { key: 'first-lab' });
  }
  if (coll === 'feelings' && (rec.sys >= 140 || rec.dia >= 90))
    say('kora', `Tension notée à ${rec.sys || '?'}/${rec.dia || '?'}. Une valeur isolée ne veut pas dire grand-chose, mais si c'est répété au repos, parles-en à ton médecin.`, { key: 'bp:' + rec.id });
  if (coll === 'weighins' && isNew) {
    let n = 0; for (let d = new Date(); DB.weighins.some(w => w.date === toDateInput(d)); d = addDays(d, -1)) n++;
    if (n >= 7) say('bit', `Bip bip ! ${n} jours de pesée d'affilée. Avec autant de mesures, ta moyenne hebdomadaire devient vraiment fiable.`, { key: 'streak:' + toDateInput(startOfWeek(new Date())) });
  }
  if (coll === 'checkins' && isNew && DB.checkins.length === 1)
    say('bit', 'Premier bilan enregistré ! Refais-le chaque semaine, le même jour, avec la même lumière et la même pose : tu pourras ensuite comparer tes photos avec le bouton « Comparer ».', { key: 'first-check' });
}
const _upsert = upsert;
upsert = function (coll, rec) {
  const isNew = !DB[coll].some(x => x.id === rec.id);
  _upsert(coll, rec);
  setTimeout(() => onRecord(coll, rec, isNew), 300);
};
const _finish = ACTIONS['wo-finish'];
ACTIONS['wo-finish'] = el => {
  const before = DB.workouts.length;
  _finish(el);
  if (DB.workouts.length <= before) return;
  const w = DB.workouts.at(-1), prs = workoutPRs(w);
  if (prs.length) say('iron', `Record battu sur ${prs.map(p => exById(p.ex).name).join(', ')}. Bien joué ! Garde cette charge quelques séances avant d'augmenter encore.`, { key: 'pr:' + w.id, delay: 900 });
  else if (DB.workouts.length === 1) say('iron', 'Première séance enregistrée ! La prochaine fois, tes charges d\'aujourd\'hui s\'afficheront en gris pour que tu saches quoi viser.', { key: 'first-wo', delay: 900 });
};

/* ============================================================
 * C6. Rendu : barre du haut, titres, états vides, profil
 * ============================================================ */
let lastKey = '';
function cyberAfter() {
  if (!DB) return;
  const st = xpState();
  $('#tb-sub').innerHTML = `GEARRUN.OS <b>//</b> LVL ${st.lvl} · ${st.rank.toUpperCase()}`;
  const k = screenKey();
  if (k !== lastKey) {
    const t = $('#page-title');
    t.classList.remove('glitch'); void t.offsetWidth; t.classList.add('glitch');
    lastKey = k;
    showScreenTip(false);
    if (TAB === 'home') homeAlerts();
  }
  // personnage dans les états vides
  const who = TAB === 'trt' ? 'kora' : TAB === 'train' ? 'iron' : TAB === 'track' ? (UI.trackSeg === 'bilan' ? 'bit' : 'iron') : 'nova';
  $$('.empty').forEach(e => { if (!e.querySelector('.spr')) e.insertAdjacentHTML('afterbegin', `<div class="empty-spr">${sprite(who, 56)}</div>`); });
  // montée de niveau
  if (DB.settings.lastLevel == null) { DB.settings.lastLevel = st.lvl; save(); }
  else if (st.lvl > DB.settings.lastLevel) {
    DB.settings.lastLevel = st.lvl; save();
    say('nova', `Niveau ${st.lvl} atteint, rang ${st.rank}. Tu gagnes de l'XP à chaque séance, pesée, bilan ou injection notés : c'est la régularité qui fait monter.`, { key: 'lvl:' + st.lvl });
  }
}
const _render = render;
render = function () { _render(); cyberAfter(); };

function xpCard() {
  const st = xpState();
  return `<div class="card xp-card"><div class="row">${sprite('nova', 56)}<div class="grow"><div class="xp-lvl">LVL ${st.lvl}</div><div class="xp-rank">${st.rank}</div></div><div class="num xp-pts">${st.xp} XP</div></div>
    <div class="xpbar"><i style="width:${(st.pct * 100).toFixed(1)}%"></i></div>
    <div class="small muted">${st.next - st.xp} XP avant le niveau ${st.lvl + 1}</div>
    <details class="xp-rules"><summary>Comment gagner de l'XP</summary><ul>${XP_RULES.map(([l, v]) => `<li><span>${l}</span><b>+${v}</b></li>`).join('')}</ul></details>
    <div class="row between" style="margin-top:12px"><b class="small">Assistants (NOVA, Dr KORA, IRON, BIT)</b>
      <div class="seg small-seg" id="coach-seg" style="width:150px"><button data-c="1" class="${coachOn() ? 'on' : ''}">Activés</button><button data-c="0" class="${coachOn() ? '' : 'on'}">Coupés</button></div></div>
    <button class="btn block sm" style="margin-top:10px" data-act="tips-reset">Revoir toutes les explications</button></div>`;
}
const _settingsView = VIEWS.settings, _settingsAfter = AFTER.settings;
VIEWS.settings = () => xpCard() + _settingsView();
AFTER.settings = v => {
  _settingsAfter(v);
  $$('#coach-seg button', v).forEach(b => b.onclick = () => { DB.settings.coach = b.dataset.c === '1'; save(); render(); if (DB.settings.coach) say('nova', 'Assistants réactivés. On est là si tu as besoin.', { force: true, once: false }); });
};
ACTIONS['tips-reset'] = () => {
  DB.settings.tips = {}; DB.settings.coach = true; save(); lastKey = ''; render();
  toast('Les explications vont réapparaître');
};

/* ---------- Mise en place ---------- */
(() => {
  const c = document.createElement('div'); c.id = 'coach'; c.hidden = true; document.body.appendChild(c);
  const logo = $('.lock-logo'); if (logo) logo.outerHTML = `<div class="lock-spr">${sprite('nova', 80)}</div>`;
  $('#btn-help').onclick = () => showScreenTip(true);
})();
