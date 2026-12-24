// Moteur de calcul des notes. Fonctions pures, sans dépendance à l'interface ni aux données.
//
// Structure attendue d'un critère (copie figée dans Evaluation.copieCriteres) :
//   { id, libelle, typeSaisie, unite, sens, poids, ordre, bareme, nbEssais, essaiRetenu }
// Valeur d'une observation selon typeSaisie :
//   case -> booléen ; echelle -> indice du niveau (0, 1, 2…) ; score/temps/distance/nombre -> nombre
//   (temps en secondes) ; texte -> chaîne (n'entre pas dans la note).

import { arrondirAuPas } from './arrondi.js';

export const TYPES_NUMERIQUES = ['score', 'temps', 'distance', 'nombre'];
export const NIVEAUX = ['Non atteint', 'Partiellement', 'Atteint', 'Dépassé'];

export const NIVEAUX_ECHELLE_DEFAUT = [
  { libelle: 'Non atteint', points: 0 },
  { libelle: 'Partiellement', points: 1 },
  { libelle: 'Atteint', points: 2 },
  { libelle: 'Dépassé', points: 3 },
];

const poidsDe = (x) => (Number.isFinite(Number(x?.poids)) && Number(x.poids) > 0 ? Number(x.poids) : (x?.poids === 0 ? 0 : 1));

/** Un critère compte-t-il dans la note ? (les observations qualitatives n'ont pas de points) */
export function estNote(critere) {
  return !!critere && critere.typeSaisie !== 'texte' && (pointsMaxCritere(critere) > 0 || estParAction(critere));
}

/**
 * Critère « points par action » (bareme.mode 'parAction') : chaque action vaut bareme.points, qui peut être
 * négatif (ex. handball : tir cadré +1, but +2, tir non cadré −1). Il compte dans une compétence « cumul »,
 * dont la note est la somme des points, bornée entre 0 et competence.cumulMax.
 */
export function estParAction(critere) {
  return TYPES_NUMERIQUES.includes(critere?.typeSaisie) && critere?.bareme?.mode === 'parAction' && Number(critere.bareme.points) !== 0 && Number.isFinite(Number(critere.bareme.points));
}

function jeuDePaliers(bareme, sexe, baremesSexues) {
  if (baremesSexues && sexe === 'F' && bareme.paliersF?.length) return bareme.paliersF;
  if (baremesSexues && sexe === 'M' && bareme.paliersM?.length) return bareme.paliersM;
  return bareme.paliers || [];
}

function bornesLineaires(bareme, sexe, baremesSexues) {
  if (baremesSexues && sexe === 'F' && bareme.minF !== undefined && bareme.maxF !== undefined) return [bareme.minF, bareme.maxF];
  if (baremesSexues && sexe === 'M' && bareme.minM !== undefined && bareme.maxM !== undefined) return [bareme.minM, bareme.maxM];
  return [bareme.min, bareme.max];
}

/** Points maximum d'un critère. */
export function pointsMaxCritere(critere) {
  const b = critere?.bareme || {};
  switch (critere?.typeSaisie) {
    case 'case':
      return Number(b.points) || 0;
    case 'echelle':
      return Math.max(0, ...(b.niveaux || []).map((n) => Number(n.points) || 0));
    case 'texte':
      return 0;
    default:
      if (b.mode === 'lineaire') return Number(b.pointsMax) || 0;
      if (b.mode === 'parAction') return Math.max(0, Number(b.points) || 0);
      // « Noté sur » (pointsSur) : quand le meilleur palier n'atteint pas le maximum du critère
      // (ex. natation : le contrat de 6 minutes plafonne à 5 points sur 8).
      return Math.max(0, Number(b.pointsSur) || 0, ...[...(b.paliers || []), ...(b.paliersF || []), ...(b.paliersM || [])].map((p) => Number(p.points) || 0));
  }
}

/**
 * Points obtenus pour une valeur brute.
 * Paliers : le premier palier [de ; a] qui contient la valeur ; au-delà du tableau, le palier le plus proche.
 * Linéaire : bareme.min = valeur qui donne 0 point, bareme.max = valeur qui donne pointsMax
 * (pour un temps, min est donc le temps le plus lent). Interpolation, bornée entre 0 et pointsMax.
 */
