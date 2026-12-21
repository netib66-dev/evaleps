// Jeu de données fictif (aucun vrai élève). Fonction pure : renvoie { Entite: [enregistrements] }.
import { figerReferentiel, NIVEAUX_ECHELLE_DEFAUT } from './bareme.js';
import { calculerResultats } from './resultats.js';

const PRENOMS_F = ['Léna', 'Inès', 'Chloé', 'Maëlys', 'Jade', 'Zoé', 'Lina', 'Rose', 'Anaïs', 'Lou', 'Mila', 'Sarah', 'Nour', 'Elsa', 'Romane', 'Agathe', 'Yasmine', 'Clara'];
const PRENOMS_M = ['Hugo', 'Nathan', 'Malo', 'Ilyes', 'Tom', 'Sacha', 'Noé', 'Rayan', 'Jules', 'Adam', 'Timéo', 'Lucas', 'Ewan', 'Samy', 'Gabin', 'Yanis', 'Baptiste', 'Liam'];
const NOMS = ['Arnoux', 'Bellec', 'Carvalho', 'Delorme', 'Esnault', 'Fabre', 'Garnier', 'Hamdi', 'Imbert', 'Jacquet', 'Keller', 'Lagarde', 'Morvan', 'Nguyen', 'Ollivier', 'Pasquier', 'Quéré', 'Rivière', 'Sanchez', 'Texier', 'Usai', 'Vasseur', 'Weber', 'Yildiz', 'Zanetti', 'Barbier', 'Chevalier', 'Dumas', 'Ferrand', 'Gauthier', 'Hoarau', 'Leroux', 'Marchal', 'Perrin', 'Roussel', 'Tessier', 'Vidal', 'Bonnet', 'Colin', 'Daniel', 'Etienne', 'Fleury', 'Guillot', 'Huet', 'Joly', 'Lemaire', 'Masson', 'Noël'];

