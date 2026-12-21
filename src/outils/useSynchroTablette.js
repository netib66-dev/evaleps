import { useEffect, useRef, useState } from 'react';
import * as modeEleve from '../../lib/modeEleve.js';
import { envoyerDepuisTablette, saisiesAEnvoyer } from '../../lib/synchroDirect.js';

const INTERVALLE = 5000;

/** Envoie en continu les saisies de la tablette au serveur (si la séance est « en direct »). */
export function useSynchroTablette(etat) {
  const direct = etat.paquet?.direct;
  const [statut, setStatut] = useState({ etat: direct ? 'attente' : 'inactif', restant: 0, exclue: false });
  const enCours = useRef(false);
  const relancer = useRef(false);

  const synchroniser = async () => {
    if (!direct) return;
    if (enCours.current) { relancer.current = true; return; }
    enCours.current = true;
    try {
      const e = modeEleve.lireEtat();
      if (!e.actif || e.paquet?.direct?.seance !== direct.seance) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setStatut((s) => ({ ...s, etat: 'hors_ligne', restant: saisiesAEnvoyer(e.saisies, e.envoyees).length }));
        return;
      }
      const r = await envoyerDepuisTablette(direct, { tablette: e.tablette, observateurId: e.observateurId, saisies: e.saisies, envoyees: e.envoyees });
      modeEleve.noterEnvoyees(r.envoyees);
      setStatut({ etat: r.fermee ? 'fermee' : r.restant ? 'attente' : 'ok', restant: r.restant, exclue: r.exclue });
    } catch {
      const e = modeEleve.lireEtat();
      setStatut((s) => ({ ...s, etat: 'hors_ligne', restant: saisiesAEnvoyer(e.saisies, e.envoyees).length }));
    } finally {
      enCours.current = false;
      if (relancer.current) { relancer.current = false; setTimeout(synchroniser, 300); }
    }
  };

  // Envoi peu après chaque nouvelle saisie, puis toutes les 5 s (présence) et au retour du réseau.
  const nbSaisies = etat.saisies.length;
  const derniere = etat.saisies.at(-1)?.saisieLe;
  useEffect(() => {
    if (!direct) return undefined;
    const t = setTimeout(synchroniser, 600);
    return () => clearTimeout(t);
  }, [direct?.seance, nbSaisies, derniere, etat.observateurId]);
  useEffect(() => {
    if (!direct) return undefined;
    const i = setInterval(synchroniser, INTERVALLE);
    window.addEventListener('online', synchroniser);
    return () => { clearInterval(i); window.removeEventListener('online', synchroniser); };
  }, [direct?.seance]);

  return { ...statut, actif: !!direct, synchroniser };
}
