// Données personnelles : archivage, suppression d'une année, export des données d'un élève.
import * as donnees from './accesDonnees.js';

export const DONNEES_STOCKEES = [
  { donnee: 'Identité : nom, prénom', finalite: 'Identifier l’élève dans les listes et bilans' },
  { donnee: 'Sexe (facultatif)', finalite: 'Appliquer les barèmes différenciés prévus par les référentiels' },
  { donnee: 'Classe, groupes', finalite: 'Organiser les séances et les évaluations' },
  { donnee: 'Identifiant établissement (facultatif)', finalite: 'Éviter les doublons lors des imports' },
  { donnee: 'Aptitude (apte, partielle, inapte)', finalite: 'Adapter l’évaluation ; aucun motif médical n’est stocké' },
  { donnee: 'Présences', finalite: 'Suivi de l’assiduité en EPS' },
  { donnee: 'Observations, notes, niveaux de compétence, commentaires', finalite: 'Évaluation pédagogique' },
];

/** Archive (lecture seule) les classes de l'utilisateur pour une année scolaire. */
export async function archiverAnnee(anneeScolaire) {
  const u = donnees.utilisateurCourant();
  const classes = (await donnees.lister('Classe', { anneeScolaire, archivee: false })).filter((c) => u.role === 'admin' || c.enseignantId === u.id);
  for (const c of classes) await donnees.modifier('Classe', c.id, { archivee: true });
  await donnees.journaliser('archivage_annee', 'Classe', '', `${anneeScolaire} : ${classes.length} classe(s)`);
  return classes.length;
}

/**
 * Supprime toutes les données d'une année scolaire : toutes les classes pour l'administrateur,
 * ses propres classes pour un enseignant (les classes d'un collègue partagées avec lui restent).
 */
export async function supprimerAnnee(anneeScolaire) {
  const u = donnees.utilisateurCourant();
  if (!u || u.role === 'consultation') throw new Error('Réservé aux enseignants et à l’administrateur');
  const classes = (await donnees.lister('Classe', { anneeScolaire })).filter((c) => u.role === 'admin' || c.enseignantId === u.id);
  const ids = classes.map((c) => c.id);
  const evaluations = await donnees.lister('Evaluation', { classeId: ids });
  const evIds = evaluations.map((e) => e.id);
  const seances = await donnees.lister('Seance', { classeId: ids });
  const supprimerTout = async (entite, liste) => { for (const x of liste) await donnees.supprimer(entite, x.id); };
  await supprimerTout('Observation', await donnees.lister('Observation', { evaluationId: evIds }));
  await supprimerTout('Resultat', await donnees.lister('Resultat', { evaluationId: evIds }));
  await supprimerTout('Presence', await donnees.lister('Presence', { seanceId: seances.map((s) => s.id) }));
  await supprimerTout('Seance', seances);
  await supprimerTout('Evaluation', evaluations);
  await supprimerTout('Groupe', await donnees.lister('Groupe', { classeId: ids }));
  const eleves = await donnees.lister('Eleve', { classeId: ids });
  await supprimerTout('Eleve', eleves);
  await supprimerTout('Classe', classes);
  donnees.oublierCopieAvantRestauration();
  donnees.oublierCoursesSupprimees(); // chronos de course d'orientation gardés à part, pour tous les comptes de l'appareil
  await donnees.journaliser('suppression_annee', 'Classe', '', `${anneeScolaire} : ${classes.length} classe(s), ${eleves.length} élève(s)`);
  return { classes: classes.length, eleves: eleves.length };
}

/** Années scolaires des classes que l'utilisateur peut supprimer. */
export function anneesSupprimables(utilisateur, classes) {
  if (!utilisateur || utilisateur.role === 'consultation') return [];
  return [...new Set(classes.filter((c) => utilisateur.role === 'admin' || c.enseignantId === utilisateur.id).map((c) => c.anneeScolaire))];
}

/** Toutes les données d'un élève (droit d'accès). */
export async function donneesEleve(eleveId) {
  const eleve = await donnees.lire('Eleve', eleveId);
  if (!eleve) throw new Error('Élève introuvable');
  const classe = await donnees.lire('Classe', eleve.classeId);
  const groupes = (await donnees.lister('Groupe', { classeId: eleve.classeId })).filter((g) => (g.eleveIds || []).includes(eleveId)).map((g) => ({ nom: g.nom, usage: g.usage }));
  const presences = await donnees.lister('Presence', { eleveId });
  const observations = await donnees.lister('Observation', { eleveId });
  const resultats = await donnees.lister('Resultat', { eleveId });
  const evaluations = await donnees.lister('Evaluation', { id: [...new Set([...observations, ...resultats].map((x) => x.evaluationId))] });
  await donnees.journaliser('export_donnees_eleve', 'Eleve', eleveId, `${eleve.nom} ${eleve.prenom}`);
  return {
    exporteLe: new Date().toISOString(),
    eleve: { nom: eleve.nom, prenom: eleve.prenom, sexe: eleve.sexe, aptitude: eleve.aptitude, idInterne: eleve.idInterne, idExterne: eleve.idExterne, actif: eleve.actif },
    classe: classe ? { nom: classe.nom, anneeScolaire: classe.anneeScolaire, niveau: classe.niveau } : null,
    groupes,
    presences: presences.map(({ seanceId, statut, commentaire }) => ({ seanceId, statut, commentaire })),
    evaluations: evaluations.map((e) => ({
      nom: e.nom, dateDebut: e.dateDebut, dateFin: e.dateFin,
      resultat: (({ note, scoresCompetences, commentaire, motif, motifAjustement }) => ({ note, scoresCompetences, commentaire, motif, motifAjustement }))(resultats.find((r) => r.evaluationId === e.id) || {}),
      observations: observations.filter((o) => o.evaluationId === e.id).map(({ critereId, essai, valeur, commentaire, saisieLe }) => ({
        critere: (e.copieCriteres?.competences || []).flatMap((c) => c.criteres).find((k) => k.id === critereId)?.libelle || critereId, essai, valeur, commentaire, saisieLe,
      })),
    })),
  };
}
