import { NavLink, Link, useLocation } from 'react-router-dom';
import Recherche from './Recherche.jsx';
import RappelFinAnnee from './RappelFinAnnee.jsx';
import VerrouAuto from './VerrouAuto.jsx';
import Icone from './Icone.jsx';
import { deconnexion, modeDonnees } from '../../lib/accesDonnees.js';

export const ESPACES = [
  { chemin: '/', libelle: 'Tableau de bord', court: 'Accueil', ico: 'accueil', fin: true },
  { chemin: '/classes', libelle: 'Mes classes', court: 'Classes', ico: 'classes' },
  { chemin: '/evaluations', libelle: 'Mes évaluations', court: 'Évaluations', ico: 'evaluations' },
  { chemin: '/observations', libelle: 'Observations', court: 'Observer', ico: 'observer' },
  { chemin: '/bilans', libelle: 'Bilans', court: 'Bilans', ico: 'bilans' },
  { chemin: '/outils', libelle: 'Outils', court: 'Outils', ico: 'outils' },
];

/** Espace (et donc teinte de couleur) de la page ouverte. */
export function espaceDe(chemin) {
  if (/^\/(classes|import|eleves)/.test(chemin)) return 'classes';
  if (/^\/(evaluations|activites)/.test(chemin)) return 'evaluations';
  if (/^\/observations/.test(chemin)) return 'observer';
  if (/^\/bilans/.test(chemin)) return 'bilans';
  if (/^\/outils/.test(chemin)) return 'outils';
  return 'accueil';
}

export default function Coque({ utilisateur, children }) {
  const { pathname } = useLocation();
  const initiales = utilisateur.nom.split(/\s+/).map((m) => m[0]).join('').slice(0, 2).toUpperCase();
  const admin = utilisateur.role === 'admin';
  const etablissement = modeDonnees() === 'etablissement';
  return (
    <div className={`coque espace-${espaceDe(pathname)}`}>
      <VerrouAuto />
      <nav className="lateral" aria-label="Navigation principale">
        <div className="marque">ÉvalEPS</div>
        {ESPACES.map((e) => (
          <NavLink key={e.chemin} className={`teinte-${e.ico}`} to={e.chemin} end={e.fin}><Icone nom={e.ico} />{e.libelle}</NavLink>
        ))}
        <div className="sep" />
        {admin && <NavLink to="/admin/utilisateurs"><Icone nom="utilisateurs" />Utilisateurs</NavLink>}
        {admin && <NavLink to="/admin/classes"><Icone nom="etablissement" />Toutes les classes</NavLink>}
        {admin && <NavLink to="/admin/journal"><Icone nom="journal" />Journal</NavLink>}
        <NavLink to="/aide"><Icone nom="aide" />Aide</NavLink>
        <NavLink to="/confidentialite"><Icone nom="confidentialite" />Données et confidentialité</NavLink>
        <NavLink to="/compte"><Icone nom="compte" />{utilisateur.nom}</NavLink>
        {etablissement && <button type="button" className="lien-nav" onClick={deconnexion}><Icone nom="verrou" />Verrouiller</button>}
        {!etablissement && <span className="petit mention-demo"><Icone nom="demo" taille={16} />Démonstration</span>}
      </nav>
      <div className="principal">
        <header className="entete">
          <span className="marque">ÉvalEPS</span>
          <Recherche />
          {etablissement && <button type="button" className="pastille-compte" onClick={deconnexion} aria-label="Verrouiller" title="Verrouiller"><Icone nom="verrou" /></button>}
          <Link className="pastille-compte" to="/compte" aria-label="Mon compte">{initiales}</Link>
        </header>
        <main className="contenu"><RappelFinAnnee />{children}</main>
      </div>
      <nav className="onglets-bas" aria-label="Navigation principale">
        {ESPACES.map((e) => (
          <NavLink key={e.chemin} className={`teinte-${e.ico}`} to={e.chemin} end={e.fin}><span className="ico"><Icone nom={e.ico} taille={22} /></span>{e.court}</NavLink>
        ))}
      </nav>
    </div>
  );
}
