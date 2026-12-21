import { useCallback, useEffect, useRef, useState } from 'react';
import * as donnees from '../../lib/accesDonnees.js';

/** Liste réactive d'une entité (se met à jour à chaque changement de données). */
export function useListe(entite, filtre = {}, actif = true) {
  const cle = JSON.stringify(filtre);
  const [etat, setEtat] = useState({ donnees: [], chargement: true, erreur: null });
  const recharger = useCallback(async () => {
    if (!actif) { setEtat({ donnees: [], chargement: false, erreur: null }); return; }
    try {
      const d = await donnees.lister(entite, JSON.parse(cle));
      setEtat({ donnees: d, chargement: false, erreur: null });
    } catch (e) {
      setEtat({ donnees: [], chargement: false, erreur: e.message });
    }
  }, [entite, cle, actif]);
  useEffect(() => {
    recharger();
    return donnees.abonner((e) => { if (e === '*' || e === entite) recharger(); });
  }, [recharger, entite]);
  return { ...etat, recharger };
}

/** Un enregistrement réactif. */
export function useEnregistrement(entite, id) {
  const [etat, setEtat] = useState({ donnee: null, chargement: true });
  useEffect(() => {
    let vivant = true;
    const charger = async () => {
      const d = id ? await donnees.lire(entite, id) : null;
      if (vivant) setEtat({ donnee: d, chargement: false });
    };
    charger();
    const fin = donnees.abonner((e) => { if (e === '*' || e === entite) charger(); });
    return () => { vivant = false; fin(); };
  }, [entite, id]);
  return etat;
}

/** Utilisateur connecté, réactif. */
export function useUtilisateur() {
  const [u, setU] = useState(() => donnees.utilisateurCourant());
  useEffect(() => donnees.abonner(() => setU(donnees.utilisateurCourant())), []);
  return u;
}

/** Message bref « Enregistré » (avec action facultative). */
export function useToast() {
  const [toast, setToast] = useState(null);
  const minuteur = useRef(null);
  const afficher = useCallback((texte, action = null, duree = 2000) => {
    clearTimeout(minuteur.current);
    setToast({ texte, action });
    minuteur.current = setTimeout(() => setToast(null), duree);
  }, []);
  const fermer = useCallback(() => { clearTimeout(minuteur.current); setToast(null); }, []);
  useEffect(() => () => clearTimeout(minuteur.current), []);
  return { toast, afficher, fermer };
}

/** Exécute une action asynchrone et garde le message d'erreur. */
export function useAction() {
  const [erreur, setErreur] = useState(null);
  const [enCours, setEnCours] = useState(false);
  const executer = useCallback(async (f) => {
    setErreur(null);
    setEnCours(true);
    try { return await f(); } catch (e) { setErreur(e.message || String(e)); return undefined; } finally { setEnCours(false); }
  }, []);
  return { erreur, setErreur, enCours, executer };
}
