// Orchestration : observations -> résultats. Utilise accesDonnees (données) et bareme (calcul).
import * as donnees from './accesDonnees.js';
import { noteFinale } from './bareme.js';
import { calculerResultats } from './resultats.js';
import * as file from './fileSynchro.js';
import { observationsValides } from './modeEleve.js';

const CLE_OBSERVATION = ['evaluationId', 'eleveId', 'critereId', 'essai'];

async function ecrireResultat(evaluation, eleve, observations) {
  const existant = (await donnees.lister('Resultat', { evaluationId: evaluation.id, eleveId: eleve.id }))[0];
  if (existant?.verrouille) return existant;
  const r = noteFinale(evaluation, observations, eleve);
  const champs = { evaluationId: evaluation.id, eleveId: eleve.id, note: r.note, nonEvaluable: r.nonEvaluable, motif: r.motif, scoresCompetences: r.scoresCompetences, calculeLe: new Date().toISOString() };
  if (existant) return donnees.modifier('Resultat', existant.id, champs);
  return donnees.creer('Resultat', { ...champs, commentaire: '', verrouille: false });
}

/** Recalcule le résultat d'un élève (sauf s'il est verrouillé). */
export async function recalculerResultatEleve(evaluationId, eleveId) {
  const evaluation = await donnees.lire('Evaluation', evaluationId);
  const eleve = await donnees.lire('Eleve', eleveId);
  if (!evaluation || !eleve) return null;
  const observations = observationsValides(await donnees.lister('Observation', { evaluationId, eleveId }));
  return ecrireResultat(evaluation, eleve, observations);
}

/** Recalcule tous les résultats non verrouillés d'une évaluation. */
export async function recalculerEvaluation(evaluationId) {
  const evaluation = await donnees.lire('Evaluation', evaluationId);
  if (!evaluation) return [];
  const eleves = await donnees.lister('Eleve', { classeId: evaluation.classeId, actif: true });
  const observations = observationsValides(await donnees.lister('Observation', { evaluationId }));
  const calcules = calculerResultats(evaluation, eleves, observations);
  const existants = await donnees.lister('Resultat', { evaluationId });
  const parEleve = new Map(existants.map((r) => [r.eleveId, r]));
  for (const c of calcules) {
    const ex = parEleve.get(c.eleveId);
    if (ex?.verrouille) continue;
    if (ex) await donnees.modifier('Resultat', ex.id, c);
    else await donnees.creer('Resultat', { ...c, commentaire: '', verrouille: false });
  }
  return donnees.lister('Resultat', { evaluationId });
}

export async function verrouillerNotes(evaluationId, verrouille = true) {
  await recalculerEvaluation(evaluationId);
  for (const r of await donnees.lister('Resultat', { evaluationId })) {
    if (r.verrouille !== verrouille) await donnees.modifier('Resultat', r.id, { verrouille });
  }
  await donnees.journaliser(verrouille ? 'verrouillage_notes' : 'deverrouillage_notes', 'Evaluation', evaluationId);
}

/** Ajustement manuel d'une note : motif obligatoire, inscrit au Journal. */
export async function ajusterNote(resultatId, note, motif) {
  if (!motif || !motif.trim()) throw new Error('Le motif est obligatoire');
  const r = await donnees.lire('Resultat', resultatId);
  if (!r) throw new Error('Résultat introuvable');
  const valeur = note === '' || note === null ? null : Number(String(note).replace(',', '.'));
  if (valeur !== null && !Number.isFinite(valeur)) throw new Error('Note invalide');
  await donnees.modifier('Resultat', resultatId, { note: valeur, nonEvaluable: valeur === null, ajusteManuellement: true, motifAjustement: motif.trim(), verrouille: true });
  await donnees.journaliser('ajustement_note', 'Resultat', resultatId, `${r.note ?? '—'} → ${valeur ?? '—'} : ${motif.trim()}`);
}

