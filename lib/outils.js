// Calculs des outils du cours d'EPS (espace Outils) : fonctions pures, testées dans lib/tests/outils.test.js.

import { criteresDeCopie } from './bareme.js';

/** 83456 ms → « 1:23,4 » ; avec heures si besoin ; dixièmes en option. */
export function formatTemps(ms, { dixiemes = true } = {}) {
  const total = Math.max(0, Math.floor(ms / 100)); // dixièmes
  const d = total % 10;
  const s = Math.floor(total / 10) % 60;
  const m = Math.floor(total / 600) % 60;
  const h = Math.floor(total / 36000);
  const base = h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  return dixiemes ? `${base},${d}` : base;
}

/** « 12:30 », « 1:02:05 », « 95 », « 3,5 » (minutes:secondes) → secondes ; null si illisible. */
export function lireDuree(texte) {
  const t = String(texte ?? '').trim().replace(',', '.');
  if (!t) return null;
  const parties = t.split(':');
  if (parties.length > 3 || parties.some((p) => p === '' || Number.isNaN(Number(p)))) return null;
  return parties.reduce((acc, p) => acc * 60 + Number(p), 0);
}

const nombre = (x) => (typeof x === 'string' ? Number(x.replace(',', '.')) : Number(x));
const arrondi = (x, n = 1) => Math.round(x * 10 ** n) / 10 ** n;

/** Distance (m) et temps (s) → vitesse (km/h) et allure (s par km). */
export function vitesseEtAllure(distanceM, tempsS) {
  const d = nombre(distanceM);
  const t = nombre(tempsS);
  if (!(d > 0) || !(t > 0)) return null;
  return { vitesse: arrondi((d / t) * 3.6, 2), allure: t / (d / 1000) };
}

/**
 * Projet de course à un pourcentage de VMA : vitesse visée, temps total pour une distance,
 * et temps de passage à chaque plot (tous les `pas` mètres).
 */
export function tempsDePassage({ vma, pourcentage = 100, distance, pas = 50 }) {
  const v = nombre(vma) * (nombre(pourcentage) / 100);
  const d = nombre(distance);
  const p = nombre(pas);
  if (!(v > 0) || !(d > 0) || !(p > 0)) return null;
  const mParS = v / 3.6;
  const passages = [];
  for (let x = p; x < d + 1e-9; x += p) passages.push({ distance: arrondi(x, 1), temps: x / mParS });
  if (!passages.length || passages[passages.length - 1].distance !== arrondi(d, 1)) passages.push({ distance: arrondi(d, 1), temps: d / mParS });
  return { vitesse: arrondi(v, 2), tempsTotal: d / mParS, parPlot: p / mParS, passages };
}

/** Distance parcourue en un temps donné à une vitesse (km/h) : pour un projet en temps (ex. 6 min à 12 km/h). */
export function distancePourDuree(vitesseKmh, dureeS) {
  const v = nombre(vitesseKmh);
  const t = nombre(dureeS);
  if (!(v > 0) || !(t > 0)) return null;
  return Math.round((v / 3.6) * t);
}

