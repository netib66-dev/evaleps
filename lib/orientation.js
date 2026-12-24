// Course d'orientation (espace Outils) : fonctions pures, testées dans lib/tests/orientation.test.js.
//
// parcours : { id, nom, balises: [{ numero, code, points, signe, motif }] } ; signe : motif 3 × 3 à cocher (voir cartonOrientation.js) ;
//            motif : trous de la pince en mm, appris sur le carton modèle
// course   : { id, creeLe, evaluationId ('' = course libre), nom, format, limite (min, 0 = sans), penalite (points par minute de retard, course au score),
//              balises (copie figée du parcours), equipes: [equipe] }
// equipe   : { id, numero, eleveIds, sorties: [{ depart, retour, balise }], poincons: { [numero]: 'juste' | 'faux' },
//              carton (vrai si un carton a été lu depuis le dernier retour), aVerifier: [numero] (cases mal lues), sansPoincon: [numero] (parmi elles, poinçon en cause),
//              aLire (vrai si la caméra a enregistré le retour sans avoir encore lu les cases) }
// Aucun nom d'élève n'est gardé ici : seulement les identifiants. Les heures sont en ms (Date.now()) :
// le chronomètre reste exact si la page se recharge ou si l'application se verrouille.

import { criteresDeCopie } from './bareme.js';

export const FORMATS = {
  score: { nom: 'Course au score', texte: 'Un maximum de points dans le temps donné, ordre libre. Des points peuvent être retirés par minute de retard.' },
  parcours: { nom: 'Parcours complet', texte: 'Toutes les balises en un seul départ. Classement aux balises justes, puis au temps.' },
  etoile: { nom: 'Étoile (aller-retour)', texte: 'Une balise à la fois : l’équipe revient vous voir entre deux balises, vous contrôlez et vous la renvoyez.' },
};

const texteCourt = (x, n) => String(x ?? '').trim().slice(0, n);

/** `nombre` balises numérotées à la suite (31, 32… : les numéros commencent d'habitude à 31), 1 point chacune. */
export function creerBalises(nombre, premier = 31) {
  const n = Math.max(1, Math.min(60, Math.floor(Number(nombre)) || 1));
  const p = Math.max(1, Math.floor(Number(premier)) || 31);
  return Array.from({ length: n }, (_, i) => ({ numero: String(p + i), code: '', points: 1 }));
}

/** Message si le parcours n'est pas utilisable, sinon null. */
export function problemeParcours(balises = []) {
  if (!balises.length) return 'Ajoutez au moins une balise.';
  const vus = new Set();
  for (const b of balises) {
    const numero = texteCourt(b.numero, 6);
    if (!numero) return 'Une balise n’a pas de numéro.';
    if (vus.has(numero)) return `La balise ${numero} est en double.`;
    vus.add(numero);
    if (!(Number(b.points) >= 0) || b.points === '') return `Les points de la balise ${numero} sont à corriger.`;
  }
  return null;
}

/** Nombre d'équipes pour `effectif` élèves : la taille demandée au plus, sans laisser un élève seul (sauf course individuelle). */
export function nombreEquipes(effectif, taille) {
  const t = Math.max(1, Math.floor(Number(taille)) || 1);
  if (effectif < 1) return 0;
  const n = Math.ceil(effectif / t);
  return t > 1 && effectif > 1 && Math.floor(effectif / n) < 2 ? Math.floor(effectif / 2) : n;
}

/** Nouvelle course : les balises sont copiées, modifier le parcours ensuite ne change pas les résultats. */
export function creerCourse({ parcours, format, limite, penalite, equipes, evaluationId = '' }, maintenant) {
  return {
    id: `co_${maintenant}`,
    creeLe: new Date(maintenant).toISOString(),
    evaluationId,
    nom: texteCourt(parcours.nom, 60) || 'Parcours',
    format: FORMATS[format] ? format : 'score',
    limite: Math.max(0, Number(limite) || 0),
    penalite: format === 'score' ? Math.max(0, Number(penalite) || 0) : 0,
    balises: parcours.balises.map((b) => ({ numero: texteCourt(b.numero, 6), code: texteCourt(b.code, 12), points: Number(b.points) || 0, ...(b.signe ? { signe: b.signe } : {}), ...(b.motif ? { motif: b.motif } : {}) })),
    // Une équipe : la liste de ses élèves, ou { numero, eleveIds } quand le numéro est déjà celui d'une fiche imprimée.
    equipes: equipes.map((q, i) => { const numero = q.numero ?? i + 1; return { id: `eq_${numero}`, numero, eleveIds: [...(q.eleveIds ?? q)], sorties: [], poincons: {} }; }),
  };
}

const majEquipe = (course, equipeId, f) => ({ ...course, equipes: course.equipes.map((e) => (e.id === equipeId ? f(e) : e)) });
const derniereSortie = (e) => e.sorties[e.sorties.length - 1] || null;
export const estDehors = (e) => { const s = derniereSortie(e); return !!s && s.retour === null; };

