import { NavLink, Link } from 'react-router-dom';
import Recherche from './Recherche.jsx';
import RappelFinAnnee from './RappelFinAnnee.jsx';
import VerrouAuto from './VerrouAuto.jsx';
import { deconnexion, modeDonnees } from '../../lib/accesDonnees.js';

export const ESPACES = [
  { chemin: '/', libelle: 'Tableau de bord', court: 'Accueil', ico: '🏠', fin: true },
  { chemin: '/classes', libelle: 'Mes classes', court: 'Classes', ico: '👥' },
  { chemin: '/evaluations', libelle: 'Mes évaluations', court: 'Évaluations', ico: '📋' },
  { chemin: '/observations', libelle: 'Observations', court: 'Observer', ico: '⏱️' },
  { chemin: '/bilans', libelle: 'Bilans', court: 'Bilans', ico: '📊' },
  { chemin: '/outils', libelle: 'Outils', court: 'Outils', ico: '🧰' },
];

export default function Coque({ utilisateur, children }) {
  const initiales = utilisateur.nom.split(/\s+/).map((m) => m[0]).join('').slice(0, 2).toUpperCase();
  const admin = utilisateur.role === 'admin';
  const etablissement = modeDonnees() === 'etablissement';
  return (
    <div className="coque">
      <VerrouAuto />
      <nav className="lateral" aria-label="Navigation principale">
        <div className="marque">ÉvalEPS</div>
        {ESPACES.map((e) => (
          <NavLink key={e.chemin} to={e.chemin} end={e.fin}><span aria-hidden>{e.ico}</span>{e.libelle}</NavLink>
        ))}
        <div className="sep" />
        {admin && <NavLink to="/admin/utilisateurs"><span aria-hidden>🛡️</span>Utilisateurs</NavLink>}
        {admin && <NavLink to="/admin/classes"><span aria-hidden>🏫</span>Toutes les classes</NavLink>}
        {admin && <NavLink to="/admin/journal"><span aria-hidden>🧾</span>Journal</NavLink>}
        <NavLink to="/aide"><span aria-hidden>❓</span>Aide</NavLink>
        <NavLink to="/confidentialite"><span aria-hidden>🔒</span>Données et confidentialité</NavLink>
        <NavLink to="/compte"><span aria-hidden>👤</span>{utilisateur.nom}</NavLink>
        {etablissement && <button type="button" className="lien-nav" onClick={deconnexion}><span aria-hidden>🔒</span>Verrouiller</button>}
        {!etablissement && <span className="petit" style={{ padding: '8px 16px', opacity: 0.75 }}>🧪 Démonstration</span>}
      </nav>
      <div className="principal">
        <header className="entete">
          <span className="marque">ÉvalEPS</span>
          <Recherche />
          {etablissement && <button type="button" className="pastille-compte" onClick={deconnexion} aria-label="Verrouiller" title="Verrouiller">🔒</button>}
          <Link className="pastille-compte" to="/compte" aria-label="Mon compte">{initiales}</Link>
        </header>
        <main className="contenu"><RappelFinAnnee />{children}</main>
      </div>
      <nav className="onglets-bas" aria-label="Navigation principale">
        {ESPACES.map((e) => (
          <NavLink key={e.chemin} to={e.chemin} end={e.fin}><span className="ico" aria-hidden>{e.ico}</span>{e.court}</NavLink>
        ))}
      </nav>
    </div>
  );
}
