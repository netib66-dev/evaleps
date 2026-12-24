import { useState } from 'react';
import { oublierEtablissement } from '../outils/sauvegardeAuto.js';
import { comptesAppareil, aUnCode, deverrouiller, creerCompteEtablissement, choisirMode, effacerDonneesEtablissement } from '../../lib/accesDonnees.js';
import { LIBELLES_ROLES } from '../../lib/droits.js';
import { LONGUEUR_MIN } from '../../lib/codeVerrou.js';
import Installer from '../composants/Installer.jsx';
import MentionAuteur from '../composants/MentionAuteur.jsx';
import EntreeEleve from './eleve/EntreeEleve.jsx';
import Icone from '../composants/Icone.jsx';

const Code = ({ label, valeur, changer, nouveau, autoFocus }) => (
  <label className="champ"><span>{label}</span>
    <input type="password" value={valeur} onChange={(e) => changer(e.target.value)} autoComplete={nouveau ? 'new-password' : 'current-password'} autoFocus={autoFocus} />
  </label>
);

/** Formulaire de création de compte (premier compte : administrateur ; ensuite : code d'un administrateur). */
function CreationCompte({ premier, annuler }) {
  const admins = comptesAppareil().filter((c) => (c.role === 'admin' || c.adminAppareil) && aUnCode(c.id));
  const [f, setF] = useState({ nom: '', email: '', code: '', code2: '', adminId: admins[0]?.id || '', codeAdmin: '' });
  const [erreur, setErreur] = useState(null);
  const [occupe, setOccupe] = useState(false);
  const maj = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const valider = async (e) => {
    e.preventDefault(); setErreur(null);
    if (f.code !== f.code2) { setErreur('Les deux codes sont différents.'); return; }
    setOccupe(true);
    try { await creerCompteEtablissement(f); } catch (err) { setErreur(err.message); setOccupe(false); }
  };
  return (
    <form className="carte pile" onSubmit={valider} data-creation-compte>
      <h2 style={{ margin: 0 }}>{premier ? 'Créer votre compte' : 'Ajouter un compte sur cet appareil'}</h2>
      {premier && <p className="petit muet" style={{ margin: 0 }}>Premier compte de cet appareil : vous en êtes le <strong>responsable</strong> (vous autorisez l’ajout d’autres comptes et pouvez leur redonner un code). Les activités Demi-fond et Natation sont prêtes ; ajoutez ensuite vos classes (import d’un fichier CSV) ou restaurez une sauvegarde.</p>}
      <label className="champ"><span>Nom (ex. : M. Durand)</span><input value={f.nom} onChange={(e) => maj('nom')(e.target.value)} autoComplete="name" required /></label>
      <label className="champ"><span>Adresse e-mail professionnelle</span><input type="email" value={f.email} onChange={(e) => maj('email')(e.target.value)} autoComplete="email" required /></label>
      <Code label={`Code de verrouillage (${LONGUEUR_MIN} caractères minimum)`} valeur={f.code} changer={maj('code')} nouveau />
      <Code label="Le même code, une seconde fois" valeur={f.code2} changer={maj('code2')} nouveau />
      <p className="petit muet" style={{ margin: 0 }}>Ce code ouvre l’application sur cet appareil. Il n’est enregistré nulle part en clair : notez-le en lieu sûr.</p>
      {!premier && (admins.length ? (
        <>
          <label className="champ"><span>Responsable de l’appareil qui autorise</span>
            <select value={f.adminId} onChange={(e) => maj('adminId')(e.target.value)}>{admins.map((a) => <option key={a.id} value={a.id}>{a.nom}</option>)}</select>
          </label>
          <Code label="Code du responsable" valeur={f.codeAdmin} changer={maj('codeAdmin')} />
        </>
      ) : <div className="message erreur">Aucun responsable avec un code sur cet appareil.</div>)}
      {erreur && <div className="message erreur" role="alert">{erreur}</div>}
      <button className="btn principal-btn plein" type="submit" disabled={occupe}>{premier ? 'Créer mon compte' : 'Créer le compte'}</button>
      {annuler && <button type="button" className="btn plein" onClick={annuler}>Annuler</button>}
    </form>
  );
}