/** Générateur pseudo-aléatoire reproductible (tests) ; Math.random par défaut. */
export function generateur(graine) {
  if (graine === undefined) return Math.random;
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function melanger(liste, alea) {
  const l = [...liste];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(alea() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

/**
 * Répartit des élèves en `nombre` équipes au hasard, d'effectifs égaux à un près.
 * Option `mixite` : filles et garçons répartis équitablement dans les équipes.
 */
export function tirerEquipes(eleves, nombre, { mixite = false, alea = Math.random } = {}) {
  const n = Math.max(1, Math.min(Math.floor(nombre) || 1, eleves.length || 1));
  const equipes = Array.from({ length: n }, () => []);
  const ordre = mixite
    ? [...melanger(eleves.filter((e) => e.sexe === 'F'), alea), ...melanger(eleves.filter((e) => e.sexe === 'M'), alea), ...melanger(eleves.filter((e) => e.sexe !== 'F' && e.sexe !== 'M'), alea)]
    : melanger(eleves, alea);
  // Distribution en serpentin à partir d'une équipe de départ tirée au sort, en remplissant toujours la plus petite.
  const depart = Math.floor(alea() * n);
  ordre.forEach((e) => {
    const min = Math.min(...equipes.map((q) => q.length));
    const candidates = equipes.map((q, i) => i).filter((i) => equipes[i].length === min);
    const i = candidates.find((k) => k >= depart) ?? candidates[0];
    equipes[i].push(e);
  });
  return equipes;
}

/** Programme de fractionné : alternance travail / récupération, en secondes. Sans récupération après la dernière répétition. */
export function programmeIntervalles({ travail, recup, repetitions }) {
  const t = Math.max(1, Math.round(nombre(travail)));
  const r = Math.max(0, Math.round(nombre(recup)));
  const n = Math.max(1, Math.round(nombre(repetitions)));
  const etapes = [];
  for (let i = 1; i <= n; i++) {
    etapes.push({ type: 'travail', duree: t, repetition: i });
    if (r && i < n) etapes.push({ type: 'recup', duree: r, repetition: i });
  }
  return { etapes, total: etapes.reduce((s, e) => s + e.duree, 0) };
}

/** Étape en cours à un instant (secondes écoulées depuis le départ) ; null quand c'est fini. */
export function etapeA(programme, ecoule) {
  let debut = 0;
  for (const [index, e] of programme.etapes.entries()) {
    if (ecoule < debut + e.duree) return { ...e, index, restant: debut + e.duree - ecoule };
    debut += e.duree;
  }
  return null;
}

/**
 * Chronomètre natation : état d'une ligne d'eau à l'instant `ecoule` (ms depuis le départ commun).
 * `ligne` : { passages: [ms…] (une entrée par longueur terminée), arrivee: ms|null, contrat: minutes (0 = libre) }.
 * Avec un contrat de durée (6, 9, 12 min…), la ligne s'arrête seule à la fin du contrat :
 * les longueurs touchées après ne comptent pas.
 */
export function etatLigneEau(ligne, ecoule, bassin = 25) {
  const fin = ligne.contrat ? ligne.contrat * 60000 : null;
  const limite = ligne.arrivee ?? (fin !== null && ecoule >= fin ? fin : null);
  const passages = (ligne.passages || []).filter((t) => t <= (limite ?? ecoule));
  const n = passages.length;
  const temps = limite ?? ecoule;
  const distance = n * bassin;
  return {
    longueurs: n,
    distance,
    dernier: n ? passages[n - 1] - (n > 1 ? passages[n - 2] : 0) : null,
    dernierPassage: n ? passages[n - 1] : null,
    temps,
    termine: limite !== null,
    restant: fin !== null && limite === null ? Math.max(0, fin - ecoule) : null,
    vitesse: n && passages[n - 1] > 0 ? Math.round(((distance / (passages[n - 1] / 1000)) * 3.6) * 100) / 100 : null,
  };
}

/** Critère « longueurs » d'un contrat de durée (ex. « Longueurs – contrat 9 min ») dans la copie figée d'une évaluation. */
export function critereContrat(copie, minutes) {
  if (!minutes) return null;
  const motif = new RegExp(`(^|\\D)${minutes}\\s*min`, 'i');
  return criteresDeCopie(copie).find((k) => ['nombre', 'entier'].includes(k.typeSaisie) && /longueur/i.test(`${k.unite} ${k.libelle}`) && motif.test(k.libelle)) || null;
}

/**
 * Prépare le report des résultats du chronomètre natation dans une évaluation.
 * Un élève nagé plusieurs fois sur le même contrat : la meilleure course est retenue.
 * @returns {{ aReporter: [{eleveId, nom, contrat, critereId, critereLibelle, valeur, actuelle}], ignores: [{nom, raison}] }}
 */
export function planReportNatation(resultats, evaluation, eleves, observations = []) {
  const ids = new Set(eleves.filter((e) => e.classeId === evaluation.classeId).map((e) => e.id));
  const parCle = new Map();
  const ignores = [];
  for (const r of resultats) {
    if (!r.eleveId || !ids.has(r.eleveId)) { ignores.push({ nom: r.nom, raison: 'pas un élève de cette classe' }); continue; }
    if (!r.contrat) { ignores.push({ nom: r.nom, raison: 'temps libre, sans contrat' }); continue; }
    const k = critereContrat(evaluation.copieCriteres, r.contrat);
    if (!k) { ignores.push({ nom: r.nom, raison: `pas de critère « contrat ${r.contrat} min » dans cette évaluation` }); continue; }
    const cle = `${r.eleveId}|${k.id}`;
    const avant = parCle.get(cle);
    if (!avant || r.longueurs > avant.valeur) {
      const obs = observations.find((o) => o.eleveId === r.eleveId && o.critereId === k.id && (o.essai || 1) === 1 && !o.douteuse);
      parCle.set(cle, { eleveId: r.eleveId, nom: r.nom, contrat: r.contrat, critereId: k.id, critereLibelle: k.libelle, valeur: r.longueurs, actuelle: obs?.valeur ?? null });
    }
  }
  return { aReporter: [...parCle.values()], ignores };
}

/**
 * Chrono compétition natation : état d'un couloir.
 * `couloir` : { touches: [ms…] (une par mur touché), statut: null | 'dsq' | 'abandon' }.
 * L'arrivée est la touche de la dernière longueur (distance / bassin).
 */
export function etatCouloir(couloir, distance, bassin) {
  const nb = Math.max(1, Math.round(distance / bassin));
  const touches = (couloir.touches || []).slice(0, nb);
  const arrive = touches.length >= nb;
  return {
    longueurs: touches.length,
    nbLongueurs: nb,
    intermediaires: touches.map((t, i) => ({ distance: (i + 1) * bassin, temps: t, longueur: t - (i ? touches[i - 1] : 0) })),
    arrive,
    temps: arrive ? touches[nb - 1] : null,
  };
}

/**
 * Classement d'une série ou de plusieurs séries : par temps croissant, au dixième ;
 * deux temps égaux au dixième ont la même place. Disqualifiés et abandons à la fin, sans place.
 * `nages` : [{ ...données, temps: ms|null, statut }].
 */
export function classer(nages) {
  const dixiemes = (t) => Math.floor(t / 100);
  const classes = nages.filter((n) => !n.statut && n.temps !== null).sort((a, b) => a.temps - b.temps);
  let place = 0;
  const avecPlace = classes.map((n, i) => {
    if (i === 0 || dixiemes(n.temps) !== dixiemes(classes[i - 1].temps)) place = i + 1;
    return { ...n, place, ecart: n.temps - classes[0].temps };
  });
  const autres = nages.filter((n) => n.statut || n.temps === null).map((n) => ({ ...n, place: null, ecart: null }));
  return [...avecPlace, ...autres];
}