export function pointsDepuisValeur(critere, valeur, sexe, baremesSexues = false) {
  const b = critere?.bareme || {};
  if (valeur === null || valeur === undefined || valeur === '') return null;
  switch (critere.typeSaisie) {
    case 'case':
      return valeur === true || valeur === 'true' || valeur === 1 ? Number(b.points) || 0 : 0;
    case 'echelle': {
      const niveau = (b.niveaux || [])[Number(valeur)];
      return niveau ? Number(niveau.points) || 0 : null;
    }
    case 'texte':
      return null;
    default: {
      const v = Number(valeur);
      if (!Number.isFinite(v)) return null;
      if (b.mode === 'parAction') return Math.round(v * (Number(b.points) || 0) * 1000) / 1000;
      if (b.mode === 'lineaire') {
        const [v0, vMax] = bornesLineaires(b, sexe, baremesSexues).map(Number);
        const pMax = Number(b.pointsMax) || 0;
        if (!Number.isFinite(v0) || !Number.isFinite(vMax) || v0 === vMax) return null;
        const ratio = Math.min(1, Math.max(0, (v - v0) / (vMax - v0)));
        return Math.round(ratio * pMax * 1000) / 1000;
      }
      const paliers = jeuDePaliers(b, sexe, baremesSexues)
        .map((p) => ({ de: Number(p.de), a: Number(p.a), points: Number(p.points) || 0 }))
        .filter((p) => Number.isFinite(p.de) && Number.isFinite(p.a));
      if (!paliers.length) return null;
      const trouve = paliers.find((p) => v >= Math.min(p.de, p.a) && v <= Math.max(p.de, p.a));
      if (trouve) return trouve.points;
      // Hors du tableau : palier dont une borne est la plus proche de la valeur.
      let proche = paliers[0];
      let ecart = Infinity;
      for (const p of paliers) {
        const e = Math.min(Math.abs(v - p.de), Math.abs(v - p.a));
        if (e < ecart) { ecart = e; proche = p; }
      }
      return proche.points;
    }
  }
}

/** Garde la dernière saisie de chaque essai (une Observation par essai). */
export function dernieresParEssai(observations) {
  const parEssai = new Map();
  for (const o of observations || []) {
    if (o.valeur === null || o.valeur === undefined || o.valeur === '') continue;
    const essai = Number(o.essai) || 1;
    const prec = parEssai.get(essai);
    if (!prec || String(o.saisieLe || '') >= String(prec.saisieLe || '')) parEssai.set(essai, o);
  }
  return [...parEssai.entries()].sort((a, b) => a[0] - b[0]).map(([, o]) => o);
}

/** Valeur brute retenue selon essaiRetenu (pour l'affichage). */
export function valeurRetenue(critere, observations) {
  const essais = dernieresParEssai(observations);
  if (!essais.length) return null;
  const valeurs = essais.map((o) => o.valeur);
  const regle = critere.essaiRetenu || 'meilleur';
  if (regle === 'dernier' || essais.length === 1) return valeurs[valeurs.length - 1];
  if (TYPES_NUMERIQUES.includes(critere.typeSaisie)) {
    const nums = valeurs.map(Number).filter(Number.isFinite);
    if (!nums.length) return null;
    if (regle === 'moyenne') return Math.round((nums.reduce((s, x) => s + x, 0) / nums.length) * 100) / 100;
    return critere.sens === 'plus_bas' ? Math.min(...nums) : Math.max(...nums);
  }
  return valeurs[valeurs.length - 1];
}

/**
 * Points d'un critère pour un élève, à partir de ses observations sur ce critère.
 * Renvoie null si le critère n'est pas noté ou n'a pas été observé.
 */
