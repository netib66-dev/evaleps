// Branchement de la sauvegarde automatique sur le navigateur : dossier choisi et clé gardés dans IndexedDB.
import { useEffect, useSyncExternalStore } from 'react';
import { abonner, exporterTout, modeDonnees, utilisateurCourant } from '../../lib/accesDonnees.js';
import { creerSauvegardeAuto } from '../../lib/sauvegardeAuto.js';

export const CLE_DERNIERE = 'evaleps:derniereSauvegarde:v1';

/** Écrire dans un dossier sans rien demander à chaque fois : Chrome et Edge sur ordinateur surtout. */
export const dossierPossible = () => typeof window.showDirectoryPicker === 'function' && !!window.crypto?.subtle && !!window.indexedDB;

const NOM_BASE = 'evaleps-sauvegarde-auto';
const requete = (r) => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
async function reglages(mode, fn) {
  const ouverture = indexedDB.open(NOM_BASE, 1);
  ouverture.onupgradeneeded = () => ouverture.result.createObjectStore('reglages');
  const base = await requete(ouverture);
  try { return await requete(fn(base.transaction('reglages', mode).objectStore('reglages'))); } finally { base.close(); }
}
const magasin = {
  lire: (cle) => (dossierPossible() ? reglages('readonly', (m) => m.get(cle)) : Promise.resolve(undefined)),
  ecrire: (cle, conf) => reglages('readwrite', (m) => m.put(conf, cle)),
  supprimer: (cle) => reglages('readwrite', (m) => m.delete(cle)),
};

export const auto = creerSauvegardeAuto({
  contexte() {
    const u = utilisateurCourant();
    if (!u || u.role === 'consultation') return null;
    return { cle: `${modeDonnees()}:${u.id}`, demo: modeDonnees() !== 'etablissement', auteur: u };
  },
  exporter: exporterTout,
  magasin,
  stockage: window.localStorage,
  derniereManuelle: () => localStorage.getItem(CLE_DERNIERE),
  verrou: (f) => (navigator.locks ? navigator.locks.request(NOM_BASE, f) : f()), // plusieurs onglets ouverts
});
const verifier = () => auto.verifier().catch(() => {}); // ex. chiffrement indisponible hors https : pas de rappel

/** Appareil rendu ou code oublié : ne garder ni dossier ni clé des comptes de l'établissement. */
export async function oublierEtablissement() {
  if (dossierPossible()) await reglages('readwrite', (m) => m.delete(IDBKeyRange.bound('etablissement:', 'etablissement:\uffff'))).catch(() => {});
}

/** Tant qu'un enseignant est connecté : suit les changements de données. */
export function useVeilleSauvegarde(utilisateurId) {
  useEffect(() => {
    verifier();
    const fin = abonner((e) => { if (e !== 'Journal') auto.signaler(); });
    const visibilite = () => { if (document.hidden) auto.presser(); else verifier(); };
    document.addEventListener('visibilitychange', visibilite);
    return () => { fin(); auto.arreterMinuterie(); document.removeEventListener('visibilitychange', visibilite); };
  }, [utilisateurId]);
}

export const useSauvegardeAuto = () => useSyncExternalStore(auto.abonner, auto.etat);
