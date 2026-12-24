// SEUL module qui accède au stockage des données.
// Cette version stocke tout dans le navigateur (localStorage) pour fonctionner sans serveur.
// Pour passer sur Base44, Supabase, Firebase ou une API : réécrire les fonctions de la section
// « Adaptateur de stockage » (charger, sauvegarder) ou, mieux, les fonctions publiques une à une.
// Voir docs/migration.md. Les écrans et les calculs n'ont pas à changer.

import { autorise } from './droits.js';
import { genererDonneesDemo, referentielNatation, referentielDemiFond, referentielHandball, referentielOrientation, IDS_HANDBALL_V1 } from './donneesFictives.js';
import { figerReferentiel } from './bareme.js';
import { calculerResultats } from './resultats.js';
import { remplacerIds } from './sauvegarde.js';
import { empreinteCode, verifierCode, problemeCode, attenteApresErreurs } from './codeVerrou.js';

export const ENTITES = [
  'Utilisateur', 'Etablissement', 'Classe', 'Eleve', 'Groupe', 'Seance', 'Presence',
  'Activite', 'Competence', 'Critere', 'Evaluation', 'Observation', 'Resultat', 'Journal',
];

// ---------------------------------------------------------------- Adaptateur de stockage
// Deux jeux de données séparés sur un même navigateur : la démonstration (données fictives)
// et le mode établissement (vraies classes). Ils ne se mélangent jamais.
const CLE_MODE = 'evaleps:mode:v1';
const CLES = {
  demo: { donnees: 'evaleps:donnees:v1', session: 'evaleps:session:v1', avantRestauration: 'evaleps:donnees:avant-restauration:v1', outils: 'evaleps:outils:v1' },
  etablissement: { donnees: 'evaleps:etab:donnees:v1', session: 'evaleps:etab:session:v1', avantRestauration: 'evaleps:etab:avant-restauration:v1', codes: 'evaleps:etab:codes:v1', essais: 'evaleps:etab:essais:v1', handball: 'evaleps:etab:migration:handball:v9', outils: 'evaleps:etab:outils:v1', orientation: 'evaleps:etab:migration:orientation:v1', orientationGrille: 'evaleps:etab:migration:orientation:v2' },
};
const CLE_NATATION = 'evaleps:migration:natation:v1';
const CLE_DEMI_FOND = 'evaleps:migration:demifond:v3';
const CLE_NATATION_AU_CHOIX = 'evaleps:migration:natation-au-choix:v1';
const CLE_HANDBALL = 'evaleps:migration:handball:v9';
const CLE_ORIENTATION = 'evaleps:migration:orientation:v1';
const CLE_ORIENTATION_GRILLE = 'evaleps:migration:orientation:v2';
const CLE_DEMO_EVALUATIONS = 'evaleps:migration:demo-evaluations:v1';
/** Handball : remet le référentiel à jour (v2 : une seule catégorie de tir ; v3 : tir cadré +1, but +2, non cadré −1 ; v4 : efficacité individuelle en ratio ; v5 : efficacité individuelle 6 pts, collective 4 pts ; v6 : gardien noté sur buts encaissés ÷ tirs adverses ; v7 : aussi en efficacité individuelle ; v8 : tirs adverses non cadrés exclus ; v9 : gardien tout le match / joueur de champ). */
function remplacerHandballV1(base, prof, avecEvaluation) {
  if (!base.Activite.act_hb) return false;
  for (const id of IDS_HANDBALL_V1) { delete base.Competence[id]; delete base.Critere[id]; }
  const r = referentielHandball(prof, new Date().toISOString());
  for (const e of ['Competence', 'Critere']) for (const x of r[e]) base[e][x.id] = { ...x, enseignantId: base.Activite.act_hb.enseignantId };
  base.Activite.act_hb = { ...base.Activite.act_hb, description: r.Activite[0].description };
  // Copie figée de l'évaluation de démonstration : refaite avec le nouveau référentiel.
  const ev = base.Evaluation.ev_hb;
  if (avecEvaluation && ev) base.Evaluation.ev_hb = { ...ev, copieCriteres: r.Evaluation[0].copieCriteres };
  return true;
}
const memoire = new Map();
const stockage = typeof localStorage !== 'undefined'
  ? localStorage
  : { getItem: (k) => memoire.get(k) ?? null, setItem: (k, v) => memoire.set(k, v), removeItem: (k) => memoire.delete(k) };
// En mode établissement, la session ne dure que le temps de l'onglet : rouvrir l'application redemande le code.
const memoireSession = new Map();
const stockageSession = typeof sessionStorage !== 'undefined'
  ? sessionStorage
  : { getItem: (k) => memoireSession.get(k) ?? null, setItem: (k, v) => memoireSession.set(k, v), removeItem: (k) => memoireSession.delete(k) };

/** 'demo', 'etablissement', ou null au tout premier lancement (aucune donnée sur ce navigateur). */
export function modeDonnees() {
  const m = stockage.getItem(CLE_MODE);
  if (m === 'demo' || m === 'etablissement') return m;
  return stockage.getItem(CLES.demo.donnees) ? 'demo' : null;
}
const modeActif = () => (modeDonnees() === 'etablissement' ? 'etablissement' : 'demo');
const cles = () => CLES[modeActif()];
const session = () => (modeActif() === 'etablissement' ? stockageSession : stockage);