function CodeOublie() {
  const [texte, setTexte] = useState('');
  return (
    <details className="carte">
      <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Code oublié ?</summary>
      <p>Le responsable de cet appareil peut vous donner un nouveau code : il ouvre l’application avec son propre code, puis <strong>Mon compte → Comptes de cet appareil → Nouveau code</strong>.</p>
      <p>Si personne ne connaît de code, il faut effacer les données de l’application sur cet appareil, créer un nouveau compte, puis <strong>restaurer votre dernière sauvegarde</strong>. Ce qui n’a pas été sauvegardé sera perdu.</p>
      <label className="champ"><span>Pour effacer, tapez EFFACER</span><input value={texte} onChange={(e) => setTexte(e.target.value)} /></label>
      <button type="button" className="btn danger plein" disabled={texte !== 'EFFACER'} onClick={() => {
        if (window.confirm('Effacer définitivement toutes les données de l’établissement sur cet appareil ?')) { effacerDonneesEtablissement(); oublierEtablissement(); }
      }}>Effacer les données de cet appareil</button>
    </details>
  );
}

/** Mode établissement : écran de verrouillage (ou de création du premier compte). */
export default function Verrou() {
  const comptes = comptesAppareil().sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const [choisi, setChoisi] = useState(comptes.length === 1 ? comptes[0].id : null);
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState(null);
  const [ajout, setAjout] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const ouvrir = async (e) => {
    e.preventDefault(); setErreur(null); setOccupe(true);
    try { await deverrouiller(choisi, code); } catch (err) { setErreur(err.message); setCode(''); }
    setOccupe(false);
  };
  return (
    <main className="contenu ecran-ouverture" style={{ maxWidth: 520, paddingTop: 40 }}>
      <h1 style={{ fontSize: '2rem' }}>ÉvalEPS</h1>
      <EntreeEleve />
      {comptes.length === 0 ? <CreationCompte premier /> : ajout ? <CreationCompte annuler={() => setAjout(false)} /> : (
        <>
          <h2><Icone nom="verrou" /> Application verrouillée</h2>
          <ul className="liste">
            {comptes.map((c) => (
              <li key={c.id}>
                <button type="button" className={`element${choisi === c.id ? ' actif' : ''}`} aria-pressed={choisi === c.id} onClick={() => { setChoisi(c.id); setErreur(null); setCode(''); }} style={choisi === c.id ? { outline: '3px solid var(--bleu)' } : undefined}>
                  <span style={{ flex: 1 }}><strong>{c.nom}</strong><br /><span className="muet petit">{c.email}</span></span>
                  <span className="badge">{!aUnCode(c.id) ? 'pas de code' : c.adminAppareil ? 'Responsable' : LIBELLES_ROLES[c.role]}</span>
                </button>
              </li>
            ))}
          </ul>
          {choisi && (
            <form className="carte pile" onSubmit={ouvrir}>
              <Code label="Votre code" valeur={code} changer={setCode} autoFocus />
              {erreur && <div className="message erreur" role="alert">{erreur}</div>}
              <button className="btn principal-btn plein" type="submit" disabled={!code || occupe}>Déverrouiller</button>
            </form>
          )}
          <CodeOublie />
          <button type="button" className="btn discret" onClick={() => setAjout(true)}><Icone nom="ajouter" /> Ajouter un compte sur cet appareil</button>
        </>
      )}
      <Installer />
      <button type="button" className="btn discret plein" style={{ marginTop: 24 }} onClick={() => choisirMode('demo')}><Icone nom="demo" /> Ouvrir la démonstration (données fictives, vos données restent à part)</button>
      <MentionAuteur />
    </main>
  );
}

/** Tout premier lancement sur ce navigateur : choisir entre vraies classes et démonstration. */
export function PremierLancement() {
  return (
    <main className="contenu ecran-ouverture" style={{ maxWidth: 560, paddingTop: 40 }}>
      <h1 style={{ fontSize: '2rem' }}>ÉvalEPS</h1>
      <p className="muet">Préparer, conduire et exploiter les évaluations en EPS.</p>
      <EntreeEleve />
      <div className="pile">
        <button type="button" className="carte element" onClick={() => choisirMode('etablissement')} style={{ textAlign: 'left' }} data-choix-etablissement>
          <span style={{ flex: 1 }}><strong><Icone nom="etablissement" /> Utiliser avec mes classes</strong><br /><span className="petit muet">Application vide, protégée par votre code. Seulement après l’accord du chef d’établissement et l’avis du DPO.</span></span>
        </button>
        <button type="button" className="carte element" onClick={() => choisirMode('demo')} style={{ textAlign: 'left' }}>
          <span style={{ flex: 1 }}><strong><Icone nom="demo" /> Essayer avec des données fictives</strong><br /><span className="petit muet">Classes et élèves inventés, pour découvrir l’application ou former des collègues.</span></span>
        </button>
      </div>
      <p className="petit muet">Les deux restent séparées : vous pourrez passer de l’une à l’autre sans les mélanger.</p>
      <Installer />
      <MentionAuteur />
    </main>
  );
}