/** L'équipe part. Sans effet si elle est déjà dehors, ou déjà rentrée hors format étoile. */
export function partir(course, equipeId, maintenant, balise = null) {
  return majEquipe(course, equipeId, (e) => {
    if (estDehors(e) || (course.format !== 'etoile' && e.sorties.length)) return e;
    return { ...e, carton: false, aVerifier: [], aLire: false, sorties: [...e.sorties, { depart: maintenant, retour: null, balise: course.format === 'etoile' ? balise : null }] };
  });
}

export function rentrer(course, equipeId, maintenant) {
  return majEquipe(course, equipeId, (e) => (!estDehors(e) ? e
    : { ...e, sorties: e.sorties.map((s, i) => (i === e.sorties.length - 1 ? { ...s, retour: Math.max(maintenant, s.depart) } : s)) }));
}

/** Annule le dernier toucher : un départ (l'équipe redevient prête) ou un retour (l'équipe est de nouveau dehors, chrono compris). */
export function annulerDernier(course, equipeId) {
  return majEquipe(course, equipeId, (e) => {
    const s = derniereSortie(e);
    if (!s) return e;
    if (s.retour === null) return { ...e, sorties: e.sorties.slice(0, -1) };
    const poincons = { ...e.poincons };
    if (s.balise) delete poincons[s.balise];
    return { ...e, poincons, carton: false, aVerifier: [], aLire: false, sorties: [...e.sorties.slice(0, -1), { ...s, retour: null }] };
  });
}

/** Contrôle d'une balise : `etat` 'juste', 'faux' ou null (non trouvée). */
export function noterPoincon(course, equipeId, numero, etat) {
  return majEquipe(course, equipeId, (e) => {
    const poincons = { ...e.poincons };
    if (etat) poincons[numero] = etat; else delete poincons[numero];
    return { ...e, poincons, ...(e.aLire ? { aLire: false } : {}), ...(e.aVerifier?.includes(numero) ? { aVerifier: e.aVerifier.filter((n) => n !== numero) } : {}) };
  });
}

/** Un toucher après l'autre : non trouvée → juste → faux → non trouvée. */
export const poinconSuivant = (etat) => ({ juste: 'faux', faux: null }[etat] ?? (etat ? null : 'juste'));

/**
 * Format étoile : balise proposée à une équipe, parmi celles qu'elle n'a pas encore justes.
 * La moins occupée par d'autres équipes, en décalant le point de départ d'une équipe à l'autre ; null si tout est trouvé.
 */
export function prochaineBalise(course, equipe) {
  const n = course.balises.length;
  const occupees = {};
  for (const e of course.equipes) if (e.id !== equipe.id && estDehors(e)) { const b = derniereSortie(e).balise; occupees[b] = (occupees[b] || 0) + 1; }
  let choix = null;
  for (let i = 0; i < n; i++) {
    const { numero } = course.balises[(equipe.numero - 1 + i) % n];
    if (equipe.poincons[numero] === 'juste') continue;
    if (choix === null || (occupees[numero] || 0) < (occupees[choix] || 0)) choix = numero;
  }
  return choix;
}

/** Fait partir ensemble toutes les équipes pas encore parties. */
export function departGroupe(course, maintenant) {
  return course.equipes.filter((e) => !e.sorties.length)
    .reduce((c, e) => partir(c, e.id, maintenant, c.format === 'etoile' ? prochaineBalise(c, e) : null), course);
}

/** Situation et résultat d'une équipe à l'instant `maintenant`. */
export function etatEquipe(course, equipe, maintenant) {
  const limiteMs = course.limite * 60000;
  const s = derniereSortie(equipe);
  const dehors = estDehors(equipe);
  const ecoule = s ? Math.max(0, (s.retour ?? maintenant) - s.depart) : 0;
  const finies = equipe.sorties.filter((x) => x.retour !== null);
  const retardMs = limiteMs ? Math.max(0, ecoule - limiteMs) : 0;
  const justes = course.balises.filter((b) => equipe.poincons[b.numero] === 'juste');
  const fausses = course.balises.filter((b) => equipe.poincons[b.numero] === 'faux').length;
  const points = justes.reduce((t, b) => t + b.points, 0);
  // Toute minute de retard commencée compte, une fois l'équipe rentrée.
  // En étoile, chaque sortie a son délai : on garde le plus grand retard.
  const minutesRetard = limiteMs ? finies.reduce((m, x) => Math.max(m, Math.ceil((x.retour - x.depart - limiteMs) / 60000)), 0) : 0;
  const penalite = course.format === 'score' ? minutesRetard * course.penalite : 0;
  return {
    etat: dehors ? 'dehors' : finies.length ? 'rentree' : 'attente',
    balise: dehors ? s.balise : null,
    ecoule,
    restant: dehors && limiteMs ? limiteMs - ecoule : null,
    enRetard: dehors && retardMs > 0,
    minutesRetard,
    aVerifier: equipe.aVerifier?.length || 0,
    aLire: !!equipe.aLire,
    sorties: finies.length,
    temps: finies.length ? finies.reduce((t, x) => t + x.retour - x.depart, 0) : null,
    justes: justes.length,
    fausses,
    total: course.balises.length,
    points,
    penalite,
    score: Math.max(0, points - penalite),
  };
}

