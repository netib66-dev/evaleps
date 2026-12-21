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
  { id: 'u_admin', email: 'admin@demo.fr', nom: 'Thibaut', role: 'admin' },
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
    { id: 'cl_3a', nom: '3e B', anneeScolaire: annee, niveau: '3e', etablissementId: 'etab1', enseignantId: prof, partageModificationIds: [], partageLectureIds: ['u_collegue'], archivee: false, dateCreation: cree(100) },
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

  // Référentiel Natation et évaluation en brouillon (4e B, à dupliquer vers une classe de 5e).
  const natation = referentielNatation(prof, cree(1));
  for (const e of ['Activite', 'Competence', 'Critere', 'Evaluation']) ({ Activite, Competence, Critere, Evaluation })[e].push(...natation[e]);

  return { Utilisateur, Etablissement, Classe, Eleve, Groupe, Seance, Presence: [], Activite, Competence, Critere, Evaluation, Observation, Resultat, Journal: [] };
}

// ---------------------------------------------------------------- Référentiel Natation « Nager long » (5e)
// D'après la fiche d'évaluation de l'enseignant (cycle 4, 5e), sur 20 points :
// performance 8 pts (barème selon le contrat de durée choisi : 6, 9 ou 12 minutes),
// utilisation du mur, respiration, équilibre, gestion de l'effort, règles et sécurité, rôles : 2 pts chacun.
const NIVEAUX_NATATION = (libelles) => libelles.map((libelle, i) => ({ libelle, points: (i + 1) / 2 }));
const paliersLongueurs = (lignes) => lignes.map(([de, a, points]) => ({ de, a, points }));

export function referentielNatation(prof, dateCreation, classeId = 'cl_4b') {
  const Activite = [{
    id: 'act_nat', nom: 'Natation – Nager long', champApprentissage: 'CA1', niveau: 'Cycle 4 (5e)', enseignantId: prof, estModele: true, dateCreation,
    description: 'À partir d’un départ plongé ou dans l’eau, choisir un contrat de durée optimale pour réaliser la meilleure performance possible en nage ventrale et dorsale, en optimisant l’équilibre, la respiration et les phases de coulée. Respecter les règles de sécurité et d’hygiène. Assumer le rôle d’observateur.',
  }];
  const Competence = [
    { id: 'cp_nat_perf', activiteId: 'act_nat', nom: 'Performance', description: 'Nombre de longueurs nagées pendant le contrat choisi (6, 9 ou 12 minutes). Ne remplir que le critère du contrat de l’élève.', poids: 8, ordre: 1 },
    { id: 'cp_nat_nage', activiteId: 'act_nat', nom: 'Efficacité de la nage', description: 'Utilisation du mur, respiration, équilibre, gestion de l’effort.', poids: 8, ordre: 2 },
    { id: 'cp_nat_regles', activiteId: 'act_nat', nom: 'Respect des règles et sécurité', description: 'Règles de sécurité et d’hygiène, investissement.', poids: 2, ordre: 3 },
    { id: 'cp_nat_roles', activiteId: 'act_nat', nom: 'Assumer des rôles', description: 'Rôle d’observateur.', poids: 2, ordre: 4 },
  ].map((c) => ({ ...c, enseignantId: prof, dateCreation }));
  const longueurs = (id, ordre, minutes, lignes) => ({
    id, competenceId: 'cp_nat_perf', libelle: `Longueurs – contrat ${minutes} min`, typeSaisie: 'nombre', unite: 'longueurs', sens: 'plus_haut', poids: 1, ordre, nbEssais: 1, essaiRetenu: 'meilleur',
    bareme: { mode: 'paliers', pointsSur: 8, paliers: paliersLongueurs(lignes) },
  });
  const echelle = (id, competenceId, ordre, libelle, niveaux) => ({
    id, competenceId, libelle, typeSaisie: 'echelle', unite: '', sens: 'plus_haut', poids: 1, ordre, nbEssais: 1, essaiRetenu: 'dernier', bareme: { niveaux: NIVEAUX_NATATION(niveaux) },
  });
  const Critere = [
    longueurs('cr_nat_6', 1, 6, [[0, 5, 1], [6, 7, 2], [8, 9, 3], [10, 11, 4], [12, 100, 5]]),
    longueurs('cr_nat_9', 2, 9, [[0, 5, 0], [6, 7, 1.5], [8, 9, 2], [10, 11, 3], [12, 13, 4], [14, 15, 5], [16, 17, 5.5], [18, 100, 6]]),
    longueurs('cr_nat_12', 3, 12, [[0, 7, 0], [8, 9, 1.5], [10, 11, 2], [12, 13, 3], [14, 15, 4], [16, 17, 5], [18, 19, 5.5], [20, 21, 6], [22, 23, 7], [24, 100, 8]]),
    echelle('cr_nat_mur', 'cp_nat_nage', 1, 'Utilisation du mur', ['Aucune coulée / marche', 'Coulée incomplète', 'Coulée complète', 'Coulée complète et reprise de nage sans respirer']),
    echelle('cr_nat_resp', 'cp_nat_nage', 2, 'Respiration', ['Anarchique avec arrêts', 'Variable, déséquilibrée', 'Régulière', 'Rythmée']),
    echelle('cr_nat_equi', 'cp_nat_nage', 3, 'Équilibre', ['Oblique', 'Se dégrade vite avec la fatigue', 'Horizontal avec perturbation pour respirer', 'Horizontal sans perturbation']),
    echelle('cr_nat_effort', 'cp_nat_nage', 4, 'Gestion de l’effort', ['Nombreux arrêts', 'Quelques arrêts', 'Pas d’arrêt mais ralentit', 'Garde le même rythme']),
    echelle('cr_nat_regles', 'cp_nat_regles', 1, 'Respect des règles et de la sécurité', ['Perturbateur / ne participe pas / oublie sa tenue', 'Parfois distrait, peu investi', 'Participe, concentré', 'Participe, démontre, aide']),
    echelle('cr_nat_roles', 'cp_nat_roles', 1, 'Assume le rôle d’observateur', ['Non atteint', 'Partiellement', 'Atteint', 'Dépassé']),
  ].map((c) => ({ ...c, enseignantId: prof, dateCreation }));
  const Evaluation = [{
    id: 'ev_nat', nom: 'Natation – Nager long', activiteId: 'act_nat', classeId, dateDebut: dateCreation.slice(0, 10), dateFin: dateCreation.slice(0, 10), mode: 'individuel', statut: 'brouillon',
    noteMax: 20, pasArrondi: 0.5, baremesSexues: false, copieCriteres: figerReferentiel(Activite[0], Competence, Critere), enseignantId: prof, dateCreation,
  }];
  return { Activite, Competence, Critere, Evaluation };
}