/** Passe d'un jeu de données à l'autre (rien n'est effacé). La session en cours est fermée. */
export function choisirMode(mode) {
  if (!CLES[mode]) throw new Error('Mode inconnu');
  session().removeItem(cles().session);
  stockage.setItem(CLE_MODE, mode);
  base = null;
  notifier('*');
}

/** Efface toutes les données du mode établissement de ce navigateur (code oublié, appareil rendu). */
export function effacerDonneesEtablissement() {
  for (const k of Object.values(CLES.etablissement)) { stockage.removeItem(k); stockageSession.removeItem(k); }
  if (modeActif() === 'etablissement') base = null;
  notifier('*');
}

function charger() {
  try {
    const brut = stockage.getItem(cles().donnees);
    if (brut) return JSON.parse(brut);
  } catch { /* données illisibles : on repart du jeu de démonstration */ }
  return null;
}

function sauvegarder() {
  stockage.setItem(cles().donnees, JSON.stringify(base));
}

// ---------------------------------------------------------------- État interne
let base = null;
const abonnes = new Set();

function indexer(donnees) {
  const b = {};
  for (const e of ENTITES) b[e] = Object.fromEntries((donnees[e] || []).map((x) => [x.id, x]));
  return b;
}

/**
 * Le Journal garde la trace d'une suppression ou d'un export, jamais le nom de l'élève : il survivrait à la suppression de l'année.
 * Retire les noms inscrits par les anciennes versions. Renvoie vrai si quelque chose a changé.
 */
function retirerNomsDuJournal(b) {
  let change = false;
  for (const x of Object.values(b.Journal || {})) if (x.entite === 'Eleve' && x.details) { x.details = ''; change = true; }
  return change;
}

/** À l'ouverture : nettoie le Journal des données et celui de la copie gardée avant une restauration. */
function nettoyerJournaux() {
  try {
    if (retirerNomsDuJournal(base)) sauvegarder();
    const copie = JSON.parse(stockage.getItem(cles().avantRestauration) || 'null');
    if (copie?.base && retirerNomsDuJournal(copie.base)) stockage.setItem(cles().avantRestauration, JSON.stringify(copie));
  } catch { /* stockage refusé ou copie illisible : nouvel essai à la prochaine ouverture */ }
}