export function bilanCourse(course, maintenant) {
  const etats = course.equipes.map((e) => ({ equipe: e, ...etatEquipe(course, e, maintenant) }));
  return {
    attente: etats.filter((e) => e.etat === 'attente').length,
    dehors: etats.filter((e) => e.etat === 'dehors').length,
    rentrees: etats.filter((e) => e.etat === 'rentree').length,
    retards: etats.filter((e) => e.enRetard).map((e) => e.equipe.numero),
  };
}

/** Classement : score, puis temps (à la seconde, ex aequo possibles). Les équipes sans aucun retour sont à la fin, sans place. */
export function classerCourse(course, maintenant) {
  const lignes = course.equipes.map((equipe) => ({ equipe, ...etatEquipe(course, equipe, maintenant) }));
  const sec = (l) => Math.floor(l.temps / 1000);
  const classees = lignes.filter((l) => l.temps !== null).sort((a, b) => b.score - a.score || sec(a) - sec(b) || a.equipe.numero - b.equipe.numero);
  let place = 0;
  const avecPlace = classees.map((l, i) => {
    const avant = classees[i - 1];
    if (!avant || avant.score !== l.score || sec(avant) !== sec(l)) place = i + 1;
    return { ...l, place };
  });
  return [...avecPlace, ...lignes.filter((l) => l.temps === null).map((l) => ({ ...l, place: null }))];
}

// ---------------------------------------------------------------- Report dans une évaluation
/** Ce qu'on peut reporter ; `types` : types de critère acceptés. */
export const MESURES = {
  reussite: { nom: 'Balises justes en %', types: ['nombre', 'score'], valeur: (r) => (r.total ? Math.round((r.justes / r.total) * 100) : 0) },
  justes: { nom: 'Nombre de balises justes', types: ['nombre', 'score'], valeur: (r) => r.justes },
  score: { nom: 'Points (retard déduit)', types: ['nombre', 'score'], valeur: (r) => r.score },
  retard: { nom: 'Retard en minutes', types: ['nombre', 'score'], valeur: (r) => r.minutesRetard },
  temps: { nom: 'Temps de course', types: ['temps'], valeur: (r) => Math.round(r.temps / 1000) },
};

/** Mesures possibles pour un critère. Sans délai de retour, il n'y a pas de retard à reporter. */
export const mesuresPour = (critere, course) => Object.keys(MESURES).filter((m) => MESURES[m].types.includes(critere.typeSaisie) && (m !== 'retard' || course.limite > 0));

export const criteresReportables = (copie) => criteresDeCopie(copie).filter((k) => Object.values(MESURES).some((m) => m.types.includes(k.typeSaisie)));

/** Mesure proposée d'office pour un critère, d'après son libellé et son unité ; '' si rien n'est évident. */
export function mesureSuggeree(critere, course) {
  const texte = `${critere.libelle} ${critere.unite || ''}`;
  let m = '';
  if (critere.typeSaisie === 'temps') m = 'temps';
  else if (/retard/i.test(texte)) m = 'retard';
  else if (/balise|poste/i.test(texte)) m = /%/.test(texte) ? 'reussite' : 'justes';
  return mesuresPour(critere, course).includes(m) ? m : '';
}

/**
 * Plan de report : chaque élève reçoit le résultat de son équipe. Rien n'est écrit ici.
 * `choix` : { [critereId]: mesure } ('' = ne pas reporter).
 */
export function planReportOrientation(course, { evaluation, choix }, eleves, observations = [], maintenant = Date.now()) {
  const ids = new Set(eleves.filter((e) => e.classeId === evaluation.classeId).map((e) => e.id));
  const plan = { aReporter: [], dejaAJour: 0, autreClasse: 0, nonRentrees: [] };
  const retenus = criteresReportables(evaluation.copieCriteres).filter((k) => MESURES[choix[k.id]]);
  for (const equipe of course.equipes) {
    const r = etatEquipe(course, equipe, maintenant);
    if (r.etat !== 'rentree') { plan.nonRentrees.push(equipe.numero); continue; }
    for (const id of equipe.eleveIds) {
      if (!ids.has(id)) { plan.autreClasse += 1; continue; }
      for (const k of retenus) {
        const valeur = MESURES[choix[k.id]].valeur(r);
        const obs = observations.find((o) => o.eleveId === id && o.critereId === k.id && (o.essai || 1) === 1 && !o.douteuse);
        const actuelle = obs?.valeur ?? null;
        if (actuelle !== null && actuelle !== '' && Number(actuelle) === valeur) { plan.dejaAJour += 1; continue; }
        plan.aReporter.push({ eleveId: id, equipe: equipe.numero, critereId: k.id, libelle: k.libelle, unite: k.unite || '', typeSaisie: k.typeSaisie, valeur, actuelle });
      }
    }
  }
  return plan;
}