export function pointsCritere(critere, observations, sexe, baremesSexues = false, reference = null) {
  if (!estNote(critere)) return null;
  const essais = dernieresParEssai(observations);
  const ecart = estCritereEcart(critere);
  // Barème sur l'écart : sans valeur de référence (ex. vitesse réalisée pas encore saisie), pas de points.
  if (ecart && (reference === null || reference === undefined)) return null;
  const points = essais
    .map((o) => pointsDepuisValeur(critere, ecart ? ecartEntre(o.valeur, reference) : o.valeur, sexe, baremesSexues))
    .filter((p) => p !== null);
  if (!points.length) return null;
  const regle = critere.essaiRetenu || 'meilleur';
  let retenu;
  if (regle === 'dernier') retenu = points[points.length - 1];
  else if (regle === 'moyenne') retenu = points.reduce((s, x) => s + x, 0) / points.length;
  else retenu = Math.max(...points);
  return { points: Math.round(retenu * 1000) / 1000, pointsMax: pointsMaxCritere(critere), valeur: valeurRetenue(critere, observations) };
}

/**
 * Critère « écart » : son barème (paliers ou linéaire) s'applique à l'écart, en valeur absolue,
 * entre la valeur saisie et la valeur retenue d'un autre critère (bareme.ecartAvec : ids possibles,
 * le premier observé sert de référence). Ex. vitesse projetée comparée à la vitesse réalisée.
 */
export function estCritereEcart(critere) {
  return TYPES_NUMERIQUES.includes(critere?.typeSaisie) && Array.isArray(critere?.bareme?.ecartAvec) && critere.bareme.ecartAvec.length > 0;
}

/** Écart absolu arrondi au centième (null si l'une des valeurs manque). */
export function ecartEntre(valeur, reference) {
  const v = Number(valeur);
  const r = Number(reference);
  if (valeur === null || valeur === '' || reference === null || reference === '' || !Number.isFinite(v) || !Number.isFinite(r)) return null;
  return Math.round(Math.abs(v - r) * 100) / 100;
}

/** Valeur de référence d'un critère « écart » pour un élève (toutes ses observations de l'évaluation). */
export function valeurReference(critere, observations, criteresParId = {}) {
  if (!estCritereEcart(critere)) return null;
  for (const id of critere.bareme.ecartAvec) {
    const ref = criteresParId[id] || { id, typeSaisie: 'nombre', sens: 'plus_haut', essaiRetenu: 'meilleur' };
    const v = valeurRetenue(ref, (observations || []).filter((o) => o.critereId === id));
    if (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))) return Number(v);
  }
  return null;
}

export function niveauDepuisPourcentage(pourcentage) {
  if (pourcentage === null || pourcentage === undefined) return null;
  if (pourcentage < 25) return NIVEAUX[0];
  if (pourcentage < 50) return NIVEAUX[1];
  if (pourcentage < 75) return NIVEAUX[2];
  return NIVEAUX[3];
}

function observationsDuCritere(observations, critereId) {
  return (observations || []).filter((o) => o.critereId === critereId);
}

/**
 * Score d'une compétence : moyenne pondérée des critères observés (points / points max).
 * observations : toutes les observations de l'élève pour l'évaluation.
 */
