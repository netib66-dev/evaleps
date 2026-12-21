// SEUL module qui accède au stockage des données.
// Cette version stocke tout dans le navigateur (localStorage) pour fonctionner sans serveur.
// Pour passer sur Base44, Supabase, Firebase ou une API : réécrire les fonctions de la section
// « Adaptateur de stockage » (charger, sauvegarder) ou, mieux, les fonctions publiques une à une.
// Voir docs/migration.md. Les écrans et les calculs n'ont pas à changer.

import { autorise } from './droits.js';
import { genererDonneesDemo, referentielNatation } from './donneesFictives.js';
import { remplacerIds } from './sauvegarde.js';

export const ENTITES = [
  'Utilisateur', 'Etablissement', 'Classe', 'Eleve', 'Groupe', 'Seance', 'Presence',
  'Activite', 'Competence', 'Critere', 'Evaluation', 'Observation', 'Resultat', 'Journal',
];

// ---------------------------------------------------------------- Adaptateur de stockage
const CLE_DONNEES = 'evaleps:donnees:v1';
const CLE_SESSION = 'evaleps:session:v1';
const CLE_NATATION = 'evaleps:migration:natation:v1';
const CLE_AVANT_RESTAURATION = 'evaleps:donnees:avant-restauration:v1';
const memoire = new Map();
const stockage = typeof localStorage !== 'undefined'
  ? localStorage
  : { getItem: (k) => memoire.get(k) ?? null, setItem: (k, v) => memoire.set(k, v), removeItem: (k) => memoire.delete(k) };

function charger() {
  try {
    const brut = stockage.getItem(CLE_DONNEES);
    if (brut) return JSON.parse(brut);
  } catch { /* données illisibles : on repart du jeu de démonstration */ }
  return null;
}

function sauvegarder() {
  stockage.setItem(CLE_DONNEES, JSON.stringify(base));
}

// ---------------------------------------------------------------- État interne
let base = null;
const abonnes = new Set();

function indexer(donnees) {
  const b = {};
  for (const e of ENTITES) b[e] = Object.fromEntries((donnees[e] || []).map((x) => [x.id, x]));
  return b;
}

function assurerBase() {
  if (!base) {
    base = charger();
    if (!base) { base = indexer(genererDonneesDemo(new Date())); sauvegarder(); }
    for (const e of ENTITES) base[e] = base[e] || {};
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
  }
  return base;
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
    if (ev.key === CLE_DONNEES) { base = null; notifier('*'); }
    if (ev.key === CLE_SESSION) notifier('*');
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
  const id = stockage.getItem(CLE_SESSION);
  return id ? copier(trouver('Utilisateur', id)) : null;
}

/**
 * Connexion de démonstration par e-mail (sans mot de passe).
 * Un compte inconnu est créé avec le rôle enseignant.
 */
export function connexion(email, nom = '') {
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
  stockage.setItem(CLE_SESSION, u.id);
  notifier('*');
  return copier(u);
}

export function deconnexion() {
  stockage.removeItem(CLE_SESSION);
  notifier('*');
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
  if (entite === 'Eleve') return `${x.nom} ${x.prenom}`;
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

/** Remplace toutes les données par le jeu de démonstration (administrateur seulement). */
export async function reinitialiserDemo() {
  const u = utilisateurCourant();
  if (u && u.role !== 'admin') throw new AccesRefuse('Réservé à l’administrateur');
  base = indexer(genererDonneesDemo(new Date()));
  sauvegarder();
  if (u && !base.Utilisateur[u.id]) stockage.removeItem(CLE_SESSION);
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

  try { stockage.setItem(CLE_AVANT_RESTAURATION, JSON.stringify({ le: new Date().toISOString(), base: b })); } catch { /* trop gros : pas d'annulation possible */ }
  base = nb;
  ajouterJournal(u, 'restauration', 'Utilisateur', u.id, `${bilan.ajoutes} ajoutés, ${bilan.remplaces} remplacés, ${bilan.ignores} ignorés`);
  sauvegarder();
  notifier('*');
  return bilan;
}

/** Date de la copie gardée avant la dernière restauration (ou null). */
export function restaurationAnnulable() {
  try { return JSON.parse(stockage.getItem(CLE_AVANT_RESTAURATION))?.le || null; } catch { return null; }
}

/** Revient à l'état d'avant la dernière restauration. */
export async function annulerRestauration() {
  const u = exigerUtilisateur();
  if (u.role === 'consultation') throw new AccesRefuse();
  const copie = JSON.parse(stockage.getItem(CLE_AVANT_RESTAURATION) || 'null');
  if (!copie?.base) throw new Error('Aucune restauration à annuler.');
  base = copie.base;
  for (const e of ENTITES) base[e] = base[e] || {};
  stockage.removeItem(CLE_AVANT_RESTAURATION);
  if (!base.Utilisateur[u.id]) stockage.removeItem(CLE_SESSION);
  sauvegarder();
  notifier('*');
}
