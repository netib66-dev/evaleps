import { useState } from 'react';
import { connexion, comptesDemo } from '../../lib/accesDonnees.js';
import { LIBELLES_ROLES } from '../../lib/droits.js';
import { PiedDePage } from '../composants/Coque.jsx';

export default function Connexion() {
  const [email, setEmail] = useState('');
  const [nom, setNom] = useState('');
  const [erreur, setErreur] = useState(null);
  const comptes = comptesDemo();
  const seConnecter = (e, n) => {
    try { connexion(e, n); } catch (err) { setErreur(err.message); }
  };
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
    <div className="bande-degrade" aria-hidden />
    <main className="contenu" style={{ maxWidth: 520, paddingTop: 40 }}>
      <h1 className="marque" style={{ fontSize: '2.4rem', margin: '0 0 8px' }}>ÉvalEPS</h1>
      <p className="muet">Préparer, conduire et exploiter les évaluations en EPS.</p>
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
    </main>
    <PiedDePage />
    </div>
  );
}