function generateur(graine) {
  let s = graine >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const jour = (date, decalage) => {
  const d = new Date(date);
  d.setDate(d.getDate() + decalage);
  return d.toISOString().slice(0, 10);
};

export const UTILISATEURS_DEMO = [
  { id: 'u_admin', email: 'admin@demo.fr', nom: 'Claire Martin', role: 'admin' },
  { id: 'u_prof', email: 'prof@demo.fr', nom: 'Paul Durand', role: 'enseignant' },
  { id: 'u_collegue', email: 'collegue@demo.fr', nom: 'Nadia Benali', role: 'enseignant' },
  { id: 'u_coord', email: 'coord@demo.fr', nom: 'Marc Lefèvre', role: 'consultation' },
];

export function genererDonneesDemo(maintenant = new Date()) {
  const alea = generateur(2026);
  const cree = (jours) => new Date(new Date(maintenant).getTime() - jours * 86400000).toISOString();
  const annee = maintenant.getMonth() >= 7 ? `${maintenant.getFullYear()}-${maintenant.getFullYear() + 1}` : `${maintenant.getFullYear() - 1}-${maintenant.getFullYear()}`;
  const prof = 'u_prof';

  const Utilisateur = UTILISATEURS_DEMO.map((u) => ({ ...u, dateCreation: cree(120), enseignantId: u.id }));
  const Etablissement = [{ id: 'etab1', nom: 'Collège des Tilleuls (fictif)', ville: 'Villeneuve', uai: '0000000X', dateCreation: cree(120), enseignantId: 'u_admin' }];

  const Classe = [
    { id: 'cl_4b', nom: '4e B', anneeScolaire: annee, niveau: '4e', etablissementId: 'etab1', enseignantId: prof, partageModificationIds: [], partageLectureIds: ['u_coord'], archivee: false, dateCreation: cree(100) },
    { id: 'cl_3a', nom: '3e A', anneeScolaire: annee, niveau: '3e', etablissementId: 'etab1', enseignantId: prof, partageModificationIds: [], partageLectureIds: ['u_collegue'], archivee: false, dateCreation: cree(100) },
  ];

  const Eleve = [];
  let n = 0;
  for (const classe of Classe) {
    for (let i = 0; i < 24; i++) {
      const fille = i % 2 === 0;
      const prenoms = fille ? PRENOMS_F : PRENOMS_M;
      n += 1;
      Eleve.push({
        id: `el_${classe.id}_${i + 1}`,
        idInterne: `E${String(n).padStart(4, '0')}`,
        idExterne: '',
        nom: NOMS[(n * 7) % NOMS.length],
        prenom: prenoms[(n * 5 + i) % prenoms.length],
        sexe: fille ? 'F' : 'M',
        classeId: classe.id,
        groupeId: '',
        aptitude: i === 5 ? 'partielle' : i === 17 ? 'inapte' : 'apte',
        actif: true,
        enseignantId: prof,
        dateCreation: cree(100),
      });
    }
  }

  // Groupes de la 4e B
  const eleves4b = Eleve.filter((e) => e.classeId === 'cl_4b');
  const Groupe = [0, 1, 2, 3].map((g) => ({
    id: `gr_4b_${g + 1}`, nom: `Équipe ${g + 1}`, classeId: 'cl_4b', usage: 'équipes relais',
    eleveIds: eleves4b.filter((_, i) => i % 4 === g).map((e) => e.id), enseignantId: prof, dateCreation: cree(60),
  }));

  // Référentiel Demi-fond
  const Activite = [{ id: 'act_df', nom: 'Demi-fond', champApprentissage: 'CA1', niveau: 'Cycle 4', enseignantId: prof, estModele: true, dateCreation: cree(90) }];
  const Competence = [
    { id: 'cp_1', activiteId: 'act_df', nom: 'Produire et répartir son effort', description: 'Réaliser la meilleure performance possible en gérant son allure.', poids: 2, ordre: 1, enseignantId: prof, dateCreation: cree(90) },
    { id: 'cp_2', activiteId: 'act_df', nom: "Se connaître et s'entraîner", description: 'Construire et respecter un projet de course.', poids: 1, ordre: 2, enseignantId: prof, dateCreation: cree(90) },
  ];
  const decaler = (paliers, s) => paliers.map((p, i) => ({ de: i === 0 ? 0 : p.de + s, a: i === paliers.length - 1 ? p.a : p.a + s, points: p.points }));
  const paliersM = [
    { de: 0, a: 225, points: 8 }, { de: 225.01, a: 250, points: 6 }, { de: 250.01, a: 280, points: 4 },
    { de: 280.01, a: 320, points: 2 }, { de: 320.01, a: 3600, points: 0 },
  ];
  const Critere = [
    { id: 'cr_1', competenceId: 'cp_1', libelle: 'Temps au 1000 m', typeSaisie: 'temps', unite: 's', sens: 'plus_bas', poids: 2, ordre: 1, nbEssais: 1, essaiRetenu: 'meilleur',
      bareme: { mode: 'paliers', distinctsFM: true, paliers: decaler(paliersM, 15), paliersM, paliersF: decaler(paliersM, 30) } },
    { id: 'cr_2', competenceId: 'cp_1', libelle: 'Écart au temps projeté', typeSaisie: 'nombre', unite: 's', sens: 'plus_bas', poids: 1, ordre: 2, nbEssais: 2, essaiRetenu: 'meilleur',
      bareme: { mode: 'lineaire', min: 30, max: 0, pointsMax: 4 } },
    { id: 'cr_3', competenceId: 'cp_2', libelle: 'Connaît ses allures de course', typeSaisie: 'echelle', unite: '', sens: 'plus_haut', poids: 1, ordre: 1, nbEssais: 1, essaiRetenu: 'dernier',
      bareme: { niveaux: NIVEAUX_ECHELLE_DEFAUT } },
    { id: 'cr_4', competenceId: 'cp_2', libelle: 'Respecte son projet de course', typeSaisie: 'case', unite: '', sens: 'plus_haut', poids: 1, ordre: 2, nbEssais: 1, essaiRetenu: 'dernier',
      bareme: { points: 2 } },
  ].map((c) => ({ ...c, enseignantId: prof, dateCreation: cree(90) }));

  const copie = figerReferentiel(Activite[0], Competence, Critere);
  const Evaluation = [
    { id: 'ev_diag', nom: 'Demi-fond – diagnostique', activiteId: 'act_df', classeId: 'cl_4b', dateDebut: jour(maintenant, -40), dateFin: jour(maintenant, -33), mode: 'individuel', statut: 'cloturee', noteMax: 20, pasArrondi: 0.5, baremesSexues: true, copieCriteres: copie, enseignantId: prof, dateCreation: cree(42) },
    { id: 'ev_fin', nom: 'Demi-fond – évaluation finale', activiteId: 'act_df', classeId: 'cl_4b', dateDebut: jour(maintenant, -6), dateFin: jour(maintenant, 1), mode: 'individuel', statut: 'en_cours', noteMax: 20, pasArrondi: 0.5, baremesSexues: true, copieCriteres: copie, enseignantId: prof, dateCreation: cree(7) },
    { id: 'ev_3a', nom: 'Demi-fond', activiteId: 'act_df', classeId: 'cl_3a', dateDebut: jour(maintenant, 3), dateFin: jour(maintenant, 17), mode: 'individuel', statut: 'brouillon', noteMax: 20, pasArrondi: 0.5, baremesSexues: true, copieCriteres: copie, enseignantId: prof, dateCreation: cree(2) },
  ];

  const Observation = [];
  const observer = (evaluation, eleve, critereId, valeur, essai, joursAvant) => {
    Observation.push({
      id: `ob_${evaluation.id}_${eleve.id}_${critereId}_${essai}`, evaluationId: evaluation.id, eleveId: eleve.id, groupeId: '',
      critereId, valeur, essai, commentaire: '', saisieLe: cree(joursAvant), saisiePar: prof, idClient: `demo-${Observation.length}`,
      enseignantId: prof, dateCreation: cree(joursAvant),
    });
  };
  eleves4b.forEach((eleve, i) => {
    if (eleve.aptitude === 'inapte') return;
    const base = (eleve.sexe === 'F' ? 265 : 240) + Math.round(alea() * 60);
    const partielle = eleve.aptitude === 'partielle';
    // Diagnostique : tout le monde observé.
    if (!partielle) observer(Evaluation[0], eleve, 'cr_1', base + 12, 1, 38);
    observer(Evaluation[0], eleve, 'cr_2', Math.round(8 + alea() * 18), 1, 38);
    observer(Evaluation[0], eleve, 'cr_3', Math.floor(alea() * 3), 1, 38);
    observer(Evaluation[0], eleve, 'cr_4', alea() > 0.6, 1, 38);
    // Finale : 15 premiers élèves observés, en progrès.
    if (i < 15) {
      if (!partielle) observer(Evaluation[1], eleve, 'cr_1', Math.round((base - 4 - alea() * 10) * 100) / 100, 1, 2);
      observer(Evaluation[1], eleve, 'cr_2', Math.round(4 + alea() * 14), 1, 2);
      observer(Evaluation[1], eleve, 'cr_2', Math.round(3 + alea() * 12), 2, 2);
      observer(Evaluation[1], eleve, 'cr_3', Math.min(3, 1 + Math.floor(alea() * 3)), 1, 2);
      observer(Evaluation[1], eleve, 'cr_4', alea() > 0.35, 1, 2);
    }
  });

  const Resultat = [];
  for (const ev of Evaluation.slice(0, 2)) {
    const calcules = calculerResultats(ev, eleves4b, Observation.filter((o) => o.evaluationId === ev.id), new Date(maintenant));
    calcules.forEach((r) => Resultat.push({ id: `rs_${ev.id}_${r.eleveId}`, ...r, commentaire: '', verrouille: false, enseignantId: prof, dateCreation: cree(1) }));
  }

  const Seance = [
    { id: 'se_4b_j', classeId: 'cl_4b', date: jour(maintenant, 0), activiteId: 'act_df', evaluationId: 'ev_fin', notes: 'Fin de l’évaluation : élèves non encore observés.', enseignantId: prof, dateCreation: cree(3) },
    { id: 'se_3a_j', classeId: 'cl_3a', date: jour(maintenant, 0), activiteId: 'act_df', evaluationId: '', notes: 'Séance d’apprentissage : allures.', enseignantId: prof, dateCreation: cree(3) },
  ];

  return { Utilisateur, Etablissement, Classe, Eleve, Groupe, Seance, Presence: [], Activite, Competence, Critere, Evaluation, Observation, Resultat, Journal: [] };
}