export function scoreCompetence(competence, observations, sexe, baremesSexues = false, criteresParId = {}, contexte = {}) {
  // Gardien tout le match : les compétences marquées « exclueGardien » ne le concernent pas.
  if (contexte.gardienTitulaire && competence.exclueGardien) {
    return { competenceId: competence.id, pourcentage: null, niveau: null, poidsObserve: 0, poidsTotal: 0, partObservee: 0, exclue: true };
  }
  // Compétence avec gardien (ratio 1 − buts encaissés ÷ tirs adverses cadrés) :
  // gardien tout le match → ce ratio seul ; joueur de champ passé gardien → moyenne de ce ratio et des autres critères ;
  // jamais gardien → les autres critères.
  if (competence.gardien?.encaisses && competence.gardien?.tentes) {
    const g = gardienCompetence(competence, observations);
    const roles = new Set([competence.gardien.encaisses, competence.gardien.tentes]);
    const autres = scoreCompetence({ ...competence, gardien: null, criteres: (competence.criteres || []).filter((k) => !roles.has(k.id) && !k.role) }, observations, sexe, baremesSexues, criteresParId);
    if (g.pourcentage === null) return autres;
    const p = contexte.gardienTitulaire || autres.pourcentage === null ? g.pourcentage : Math.round(((g.pourcentage + autres.pourcentage) / 2) * 10) / 10;
    return { competenceId: competence.id, pourcentage: p, niveau: niveauDepuisPourcentage(p), poidsObserve: 1, poidsTotal: 1, partObservee: 1, gardien: g, autres: autres.pourcentage };
  }
  // Compétence « quotient » (ex. efficacité collective) : compteur numérateur ÷ compteur dénominateur.
  if (competence.quotient?.num && competence.quotient?.den) {
    const q = quotientCompetence(competence, observations);
    const p = q.pourcentage;
    return { competenceId: competence.id, pourcentage: p, niveau: niveauDepuisPourcentage(p), poidsObserve: p === null ? 0 : 1, poidsTotal: 1, partObservee: p === null ? 0 : 1, quotient: q };
  }
  // Compétence « ratio » (efficacité) : points obtenus ÷ points possibles sur les actions tentées.
  if (competence.ratio) {
    const e = efficaciteCompetence(competence, observations, sexe, baremesSexues);
    const p = e.pourcentage;
    return { competenceId: competence.id, pourcentage: p, niveau: niveauDepuisPourcentage(p), poidsObserve: p === null ? 0 : 1, poidsTotal: e.note ? 1 : 0, partObservee: p === null ? 0 : 1, efficacite: e };
  }
  // Compétence « cumul » : somme des points des actions, bornée entre 0 et cumulMax.
  if (Number(competence.cumulMax) > 0) {
    let total = 0;
    let observe = false;
    let note = false;
    for (const critere of competence.criteres || []) {
      if (!estParAction(critere)) continue;
      note = true;
      const v = valeurRetenue(critere, observationsDuCritere(observations, critere.id));
      if (v === null || v === undefined || v === '' || !Number.isFinite(Number(v))) continue;
      observe = true;
      total += pointsDepuisValeur(critere, v, sexe, baremesSexues);
    }
    const p = observe ? Math.round(Math.min(1, Math.max(0, total / Number(competence.cumulMax))) * 1000) / 10 : null;
    return { competenceId: competence.id, pourcentage: p, niveau: niveauDepuisPourcentage(p), poidsObserve: observe ? 1 : 0, poidsTotal: note ? 1 : 0, partObservee: observe ? 1 : 0, cumul: observe ? Math.round(total * 1000) / 1000 : null };
  }
  let somme = 0;
  let poidsObserve = 0;
  let poidsTotal = 0;
  let meilleur = null;
  for (const critere of competence.criteres || []) {
    if (!estNote(critere)) continue;
    const w = poidsDe(critere);
    poidsTotal += w;
    const r = pointsCritere(critere, observationsDuCritere(observations, critere.id), sexe, baremesSexues, valeurReference(critere, observations, criteresParId));
    if (!r || !r.pointsMax) continue;
    meilleur = Math.max(meilleur ?? 0, r.points / r.pointsMax);
    somme += w * (r.points / r.pointsMax);
    poidsObserve += w;
  }
  // Compétence « au choix » (ex. une durée de course parmi six) : un seul critère à remplir.
  // Elle est entièrement observée dès qu'un critère l'est ; si plusieurs le sont, le meilleur est retenu.
  if (competence.auChoix) {
    const ratio = meilleur;
    const p = ratio === null ? null : Math.round(ratio * 1000) / 10;
    return { competenceId: competence.id, pourcentage: p, niveau: niveauDepuisPourcentage(p), poidsObserve: ratio === null ? 0 : 1, poidsTotal: poidsTotal > 0 ? 1 : 0, partObservee: ratio === null ? 0 : 1 };
  }
  const pourcentage = poidsObserve > 0 ? Math.round((somme / poidsObserve) * 1000) / 10 : null;
  return {
    competenceId: competence.id,
    pourcentage,
    niveau: niveauDepuisPourcentage(pourcentage),
    poidsObserve,
    poidsTotal,
    partObservee: poidsTotal > 0 ? poidsObserve / poidsTotal : 0,
  };
}