function assurerBase() {
  if (!base) {
    base = charger();
    const etablissement = modeActif() === 'etablissement';
    // Mode établissement : on part d'une base vide (aucune donnée fictive).
    if (!base) { base = etablissement ? indexer({}) : indexer(genererDonneesDemo(new Date())); sauvegarder(); }
    for (const e of ENTITES) base[e] = base[e] || {};
    nettoyerJournaux();
    if (etablissement) {
      // Référentiel Handball ajouté après coup : proposé une fois au responsable de l'appareil (activité modèle, sans évaluation).
      if (!stockage.getItem(CLES.etablissement.handball)) {
        const responsable = Object.values(base.Utilisateur).find((x) => x.adminAppareil) || Object.values(base.Utilisateur)[0];
        if (base.Activite.act_hb && remplacerHandballV1(base, responsable?.id, false)) sauvegarder();
        else if (responsable && !base.Activite.act_hb) {
          const r = referentielHandball(responsable.id, new Date().toISOString());
          for (const e of ['Activite', 'Competence', 'Critere']) for (const x of r[e]) base[e][x.id] = x;
          sauvegarder();
        }
        if (responsable) stockage.setItem(CLES.etablissement.handball, '1');
      }
      // Référentiel Course d'orientation ajouté après coup, une seule fois : supprimé ensuite, il ne revient pas.
      if (!stockage.getItem(CLES.etablissement.orientation)) {
        const responsable = Object.values(base.Utilisateur).find((x) => x.adminAppareil) || Object.values(base.Utilisateur)[0];
        if (responsable) {
          if (!base.Activite.act_co) {
            const r = referentielOrientation(responsable.id, new Date().toISOString());
            for (const e of ['Activite', 'Competence', 'Critere']) for (const x of r[e]) base[e][x.id] = x;
            sauvegarder();
          }
          stockage.setItem(CLES.etablissement.orientation, '1');
        }
      }
      if (!stockage.getItem(CLES.etablissement.orientationGrille) && Object.keys(base.Utilisateur).length) {
        if (mettreAJourOrientation(base)) sauvegarder();
        stockage.setItem(CLES.etablissement.orientationGrille, '1');
      }
      return base; // les autres migrations ne concernent que les données de démonstration
    }
    // Ancien nom du compte administrateur de démonstration : on le met à jour.
    const admin = base.Utilisateur.u_admin;
    if (admin && admin.nom === 'Claire Martin') { admin.nom = 'Thibaut'; sauvegarder(); }
    // Ancien nom de la classe de démonstration de 3e : on le met à jour.
    const classe3e = base.Classe?.cl_3a;
    if (classe3e && classe3e.nom === '3e A') { classe3e.nom = '3e B'; sauvegarder(); }
    // Référentiel Natation « Nager long » ajouté après coup aux données de démonstration.
    // Une seule fois par navigateur : si l'enseignant le supprime ensuite, il ne revient pas.
    if (!stockage.getItem(CLE_NATATION)) {
      if (base.Utilisateur.u_prof && base.Classe.cl_4b && !base.Activite.act_nat) {
        const natation = referentielNatation('u_prof', new Date().toISOString());
        for (const [e, liste] of Object.entries(natation)) for (const x of liste) base[e][x.id] = x;
        sauvegarder();
      }
      stockage.setItem(CLE_NATATION, '1');
    }
    // Référentiel Handball (fiche d'observation) et son évaluation de démonstration, une seule fois par navigateur.
    if (!stockage.getItem(CLE_HANDBALL)) {
      if (base.Activite.act_hb) { if (remplacerHandballV1(base, 'u_prof', true)) sauvegarder(); } else if (base.Utilisateur.u_prof && base.Classe.cl_3a && !base.Activite.act_hb) {
        const hb = referentielHandball('u_prof', new Date().toISOString());
        for (const [e, liste] of Object.entries(hb)) for (const x of liste) base[e][x.id] = x;
        sauvegarder();
      }
      stockage.setItem(CLE_HANDBALL, '1');
    }
    // Référentiel Course d'orientation et son évaluation de démonstration, une seule fois par navigateur.
    if (!stockage.getItem(CLE_ORIENTATION)) {
      if (base.Utilisateur.u_prof && base.Classe.cl_4b && !base.Activite.act_co) {
        for (const [e, liste] of Object.entries(referentielOrientation('u_prof', new Date().toISOString()))) for (const x of liste) base[e][x.id] = x;
        sauvegarder();
      }
      stockage.setItem(CLE_ORIENTATION, '1');
    }
    if (!stockage.getItem(CLE_ORIENTATION_GRILLE)) {
      if (mettreAJourOrientation(base)) sauvegarder();
      stockage.setItem(CLE_ORIENTATION_GRILLE, '1');
    }
    // Nouveau référentiel Demi-fond (fiche « course de durée ») : appliqué à toutes les évaluations de demi-fond.
    if (!stockage.getItem(CLE_DEMI_FOND)) {
      if (base.Activite.act_df && !base.Critere.cr_df_projet_v) migrerDemiFond(base);
      stockage.setItem(CLE_DEMI_FOND, '1');
      sauvegarder();
    }
    // Démonstration allégée : seules restent « Demi-fond – évaluation finale », Natation et Handball.
    // Les évaluations d'origine « Demi-fond – diagnostique » et « Demi-fond » (3e B) sont retirées, avec leurs saisies.
    if (!stockage.getItem(CLE_DEMO_EVALUATIONS)) {
      const retirees = new Set(['ev_diag', 'ev_3a'].filter((id) => base.Evaluation[id]));
      if (retirees.size) {
        for (const id of retirees) delete base.Evaluation[id];
        for (const e of ['Observation', 'Resultat']) for (const [id, x] of Object.entries(base[e])) if (retirees.has(x.evaluationId)) delete base[e][id];
        for (const s of Object.values(base.Seance)) if (retirees.has(s.evaluationId)) s.evaluationId = '';
        sauvegarder();
      }
      stockage.setItem(CLE_DEMO_EVALUATIONS, '1');
    }
    // Natation : la performance est un contrat au choix (6, 9 ou 12 min), un seul critère à remplir.
    if (!stockage.getItem(CLE_NATATION_AU_CHOIX)) {
      const perf = base.Competence.cp_nat_perf;
      if (perf && !perf.auChoix) {
        perf.auChoix = true;
        for (const ev of Object.values(base.Evaluation)) {
          const c = ev.activiteId === 'act_nat' && ev.copieCriteres?.competences?.find((x) => x.id === 'cp_nat_perf');
          if (c) { c.auChoix = true; recalculerDansBase(base, ev); }
        }
      }
      stockage.setItem(CLE_NATATION_AU_CHOIX, '1');
      sauvegarder();
    }
  }
  return base;
}

/**
 * Course d'orientation : la première proposition de barème (balises 8, carte 6, sécurité 4, coopération 2) est remplacée par la
 * grille de l'enseignant (technique 6, stratégie 6, efficience 5, sécurité 3). Si l'activité a été modifiée entre-temps, elle est
 * gardée et la nouvelle grille est ajoutée à côté. Les évaluations existantes gardent leur barème, sauf celle de démonstration,
 * encore en brouillon et sans saisie. Renvoie vrai si quelque chose a changé.
 */
export function mettreAJourOrientation(b) {
  const a = b.Activite.act_co;
  const V1 = { Competence: ['cp_co_balises', 'cp_co_carte', 'cp_co_roles', 'cp_co_securite'], Critere: ['cr_co_balises', 'cr_co_carte', 'cr_co_consignes', 'cr_co_equipe', 'cr_co_itineraire', 'cr_co_retard'] };
  const competences = Object.values(b.Competence).filter((c) => c.activiteId === 'act_co');
  if (!a || competences.some((c) => c.efficience)) return false; // supprimée, ou déjà à jour
  const criteres = Object.values(b.Critere).filter((k) => competences.some((c) => c.id === k.competenceId));
  const intacte = [[competences, V1.Competence], [criteres, V1.Critere]].every(([l, ids]) => l.map((x) => x.id).sort().join() === ids.join() && l.every((x) => !x.modifieLe));
  const r = referentielOrientation(a.enseignantId, new Date().toISOString(), undefined, intacte ? 'act_co' : 'act_co_score');
  if (intacte) {
    for (const x of competences) delete b.Competence[x.id];
    for (const x of criteres) delete b.Critere[x.id];
    if (!a.modifieLe) a.description = r.Activite[0].description;
  } else b.Activite.act_co_score = r.Activite[0];
  for (const e of ['Competence', 'Critere']) for (const x of r[e]) b[e][x.id] = x;
  const ev = b.Evaluation.ev_co;
  if (intacte && ev?.statut === 'brouillon' && !ev.copieCriteres?.modifiee && !Object.values(b.Observation).some((o) => o.evaluationId === 'ev_co')) ev.copieCriteres = r.Evaluation[0].copieCriteres;
  return true;
}

