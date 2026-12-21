import { NavLink, Link } from 'react-router-dom';
import { ChartColumn, ClipboardList, House, Lock, School, ScrollText, ShieldCheck, Timer, User, Users } from 'lucide-react';
import Recherche from './Recherche.jsx';

export function PiedDePage() {
  return (
    <footer className="pied">
      <strong style={{ color: '#fff' }}>ÉvalEPS</strong> · Préparer, conduire et exploiter les évaluations en EPS
    </footer>
  );
}

export const ESPACES = [
  { chemin: '/', libelle: 'Tableau de bord', court: 'Accueil', Ico: House, fin: true },
  { chemin: '/classes', libelle: 'Mes classes', court: 'Classes', Ico: Users },
  { chemin: '/evaluations', libelle: 'Mes évaluations', court: 'Évaluations', Ico: ClipboardList },
  { chemin: '/observations', libelle: 'Observations', court: 'Observer', Ico: Timer },
  { chemin: '/bilans', libelle: 'Bilans', court: 'Bilans', Ico: ChartColumn },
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
          <NavLink key={e.chemin} to={e.chemin} end={e.fin}><e.Ico size={20} strokeWidth={1.75} aria-hidden />{e.libelle}</NavLink>
        ))}
        <div className="sep" />
        {admin && <NavLink to="/admin/utilisateurs"><ShieldCheck size={20} strokeWidth={1.75} aria-hidden />Utilisateurs</NavLink>}
        {admin && <NavLink to="/admin/classes"><School size={20} strokeWidth={1.75} aria-hidden />Toutes les classes</NavLink>}
        {admin && <NavLink to="/admin/journal"><ScrollText size={20} strokeWidth={1.75} aria-hidden />Journal</NavLink>}
        <NavLink to="/confidentialite"><Lock size={20} strokeWidth={1.75} aria-hidden />Données et confidentialité</NavLink>
        <NavLink to="/compte"><User size={20} strokeWidth={1.75} aria-hidden />{utilisateur.nom}</NavLink>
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
          <NavLink key={e.chemin} to={e.chemin} end={e.fin}><e.Ico className="ico" size={22} strokeWidth={1.75} aria-hidden />{e.court}</NavLink>
        ))}
      </nav>
    </div>
  );
}
