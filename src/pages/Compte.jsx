import { Link } from 'react-router-dom';
import { deconnexion, reinitialiserDemo } from '../../lib/accesDonnees.js';
import { LIBELLES_ROLES } from '../../lib/droits.js';
import { useUtilisateur, useAction } from '../outils/useDonnees.js';
import Installer from '../composants/Installer.jsx';
import ConfigSynchro from '../composants/ConfigSynchro.jsx';
import Sauvegarde from '../composants/Sauvegarde.jsx';

export default function Compte() {
  const u = useUtilisateur();
  const { erreur, executer } = useAction();
  if (!u) return null;
  return (
    <div className="pile">
      <h1>Mon compte</h1>
      <div className="carte">
        <strong>{u.nom}</strong><br />
        <span className="muet">{u.email}</span><br />
        <span className="badge">{LIBELLES_ROLES[u.role]}</span>
      </div>
      <ul className="liste">
        <li><Link className="element" to="/aide">❓ Aide : tutoriels pas à pas</Link></li>
        <li><Link className="element" to="/confidentialite">🔒 Données et confidentialité</Link></li>
        {u.role === 'admin' && <li><Link className="element" to="/admin/utilisateurs">🛡️ Utilisateurs</Link></li>}
        {u.role === 'admin' && <li><Link className="element" to="/admin/classes">🏫 Toutes les classes</Link></li>}
        {u.role === 'admin' && <li><Link className="element" to="/admin/journal">🧾 Journal</Link></li>}
      </ul>
      {u.role !== 'consultation' && <Sauvegarde />}
      {u.role !== 'consultation' && <ConfigSynchro />}
      <Installer />
      {erreur && <div className="message erreur">{erreur}</div>}
      <button type="button" className="btn plein" onClick={deconnexion}>Se déconnecter</button>
      {u.role === 'admin' && (
        <button type="button" className="btn danger plein" onClick={() => {
          if (window.confirm('Remplacer toutes les données de ce navigateur par le jeu de démonstration ?')) executer(reinitialiserDemo);
        }}>Réinitialiser les données de démonstration</button>
      )}
    </div>
  );
}
