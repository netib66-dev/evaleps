import { TitreAvecLogo } from '../composants/Logo.jsx';
import { useState } from 'react';
import { connexion, comptesDemo, choisirMode } from '../../lib/accesDonnees.js';
import { LIBELLES_ROLES } from '../../lib/droits.js';
import Installer from '../composants/Installer.jsx';
import MentionAuteur from '../composants/MentionAuteur.jsx';
import EntreeEleve from './eleve/EntreeEleve.jsx';
import Icone from '../composants/Icone.jsx';

export default function Connexion() {
  const [email, setEmail] = useState('');
  const [nom, setNom] = useState('');
  const [erreur, setErreur] = useState(null);
  const comptes = comptesDemo();
  const seConnecter = (e, n) => {
    try { connexion(e, n); } catch (err) { setErreur(err.message); }
  };
  return (
    <main className="contenu" style={{ maxWidth: 520, paddingTop: 40 }}>
      <TitreAvecLogo />
      <p className="muet">Préparer, conduire et exploiter les évaluations en EPS.</p>
      <EntreeEleve />
      <div className="message alerte petit">Version de démonstration : connexion par e-mail sans mot de passe, données enregistrées dans ce navigateur. Utilisez uniquement des données fictives.</div>
      <h2>Comptes de démonstration</h2>
      <ul className="liste">
        {comptes.map((c) => (
          <li key={c.email}>
            <button type="button" className="element" onClick={() => seConnecter(c.email)}>
              <span style={{ flex: 1 }}><strong>{c.nom}</strong><br /><span className="muet petit">{c.email}</span></span>
              <span className="badge">{LIBELLES_ROLES[c.role]}</span>
            </button>
          </li>
        ))}
      </ul>
      <h2>Autre compte</h2>
      <form className="carte" onSubmit={(e) => { e.preventDefault(); seConnecter(email, nom); }}>
        <label className="champ"><span>Adresse e-mail</span><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        <label className="champ"><span>Nom (nouveau compte)</span><input type="text" value={nom} onChange={(e) => setNom(e.target.value)} autoComplete="name" /></label>
        {erreur && <div className="message erreur">{erreur}</div>}
        <button className="btn principal-btn plein" type="submit">Se connecter</button>
        <p className="muet petit">Un nouveau compte reçoit le rôle Enseignant.</p>
      </form>
      <Installer />
      <div className="carte pile" style={{ marginTop: 24 }}>
        <strong><Icone nom="etablissement" /> Utiliser avec mes vraies classes</strong>
        <span className="petit muet">Mode établissement : application vide, protégée par un code, séparée de la démonstration. Seulement après l’accord du chef d’établissement et l’avis du DPO.</span>
        <button type="button" className="btn plein" onClick={() => choisirMode('etablissement')} data-vers-etablissement>Passer au mode établissement</button>
      </div>
      <MentionAuteur />
    </main>
  );
}
