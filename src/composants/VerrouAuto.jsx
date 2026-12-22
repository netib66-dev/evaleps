import { useEffect } from 'react';
import { deconnexion, modeDonnees } from '../../lib/accesDonnees.js';

export const DELAI_VERROU_MIN = 10;

/** Mode établissement : verrouille l'application après 10 minutes sans activité sur cet appareil. */
export default function VerrouAuto() {
  useEffect(() => {
    if (modeDonnees() !== 'etablissement') return undefined;
    let derniere = Date.now();
    const activite = () => { derniere = Date.now(); };
    const evenements = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    evenements.forEach((e) => window.addEventListener(e, activite, { passive: true }));
    const verifier = () => { if (Date.now() - derniere > DELAI_VERROU_MIN * 60000) deconnexion(); };
    const minuterie = setInterval(verifier, 15000);
    document.addEventListener('visibilitychange', verifier); // au retour sur l'onglet après une longue absence
    return () => {
      evenements.forEach((e) => window.removeEventListener(e, activite));
      clearInterval(minuterie);
      document.removeEventListener('visibilitychange', verifier);
    };
  }, []);
  return null;
}
