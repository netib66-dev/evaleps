// SEUL module qui accède au stockage des données.
// Cette version stocke tout dans le navigateur (localStorage) pour fonctionner sans serveur.
// Pour passer sur Base44, Supabase, Firebase ou une API : réécrire les fonctions de la section
// « Adaptateur de stockage » (charger, sauvegarder) ou, mieux, les fonctions publiques une à une.
// Voir docs/migration.md. Les écrans et les calculs n'ont pas à changer.

import { autorise } from './droits.js';
import { genererDonneesDemo } from './donneesFictives.js';

export const ENTITES = [
  'Utilisateur', 'Etablissement', 'Classe', 'Eleve', 'Groupe', 'Seance', 'Presence',
  'Activite', 'Competence', 'Critere', 'Evaluation', 'Observation', 'Resultat', 'Journal',
];

// ---------------------------------------------------------------- Adaptateur de stockage
const CLE_DONNEES = 'evaleps:donnees:v1';
const CLE_SESSION = 'evaleps:session:v1';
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
