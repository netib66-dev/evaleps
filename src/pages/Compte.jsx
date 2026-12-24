import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { deconnexion, reinitialiserDemo, modeDonnees, choisirMode, changerCode, comptesAppareil, aUnCode, peutGererAppareil } from '../../lib/accesDonnees.js';
import { LONGUEUR_MIN } from '../../lib/codeVerrou.js';
import { DELAI_VERROU_MIN } from '../composants/VerrouAuto.jsx';
import { LIBELLES_ROLES } from '../../lib/droits.js';
import { useUtilisateur, useAction } from '../outils/useDonnees.js';
import Installer from '../composants/Installer.jsx';
import PartagerApplication from '../composants/PartagerApplication.jsx';
import MentionAuteur from '../composants/MentionAuteur.jsx';
import ConfigSynchro from '../composants/ConfigSynchro.jsx';
import Sauvegarde from '../composants/Sauvegarde.jsx';
import Icone, { TitrePage, avecIcone } from '../composants/Icone.jsx';

function ChangerCode({ u }) {
  const [f, setF] = useState({ ancien: '', nouveau: '', nouveau2: '' });
  const [msg, setMsg] = useState(null);
  const maj = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const valider = async (e) => {
    e.preventDefault();
    if (f.nouveau !== f.nouveau2) { setMsg({ ok: false, t: 'Les deux nouveaux codes sont différents.' }); return; }
    try { await changerCode(u.id, f.nouveau, f.ancien); setF({ ancien: '', nouveau: '', nouveau2: '' }); setMsg({ ok: true, t: 'Code changé.' }); } catch (err) { setMsg({ ok: false, t: err.message }); }
  };
  return (
    <details className="carte">
      <summary style={{ cursor: 'pointer', minHeight: 40, fontWeight: 700 }}><Icone nom="cle" /> Changer mon code</summary>
      <form className="pile" onSubmit={valider}>
        <label className="champ"><span>Code actuel</span><input type="password" autoComplete="current-password" value={f.ancien} onChange={maj('ancien')} /></label>
        <label className="champ"><span>Nouveau code ({LONGUEUR_MIN} caractères minimum)</span><input type="password" autoComplete="new-password" value={f.nouveau} onChange={maj('nouveau')} /></label>
        <label className="champ"><span>Nouveau code, une seconde fois</span><input type="password" autoComplete="new-password" value={f.nouveau2} onChange={maj('nouveau2')} /></label>
        {msg && <div className={`message ${msg.ok ? 'ok' : 'erreur'}`}>{msg.t}</div>}
        <button className="btn principal-btn" type="submit" disabled={!f.ancien || !f.nouveau}>Changer le code</button>
      </form>
    </details>
  );
}

function ComptesAppareil({ u, executer }) {
  const [, maj] = useState(0);
  const autres = comptesAppareil().filter((c) => c.id !== u.id);
  const nouveauCode = (c) => {
    const code = window.prompt(`Nouveau code pour ${c.nom} (${LONGUEUR_MIN} caractères minimum). Communiquez-le-lui ; il pourra le changer dans Mon compte.`);
    if (code) executer(async () => { await changerCode(c.id, code); maj((x) => x + 1); window.alert('Code enregistré.'); });
  };
  return (
    <details className="carte">
      <summary style={{ cursor: 'pointer', minHeight: 40, fontWeight: 700 }}><Icone nom="classes" /> Comptes de cet appareil</summary>
      <p className="petit muet">Vous êtes responsable de cet appareil. Pour ajouter un collègue : écran de verrouillage → « Ajouter un compte », avec votre code.</p>
      {autres.length === 0 ? <p className="muet">Aucun autre compte.</p> : (
        <ul className="liste">
          {autres.map((c) => (
            <li key={c.id} className="element">
              <span style={{ flex: 1 }}><strong>{c.nom}</strong><br /><span className="muet petit">{c.email}{aUnCode(c.id) ? '' : ' · pas de code'}</span></span>
              <button type="button" className="btn" onClick={() => nouveauCode(c)}>{aUnCode(c.id) ? 'Nouveau code' : 'Donner un code'}</button>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

export default function Compte() {
  const { hash } = useLocation(); // « #sauvegarde » : arrivée par le bandeau de rappel
  useEffect(() => { if (hash === '#sauvegarde') document.getElementById('sauvegarde')?.scrollIntoView(); }, [hash]);
  const u = useUtilisateur();
  const { erreur, executer } = useAction();
  if (!u) return null;
  const etablissement = modeDonnees() === 'etablissement';
  return (
    <div className="pile">
      <TitrePage icone="compte" couleur="bleu">Mon compte</TitrePage>
      <div className="carte">
        <strong>{u.nom}</strong><br />
        <span className="muet">{u.email}</span><br />
        <span className="badge">{LIBELLES_ROLES[u.role]}</span>{' '}
        <span className="badge">{avecIcone(etablissement ? '🏫 Mode établissement' : '🧪 Démonstration')}</span>
        {etablissement && <p className="petit muet" style={{ margin: '8px 0 0' }}>L’application se verrouille après {DELAI_VERROU_MIN} minutes sans activité, et à chaque fermeture.</p>}
      </div>
      <ul className="liste">
        <li><Link className="element" to="/aide"><Icone nom="aide" /> Aide : tutoriels pas à pas</Link></li>
        <li><Link className="element" to="/confidentialite"><Icone nom="verrou" /> Données et confidentialité</Link></li>
        {u.role === 'admin' && <li><Link className="element" to="/admin/utilisateurs"><Icone nom="utilisateurs" /> Utilisateurs</Link></li>}
        {u.role === 'admin' && <li><Link className="element" to="/admin/classes"><Icone nom="etablissement" /> Toutes les classes</Link></li>}
        {u.role === 'admin' && <li><Link className="element" to="/admin/journal"><Icone nom="journal" /> Journal</Link></li>}
      </ul>
      {etablissement && <ChangerCode u={u} />}
      {etablissement && peutGererAppareil(u) && <ComptesAppareil u={u} executer={executer} />}
      {u.role !== 'consultation' && <div id="sauvegarde" style={{ scrollMarginTop: 90 }}><Sauvegarde key={hash} ouvert={hash === '#sauvegarde'} avecAuto /></div>}
      {u.role !== 'consultation' && <ConfigSynchro />}
      <Installer />
      <PartagerApplication />
      {erreur && <div className="message erreur">{erreur}</div>}
      <button type="button" className="btn plein" onClick={deconnexion}>{avecIcone(etablissement ? '🔒 Verrouiller' : 'Se déconnecter')}</button>
      <button type="button" className="btn discret plein" onClick={() => choisirMode(etablissement ? 'demo' : 'etablissement')}>
        {avecIcone(etablissement ? '🧪 Ouvrir la démonstration (données fictives, à part)' : '🏫 Passer au mode établissement (mes vraies classes)')}
      </button>
      {u.role === 'admin' && !etablissement && (
        <button type="button" className="btn danger plein" onClick={() => {
          if (window.confirm('Remplacer toutes les données de ce navigateur par le jeu de démonstration ?')) executer(reinitialiserDemo);
        }}>Réinitialiser les données de démonstration</button>
      )}
      <MentionAuteur />
    </div>
  );
}
