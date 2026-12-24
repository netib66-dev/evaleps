// Course au score courue DANS une évaluation (compétence « efficience ») : une fiche par équipe (un ou deux élèves), résultats écrits sans report.
// Fonctions pures, testées dans lib/tests/courseEvaluation.test.js. Le moteur de course reste lib/orientation.js.
//
// Evaluation.epreuve.parcours : { nom, balises: [{ numero, signe, motif… }] } ; Evaluation.epreuve.equipes : [[eleveId]], le rang
// donne le numéro de fiche. Tous deux restent dans l'évaluation, car ils correspondent à des affiches et des fiches déjà imprimées.
import { tirerEquipes } from './outils.js';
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

// Équipes : [[eleveId, …], …], un ou deux élèves ; le rang + 1 est le numéro d'équipe, celui de la fiche et de son QR code.
export const NB_FICHES = 32; // fiches imprimées d'office
export const TAILLE_MAX = 2;
const parNom = (a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr');
export const equipesSolo = (eleves) => [...eleves].sort(parNom).map((e) => [e.id]);
/** Duos au hasard ; un élève court seul si l'effectif est impair. */
export const equipesDuo = (eleves, options) => (eleves.length ? tirerEquipes(eleves, Math.ceil(eleves.length / 2), options).map((q) => q.map((e) => e.id)).sort((a, b) => b.length - a.length) : []);
/** Équipes à jour : sans les élèves partis de la classe ; un nouvel élève prend le premier numéro libre. Les autres numéros ne changent pas. */
export function completerEquipes(equipes = [], eleves = []) {
  const ids = new Set(eleves.map((e) => e.id));
  const r = equipes.map((q) => q.filter((id) => ids.has(id)));
  const places = new Set(r.flat());
  for (const e of [...eleves].sort(parNom)) {
    if (places.has(e.id)) continue;
    const libre = r.findIndex((q) => !q.length);
    if (libre >= 0) r[libre] = [e.id]; else r.push([e.id]);
  }
  return r;
}
export const numeroDe = (equipes, eleveId) => equipes.findIndex((q) => q.includes(eleveId)) + 1;
/** Change un élève d'équipe ; sans effet si l'équipe visée a déjà deux élèves. */
export function changerEquipe(equipes, eleveId, numero) {
  if (numeroDe(equipes, eleveId) === numero || (equipes[numero - 1]?.length || 0) >= TAILLE_MAX) return equipes;
  const r = Array.from({ length: Math.max(equipes.length, numero) }, (_, i) => (equipes[i] || []).filter((id) => id !== eleveId));
  r[numero - 1].push(eleveId);
  while (r.length && !r.at(-1).length) r.pop();
  return r;
}

/** Nom écrit sur la fiche et à l'écran : prénom et initiale du nom en majuscule (« Zoé B. »), une lettre de plus en cas d'homonymes (« Zoé BE. »). */
export const nomsFiches = (eleves) => Object.fromEntries(nomsAbreges(eleves).map((e) => [e.id, `${e.prenom} ${e.nom.toLocaleUpperCase('fr')}`.trim()]));

/** Course des équipes présentes, avec leur numéro de fiche. Un élève dont le partenaire est absent court seul. */
export function creerCourseEleves({ evaluation, equipes, presents, limite }, maintenant) {
  return creerCourse({ parcours: parcoursEpreuve(evaluation), format: 'score', limite, penalite: 0, evaluationId: evaluation.id,
    equipes: equipes.map((q, i) => ({ numero: i + 1, eleveIds: q.filter((id) => presents.includes(id)) })).filter((e) => e.eleveIds.length) }, maintenant);
}

/** Course avec le temps limite actuel et, si les balises sont les mêmes, les motifs et les pinces actuels. */
export function suivreEpreuve(course, balises, limite) {
  if (empreinteBalises(course.balises) !== empreinteBalises(balises)) return { ...course, limite };
  return { ...course, limite, balises: course.balises.map(({ signe, motif, ...b }, i) => ({ ...b, ...(balises[i].signe ? { signe: balises[i].signe } : {}), ...(balises[i].motif ? { motif: balises[i].motif } : {}) })) };
}

/**
 * Élève arrivé après la création de la course : il rejoint son équipe si elle n'est pas partie, sinon il prend un numéro libre.
 * Renvoie { course, equipes }.
 */
export function ajouterEleve(course, equipes, eleveId) {
  if (course.equipes.some((e) => e.eleveIds.includes(eleveId))) return { course, equipes };
  const parNumero = new Map(course.equipes.map((e) => [e.numero, e]));
  let numero = numeroDe(equipes, eleveId);
  let nouvelles = equipes;
  if (!numero || parNumero.get(numero)?.sorties.length) {
    numero = 1;
    while (parNumero.has(numero) || equipes[numero - 1]?.length) numero += 1;
    nouvelles = changerEquipe(equipes, eleveId, numero);
  }
  const deja = parNumero.get(numero);
  const suite = deja
    ? course.equipes.map((e) => (e === deja ? { ...e, eleveIds: [...e.eleveIds, eleveId] } : e))
    : [...course.equipes, { id: `eq_${numero}`, numero, eleveIds: [eleveId], sorties: [], poincons: {} }].sort((a, b) => a.numero - b.numero);
  return { course: { ...course, equipes: suite }, equipes: nouvelles };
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
