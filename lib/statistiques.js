// Statistiques de classe. Fonctions pures.
import { NIVEAUX } from './bareme.js';

const nombres = (valeurs) => (valeurs || []).map(Number).filter((v) => Number.isFinite(v));
const arr2 = (x) => (x === null ? null : Math.round(x * 100) / 100);

export function moyenne(valeurs) {
  const v = nombres(valeurs);
  return v.length ? arr2(v.reduce((s, x) => s + x, 0) / v.length) : null;
}

export function mediane(valeurs) {
  const v = nombres(valeurs).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return arr2(v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2);
}

/** Écart-type de population. */
export function ecartType(valeurs) {
  const v = nombres(valeurs);
  if (!v.length) return null;
  const moy = v.reduce((s, x) => s + x, 0) / v.length;
  return arr2(Math.sqrt(v.reduce((s, x) => s + (x - moy) ** 2, 0) / v.length));
}

export function minimum(valeurs) { const v = nombres(valeurs); return v.length ? Math.min(...v) : null; }
export function maximum(valeurs) { const v = nombres(valeurs); return v.length ? Math.max(...v) : null; }

export function resume(valeurs) {
  return {
    effectif: nombres(valeurs).length,
    moyenne: moyenne(valeurs), mediane: mediane(valeurs), ecartType: ecartType(valeurs),
    min: minimum(valeurs), max: maximum(valeurs),
  };
}

/** Répartition des notes en tranches égales de 0 à noteMax. */
export function histogramme(valeurs, noteMax = 20, nbTranches = 5) {
  const largeur = noteMax / nbTranches;
  const tranches = Array.from({ length: nbTranches }, (_, i) => ({
    de: arr2(i * largeur), a: arr2((i + 1) * largeur), effectif: 0,
  }));
  for (const v of nombres(valeurs)) {
    const i = Math.min(nbTranches - 1, Math.max(0, Math.floor(v / largeur)));
    tranches[i].effectif += 1;
  }
  return tranches;
}

/** Part des élèves au niveau Atteint ou Dépassé, par compétence. */
export function tauxReussiteParCompetence(resultats, competences) {
  return (competences || []).map((c) => {
    const niveaux = (resultats || []).map((r) => r.scoresCompetences?.[c.id]?.niveau).filter(Boolean);
    const reussis = niveaux.filter((n) => n === NIVEAUX[2] || n === NIVEAUX[3]).length;
    const repartition = Object.fromEntries(NIVEAUX.map((n) => [n, niveaux.filter((x) => x === n).length]));
    return { competenceId: c.id, nom: c.nom, evalues: niveaux.length, taux: niveaux.length ? Math.round((reussis / niveaux.length) * 100) : null, repartition };
  });
}

/**
 * Compare les notes par sous-ensemble (groupe, sexe…).
 * cleDe(eleveId) renvoie le libellé du sous-ensemble, ou null pour l'ignorer.
 */
export function comparerPar(resultats, cleDe) {
  const sousEnsembles = new Map();
  for (const r of resultats || []) {
    if (r.note === null || r.note === undefined) continue;
    const cle = cleDe(r.eleveId);
    if (!cle) continue;
    if (!sousEnsembles.has(cle)) sousEnsembles.set(cle, []);
    sousEnsembles.get(cle).push(r.note);
  }
  return [...sousEnsembles.entries()]
    .map(([cle, notes]) => ({ cle, ...resume(notes) }))
    .sort((a, b) => String(a.cle).localeCompare(String(b.cle), 'fr'));
}

/** Écart entre deux évaluations (diagnostique / finale) pour chaque élève. */
export function progression(resultatsAvant, resultatsApres) {
  const avant = new Map((resultatsAvant || []).map((r) => [r.eleveId, r.note]));
  return (resultatsApres || [])
    .filter((r) => avant.has(r.eleveId) && Number.isFinite(avant.get(r.eleveId)) && Number.isFinite(r.note))
    .map((r) => ({ eleveId: r.eleveId, avant: avant.get(r.eleveId), apres: r.note, ecart: arr2(r.note - avant.get(r.eleveId)) }));
}
