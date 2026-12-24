// Efficience d'une course au score : ratio balises ÷ temps, comparé au meilleur ratio (course d'orientation).
// Fonctions pures sur des nombres ; la lecture des observations est dans lib/bareme.js.
//
// Une compétence « efficience » porte { efficience: { balises, temps, …réglages } } : ids des deux critères saisis et
// réglages par défaut. Son nombre de points vient de son poids dans l'évaluation. Les réglages de l'épreuve (Evaluation.epreuve) les remplacent.
import { arrondirAuPas } from './arrondi.js';

export const REGLAGES_DEFAUT = {
  limite: 30, // temps limite en minutes (0 = sans)
  nbBalises: '', // balises posées sur le terrain (contrôle de saisie)
  lieu: '',
  reference: 'classe', // classe | sexe | groupe | manuel
  usageGroupes: '', // référence « groupe » : usage des groupes de la classe à prendre (ex. « VMA »)
  ratioMax: 0.6, // balises par minute, pour la référence manuelle
  retard: 'decote', // decote : ratio réduit en proportion du retard | plafond : note plafonnée
  plafond: 2.5,
  pas: 0.5, // arrondi de la note d'efficience
  minBalises: 1, // balises au moins pour pouvoir fixer la référence
};
export const REFERENCES = {
  classe: 'Meilleur ratio de la classe',
  sexe: 'Meilleur ratio, filles et garçons séparés',
  groupe: 'Meilleur ratio de chaque groupe (ex. groupes de VMA)',
  manuel: 'Ratio fixé par l’enseignant',
};

const positif = (v, def) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : def);

/** Réglages appliqués : ceux de l'épreuve, sinon ceux de l'activité, sinon les valeurs par défaut. */
export function reglagesEfficience(competence, evaluation) {
  const r = { ...REGLAGES_DEFAUT, ...competence?.efficience, ...evaluation?.epreuve };
  const toutes = evaluation?.copieCriteres?.competences || [];
  const poids = toutes.reduce((t, c) => t + positif(c.poids, 1), 0);
  return {
    ...r,
    points: poids > 0 ? Math.round((positif(competence?.poids, 1) / poids) * positif(evaluation.noteMax, 20) * 100) / 100 : positif(competence?.poids, 1),
    limite: positif(r.limite, REGLAGES_DEFAUT.limite),
    ratioMax: positif(r.ratioMax, 0),
    plafond: positif(r.plafond, REGLAGES_DEFAUT.plafond),
    minBalises: Math.max(1, positif(r.minBalises, 1)),
    reference: REFERENCES[r.reference] ? r.reference : 'classe',
    retard: r.retard === 'plafond' ? 'plafond' : 'decote',
    pas: [0.25, 0.5].includes(Number(r.pas)) ? Number(r.pas) : 0.5,
  };
}

/** Mesures d'un élève (temps en secondes) ; null si le temps ou les balises manquent. */
export function mesurerEfficience(balises, temps, reglages) {
  if ([balises, temps].some((v) => v === null || v === undefined || v === '')) return null;
  const b = Number(balises);
  const t = Number(temps);
  if (!Number.isFinite(b) || b < 0 || !Number.isFinite(t) || t <= 0) return null;
  const limite = reglages.limite * 60;
  const retardSec = limite > 0 ? Math.max(0, t - limite) : 0;
  const ratio = b / (t / 60);
  // Décote : 3 min de retard pour 30 min autorisées retirent 10 % du ratio.
  const ratioRetenu = retardSec > 0 && reglages.retard === 'decote' ? ratio * Math.max(0, 1 - retardSec / limite) : ratio;
  return { balises: b, temps: t, retardSec, minutesRetard: Math.ceil(retardSec / 60), ratio, ratioRetenu };
}

/** Points d'efficience : min(points, ratio ÷ ratio de référence × points), arrondis. Aucune balise : 0. */
export function pointsEfficience(mesure, ratioMax, reglages) {
  if (!mesure) return null;
  if (mesure.balises === 0) return 0;
  if (!(ratioMax > 0)) return null;
  const p = arrondirAuPas(Math.min(reglages.points, (mesure.ratioRetenu / ratioMax) * reglages.points), reglages.pas);
  return mesure.retardSec > 0 && reglages.retard === 'plafond' ? Math.min(p, reglages.plafond) : p;
}

export const usageDe = (groupe) => groupe.usage || 'Sans usage';

/** À qui l'élève est comparé : toute la classe, son sexe ou son groupe (`groupes` : ceux de la classe). */
export function cleReference(eleve, reglages, groupes = []) {
  if (reglages.reference === 'sexe') return ['F', 'M'].includes(eleve?.sexe) ? eleve.sexe : 'non_renseigne';
  if (reglages.reference === 'groupe') {
    const usage = reglages.usageGroupes || (groupes[0] ? usageDe(groupes[0]) : '');
    return groupes.find((g) => usageDe(g) === usage && (g.eleveIds || []).includes(eleve?.id))?.id || 'sans_groupe';
  }
  return 'classe';
}

/** Meilleur ratio par clé, avec l'élève qui le détient. `mesures` : [{ eleve, mesure }]. En cas d'égalité, le plus de balises. */
export function meilleursRatios(mesures, reglages, groupes = []) {
  const parCle = {};
  for (const { eleve, mesure } of mesures) {
    if (!mesure || mesure.balises < reglages.minBalises || !(mesure.ratioRetenu > 0)) continue;
    const cle = cleReference(eleve, reglages, groupes);
    const m = parCle[cle];
    if (!m || mesure.ratioRetenu > m.ratio || (mesure.ratioRetenu === m.ratio && mesure.balises > m.balises)) {
      parCle[cle] = { ratio: mesure.ratioRetenu, eleveId: eleve.id, balises: mesure.balises };
    }
  }
  return parCle;
}

/**
 * Records à regarder de près : obtenus avec moins de la moitié des balises médianes de la classe.
 * Une course très courte (1 balise en 1 min) donne un ratio énorme et ferait chuter toutes les autres notes.
 */
export function recordsDouteux(parCle, mesures) {
  const b = mesures.filter((m) => m.mesure && m.mesure.balises > 0).map((m) => m.mesure.balises).sort((x, y) => x - y);
  if (b.length < 4) return [];
  const mediane = (b[(b.length - 1) >> 1] + b[b.length >> 1]) / 2;
  return Object.values(parCle).filter((r) => r.balises < mediane / 2);
}
