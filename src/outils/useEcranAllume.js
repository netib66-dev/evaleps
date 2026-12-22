import { useEffect, useState } from 'react';

/**
 * Garde l'écran allumé tant que le composant est affiché (API Screen Wake Lock), pour que la tablette
 * ne se mette pas en veille (ni ne demande son code de déverrouillage) pendant le travail des élèves.
 * Le verrou est relâché par le navigateur quand la page est cachée : on le redemande au retour,
 * et au premier toucher si le navigateur exige un geste de l'utilisateur.
 * @returns {'actif'|'attente'|'indisponible'}
 */
export function useEcranAllume(actif = true) {
  const disponible = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [etat, setEtat] = useState(disponible ? 'attente' : 'indisponible');
  useEffect(() => {
    if (!actif || !disponible) return undefined;
    let verrou = null;
    let fini = false;
    const demander = async () => {
      if (fini || document.visibilityState !== 'visible' || (verrou && !verrou.released)) return;
      try {
        verrou = await navigator.wakeLock.request('screen');
        setEtat('actif');
        verrou.addEventListener('release', () => { if (!fini) setEtat('attente'); });
      } catch {
        setEtat('attente'); // refusé (batterie faible, pas encore de geste…) : on réessaiera
      }
    };
    demander();
    const auRetour = () => { if (document.visibilityState === 'visible') demander(); };
    document.addEventListener('visibilitychange', auRetour);
    window.addEventListener('pointerdown', demander, { passive: true });
    return () => {
      fini = true;
      document.removeEventListener('visibilitychange', auRetour);
      window.removeEventListener('pointerdown', demander);
      verrou?.release().catch(() => {});
    };
  }, [actif, disponible]);
  return etat;
}
