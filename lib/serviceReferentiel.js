// Orchestration du référentiel (activités) et des évaluations. Utilise accesDonnees et bareme.
import * as donnees from './accesDonnees.js';
import { figerReferentiel } from './bareme.js';

const parOrdre = (a, b) => (Number(a.ordre) || 0) - (Number(b.ordre) || 0);

/** Nouvel ordre après déplacement de idDeplace à la place de idCible. Fonction pure. */
export function reordonner(liste, idDeplace, idCible) {
  const triee = [...liste].sort(parOrdre);
  const de = triee.findIndex((x) => x.id === idDeplace);
  const vers = triee.findIndex((x) => x.id === idCible);
  if (de < 0 || vers < 0 || de === vers) return [];
  const [el] = triee.splice(de, 1);
  triee.splice(vers, 0, el);
  return triee.map((x, i) => ({ id: x.id, ordre: i + 1 })).filter((x) => liste.find((y) => y.id === x.id).ordre !== x.ordre);
}

export async function appliquerOrdre(entite, liste, idDeplace, idCible) {
  for (const m of reordonner(liste, idDeplace, idCible)) await donnees.modifier(entite, m.id, { ordre: m.ordre });
}

export async function referentielComplet(activiteId) {
  const activite = await donnees.lire('Activite', activiteId);
  if (!activite) return null;
  const competences = (await donnees.lister('Competence', { activiteId })).sort(parOrdre);
  const ids = competences.map((c) => c.id);
  const criteres = (await donnees.lister('Critere', { competenceId: ids })).sort(parOrdre);
  return { activite, competences, criteres };
}

/** Copie une activité (et ses compétences et critères) dans le référentiel de l'utilisateur. */
export async function dupliquerActivite(activiteId, nouveauNom) {
  const r = await referentielComplet(activiteId);
  if (!r) throw new Error('Activité introuvable');
  const u = donnees.utilisateurCourant();
  const { id: _a, dateCreation: _d, enseignantId: _e, ...reste } = r.activite;
  const activite = await donnees.creer('Activite', { ...reste, nom: nouveauNom || `${r.activite.nom} (copie)`, estModele: false, enseignantId: u.id });
  const nouveauxIds = {};
  const crees = [];
  for (const c of r.competences) {
    const { id, dateCreation, enseignantId, ...champs } = c;
    const nc = await donnees.creer('Competence', { ...champs, activiteId: activite.id, enseignantId: u.id });
    const anciens = r.criteres.filter((k) => k.competenceId === id);
    const criteres = anciens.map(({ id: _i, dateCreation: _dc, enseignantId: _en, ...k }) => ({ ...k, competenceId: nc.id, enseignantId: u.id }));
    if (!criteres.length) continue;
    const nouveaux = await donnees.creerPlusieurs('Critere', criteres);
    anciens.forEach((k, i) => { nouveauxIds[k.id] = nouveaux[i].id; });
    crees.push(...nouveaux);
  }
  // Critères « écart » : la référence pointe vers les critères copiés, pas vers ceux de l'original.
  for (const k of crees) {
    if (k.bareme?.ecartAvec?.length) {
      await donnees.modifier('Critere', k.id, { bareme: { ...k.bareme, ecartAvec: k.bareme.ecartAvec.map((id) => nouveauxIds[id] || id) } });
    }
  }
  return activite;
}

/** Crée une évaluation en figeant une copie des critères et barèmes. */
export async function creerEvaluation(champs) {
  const r = await referentielComplet(champs.activiteId);
  if (!r) throw new Error('Activité introuvable');
  if (!r.criteres.length) throw new Error('Cette activité n’a aucun critère : complétez le référentiel avant de créer l’évaluation.');
  return donnees.creer('Evaluation', {
    statut: 'brouillon', noteMax: 20, pasArrondi: 0.5, baremesSexues: false, mode: 'individuel',
    ...champs, copieCriteres: figerReferentiel(r.activite, r.competences, r.criteres),
  });
}

/** Met à jour la copie figée d'une évaluation en brouillon (avant toute saisie). */
export async function actualiserCopie(evaluationId) {
  const ev = await donnees.lire('Evaluation', evaluationId);
  if (!ev) throw new Error('Évaluation introuvable');
  if (ev.statut !== 'brouillon') throw new Error('Seule une évaluation en brouillon peut reprendre le référentiel actuel.');
  const r = await referentielComplet(ev.activiteId);
  if (!r) throw new Error('Activité introuvable');
  return donnees.modifier('Evaluation', ev.id, { copieCriteres: figerReferentiel(r.activite, r.competences, r.criteres) });
}

export async function dupliquerEvaluation(evaluationId, classeId) {
  const ev = await donnees.lire('Evaluation', evaluationId);
  if (!ev) throw new Error('Évaluation introuvable');
  const { id, dateCreation, enseignantId, modifieLe, ...champs } = ev;
  return donnees.creer('Evaluation', { ...champs, classeId, statut: 'brouillon', nom: ev.nom });
}

/** Ce que la suppression d'une évaluation effacerait : nombre d'observations et de notes. */
export async function contenuEvaluation(evaluationId) {
  const [observations, resultats] = await Promise.all([
    donnees.lister('Observation', { evaluationId }), donnees.lister('Resultat', { evaluationId }),
  ]);
  return { observations: observations.length, notes: resultats.filter((r) => r.note !== null && r.note !== undefined).length, resultats };
}

/**
 * Supprime une évaluation, quel que soit son statut, avec ses observations et ses notes.
 * Les séances (appel) qui la citaient sont conservées, sans lien vers elle. Suppression inscrite au Journal.
 */
export async function supprimerEvaluation(evaluationId) {
  const ev = await donnees.lire('Evaluation', evaluationId);
  if (!ev) throw new Error('Évaluation introuvable');
  const u = donnees.utilisateurCourant();
  if (!u || u.role === 'consultation') throw new Error('Suppression réservée aux enseignants');
  const observations = await donnees.lister('Observation', { evaluationId });
  const resultats = await donnees.lister('Resultat', { evaluationId });
  for (const o of observations) await donnees.supprimer('Observation', o.id);
  for (const r of resultats) await donnees.supprimer('Resultat', r.id);
  for (const s of await donnees.lister('Seance', { evaluationId })) await donnees.modifier('Seance', s.id, { evaluationId: '' });
  await donnees.supprimer('Evaluation', evaluationId);
  return { observations: observations.length, resultats: resultats.length };
}

export const TRANSITIONS = { brouillon: ['en_cours'], en_cours: ['cloturee', 'brouillon'], cloturee: ['en_cours'] };

export async function changerStatut(evaluationId, statut) {
  const ev = await donnees.lire('Evaluation', evaluationId);
  if (!ev) throw new Error('Évaluation introuvable');
  if (!TRANSITIONS[ev.statut]?.includes(statut)) throw new Error('Changement de statut impossible');
  if (ev.statut === 'en_cours' && statut === 'brouillon' && (await donnees.lister('Observation', { evaluationId })).length) {
    throw new Error('Des observations existent déjà : l’évaluation ne peut plus repasser en brouillon.');
  }
  await donnees.modifier('Evaluation', evaluationId, { statut });
  if (ev.statut === 'cloturee') await donnees.journaliser('reouverture', 'Evaluation', evaluationId, ev.nom);
  if (statut === 'cloturee') await donnees.journaliser('cloture', 'Evaluation', evaluationId, ev.nom);
}