// ---------------------------------------------------------------- Saisie des observations
async function envoyerOperation(op) {
  const d = op.donnees;
  if (op.type === 'suppression_observation') {
    const existante = (await donnees.lister('Observation', { evaluationId: d.evaluationId, eleveId: d.eleveId, critereId: d.critereId, essai: d.essai }))[0];
    if (existante) await donnees.supprimer('Observation', existante.id);
  } else {
    await donnees.enregistrerParCle('Observation', CLE_OBSERVATION, { ...d, idClient: op.idClient });
  }
  await recalculerResultatEleve(d.evaluationId, d.eleveId);
}

export function demarrerSynchro() {
  file.demarrer(envoyerOperation);
}

/**
 * Enregistre une saisie (file locale puis envoi). Renvoie l'opération (pour « Annuler »).
 * valeurPrecedente : la valeur avant saisie, pour pouvoir annuler.
 */
export async function saisirObservation({ evaluationId, eleveId, critereId, essai = 1, valeur, commentaire = '', groupeId = '' }, valeurPrecedente) {
  const u = donnees.utilisateurCourant();
  const op = {
    type: valeur === null || valeur === undefined || valeur === '' ? 'suppression_observation' : 'observation',
    donnees: { evaluationId, eleveId, critereId, essai: Number(essai) || 1, valeur, commentaire, groupeId, saisieLe: new Date().toISOString(), saisiePar: u?.id, observateurEleveId: '', tabletteId: '', douteuse: false },
    valeurPrecedente: valeurPrecedente === undefined ? null : valeurPrecedente,
  };
  return file.ajouter(op);
}

/** Annule une saisie : retirée de la file si pas encore envoyée, sinon valeur précédente rétablie. */
export async function annulerSaisie(op) {
  if (await file.retirer(op.idClient)) return;
  await saisirObservation({ ...op.donnees, valeur: op.valeurPrecedente }, op.donnees.valeur);
}

// ---------------------------------------------------------------- Saisies des élèves (mode élève)
/** Écrit les saisies retenues par planifierImport, puis recalcule les élèves concernés. */
export async function importerSaisiesEleves(evaluationId, plan, { tablettesExclues = [] } = {}) {
  const exclues = new Set(tablettesExclues);
  const concernes = new Set();
  for (const s of plan.aEcrire) {
    await donnees.enregistrerParCle('Observation', CLE_OBSERVATION, {
      evaluationId, eleveId: s.eleveId, critereId: s.critereId, essai: Number(s.essai) || 1, valeur: s.valeur,
      commentaire: '', groupeId: '', saisieLe: s.saisieLe, saisiePar: donnees.utilisateurCourant()?.id,
      observateurEleveId: s.observateurEleveId || '', tabletteId: s.tabletteId || '', douteuse: exclues.has(s.tabletteId), idClient: s.idClient,
    });
    concernes.add(s.eleveId);
  }
  for (const eleveId of concernes) await recalculerResultatEleve(evaluationId, eleveId);
  await donnees.journaliser('import_saisies_eleves', 'Evaluation', evaluationId, `${plan.aEcrire.length} saisies importées`);
  return concernes.size;
}

/** Exclut (ou réintègre) toutes les saisies d'une tablette : elles restent visibles mais ne comptent plus. */
export async function exclureTablette(evaluationId, tabletteId, exclure = true) {
  const obs = await donnees.lister('Observation', { evaluationId, tabletteId });
  const concernes = new Set();
  for (const o of obs) { await donnees.modifier('Observation', o.id, { douteuse: exclure }); concernes.add(o.eleveId); }
  for (const eleveId of concernes) await recalculerResultatEleve(evaluationId, eleveId);
  await donnees.journaliser(exclure ? 'exclusion_tablette' : 'reintegration_tablette', 'Evaluation', evaluationId, `${obs.length} saisies`);
  return obs.length;
}