/**
 * Gardien : tirs adverses tentés et buts encaissés. Pourcentage = 1 − encaissés ÷ tentés (entre 0 et 100 %).
 * Aucun tir adverse saisi : null (l'élève n'a pas été gardien).
 */
export function gardienCompetence(competence, observations) {
  const lire = (id) => {
    const v = Number(valeurRetenue({ id, typeSaisie: 'nombre', essaiRetenu: 'dernier' }, observationsDuCritere(observations, id)));
    return Number.isFinite(v) && v > 0 ? v : 0;
  };
  const tentes = lire(competence.gardien.tentes);
  const encaisses = Math.min(lire(competence.gardien.encaisses), tentes);
  const pourcentage = tentes > 0 ? Math.round((1 - encaisses / tentes) * 1000) / 10 : null;
  return { tentes, encaisses, pourcentage };
}

/**
 * Quotient de deux compteurs d'une compétence (competence.quotient = { num, den } : ids des critères).
 * Ex. efficacité collective : matchs gagnés ÷ matchs joués. Dénominateur nul : pas de pourcentage.
 */
export function quotientCompetence(competence, observations) {
  const lire = (id) => {
    const k = (competence.criteres || []).find((x) => x.id === id) || { id, typeSaisie: 'nombre', essaiRetenu: 'dernier' };
    const v = Number(valeurRetenue(k, observationsDuCritere(observations, id)));
    return Number.isFinite(v) && v > 0 ? v : 0;
  };
  const num = lire(competence.quotient.num);
  const den = lire(competence.quotient.den);
  const pourcentage = den > 0 ? Math.round(Math.min(1, Math.max(0, num / den)) * 1000) / 10 : null;
  return { num, den, pourcentage };
}

/**
 * Efficacité d'une compétence « ratio » : actions tentées (somme des compteurs « points par action »),
 * points obtenus (somme valeur × points), points possibles (tentées × meilleur nombre de points d'une action).
 * Ex. handball : 3 cadrés (+1), 2 buts (+2), 1 non cadré (−1) → 6 tirs tentés, 6 points sur 12 → 50 %.
 * Aucune action tentée alors que les compteurs sont saisis (ou complétés à 0) : 0 %. Aucun compteur saisi : non observée.
 */
export function efficaciteCompetence(competence, observations, sexe, baremesSexues = false) {
  const actions = (competence.criteres || []).filter(estParAction);
  const meilleur = Math.max(0, ...actions.map((k) => Number(k.bareme.points)));
  let tentes = 0;
  let points = 0;
  let vu = false;
  for (const k of actions) {
    const brute = valeurRetenue(k, observationsDuCritere(observations, k.id));
    const v = Number(brute);
    if (brute !== null && brute !== undefined && brute !== '' && Number.isFinite(v)) vu = true;
    if (!Number.isFinite(v) || v <= 0) continue;
    tentes += v;
    points += pointsDepuisValeur(k, v, sexe, baremesSexues);
  }
  const max = tentes * meilleur;
  const pourcentage = max > 0 ? Math.round(Math.min(1, Math.max(0, points / max)) * 1000) / 10 : (vu ? 0 : null);
  return { note: actions.length > 0 && meilleur > 0, tentes, points: Math.round(points * 1000) / 1000, max, pourcentage };
}

/**
 * Note finale d'un élève pour une évaluation.
 * - Le calcul utilise toujours evaluation.copieCriteres (référentiel figé).
 * - Moyenne pondérée des compétences observées, ramenée à noteMax, arrondie à pasArrondi.
 * - Un critère non observé est exclu (il ne vaut pas zéro).
 * - Si moins de 50 % du poids total est observé : « Non évaluable »,
 *   sauf pour un élève en aptitude partielle (évaluation adaptée sur les critères observés).
 * - Un élève inapte est « Non évaluable ».
 */
