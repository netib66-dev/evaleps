// File d'attente locale des saisies (IndexedDB) : chaque saisie est d'abord écrite dans le
// navigateur avec un idClient, puis envoyée. En cas d'échec ou hors réseau, elle reste en file
// et repart automatiquement au retour du réseau. Indépendant de l'interface.

const NOM_BASE = 'evaleps-file';
const MAGASIN = 'operations';
let bdd = null;
let memoire = null; // repli si IndexedDB est indisponible (navigation privée stricte, tests)
let envoyeur = null;
let enCours = false;
let horsLigneForce = false;
const etat = { enAttente: 0, erreur: null, derniereSynchro: null };
const abonnes = new Set();

function notifier() { for (const f of abonnes) f({ ...etat }); }

function ouvrir() {
  if (bdd) return Promise.resolve(bdd);
  if (typeof indexedDB === 'undefined') { memoire = memoire || new Map(); return Promise.resolve(null); }
  return new Promise((resoudre) => {
    const req = indexedDB.open(NOM_BASE, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(MAGASIN, { keyPath: 'idClient' });
    req.onsuccess = () => { bdd = req.result; resoudre(bdd); };
    req.onerror = () => { memoire = memoire || new Map(); resoudre(null); };
  });
}

function transaction(mode, action) {
  return ouvrir().then((db) => {
    if (!db) return action(null);
    return new Promise((resoudre, rejeter) => {
      const tx = db.transaction(MAGASIN, mode);
      const magasin = tx.objectStore(MAGASIN);
      let resultat;
      Promise.resolve(action(magasin)).then((r) => { resultat = r; });
      tx.oncomplete = () => resoudre(resultat);
      tx.onerror = () => rejeter(tx.error);
    });
  });
}

const requete = (req) => new Promise((ok, ko) => { req.onsuccess = () => ok(req.result); req.onerror = () => ko(req.error); });

export function nouvelIdClient() {
  return globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `c_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export async function operationsEnAttente() {
  const liste = await transaction('readonly', (m) => (m ? requete(m.getAll()) : [...memoire.values()]));
  return (liste || []).sort((a, b) => String(a.creeLe).localeCompare(String(b.creeLe)));
}

async function compter() {
  etat.enAttente = (await operationsEnAttente()).length;
}

/** Ajoute une opération { idClient, type, donnees } à la file puis tente l'envoi. */
export async function ajouter(operation) {
  const op = { ...operation, idClient: operation.idClient || nouvelIdClient(), creeLe: new Date().toISOString(), tentatives: 0 };
  await transaction('readwrite', (m) => (m ? requete(m.put(op)) : memoire.set(op.idClient, op)));
  await compter();
  notifier();
  envoyerTout();
  return op;
}

/** Remet en file des saisies relues dans la copie de sécurité (application iOS) ; celles déjà présentes ne changent pas. */
export async function reinjecter(liste) {
  const presentes = new Set((await operationsEnAttente()).map((op) => op.idClient));
  for (const op of liste) if (!presentes.has(op.idClient)) await transaction('readwrite', (m) => (m ? requete(m.put(op)) : memoire.set(op.idClient, op)));
  await compter();
  notifier();
}

/** Retire une opération pas encore envoyée. Renvoie true si elle était encore en file. */
export async function retirer(idClient) {
  const present = (await operationsEnAttente()).some((op) => op.idClient === idClient);
  if (present) await transaction('readwrite', (m) => (m ? requete(m.delete(idClient)) : memoire.delete(idClient)));
  await compter();
  notifier();
  return present;
}

function enLigne() {
  if (horsLigneForce) return false;
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

/** Envoie les opérations dans l'ordre ; s'arrête à la première erreur (nouvel essai plus tard). */
export async function envoyerTout() {
  if (enCours || !envoyeur || !enLigne()) { await compter(); notifier(); return; }
  enCours = true;
  try {
    for (const op of await operationsEnAttente()) {
      try {
        await envoyeur(op);
        await transaction('readwrite', (m) => (m ? requete(m.delete(op.idClient)) : memoire.delete(op.idClient)));
        etat.erreur = null;
        etat.derniereSynchro = new Date().toISOString();
      } catch (e) {
        op.tentatives += 1;
        op.derniereErreur = String(e?.message || e);
        await transaction('readwrite', (m) => (m ? requete(m.put(op)) : memoire.set(op.idClient, op)));
        etat.erreur = op.derniereErreur;
        break;
      }
    }
  } finally {
    enCours = false;
    await compter();
    notifier();
  }
}

/** Démarre la synchronisation : envoyer(op) doit écrire l'opération côté serveur. */
export function demarrer(envoyer) {
  envoyeur = envoyer;
  if (typeof window !== 'undefined' && !demarrer.installe) {
    demarrer.installe = true;
    window.addEventListener('online', () => envoyerTout());
    setInterval(() => envoyerTout(), 15000);
  }
  envoyerTout();
}

export function abonner(f) { abonnes.add(f); f({ ...etat }); return () => abonnes.delete(f); }

/** Pour tester le mode hors ligne sans couper le réseau. */
export function forcerHorsLigne(valeur) { horsLigneForce = !!valeur; envoyerTout(); }
export function estHorsLigneForce() { return horsLigneForce; }
