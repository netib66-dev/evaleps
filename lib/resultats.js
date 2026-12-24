// Calcul des Resultat d'une évaluation. Fonction pure.
import { efficienceClasse, noteFinale } from './bareme.js';

/**
 * Renvoie, pour chaque élève, les champs calculés d'un Resultat.
 * observations : toutes les observations de l'évaluation. groupes : ceux de la classe (efficience par groupe).
 */
export function calculerResultats(evaluation, eleves, observations, maintenant = new Date(), groupes = []) {
  const parEleve = new Map();
  for (const o of observations || []) {
    if (!parEleve.has(o.eleveId)) parEleve.set(o.eleveId, []);
    parEleve.get(o.eleveId).push(o);
  }
  const efficience = efficienceClasse(evaluation, eleves, observations, groupes);
  return (eleves || []).map((eleve) => {
    const r = noteFinale(evaluation, parEleve.get(eleve.id) || [], eleve, efficience);
    return {
      evaluationId: evaluation.id,
      eleveId: eleve.id,
      note: r.note,
      nonEvaluable: r.nonEvaluable,
      motif: r.motif,
      scoresCompetences: r.scoresCompetences,
      calculeLe: maintenant.toISOString(),
    };
  });
}

/** Taux de complétion : élèves ayant au moins une observation / effectif. */
export function tauxCompletion(eleves, observations) {
  const effectif = (eleves || []).length;
  if (!effectif) return { observes: 0, effectif: 0, taux: 0 };
  const ids = new Set((eleves || []).map((e) => e.id));
  const observes = new Set((observations || []).filter((o) => ids.has(o.eleveId) && o.valeur !== null && o.valeur !== undefined && o.valeur !== '').map((o) => o.eleveId)).size;
  return { observes, effectif, taux: Math.round((observes / effectif) * 100) };
}

/**
 * Applique aux observations enregistrées les saisies encore en file d'attente (hors ligne),
 * pour afficher immédiatement ce que l'enseignant a saisi.
 */
export function fusionnerEnAttente(observations, operations, evaluationId) {
  const cle = (o) => `${o.eleveId}|${o.critereId}|${Number(o.essai) || 1}`;
  const parCle = new Map((observations || []).map((o) => [cle(o), o]));
  for (const op of operations || []) {
    const d = op.donnees;
    if (!d || d.evaluationId !== evaluationId) continue;
    if (op.type === 'suppression_observation') parCle.delete(cle(d));
    else parCle.set(cle(d), { ...parCle.get(cle(d)), ...d, essai: Number(d.essai) || 1, enAttente: true, idClient: op.idClient });
  }
  return [...parCle.values()];
}
