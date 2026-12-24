import { Link } from 'react-router-dom';
import { auto, useSauvegardeAuto, useVeilleSauvegarde } from '../outils/sauvegardeAuto.js';
import { useAction } from '../outils/useDonnees.js';
import Icone from './Icone.jsx';

const TEXTES = {
  autorisation: 'La sauvegarde automatique attend votre autorisation pour écrire dans le dossier.',
  erreur: 'La sauvegarde automatique n’a pas pu écrire dans le dossier. Clé USB débranchée ou dossier déplacé ?',
  vide: 'Vos classes ne sont plus sur cet appareil : la sauvegarde automatique est en pause pour ne pas remplacer la précédente.',
};

/** Bandeau : sauvegarde à faire, ou sauvegarde automatique bloquée. `visible` : faux sur les pages de terrain. */
export default function RappelSauvegarde({ utilisateurId, visible }) {
  useVeilleSauvegarde(utilisateurId);
  const etat = useSauvegardeAuto();
  const { erreur, executer, enCours } = useAction();
  const texte = etat.active ? TEXTES[etat.statut] : etat.rappel && (etat.le
    ? 'Vos données ont changé depuis votre dernière sauvegarde, il y a plus d’une semaine.'
    : 'Vos données n’ont pas encore été sauvegardées.');
  if (!visible || !texte || etat.reporte) return null;
  return (
    <div className="message alerte ligne entre" role="status" style={{ flexWrap: 'wrap', gap: 8 }} data-rappel-sauvegarde={etat.active ? etat.statut : 'rappel'}>
      <span style={{ flex: '1 1 260px' }}><Icone nom="sauver" /> {erreur || texte}</span>
      <span className="ligne" style={{ gap: 8 }}>
        {etat.statut === 'autorisation' && <button type="button" className="btn" disabled={enCours} onClick={() => executer(() => auto.autoriser())}>Autoriser</button>}
        {etat.statut === 'erreur' && <button type="button" className="btn" disabled={enCours} onClick={() => executer(() => auto.autoriser())}>Réessayer</button>}
        {(!etat.active || etat.statut === 'vide') && <Link className="btn" to="/compte#sauvegarde">{etat.active ? 'Voir' : 'Sauvegarder'}</Link>}
        <button type="button" className="btn discret" onClick={() => auto.reporter()}>Plus tard</button>
      </span>
    </div>
  );
}