/**
 * Remplace l'ancien référentiel Demi-fond (temps au 1000 m…, ou projet noté par niveaux) par celui de la fiche
 * « course de durée » avec vitesse projetée,
 * met à jour la copie figée de toutes les évaluations de demi-fond, dans toutes les classes.
 * Les saisies de démonstration des évaluations fictives sont remplacées ; les autres saisies sur les anciens
 * critères sont conservées mais n'entrent plus dans le calcul. Les notes verrouillées ne bougent pas.
 */
function migrerDemiFond(b) {
  const ancienne = b.Activite.act_df;
  const proprietaire = ancienne.enseignantId || 'u_prof';
  const neuf = referentielDemiFond(proprietaire, new Date().toISOString());
  const anciennesCompetences = Object.values(b.Competence).filter((c) => c.activiteId === 'act_df').map((c) => c.id);
  for (const c of Object.values(b.Critere)) if (anciennesCompetences.includes(c.competenceId)) delete b.Critere[c.id];
  for (const id of anciennesCompetences) delete b.Competence[id];
  b.Activite.act_df = { ...ancienne, nom: neuf.Activite[0].nom, description: neuf.Activite[0].description };
  for (const c of neuf.Competence) b.Competence[c.id] = c;
  for (const c of neuf.Critere) b.Critere[c.id] = c;
  const copie = figerReferentiel(b.Activite.act_df, neuf.Competence, neuf.Critere);
  const demo = genererDonneesDemo(new Date());
  const nouveauxCriteres = new Set(neuf.Critere.map((c) => c.id));
  for (const ev of Object.values(b.Evaluation)) {
    if (ev.activiteId !== 'act_df') continue;
    ev.copieCriteres = copie;
    const evDemo = demo.Evaluation.find((x) => x.id === ev.id && x.activiteId === 'act_df');
    if (evDemo) {
      for (const o of Object.values(b.Observation)) if (o.evaluationId === ev.id && !nouveauxCriteres.has(o.critereId)) delete b.Observation[o.id];
      for (const o of demo.Observation) if (o.evaluationId === ev.id && b.Eleve[o.eleveId]) b.Observation[o.id] = o;
    }
    recalculerDansBase(b, ev, evDemo ? demo.Resultat : []);
  }
}

/** Recalcule les résultats non verrouillés d'une évaluation, directement dans la base (migrations). */
function recalculerDansBase(b, ev, resultatsACreer = []) {
  const eleves = Object.values(b.Eleve).filter((e) => e.classeId === ev.classeId);
  const observations = Object.values(b.Observation).filter((o) => o.evaluationId === ev.id && !o.douteuse);
  for (const r of calculerResultats(ev, eleves, observations)) {
    const existant = Object.values(b.Resultat).find((x) => x.evaluationId === ev.id && x.eleveId === r.eleveId);
    if (existant?.verrouille) continue;
    if (existant) Object.assign(existant, r);
    else if (resultatsACreer.some((x) => x.evaluationId === ev.id && x.eleveId === r.eleveId)) {
      b.Resultat[`rs_${ev.id}_${r.eleveId}`] = { id: `rs_${ev.id}_${r.eleveId}`, ...r, commentaire: '', verrouille: false, enseignantId: ev.enseignantId, dateCreation: new Date().toISOString() };
    }
  }
}

