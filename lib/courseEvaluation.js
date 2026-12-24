// Course au score courue DANS une évaluation (compétence « efficience ») : une fiche par élève, résultats écrits sans report.
// Fonctions pures, testées dans lib/tests/courseEvaluation.test.js. Le moteur de course reste lib/orientation.js.
//
// Evaluation.epreuve.parcours : { nom, balises: [{ numero, signe, motif… }] } ; Evaluation.epreuve.numeros : [eleveId], le rang donne
// le numéro de fiche. Tous deux restent dans l'évaluation, car ils correspondent à des affiches et des fiches déjà imprimées.
import { creerBalises, creerCourse, etatEquipe } from './orientation.js';
import { NB_MAX, empreinteBalises } from './cartonOrientation.js';
import { nomsAbreges } from './modeEleve.js';

/** Parcours de l'épreuve ; à défaut, seize balises à partir de 31. */
export const parcoursEpreuve = (evaluation) => ({ id: evaluation.id, nom: 'Course au score', balises: creerBalises(NB_MAX), ...evaluation.epreuve?.parcours });

/** Change le nombre de balises ; celles qui restent gardent numéro et motif (leurs affiches restent bonnes). */
export function changerNombre(balises, nombre) {
  const n = Math.max(1, Math.min(NB_MAX, Math.floor(Number(nombre)) || 1));
  if (n <= balises.length) return balises.slice(0, n);
  const numeros = balises.map((b) => Number(b.numero)).filter(Number.isFinite);
  return [...balises, ...creerBalises(n - balises.length, numeros.length ? Math.max(...numeros) + 1 : 31)];
}

/** Attribue un numéro de fiche à chaque élève. Un numéro donné ne change plus : un nouvel élève prend le suivant. */
export function numeroterEleves(numeros = [], eleves = []) {
  const nouveaux = eleves.filter((e) => !numeros.includes(e.id)).sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'));
  return [...numeros, ...nouveaux.map((e) => e.id)];
}
/** Nom écrit sur la fiche et à l'écran : prénom et initiale du nom en majuscule (« Zoé B. »), une lettre de plus en cas d'homonymes (« Zoé BE. »). */
export const nomsFiches = (eleves) => Object.fromEntries(nomsAbreges(eleves).map((e) => [e.id, `${e.prenom} ${e.nom.toLocaleUpperCase('fr')}`.trim()]));
export const numeroDe = (numeros, eleveId) => numeros.indexOf(eleveId) + 1;

/** Course individuelle : une « équipe » d'un élève, dont le numéro est celui de sa fiche. */
export function creerCourseEleves({ evaluation, numeros, presents, limite }, maintenant) {
  return creerCourse({ parcours: parcoursEpreuve(evaluation), format: 'score', limite, penalite: 0, evaluationId: evaluation.id,
    equipes: numeros.map((id, i) => ({ numero: i + 1, eleveIds: [id] })).filter((e) => presents.includes(e.eleveIds[0])) }, maintenant);
}

/** Course avec le temps limite actuel et, si les balises sont les mêmes, les motifs et les pinces actuels. */
export function suivreEpreuve(course, balises, limite) {
  if (empreinteBalises(course.balises) !== empreinteBalises(balises)) return { ...course, limite };
  return { ...course, limite, balises: course.balises.map(({ signe, motif, ...b }, i) => ({ ...b, ...(balises[i].signe ? { signe: balises[i].signe } : {}), ...(balises[i].motif ? { motif: balises[i].motif } : {}) })) };
}

/** Élève arrivé après la création de la course. Sans effet s'il y est déjà. */
export function ajouterEleve(course, numero, eleveId) {
  if (numero < 1 || course.equipes.some((e) => e.eleveIds.includes(eleveId))) return course;
  return { ...course, equipes: [...course.equipes, { id: `eq_${numero}`, numero, eleveIds: [eleveId], sorties: [], poincons: {} }].sort((a, b) => a.numero - b.numero) };
}

/** L'enseignant confirme qu'aucune balise n'est trouvée. */
export const aucuneBalise = (course, equipeId) => ({ ...course, equipes: course.equipes.map((e) => (e.id === equipeId ? { ...e, poincons: {}, carton: true, aLire: false, aVerifier: [] } : e)) });

/** Balises contrôlées : fiche lue par la caméra, ou au moins une balise touchée. Sinon « 0 balise » serait une invention. */
export const estControle = (equipe) => !equipe.aLire && (!!equipe.carton || Object.keys(equipe.poincons).length > 0);

/**
 * Résultats à écrire dans l'évaluation : élèves rentrés et contrôlés dont le résultat a changé depuis le dernier envoi.
 * `envoyes` : { [eleveId]: signature }. Un résultat corrigé ensuite à la main dans l'évaluation n'est donc pas écrasé.
 */
export function resultatsAEnvoyer(course, envoyes = {}, maintenant = Date.now()) {
  return course.equipes.flatMap((equipe) => {
    const r = etatEquipe(course, equipe, maintenant);
    if (r.etat !== 'rentree' || !estControle(equipe)) return [];
    const temps = Math.max(1, Math.round(r.temps / 1000));
    const signature = `${r.justes}|${temps}`;
    return equipe.eleveIds.filter((id) => envoyes[id] !== signature).map((eleveId) => ({ eleveId, balises: r.justes, temps, signature }));
  });
}
