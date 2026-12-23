import { useState } from 'react';
import * as sd from '../../lib/synchroDirect.js';
import scriptSql from '../../docs/supabase.sql?raw';
import Icone from './Icone.jsx';

/** « Mon compte » : connexion au serveur Supabase pour la synchronisation wifi des séances en mode élève. */
export default function ConfigSynchro() {
  const [cleRetiree] = useState(() => sd.retirerCleSecrete());
  const existante = sd.lireConfig();
  const [url, setUrl] = useState(existante?.url || '');
  const [cle, setCle] = useState(existante?.cle || '');
  const [message, setMessage] = useState(cleRetiree ? { type: 'erreur', texte: 'Une clé secrète (service_role) était enregistrée ici : elle a été effacée de cet appareil. Renouvelez-la dans Supabase, car elle a pu être transmise aux tablettes, puis saisissez la clé « anon public ».' } : null);
  const [enCours, setEnCours] = useState(false);
  const [copie, setCopie] = useState(false);

  const enregistrer = async (e) => {
    e.preventDefault();
    setMessage(null); setEnCours(true);
    try {
      const c = { url: sd.normaliserUrl(url), cle: cle.trim() };
      await sd.tester(c);
      sd.enregistrerConfig(c);
      setMessage({ type: 'ok', texte: 'Connexion réussie : la synchronisation wifi est active.' });
    } catch (err) { if (err instanceof sd.CleSecreteRefusee) setCle(''); setMessage({ type: 'erreur', texte: err.message }); } finally { setEnCours(false); }
  };
  const copier = async () => {
    try { await navigator.clipboard.writeText(scriptSql); setCopie(true); setTimeout(() => setCopie(false), 2500); } catch { setMessage({ type: 'erreur', texte: 'Copie impossible : ouvrez le fichier docs/supabase.sql sur GitHub.' }); }
  };

  return (
    <details className="carte" open={!existante}>
      <summary style={{ cursor: 'pointer', minHeight: 40, fontWeight: 700 }}><Icone nom="wifi" /> Synchronisation wifi (Supabase) {existante && <span className="badge vert" style={{ marginLeft: 6 }}>Active</span>}</summary>
      <div className="pile" style={{ marginTop: 10 }}>
        <p className="petit muet" style={{ margin: 0 }}>Les saisies des tablettes élèves remontent en direct. Le serveur ne reçoit aucun nom d’élève, seulement des identifiants et des valeurs.</p>
        <ol className="petit" style={{ paddingLeft: 20, margin: 0 }}>
          <li>Créez un projet gratuit sur supabase.com (région Europe).</li>
          <li>Dans Supabase, <strong>SQL Editor</strong> → collez le script ÉvalEPS → <strong>Run</strong>. <button type="button" className="btn petit" style={{ minHeight: 36, marginLeft: 4 }} onClick={copier}>{copie ? 'Copié ✓' : 'Copier le script'}</button></li>
          <li><strong>Project Settings → API</strong> : copiez ci-dessous l’adresse du projet et la clé <strong>anon public</strong> (jamais la clé service_role).</li>
        </ol>
        <form className="pile" onSubmit={enregistrer}>
          <label className="champ"><span>Adresse du projet (Project URL)</span><input type="url" placeholder="https://xxxx.supabase.co" value={url} onChange={(e) => setUrl(e.target.value)} required /></label>
          <label className="champ"><span>Clé anon public</span><input type="text" autoComplete="off" spellCheck={false} value={cle} onChange={(e) => setCle(e.target.value)} required /></label>
          {message && <div className={`message ${message.type === 'ok' ? 'ok' : 'erreur'}`} role={message.type === 'ok' ? 'status' : 'alert'}>{message.texte}</div>}
          <div className="ligne">
            <button type="submit" className="btn principal-btn" disabled={enCours}>{enCours ? 'Test en cours…' : 'Tester et enregistrer'}</button>
            {existante && <button type="button" className="btn danger" onClick={() => { sd.oublierConfig(); setUrl(''); setCle(''); setMessage({ type: 'ok', texte: 'Synchronisation wifi désactivée sur cet appareil.' }); }}>Désactiver</button>}
          </div>
        </form>
      </div>
    </details>
  );
}