export function noteFinale(evaluation, observations, eleve = {}) {
  const copie = evaluation?.copieCriteres || { competences: [] };
  const noteMax = Number(evaluation?.noteMax) || 20;
  const pas = Number(evaluation?.pasArrondi) || 0.5;
  const sexe = eleve.sexe;
  const sexues = !!evaluation?.baremesSexues;

  const criteresParId = Object.fromEntries((copie.competences || []).flatMap((c) => c.criteres || []).map((k) => [k.id, k]));
  observations = completerCompteurs(copie, observations);
  const contexte = { gardienTitulaire: estGardienTitulaire(copie, observations) };
  const scores = (copie.competences || []).map((c) => ({ ...scoreCompetence(c, observations, sexe, sexues, criteresParId, contexte), poids: poidsDe(c) }));
  const scoresCompetences = Object.fromEntries(scores.map((s) => [s.competenceId, { pourcentage: s.pourcentage, niveau: s.niveau }]));

  const base = { note: null, nonEvaluable: true, motif: null, scoresCompetences, partObservee: 0 };
  if (eleve.aptitude === 'inapte') return { ...base, motif: 'Élève inapte' };

  // Part du poids total observée : poids d'un critère = poids compétence × part du critère dans sa compétence.
  let totalEffectif = 0;
  let observeEffectif = 0;
  for (const s of scores) {
    if (s.poidsTotal <= 0) continue;
    totalEffectif += s.poids;
    observeEffectif += s.poids * s.partObservee;
  }
  const partObservee = totalEffectif > 0 ? observeEffectif / totalEffectif : 0;
  if (observeEffectif === 0) return { ...base, partObservee, motif: 'Aucune observation' };
  if (partObservee < 0.5 && eleve.aptitude !== 'partielle') {
    return { ...base, partObservee, motif: 'Moins de 50 % des critères observés' };
  }

  let somme = 0;
  let poids = 0;
  for (const s of scores) {
    if (s.pourcentage === null || s.poids <= 0) continue;
    somme += s.poids * (s.pourcentage / 100);
    poids += s.poids;
  }
  const note = arrondirAuPas((somme / poids) * noteMax, pas);
  return { note, nonEvaluable: false, motif: null, scoresCompetences, partObservee };
}

/** L'élève a-t-il été gardien tout le match (case de rôle « gardienTitulaire » cochée) ? */
export function estGardienTitulaire(copie, observations) {
  const k = (copie?.competences || []).flatMap((c) => c.criteres || []).find((x) => x.role === 'gardienTitulaire');
  if (!k) return false;
  const v = valeurRetenue({ ...k, essaiRetenu: 'dernier' }, (observations || []).filter((o) => o.critereId === k.id));
  return v === true || v === 'true';
}

/**
 * Fiche de match (compteurs) : dès qu'un élève a une saisie dans l'évaluation, un compteur qu'on n'a pas
 * touché vaut 0 (aucune balle perdue, aucun tir…). Sauf un compteur « facultatif » (arrêts du gardien,
 * pour un élève qui n'a pas été gardien) : vide, il n'entre pas dans la note.
 */
export function completerCompteurs(copie, observations) {
  const obs = observations || [];
  if (!obs.some((o) => o.valeur !== null && o.valeur !== undefined && o.valeur !== '')) return obs;
  const remplis = new Set(obs.filter((o) => o.valeur !== null && o.valeur !== undefined && o.valeur !== '').map((o) => o.critereId));
  const zeros = (copie?.competences || []).flatMap((c) => c.criteres || [])
    .filter((k) => k.compteur && !k.facultatif && !remplis.has(k.id))
    .map((k) => ({ critereId: k.id, essai: 1, valeur: 0, saisieLe: '', compteurVide: true }));
  return zeros.length ? [...obs, ...zeros] : obs;
}

/** Pourcentage de poids de chaque élément d'une liste (pour l'éditeur : affichage du total). */
export function repartitionPoids(elements) {
  const total = (elements || []).reduce((s, e) => s + poidsDe(e), 0);
  return (elements || []).map((e) => (total > 0 ? Math.round((poidsDe(e) / total) * 1000) / 10 : 0));
}

