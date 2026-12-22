import { useState } from 'react';
import * as modeEleve from '../../../lib/modeEleve.js';
import { lireFichierTexte } from '../../outils/fichiers.js';
import Icone from '../../composants/Icone.jsx';

/** Sur la page de connexion : ouvrir le fichier de séance reçu de l'enseignant. */
export default function EntreeEleve() {
  const [ouvert, setOuvert] = useState(() => !!sessionStorage.getItem('evaleps:erreurSeance'));
  const [erreur, setErreur] = useState(() => {
    const e = sessionStorage.getItem('evaleps:erreurSeance');
    sessionStorage.removeItem('evaleps:erreurSeance');
    return e;
  });
  const ouvrir = async (fichier) => {
    setErreur(null);
    try { modeEleve.demarrer(modeEleve.lirePaquet(await lireFichierTexte(fichier))); } catch (e) { setErreur(e.message); }
  };
  if (!ouvert) return <button type="button" className="btn plein" style={{ minHeight: 56, fontSize: '1.1rem' }} onClick={() => setOuvert(true)}><Icone nom="modeEleve" /> Je suis élève</button>;
  return (
    <div className="carte pile">
      <h2 style={{ marginTop: 0 }}>Je suis élève</h2>
      <p className="muet" style={{ margin: 0 }}>Ouvre le fichier de séance que ton enseignant a envoyé sur cette tablette.</p>
      <label className="btn principal-btn plein" style={{ cursor: 'pointer' }}>
        Ouvrir le fichier de séance
        <input type="file" accept=".json,application/json" hidden onChange={(e) => { if (e.target.files[0]) ouvrir(e.target.files[0]); e.target.value = ''; }} />
      </label>
      {erreur && <div className="message erreur">{erreur}</div>}
      <button type="button" className="btn discret" onClick={() => setOuvert(false)}>Annuler</button>
    </div>
  );
}
