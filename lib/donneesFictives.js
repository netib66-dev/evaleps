// Jeu de données fictif (aucun vrai élève). Fonction pure : renvoie { Entite: [enregistrements] }.
import { figerReferentiel } from './bareme.js';
import { calculerResultats } from './resultats.js';
import { REGLAGES_DEFAUT } from './efficience.js';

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
    { id: 'cl_4b', nom: '4e B', anneeScolaire: annee, niveau: '4e', etablissementId: 'etab1', enseignantId: prof, partageModificationIds: [], partageLectureIds: ['u_coord', 'u_collegue'], archivee: false, dateCreation: cree(100) },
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

  // Référentiel Demi-fond (course de durée, fiche d'évaluation cycle 4)
  const { Activite, Competence, Critere } = referentielDemiFond(prof, cree(90));

  const copie = figerReferentiel(Activite[0], Competence, Critere);
  const Evaluation = [
    { id: 'ev_fin', nom: 'Demi-fond – évaluation finale', activiteId: 'act_df', classeId: 'cl_4b', dateDebut: jour(maintenant, -6), dateFin: jour(maintenant, 1), mode: 'individuel', statut: 'en_cours', noteMax: 20, pasArrondi: 0.5, baremesSexues: true, copieCriteres: copie, enseignantId: prof, dateCreation: cree(7) },
  ];

  const Observation = [];
  const observer = (evaluation, eleve, critereId, valeur, essai, joursAvant) => {
    Observation.push({
      id: `ob_${evaluation.id}_${eleve.id}_${critereId}_${essai}`, evaluationId: evaluation.id, eleveId: eleve.id, groupeId: '',
      critereId, valeur, essai, commentaire: '', saisieLe: cree(joursAvant), saisiePar: prof, idClient: `demo-${Observation.length}`,
      enseignantId: prof, dateCreation: cree(joursAvant),
    });
  };
  // Chaque élève court sur une durée (contrat) et l'enseignant relève sa vitesse moyenne.
  const durees = ['cr_df_6', 'cr_df_9', 'cr_df_4m30', 'cr_df_12'];
  eleves4b.forEach((eleve, i) => {
    if (eleve.aptitude === 'inapte') return;
    const partielle = eleve.aptitude === 'partielle';
    const vitesse = (eleve.sexe === 'F' ? 8.5 : 10) + Math.round(alea() * 35) / 10;
    const duree = durees[i % durees.length];
    // Finale : 15 premiers élèves observés, en progrès.
    if (i < 15) {
      const finale = Math.round((vitesse + 0.3 + alea() * 1.2) * 10) / 10;
      if (!partielle) observer(Evaluation[0], eleve, duree, finale, 1, 2);
      observer(Evaluation[0], eleve, 'cr_df_eng', Math.min(3, 1 + Math.floor(alea() * 3)), 1, 2);
      observer(Evaluation[0], eleve, 'cr_df_projet_v', Math.round((finale + (alea() - 0.5) * 2.6) * 10) / 10, 1, 2);
      observer(Evaluation[0], eleve, 'cr_df_roles', Math.min(3, 1 + Math.floor(alea() * 3)), 1, 2);
    }
  });

  const Resultat = [];
  for (const ev of Evaluation.slice(0, 1)) {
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
  // Référentiel Handball (fiche d'observation) et évaluation en brouillon (3e B).
  const handball = referentielHandball(prof, cree(1));
  for (const e of ['Activite', 'Competence', 'Critere', 'Evaluation']) ({ Activite, Competence, Critere, Evaluation })[e].push(...handball[e]);

  // Référentiel Course d'orientation et évaluation en brouillon (4e B).
  const orientation = referentielOrientation(prof, cree(1));
  for (const e of ['Activite', 'Competence', 'Critere', 'Evaluation']) ({ Activite, Competence, Critere, Evaluation })[e].push(...orientation[e]);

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
    { id: 'cp_nat_perf', activiteId: 'act_nat', nom: 'Performance', description: 'Nombre de longueurs nagées pendant le contrat choisi (6, 9 ou 12 minutes). Ne remplir que le critère du contrat de l’élève.', poids: 8, ordre: 1, auChoix: true },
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

// ---------------------------------------------------------------- Référentiel Course d'orientation (cycle 4, CA2)
// Course au score individuelle, d'après la grille de l'enseignant (DNB), sur 20 points :
// technique et lecture de carte 6, stratégie et gestion des ressources 6, efficience 5, sécurité et citoyenneté 3.
// Les trois grilles ont quatre niveaux de maîtrise, avec des demi-points à l'intérieur ; l'efficience compare le ratio
// balises ÷ temps au meilleur ratio (lib/efficience.js). Balises et temps sont remplis par l'outil Course d'orientation.
const pointsTexte = (p) => `${String(p).replace('.', ',')} pt${p > 1 ? 's' : ''}`;
/** Barème en niveaux de maîtrise. `niveaux` : [[points possibles], descripteur] pour N1 à N4. */
export function baremeMaitrise(niveaux) {
  return {
    maitrises: niveaux.map(([, descripteur]) => descripteur),
    niveaux: niveaux.flatMap(([points], i) => points.map((p) => ({ libelle: `N${i + 1} · ${pointsTexte(p)}`, points: p, maitrise: i + 1 }))),
  };
}
export function referentielOrientation(prof, dateCreation, classeId = 'cl_4b', activiteId = 'act_co') {
  const Activite = [{
    id: activiteId, nom: activiteId === 'act_co' ? 'Course d’orientation' : 'Course d’orientation – course au score', champApprentissage: 'CA2', niveau: 'Cycle 4', enseignantId: prof, estModele: true, outil: 'orientation', dateCreation,
    description: 'Course au score individuelle : dans un temps limité, choisir et suivre un itinéraire à l’aide d’une carte pour trouver un maximum de balises, en gérant ses ressources et en rentrant à l’heure. Respecter les limites de la zone, les consignes et l’environnement.',
  }];
  const Competence = [
    { id: 'cp_co_technique', nom: 'Technique et lecture de carte', description: 'AFC 1 / CG1 et CG5. Orienter sa carte, suivre des lignes directrices, trouver et poinçonner les balises visées.', poids: 6, ordre: 1 },
    { id: 'cp_co_strategie', nom: 'Stratégie et gestion des ressources', description: 'AFC 1 et 2 / CG2 et CG4. Choisir son projet de course, gérer son allure et son temps.', poids: 6, ordre: 2 },
    { id: 'cp_co_efficience', nom: 'Efficience (balises par minute)', description: 'Balises validées ÷ temps de course, comparé au ratio de référence. Rempli par l’outil Course d’orientation.', poids: 5, ordre: 3,
      efficience: { ...REGLAGES_DEFAUT, balises: 'cr_co_validees', temps: 'cr_co_temps' } },
    { id: 'cp_co_citoyen', nom: 'Sécurité et citoyenneté', description: 'AFC 3 et 4 / CG3 et CG4. Respecter les limites, les consignes, l’environnement et les autres.', poids: 3, ordre: 4 },
  ].map((c) => ({ ...c, activiteId, enseignantId: prof, dateCreation }));
  const base = { sens: 'plus_haut', unite: '', poids: 1, ordre: 1, nbEssais: 1, essaiRetenu: 'dernier' };
  const grille = (id, competenceId, libelle, niveaux) => ({ ...base, id, competenceId, libelle, typeSaisie: 'echelle', bareme: baremeMaitrise(niveaux) });
  const Critere = [
    grille('cr_co_technique', 'cp_co_technique', 'Technique et lecture de carte', [
      [[0, 0.5, 1, 1.5], 'Carte non orientée, déplacement au hasard ou en suivant les autres, erreurs de poinçonnage.'],
      [[2, 2.5, 3, 3.5], 'Oriente sa carte à l’arrêt, avec hésitation ; se limite aux lignes directrices simples.'],
      [[4, 4.5, 5], 'Carte orientée régulièrement, lignes directrices et points d’attaque précis, aucune erreur de poinçonnage.'],
      [[5.5, 6], 'Oriente sa carte en continu en courant, lecture fine (relief, végétation, boussole), toutes les balises visées sont trouvées.'],
    ]),
    grille('cr_co_strategie', 'cp_co_strategie', 'Stratégie et gestion des ressources', [
      [[0, 0.5, 1, 1.5], 'Aucun projet, départ trop rapide, arrêts fréquents, gros retard.'],
      [[2, 2.5, 3, 3.5], 'Projet peu réaliste, allure irrégulière, difficulté à se relocaliser.'],
      [[4, 4.5, 5], 'Choix cohérent avec ses capacités, allure régulière, rentre dans le temps imparti.'],
      [[5.5, 6], 'Boucle optimisée et ajustée en direct, temps exploité au maximum sans retard, lucide jusqu’au bout.'],
    ]),
    { ...base, id: 'cr_co_validees', competenceId: 'cp_co_efficience', libelle: 'Balises validées', typeSaisie: 'nombre', bareme: { mode: 'quotient' } },
    { ...base, id: 'cr_co_temps', competenceId: 'cp_co_efficience', ordre: 2, libelle: 'Temps de course', typeSaisie: 'temps', unite: 's', sens: 'plus_bas', bareme: { mode: 'quotient', saisie: 'minutes' } },
    grille('cr_co_citoyen', 'cp_co_citoyen', 'Sécurité et citoyenneté', [
      [[0, 0.5], 'Limites ou consignes non respectées, ou comportement à risque.'],
      [[1, 1.5], 'Cadre respecté, mais manque de vigilance sur un terrain technique.'],
      [[2, 2.5], 'Respecte strictement les limites, le signal de fin et l’environnement ; attentif aux autres.'],
      [[3], 'Attitude exemplaire : écocitoyenneté et sécurité active.'],
    ]),
  ].map((c) => ({ ...c, enseignantId: prof, dateCreation }));
  const Evaluation = [{
    id: 'ev_co', nom: 'Course d’orientation', activiteId, classeId, dateDebut: dateCreation.slice(0, 10), dateFin: dateCreation.slice(0, 10), mode: 'individuel', statut: 'brouillon',
    noteMax: 20, pasArrondi: 0.5, baremesSexues: false, copieCriteres: figerReferentiel(Activite[0], Competence, Critere), enseignantId: prof, dateCreation,
  }];
  return { Activite, Competence, Critere, Evaluation };
}

// ---------------------------------------------------------------- Référentiel Handball (cycle 4, CA4)
// D'après la fiche d'observation de l'enseignant : une seule catégorie de tir (cadré, non cadré, but),
// balles perdues, interceptions en défense, arrêts du gardien, comptés pendant le match.
// Chaque critère est un compteur (gros bouton +1) avec la couleur de sa colonne sur la fiche.
// Efficacité individuelle : ratio sur les tirs tentés (tir cadré +1, but +2, tir non cadré −1 ; points ÷ 2 par tir tenté).
// Gardien tout le match (case cochée) : noté seulement sur l'efficacité collective et le ratio du gardien (10 points, ramenés sur 20). Les autres barèmes sont
// une proposition, modifiable dans l'éditeur d'activité. Un compteur non touché vaut 0. Les arrêts ne se saisissent que pour un élève passé gardien
// (un critère laissé vide n'entre pas dans la note).
export const IDS_HANDBALL_V1 = ['cr_hb_arrets', 'cp_hb_tir1', 'cp_hb_tir2', 'cr_hb_t1_cadre', 'cr_hb_t1_noncadre', 'cr_hb_t1_but', 'cr_hb_t2_cadre', 'cr_hb_t2_noncadre', 'cr_hb_t2_but'];
export function referentielHandball(prof, dateCreation, classeId = 'cl_3a') {
  const Activite = [{
    id: 'act_hb', nom: 'Handball – tirs, balles perdues et défense', champApprentissage: 'CA4', niveau: 'Cycle 4', enseignantId: prof, estModele: true, dateCreation,
    description: 'Fiche d’observation : pendant le match, compter pour chaque élève les tirs (cadrés, non cadrés, buts), les balles perdues, les interceptions en défense et les arrêts quand il est gardien. AFC CA4 : réaliser des actions décisives en situation favorable, organiser son équipe en attaque et en défense, assumer des rôles.',
  }];
  const Competence = [
    { id: 'cp_hb_tir', nom: 'Efficacité individuelle', description: 'Ratio sur les tirs tentés (cadrés + non cadrés + buts) : tir cadré +1, but +2 (un but compte double), tir non cadré −1 ; points obtenus ÷ points possibles (2 par tir tenté). Ne concerne pas le gardien tout le match.', poids: 6, ordre: 1, ratio: true, exclueGardien: true },
    { id: 'cp_hb_coll', nom: 'Efficacité collective', description: 'Matchs gagnés ÷ matchs joués (comptés avec « Fin du match » dans l’onglet Match).', poids: 4, ordre: 2, quotient: { num: 'cr_hb_gagnes', den: 'cr_hb_joues' } },
    { id: 'cp_hb_balle', nom: 'Conservation de la balle', description: 'Balles perdues : moins il y en a, plus il y a de points. Ne concerne pas le gardien tout le match.', poids: 4, ordre: 3, exclueGardien: true },
    { id: 'cp_hb_def', nom: 'Défense et gardien', description: 'Joueur de champ : interceptions. Gardien tout le match : seulement 1 − buts encaissés ÷ tirs adverses cadrés (tirs cadrés + buts ; les non cadrés ne comptent pas). Joueur de champ passé gardien : moyenne des interceptions et de ce ratio.', poids: 6, ordre: 4, gardien: { encaisses: 'cr_hb_encaisses', tentes: 'cr_hb_tirs_adv' } },
  ].map((c) => ({ ...c, activiteId: 'act_hb', enseignantId: prof, dateCreation }));
  const p = (lignes) => lignes.map(([de, a, points]) => ({ de, a, points }));
  const compteur = (id, competenceId, ordre, libelle, couleur, paliers, sens = 'plus_haut') => ({
    id, competenceId, libelle, typeSaisie: 'nombre', unite: '', sens, poids: 1, ordre, nbEssais: 1, essaiRetenu: 'dernier', compteur: true, couleur,
    bareme: typeof paliers === 'number' ? { mode: 'parAction', points: paliers } : { mode: 'paliers', paliers: paliers ? p(paliers) : [] },
  });
  const Critere = [
    // Efficacité individuelle : points par action, rapportés aux tirs tentés (compétence « ratio »).
    compteur('cr_hb_cadre', 'cp_hb_tir', 1, 'Tir cadré', '#2f6fd6', 1),
    compteur('cr_hb_noncadre', 'cp_hb_tir', 2, 'Tir non cadré', '#e07a00', -1, 'plus_bas'),
    compteur('cr_hb_but', 'cp_hb_tir', 3, 'But', '#2e9d5b', 2),
    // Efficacité collective : remplis par « Fin du match » (un match joué pour tous, gagné pour l'équipe gagnante).
    { ...compteur('cr_hb_joues', 'cp_hb_coll', 1, 'Match joué', '#5b6b7f', null), bareme: { mode: 'quotient' }, role: 'matchJoue' },
    { ...compteur('cr_hb_gagnes', 'cp_hb_coll', 2, 'Match gagné', '#c99a00', null), bareme: { mode: 'quotient' }, role: 'matchGagne' },
    compteur('cr_hb_bp', 'cp_hb_balle', 1, 'Balle perdue', '#d64545', [[0, 1, 3], [2, 3, 2], [4, 5, 1], [6, 100, 0]], 'plus_bas'),
    compteur('cr_hb_inter', 'cp_hb_def', 1, 'Interception', '#8a4fd1', [[0, 0, 0], [1, 1, 1], [2, 2, 2], [3, 100, 3]]),
    // Gardien : comptés dans l'onglet Match pour le gardien de l'équipe qui défend (facultatifs : vides pour un joueur de champ).
    // Gardien tout le match : noté sur 10 points (efficacité collective + défense et gardien), ramenés sur 20.
    { id: 'cr_hb_gardien_titulaire', competenceId: 'cp_hb_def', libelle: 'Gardien tout le match', typeSaisie: 'case', unite: '', sens: 'plus_haut', poids: 0, ordre: 2, nbEssais: 1, essaiRetenu: 'dernier', bareme: { points: 0 }, role: 'gardienTitulaire' },
    { ...compteur('cr_hb_tirs_adv', 'cp_hb_def', 3, 'Gardien – tir adverse cadré', '#1f9aa8', null), bareme: { mode: 'quotient' }, facultatif: true, role: 'tirAdverse' },
    { ...compteur('cr_hb_encaisses', 'cp_hb_def', 4, 'Gardien – but encaissé', '#7a3e9d', null, 'plus_bas'), bareme: { mode: 'quotient' }, facultatif: true, role: 'butEncaisse' },
  ].map((c) => ({ ...c, enseignantId: prof, dateCreation }));
  const Evaluation = [{
    id: 'ev_hb', nom: 'Handball – fiche d’observation', activiteId: 'act_hb', classeId, dateDebut: dateCreation.slice(0, 10), dateFin: dateCreation.slice(0, 10), mode: 'individuel', statut: 'brouillon',
    noteMax: 20, pasArrondi: 0.5, baremesSexues: false, copieCriteres: figerReferentiel(Activite[0], Competence, Critere), enseignantId: prof, dateCreation,
  }];
  return { Activite, Competence, Critere, Evaluation };
}

// ---------------------------------------------------------------- Référentiel Demi-fond « course de durée » (cycle 4)
// D'après la fiche d'évaluation et le barème de l'enseignant, note sur 20 :
// performance en course 10 pts (vitesse moyenne selon la durée choisie et le sexe),
// engagement 3 pts, projet cohérent 5 pts, mesure, aide et rôles 2 pts.
// Barème des vitesses : 0/10 à la vitesse plancher, puis +0,5 point tous les 0,4 km/h
// (10/10 à partir de plancher + 8 km/h).
export const DUREES_DEMI_FOND = [
  // [id du critère, durée, vitesse plancher filles, vitesse plancher garçons] en km/h (note 0)
  ['cr_df_1m30', '1 min 30', 7, 9],
  ['cr_df_3', '3 min', 6, 8],
  ['cr_df_4m30', '4 min 30', 5, 7],
  ['cr_df_6', '6 min', 4.5, 6],
  ['cr_df_9', '9 min', 4, 5],
  ['cr_df_12', '12 min', 3, 4],
];

/** Paliers « vitesse → note /10 » : chaque palier couvre 0,4 km/h (au centième près). */
export function paliersVitesse(plancher) {
  const r = (x) => Math.round(x * 100) / 100;
  const paliers = [{ de: 0, a: r(plancher + 0.39), points: 0 }];
  for (let k = 1; k <= 20; k++) {
    const de = r(plancher + 0.4 * k);
    paliers.push({ de, a: k === 20 ? 40 : r(de + 0.39), points: k / 2 });
  }
  return paliers;
}

/** Écart (km/h) entre vitesse projetée et vitesse réalisée → points du projet (sur 5). */
export const PALIERS_ECART_PROJET = [
  { de: 0, a: 0.49, points: 5 },
  { de: 0.5, a: 1, points: 3.5 },
  { de: 1.01, a: 2, points: 2 },
  { de: 2.01, a: 100, points: 0.5 },
];

const niveauxFiche = (lignes) => lignes.map(([points, libelle]) => ({ libelle, points }));

export function referentielDemiFond(prof, dateCreation) {
  const Activite = [{
    id: 'act_df', nom: 'Demi-fond – course de durée', champApprentissage: 'CA1', niveau: 'Cycle 4', enseignantId: prof, estModele: true, dateCreation,
    description: 'Course de durée (1 min 30 à 12 min) : produire et répartir lucidement ses efforts en fonction de sa VMA et de la forme du jour, construire et respecter un projet de vitesse, relever ses données et aider ses camarades. AFC CA1-A1, CA1-A2, CA1-A5.',
  }];
  const Competence = [
    { id: 'cp_df_perf', nom: 'Performance en course', description: 'AFC CA1-A1 « Gérer son effort et choisir son allure » (domaine 1). Vitesse moyenne mesurée, notée sur 10 selon la durée et le sexe. Ne remplir que la durée courue par l’élève.', poids: 10, ordre: 1, auChoix: true },
    { id: 'cp_df_eng', nom: 'Engagement tout au long de la séquence', description: 'AFC CA1-A2 « S’engager dans une préparation » (domaine 2).', poids: 3, ordre: 2 },
    { id: 'cp_df_projet', nom: 'Projet cohérent', description: 'AFC CA1-A1 + A2 « Projet » (domaine 2). Saisir la vitesse projetée : l’écart avec la vitesse réalisée est calculé. Moins de 0,5 km/h : projet précis, réaliste et adapté (5 pts) ; 0,5 à 1 : réaliste avec quelques écarts (3,5) ; 1 à 2 : peu précis ou peu réaliste (2) ; plus de 2 : incohérent (0,5).', poids: 5, ordre: 3 },
    { id: 'cp_df_roles', nom: 'Mesure, aide et rôles', description: 'AFC CA1-A1 + A5 (domaine 3). Observation et application sur sa fiche.', poids: 2, ordre: 4 },
  ].map((c) => ({ ...c, activiteId: 'act_df', enseignantId: prof, dateCreation }));
  const moyenne = (a, b) => Math.round(((a + b) / 2) * 10) / 10;
  const Critere = [
    ...DUREES_DEMI_FOND.map(([id, duree, f, m], i) => ({
      id, competenceId: 'cp_df_perf', libelle: `Vitesse moyenne – ${duree}`, typeSaisie: 'nombre', unite: 'km/h', sens: 'plus_haut', poids: 1, ordre: i + 1, nbEssais: 1, essaiRetenu: 'meilleur',
      bareme: { mode: 'paliers', distinctsFM: true, pointsSur: 10, paliers: paliersVitesse(moyenne(f, m)), paliersF: paliersVitesse(f), paliersM: paliersVitesse(m) },
    })),
    { id: 'cr_df_eng', competenceId: 'cp_df_eng', libelle: 'Engagement dans les séances', bareme: { niveaux: niveauxFiche([
      [0.5, 'Insuffisant : s’engage rarement ; des rappels sont souvent nécessaires'],
      [1, 'Fragile : participe par moments ; son engagement reste irrégulier'],
      [2, 'Satisfaisant : participe régulièrement aux séances et aux activités'],
      [3, 'Très satisfaisant : s’implique à chaque séance et persévère dans l’effort'],
    ]) } },
    // Projet : l'élève annonce sa vitesse ; les points dépendent de l'écart avec la vitesse réalisée (calculé).
    { id: 'cr_df_projet_v', competenceId: 'cp_df_projet', libelle: 'Vitesse projetée', typeSaisie: 'nombre', unite: 'km/h', sens: 'plus_haut', essaiRetenu: 'dernier',
      bareme: { mode: 'paliers', ecartAvec: DUREES_DEMI_FOND.map(([id]) => id), paliers: PALIERS_ECART_PROJET } },
    { id: 'cr_df_roles', competenceId: 'cp_df_roles', libelle: 'Observation et tenue de sa fiche', bareme: { niveaux: niveauxFiche([
      [0.5, 'Insuffisant : la fiche reste souvent incomplète ou erronée'],
      [1, 'Fragile : repère certaines données, avec des oublis ou erreurs'],
      [1.5, 'Satisfaisant : relève les données utiles et complète sa fiche avec peu d’erreurs'],
      [2, 'Très satisfaisant : observe précisément et complète sa fiche de façon autonome'],
    ]) } },
  ].map((c) => ({ typeSaisie: 'echelle', unite: '', sens: 'plus_haut', poids: 1, ordre: 1, nbEssais: 1, essaiRetenu: 'dernier', ...c, enseignantId: prof, dateCreation }));
  return { Activite, Competence, Critere };
}
