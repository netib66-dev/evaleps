import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useListe, useUtilisateur } from '../outils/useDonnees.js';
import { anneesASupprimer, dateLongue } from '../../lib/finAnnee.js';
import { anneesSupprimables } from '../../lib/serviceConfidentialite.js';
import Icone from './Icone.jsx';

const CLE_REPORT = 'evaleps:rappelFinAnnee:reporte:v1';
const aujourdhui = () => new Date().toLocaleDateString('fr-CA'); // AAAA-MM-JJ, date locale

/** Bandeau : à partir du 1er juin, rappelle de supprimer les données de l'année avant le 15 août. */
export default function RappelFinAnnee() {
  const u = useUtilisateur();
  const { donnees: classes } = useListe('Classe');
  const [reporte, setReporte] = useState(() => { try { return localStorage.getItem(CLE_REPORT); } catch { return null; } });
  const aFaire = anneesASupprimer(anneesSupprimables(u, classes));
  if (!aFaire.length) return null;
  const retard = aFaire.some((a) => a.depassee);
  if (!retard && reporte === aujourdhui()) return null;
  const premiere = aFaire[0];
  const texte = retard
    ? `Les données ${aFaire.filter((a) => a.depassee).map((a) => a.anneeScolaire).join(', ')} auraient dû être supprimées avant le ${dateLongue(premiere.echeance)}.`
    : `Fin d’année : sauvegardez puis supprimez les données ${premiere.anneeScolaire} avant le ${dateLongue(premiere.echeance)} (${premiere.joursRestants === 0 ? 'aujourd’hui' : `dans ${premiere.joursRestants} jour${premiere.joursRestants > 1 ? 's' : ''}`}).`;
  return (
    <div className={`message ${retard ? 'erreur' : 'alerte'} ligne entre`} role="status" style={{ flexWrap: 'wrap', gap: 8 }} data-rappel-fin-annee>
      <span style={{ flex: '1 1 260px' }}><Icone nom="calendrier" /> {texte}</span>
      <span className="ligne" style={{ gap: 8 }}>
        <Link className="btn" to="/confidentialite#fin-annee">Voir</Link>
        {!retard && <button type="button" className="btn discret" onClick={() => { try { localStorage.setItem(CLE_REPORT, aujourdhui()); } catch { /* sans stockage */ } setReporte(aujourdhui()); }}>Plus tard</button>}
      </span>
    </div>
  );
}
