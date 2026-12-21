import { NavLink, Link } from 'react-router-dom';
import Recherche from './Recherche.jsx';

export function PiedDePage() {
  return (
    <footer className="pied">
      <strong style={{ color: '#fff' }}>ÉvalEPS</strong> · Préparer, conduire et exploiter les évaluations en EPS
    </footer>
  );
}

export const ESPACES = [
  { chemin: '/', libelle: 'Tableau de bord', court: 'Accueil', ico: '🏠', fin: true },
  { chemin: '/classes', libelle: 'Mes classes', court: 'Classes', ico: '👥' },
  { chemin: '/evaluations', libelle: 'Mes évaluations', court: 'Évaluations', ico: '📋' },
  { chemin: '/observations', libelle: 'Observations', court: 'Observer', ico: '⏱️' },
  { chemin: '/bilans', libelle: 'Bilans', court: 'Bilans', ico: '📊' },
];

export default function Coque({ utilisateur, children }) {
  const initiales = utilisateur.nom.split(/\s+/).map((m) => m[0]).join('').slice(0, 2).toUpperCase();
  const admin = utilisateur.role === 'admin';
  return (
    <div className="coque">
      <nav className="lateral" aria-label="Navigation principale">
        <div className="marque">ÉvalEPS</div>
        <div className="bande-degrade" aria-hidden />
        {ESPACES.map((e) => (
          <NavLink key={e.chemin} to={e.chemin} end={e.fin}><span aria-hidden>{e.ico}</span>{e.libelle}</NavLink>
        ))}
        <div className="sep" />
        {admin && <NavLink to="/admin/utilisateurs"><span aria-hidden>🛡️</span>Utilisateurs</NavLink>}
        {admin && <NavLink to="/admin/classes"><span aria-hidden>🏫</span>Toutes les classes</NavLink>}
        {admin && <NavLink to="/admin/journal"><span aria-hidden>🧾</span>Journal</NavLink>}
        <NavLink to="/confidentialite"><span aria-hidden>🔒</span>Données et confidentialité</NavLink>
        <NavLink to="/compte"><span aria-hidden>👤</span>{utilisateur.nom}</NavLink>
      </nav>
      <div className="principal">
        <div className="haut">
          <header className="entete">
            <span className="marque">ÉvalEPS</span>
            <Recherche />
            <Link className="pastille-compte" to="/compte" aria-label="Mon compte">{initiales}</Link>
          </header>
          <div className="bande-degrade" aria-hidden />
        </div>
        <main className="contenu">{children}</main>
        <PiedDePage />
      </div>
      <nav className="onglets-bas" aria-label="Navigation principale">
        {ESPACES.map((e) => (
          <NavLink key={e.chemin} to={e.chemin} end={e.fin}><span className="ico" aria-hidden>{e.ico}</span>{e.court}</NavLink>
        ))}
      </nav>
    </div>
  );
}