/** Construit la copie figée du référentiel d'une activité (Evaluation.copieCriteres). */
export function figerReferentiel(activite, competences, criteres) {
  const tri = (a, b) => (Number(a.ordre) || 0) - (Number(b.ordre) || 0);
  return {
    activite: { id: activite.id, nom: activite.nom, champApprentissage: activite.champApprentissage, ...(activite.outil ? { outil: activite.outil } : {}) },
    figeLe: new Date().toISOString(),
    competences: [...competences].sort(tri).map((c) => ({
      id: c.id, nom: c.nom, description: c.description || '', poids: c.poids ?? 1, ordre: c.ordre ?? 0, auChoix: !!c.auChoix,
      ...(Number(c.cumulMax) > 0 ? { cumulMax: Number(c.cumulMax) } : {}),
      ...(c.ratio ? { ratio: true } : {}),
      ...(c.quotient?.num && c.quotient?.den ? { quotient: { num: c.quotient.num, den: c.quotient.den } } : {}),
      ...(c.gardien?.encaisses && c.gardien?.tentes ? { gardien: { encaisses: c.gardien.encaisses, tentes: c.gardien.tentes } } : {}),
      ...(c.exclueGardien ? { exclueGardien: true } : {}),
      criteres: criteres.filter((k) => k.competenceId === c.id).sort(tri).map((k) => ({
        id: k.id, libelle: k.libelle, typeSaisie: k.typeSaisie, unite: k.unite || '', sens: k.sens || 'plus_haut',
        poids: k.poids ?? 1, ordre: k.ordre ?? 0, bareme: JSON.parse(JSON.stringify(k.bareme || {})),
        nbEssais: Number(k.nbEssais) || 1, essaiRetenu: k.essaiRetenu || 'meilleur',
        ...(k.compteur ? { compteur: true, couleur: k.couleur || '', ...(k.facultatif ? { facultatif: true } : {}) } : {}),
        ...(k.role ? { role: k.role } : {}),
      })),
    })),
  };
}

/** Liste à plat des critères d'une copie figée. */
export function criteresDeCopie(copie) {
  return (copie?.competences || []).flatMap((c) => (c.criteres || []).map((k) => ({ ...k, competenceId: c.id, competenceNom: c.nom })));
}

/**
 * Détail d'un critère « écart » pour un élève : valeur de référence (réalisée), écart, points.
 * observations : toutes les observations (ou saisies) de l'élève.
 */
export function detailEcart(critere, observations, criteresParId = {}, sexe, baremesSexues = false) {
  const reference = valeurReference(critere, observations, criteresParId);
  const propres = (observations || []).filter((o) => o.critereId === critere.id);
  const ecart = reference === null ? null : ecartEntre(valeurRetenue(critere, propres), reference);
  const r = ecart === null ? null : pointsCritere(critere, propres, sexe, baremesSexues, reference);
  return { reference, ecart, points: r ? r.points : null, pointsMax: pointsMaxCritere(critere) };
}

/** Légende du barème d'un critère « écart » en paliers : [{ libelle: '< 0,5', points: 5 }, …]. */
export function legendeEcart(critere) {
  const p = (critere?.bareme?.paliers || []).map((x) => ({ de: Number(x.de), a: Number(x.a), points: Number(x.points) || 0 }))
    .filter((x) => Number.isFinite(x.de) && Number.isFinite(x.a)).sort((x, y) => x.de - y.de);
  if (critere?.bareme?.mode === 'lineaire' || p.length < 2) return [];
  const f = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
  return p.map((x, i) => ({
    libelle: i === 0 ? `< ${f(p[1].de)}` : i === p.length - 1 ? `> ${f(p[i - 1].a)}` : `${f(x.de)} à ${f(x.a)}`,
    points: x.points,
  }));
}

/**
 * Avancement de la saisie d'un élève : une compétence « au choix » compte pour un seul critère
 * (ex. une durée de course parmi six), rempli dès qu'un de ses critères l'est.
 */
export function avancementSaisie(copie, idsRemplis) {
  const remplis = new Set(idsRemplis);
  let faits = 0;
  let total = 0;
  for (const c of copie?.competences || []) {
    const ids = (c.criteres || []).map((k) => k.id);
    if (c.auChoix && ids.length) { total += 1; if (ids.some((id) => remplis.has(id))) faits += 1; continue; }
    total += ids.length;
    faits += ids.filter((id) => remplis.has(id)).length;
  }
  return { faits, total };
}