const trouver = (entite, id) => (id ? assurerBase()[entite]?.[id] ?? null : null);
const copier = (x) => (x === null || x === undefined ? x : JSON.parse(JSON.stringify(x)));
const nouvelId = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`);

function notifier(entite) {
  for (const f of abonnes) {
    try { f(entite); } catch { /* un abonné défaillant ne bloque pas les autres */ }
  }
}

if (typeof window !== 'undefined') {
  // Synchronise plusieurs onglets ouverts.
  window.addEventListener('storage', (ev) => {
    if (ev.key === cles().donnees || ev.key === CLE_MODE) { base = null; notifier('*'); }
    if (ev.key === cles().session) notifier('*');
  });
}

export class AccesRefuse extends Error {
  constructor(message = 'Accès refusé') { super(message); this.name = 'AccesRefuse'; }
}

function verifierEntite(entite) {
  if (!ENTITES.includes(entite)) throw new Error(`Entité inconnue : ${entite}`);
}

function exigerUtilisateur() {
  const u = utilisateurCourant();
  if (!u) throw new AccesRefuse('Connexion requise');
  return u;
}

function correspond(enregistrement, filtre) {
  return Object.entries(filtre || {}).every(([cle, valeur]) => {
    if (valeur === undefined) return true;
    if (Array.isArray(valeur)) return valeur.includes(enregistrement[cle]);
    return enregistrement[cle] === valeur;
  });
}

// ---------------------------------------------------------------- Session
export function utilisateurCourant() {
  const id = session().getItem(cles().session);
  return id ? copier(trouver('Utilisateur', id)) : null;
}

/**
 * Connexion de démonstration par e-mail (sans mot de passe).
 * Un compte inconnu est créé avec le rôle enseignant.
 */
export function connexion(email, nom = '') {
  if (modeActif() === 'etablissement') throw new AccesRefuse('Mode établissement : choisissez votre compte et tapez votre code.');
  const b = assurerBase();
  const e = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new Error('Adresse e-mail invalide');
  let u = Object.values(b.Utilisateur).find((x) => x.email.toLowerCase() === e);
  if (!u) {
    u = { id: nouvelId(), email: e, nom: nom.trim() || e.split('@')[0], role: 'enseignant', dateCreation: new Date().toISOString() };
    u.enseignantId = u.id;
    b.Utilisateur[u.id] = u;
    sauvegarder();
  }
  if (partagerClassesDemo(b, u)) sauvegarder();
  session().setItem(cles().session, u.id);
  notifier('*');
  return copier(u);
}

/**
 * Démonstration : les classes fictives (4e B, 3e B et leurs évaluations demi-fond, natation, handball) sont
 * partagées avec tous les enseignants, y compris les comptes créés ensuite, pour que chacun puisse tout essayer.
 * Nadia Benali garde un accès en lecture (exemple de partage en lecture) ; les autres comptes ont la modification.
 */
const CLASSES_DEMO = ['cl_4b', 'cl_3a'];
function partagerClassesDemo(b, u) {
  if (u.role !== 'enseignant') return false;
  let change = false;
  for (const id of CLASSES_DEMO) {
    const c = b.Classe?.[id];
    if (!c || c.enseignantId === u.id) continue;
    const lect = c.partageLectureIds || [], modif = c.partageModificationIds || [];
    if (lect.includes(u.id) || modif.includes(u.id)) continue;
    if (u.id === 'u_collegue') c.partageLectureIds = [...lect, u.id];
    else c.partageModificationIds = [...modif, u.id];
    change = true;
  }
  return change;
}

export function deconnexion() {
  session().removeItem(cles().session);
  notifier('*');
}

// ---------------------------------------------------------------- Mode établissement
/** Comptes enregistrés sur cet appareil (mode établissement) : nom et rôle, pour l'écran de verrouillage. */
export function comptesAppareil() {
  return Object.values(assurerBase().Utilisateur).map((u) => ({ id: u.id, nom: u.nom, email: u.email, role: u.role, adminAppareil: !!u.adminAppareil }));
}

const lireJson = (k, defaut) => { try { return JSON.parse(stockage.getItem(k)) ?? defaut; } catch { return defaut; } };
const codes = () => lireJson(CLES.etablissement.codes, {});
function exigerEtablissement() {
  if (modeActif() !== 'etablissement') throw new Error('Réservé au mode établissement');
}

/** Le responsable de l'appareil (premier compte) ou un administrateur : autorise les comptes, redonne les codes. */
export const peutGererAppareil = (u) => !!u && (u.role === 'admin' || !!u.adminAppareil);

/** Ce compte a-t-il un code sur cet appareil ? */
export function aUnCode(utilisateurId) {
  return !!codes()[utilisateurId];
}

async function enregistrerCode(utilisateurId, code) {
  const p = problemeCode(code);
  if (p) throw new Error(p);
  const c = codes();
  c[utilisateurId] = await empreinteCode(code);
  stockage.setItem(CLES.etablissement.codes, JSON.stringify(c));
}

/** Vérifie le code d'un compte, avec une attente imposée après 5 erreurs (tous comptes confondus). */
async function controlerCode(utilisateurId, code) {
  const essais = lireJson(CLES.etablissement.essais, { n: 0, dernier: 0 });
  const attente = attenteApresErreurs(essais.n) - (Date.now() - essais.dernier);
  if (attente > 0) throw new AccesRefuse(`Trop d’erreurs. Réessayez dans ${Math.ceil(attente / 1000)} s.`);
  if (await verifierCode(code, codes()[utilisateurId])) {
    stockage.removeItem(CLES.etablissement.essais);
    return true;
  }
  stockage.setItem(CLES.etablissement.essais, JSON.stringify({ n: essais.n + 1, dernier: Date.now() }));
  throw new AccesRefuse('Code incorrect.');
}

/**
 * Crée un compte en mode établissement, avec son code de verrouillage.
 * Le premier compte de l'appareil est un enseignant « responsable de l'appareil » (il autorise les comptes
 * suivants et peut leur redonner un code) ; il reçoit les activités modèles (Demi-fond, Natation, Handball, Course d'orientation), sans
 * aucune classe ni élève. Les comptes suivants demandent le code d'un responsable de l'appareil.
 */
export async function creerCompteEtablissement({ nom, email, code, adminId, codeAdmin }) {
  exigerEtablissement();
  const b = assurerBase();
  const e = String(email || '').trim().toLowerCase();
  if (!String(nom || '').trim()) throw new Error('Indiquez votre nom.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new Error('Adresse e-mail invalide.');
  if (Object.values(b.Utilisateur).some((x) => String(x.email).toLowerCase() === e)) throw new Error('Un compte existe déjà avec cette adresse sur cet appareil.');
  const p = problemeCode(code);
  if (p) throw new Error(p);
  const premier = Object.keys(b.Utilisateur).length === 0;
  if (!premier) {
    if (!peutGererAppareil(b.Utilisateur[adminId])) throw new AccesRefuse('Choisissez le responsable de cet appareil.');
    await controlerCode(adminId, codeAdmin);
  }
  const maintenant = new Date().toISOString();
  const id = nouvelId();
  const u = { id, email: e, nom: String(nom).trim(), role: 'enseignant', adminAppareil: premier, dateCreation: maintenant, enseignantId: id };
  b.Utilisateur[id] = u;
  if (premier) {
    for (const r of [referentielDemiFond(id, maintenant), referentielNatation(id, maintenant), referentielHandball(id, maintenant), referentielOrientation(id, maintenant)]) {
      for (const entite of ['Activite', 'Competence', 'Critere']) for (const x of r[entite]) b[entite][x.id] = x;
    }
    stockage.setItem(CLES.etablissement.orientation, '1');
    stockage.setItem(CLES.etablissement.orientationGrille, '1');
  }
  await enregistrerCode(id, code);
  ajouterJournal(u, 'creation_compte', 'Utilisateur', id, premier ? 'Premier compte de l’appareil (responsable de l’appareil)' : `Ajouté avec le code de ${b.Utilisateur[adminId].nom}`);
  sauvegarder();
  session().setItem(cles().session, id);
  notifier('*');
  return copier(u);
}

/** Déverrouille l'application avec le code du compte choisi (mode établissement). */
export async function deverrouiller(utilisateurId, code) {
  exigerEtablissement();
  if (!assurerBase().Utilisateur[utilisateurId]) throw new Error('Compte introuvable.');
  if (!aUnCode(utilisateurId)) throw new AccesRefuse('Ce compte n’a pas encore de code sur cet appareil : le responsable de l’appareil doit lui en donner un.');
  await controlerCode(utilisateurId, code);
  session().setItem(cles().session, utilisateurId);
  notifier('*');
}

/** Change le code de l'utilisateur connecté (ancien code demandé), ou, pour un administrateur, celui d'un autre compte. */
export async function changerCode(utilisateurId, nouveau, ancien) {
  exigerEtablissement();
  const u = exigerUtilisateur();
  if (utilisateurId === u.id) await controlerCode(u.id, ancien);
  else if (!peutGererAppareil(u)) throw new AccesRefuse('Réservé au responsable de l’appareil');
  await enregistrerCode(utilisateurId, nouveau);
  ajouterJournal(u, 'changement_code', 'Utilisateur', utilisateurId, utilisateurId === u.id ? '' : 'Code donné par l’administrateur');
  sauvegarder();
  notifier('Journal');
}

/** Comptes de démonstration proposés sur l'écran de connexion. */
export function comptesDemo() {
  return Object.values(assurerBase().Utilisateur).map((u) => ({ email: u.email, nom: u.nom, role: u.role }));
}

// ---------------------------------------------------------------- Lecture
export async function lister(entite, filtre = {}) {
  verifierEntite(entite);
  const u = exigerUtilisateur();
  return Object.values(assurerBase()[entite])
    .filter((x) => correspond(x, filtre) && autorise(u, 'lire', entite, x, trouver))
    .sort((a, b) => String(a.dateCreation || '').localeCompare(String(b.dateCreation || '')))
    .map(copier);
}

export async function lire(entite, id) {
  verifierEntite(entite);
  const u = exigerUtilisateur();
  const x = trouver(entite, id);
  if (!x || !autorise(u, 'lire', entite, x, trouver)) return null;
  return copier(x);
}

// ---------------------------------------------------------------- Écriture
function preparerCreation(entite, donnees, u) {
  const maintenant = new Date().toISOString();
  const x = { ...copier(donnees), id: donnees.id || nouvelId(), dateCreation: maintenant };
  if (!x.enseignantId) x.enseignantId = u.id;
  if (entite === 'Eleve' && !x.idInterne) x.idInterne = `E${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1000)}`;
  return x;
}

export async function creer(entite, donnees) {
  return (await creerPlusieurs(entite, [donnees]))[0];
}

export async function creerPlusieurs(entite, liste) {
  verifierEntite(entite);
  const u = exigerUtilisateur();
  const b = assurerBase();
  const crees = liste.map((d) => preparerCreation(entite, d, u));
  for (const x of crees) {
    if (b[entite][x.id]) throw new Error(`Identifiant déjà utilisé : ${x.id}`);
    if (!autorise(u, 'creer', entite, x, trouver)) throw new AccesRefuse(`Création refusée (${entite})`);
  }
  for (const x of crees) b[entite][x.id] = x;
  sauvegarder();
  notifier(entite);
  return crees.map(copier);
}

export async function modifier(entite, id, modifications) {
  verifierEntite(entite);
  const u = exigerUtilisateur();
  const b = assurerBase();
  const avant = b[entite][id];
  if (!avant) throw new Error('Enregistrement introuvable');
  const apres = { ...avant, ...copier(modifications), id, dateCreation: avant.dateCreation, modifieLe: new Date().toISOString() };
  if (!autorise(u, 'modifier', entite, apres, trouver, avant)) throw new AccesRefuse(`Modification refusée (${entite})`);
  b[entite][id] = apres;
  sauvegarder();
  notifier(entite);
  return copier(apres);
}

export async function supprimer(entite, id) {
  verifierEntite(entite);
  const u = exigerUtilisateur();
  const b = assurerBase();
  const x = b[entite][id];
  if (!x) return false;
  if (!autorise(u, 'supprimer', entite, x, trouver, x)) throw new AccesRefuse(`Suppression refusée (${entite})`);
  delete b[entite][id];
  if (entite !== 'Journal') ajouterJournal(u, 'suppression', entite, id, libelleCourt(entite, x));
  sauvegarder();
  notifier(entite);
  return true;
}

/**
 * Crée ou met à jour l'enregistrement qui a les mêmes valeurs pour les champs de « cle ».
 * Sert aux Observation (une par élève, critère et essai) et aux Resultat (un par élève).
 */
export async function enregistrerParCle(entite, cle, donnees) {
  const filtre = Object.fromEntries(cle.map((c) => [c, donnees[c]]));
  const existant = Object.values(assurerBase()[entite]).find((x) => correspond(x, filtre));
  if (existant) return modifier(entite, existant.id, donnees);
  return creer(entite, donnees);
}

function libelleCourt(entite, x) {
  if (entite === 'Eleve') return ''; // jamais de nom d'élève dans le Journal
  return x.nom || x.libelle || '';
}

function ajouterJournal(u, action, entite, entiteId, details = '') {
  const id = nouvelId();
  assurerBase().Journal[id] = { id, utilisateurId: u.id, action, entite, entiteId, details, date: new Date().toISOString(), dateCreation: new Date().toISOString(), enseignantId: u.id };
}

/** Inscrit une action au Journal (partages, modifications de notes verrouillées, réouvertures…). */
export async function journaliser(action, entite, entiteId, details = '') {
  const u = exigerUtilisateur();
  ajouterJournal(u, action, entite, entiteId, details);
  sauvegarder();
  notifier('Journal');
}

// ---------------------------------------------------------------- Divers
/** Appelle fn(entite) à chaque changement de données. Renvoie la fonction de désabonnement. */
export function abonner(fn) {
  abonnes.add(fn);
  return () => abonnes.delete(fn);
}

/**
 * État d'un outil de terrain (ex. course d'orientation), gardé sur l'appareil pour l'utilisateur connecté :
 * il survit à la fermeture de l'application, contrairement au sessionStorage des chronomètres.
 * Séparé entre démonstration et établissement. N'y mettre aucun nom d'élève, seulement des identifiants.
 */
export function lireOutil(nom) {
  const u = utilisateurCourant();
  return (u && lireJson(cles().outils, {})[u.id]?.[nom]) ?? null;
}

/** Lève une erreur si l'appareil refuse l'écriture (stockage plein) : à afficher, la saisie ne serait pas gardée. */
export function garderOutil(nom, valeur) {
  const u = exigerUtilisateur();
  const tout = lireJson(cles().outils, {});
  try {
    stockage.setItem(cles().outils, JSON.stringify({ ...tout, [u.id]: { ...tout[u.id], [nom]: valeur } }));
  } catch {
    throw new Error('Cet appareil n’a plus de place : la course n’est plus enregistrée. Gardez cette page ouverte et notez les résultats.');
  }
}

/**
 * Retire des courses d'orientation gardées sur l'appareil, pour tous les comptes, ce qui concerne des élèves ou des
 * évaluations supprimés : chronos, équipes, balises trouvées. Les parcours (balises, sans donnée d'élève) sont gardés.
 */
export function oublierCoursesSupprimees() {
  exigerUtilisateur();
  const tout = lireJson(cles().outils, null);
  if (!tout) return;
  const restants = (ids) => ids.filter((id) => trouver('Eleve', id));
  const nettoyer = (nom, etat) => {
    const evaluationId = nom.startsWith('orientation:') ? nom.slice('orientation:'.length) : null;
    if (evaluationId) return trouver('Evaluation', evaluationId) ? etat : undefined;
    if (nom !== 'orientation' || !etat) return etat;
    // Une équipe numérotée sans nom (aucun élève au départ) ne contient aucune donnée d'élève : elle reste.
    const equipes = (etat.course?.equipes || []).filter((e) => !e.eleveIds.length || restants(e.eleveIds).length).map((e) => ({ ...e, eleveIds: restants(e.eleveIds) }));
    return {
      ...etat,
      evaluationId: trouver('Evaluation', etat.evaluationId) ? etat.evaluationId : '',
      brouillon: (etat.brouillon || []).map(restants).filter((q) => q.length),
      course: equipes.length ? { ...etat.course, equipes } : null,
    };
  };
  const propre = Object.fromEntries(Object.entries(tout).map(([compte, etats]) => [compte, Object.fromEntries(Object.entries(etats || {}).map(([nom, etat]) => [nom, nettoyer(nom, etat)]))]));
  stockage.setItem(cles().outils, JSON.stringify(propre));
}

/** Remplace toutes les données par le jeu de démonstration (administrateur seulement). */
export async function reinitialiserDemo() {
  const u = utilisateurCourant();
  if (modeActif() === 'etablissement') throw new AccesRefuse('Impossible en mode établissement : vos données ne sont pas des données de démonstration.');
  if (u && u.role !== 'admin') throw new AccesRefuse('Réservé à l’administrateur');
  base = indexer(genererDonneesDemo(new Date()));
  stockage.removeItem(cles().outils);
  sauvegarder();
  if (u && !base.Utilisateur[u.id]) session().removeItem(cles().session);
  notifier('*');
}

/** Toutes les données visibles par l'utilisateur courant, entité par entité (export, sauvegarde). */
export async function exporterTout() {
  const resultat = {};
  for (const e of ENTITES) resultat[e] = await lister(e);
  return resultat;
}

// ---------------------------------------------------------------- Restauration d'une sauvegarde
// Les comptes sont reconnus par leur e-mail : si le compte existe déjà sur cet appareil (avec un autre
// identifiant), toutes les références sont réécrites vers lui. Chaque élément est soumis aux règles
// d'accès habituelles : une sauvegarde ne permet pas d'écrire ce que l'utilisateur ne pourrait pas écrire.
// Les éléments de la sauvegarde remplacent ceux qui ont le même identifiant ; le reste est conservé.

/** Restaure (fusionne) des données sauvegardées. Renvoie { ajoutes, remplaces, ignores }. */
export async function restaurer(donnees) {
  const u = exigerUtilisateur();
  if (u.role === 'consultation') throw new AccesRefuse('La restauration est réservée aux enseignants.');
  const b = assurerBase();
  const nb = JSON.parse(JSON.stringify(b));
  const chercher = (entite, id) => (id ? nb[entite]?.[id] ?? null : null);
  const bilan = { ajoutes: 0, remplaces: 0, ignores: 0 };

  // 1. Comptes : reconnus par e-mail, jamais modifiés ; un compte absent est ajouté (sans rôle administrateur).
  const table = new Map();
  for (const x of donnees.Utilisateur || []) {
    const email = String(x.email || '').toLowerCase();
    const existant = Object.values(nb.Utilisateur).find((y) => String(y.email || '').toLowerCase() === email);
    if (existant) { if (existant.id !== x.id) table.set(x.id, existant.id); continue; }
    if (nb.Utilisateur[x.id]) { bilan.ignores += 1; continue; }
    nb.Utilisateur[x.id] = { ...copier(x), role: u.role === 'admin' || x.role !== 'admin' ? x.role : 'enseignant' };
    bilan.ajoutes += 1;
  }
  const convertir = (x) => remplacerIds(copier(x), table);

  // 2. Établissements : données de référence, ajoutées si absentes.
  for (const x of donnees.Etablissement || []) {
    if (nb.Etablissement[x.id]) continue;
    nb.Etablissement[x.id] = convertir(x); bilan.ajoutes += 1;
  }

  // 3. Le reste, dans l'ordre des dépendances (classe avant élèves, évaluation avant observations…).
  for (const entite of ENTITES) {
    if (['Utilisateur', 'Etablissement', 'Journal'].includes(entite)) continue;
    for (const brut of donnees[entite] || []) {
      const x = convertir(brut);
      const avant = nb[entite][x.id];
      if (avant && JSON.stringify(avant) === JSON.stringify(x)) continue;
      const ok = avant ? autorise(u, 'modifier', entite, x, chercher, avant) : autorise(u, 'creer', entite, x, chercher);
      if (!ok) { bilan.ignores += 1; continue; }
      nb[entite][x.id] = x;
      bilan[avant ? 'remplaces' : 'ajoutes'] += 1;
    }
  }

  // 4. Journal : on ajoute les lignes absentes de l'utilisateur (ou toutes pour l'administrateur).
  for (const brut of donnees.Journal || []) {
    const x = convertir(brut);
    if (nb.Journal[x.id] || (u.role !== 'admin' && x.utilisateurId !== u.id)) continue;
    nb.Journal[x.id] = x;
  }
  retirerNomsDuJournal(nb); // sauvegarde faite avec une ancienne version

  try { stockage.setItem(cles().avantRestauration, JSON.stringify({ le: new Date().toISOString(), base: b })); } catch { /* trop gros : pas d'annulation possible */ }
  base = nb;
  ajouterJournal(u, 'restauration', 'Utilisateur', u.id, `${bilan.ajoutes} ajoutés, ${bilan.remplaces} remplacés, ${bilan.ignores} ignorés`);
  sauvegarder();
  notifier('*');
  return bilan;
}

/** Date de la copie gardée avant la dernière restauration (ou null). */
export function restaurationAnnulable() {
  try { return JSON.parse(stockage.getItem(cles().avantRestauration))?.le || null; } catch { return null; }
}

/** Efface la copie gardée avant la dernière restauration : elle contient encore les élèves supprimés depuis. */
export function oublierCopieAvantRestauration() {
  exigerUtilisateur();
  if (stockage.getItem(cles().avantRestauration) === null) return;
  stockage.removeItem(cles().avantRestauration);
  notifier('*');
}

/** Revient à l'état d'avant la dernière restauration. */
export async function annulerRestauration() {
  const u = exigerUtilisateur();
  if (u.role === 'consultation') throw new AccesRefuse();
  const copie = JSON.parse(stockage.getItem(cles().avantRestauration) || 'null');
  if (!copie?.base) throw new Error('Aucune restauration à annuler.');
  base = copie.base;
  for (const e of ENTITES) base[e] = base[e] || {};
  stockage.removeItem(cles().avantRestauration);
  if (!base.Utilisateur[u.id]) session().removeItem(cles().session);
  sauvegarder();
  notifier('*');
}
